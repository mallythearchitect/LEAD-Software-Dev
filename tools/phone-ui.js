/* LEAD — the phone look, and the Apps list that switches between LEAD's apps.

   Each function of the hub is one app: Events, Programming, Meetings, Canvassing, Bill Watch, My role,
   Tools & resources, and Today. An app is a group of the hub's pages (the same groups Home has always
   had), so nothing about the data changes: every app reads and saves to the one team database.

   What this adds, on top of the hub and the team code:
     On a narrow screen (a phone): four buttons along the bottom (Home, Apps, Find, Me); a short Home
     (today's numbers, your apps as tiles, this week); a top bar with only what a phone needs; and,
     inside an app, a row of that app's own pages.
     On a wide screen (a tablet or laptop): the hub looks as it did, plus a three-line button at the
     top left that opens the same Apps list.
     Everywhere: the Apps list also offers the apps that live on their own pages (Work the Room, the
     Owner page) to the people who can open them.

   How it tells a phone from a laptop: the width of the screen, nothing else (PH_MQ below). It checks
   again whenever the width changes, such as when a phone is turned sideways.

   Nothing here reads or writes the team database. tools/fold_phone.py puts this file and
   tools/phone.css into the built hub. js/switch.js is the same Apps list for the pages outside the hub. */
const PH_MQ=matchMedia("(max-width:700px)");
const PH={panel:""};
const PH_NOTE={campaign:"The numbers across your centers",role:"Your hours and your notes",tools:"Training, who's who, links and settings",runs:"How the center runs"};
const PH_HOME={ready:"events"};          // Event readiness sits with the Events app
const PH_IC={
  home:'<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/>',
  apps:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  find:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
  me:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1-3.5 4-5 7-5s6 1.5 7 5"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  hub:'<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 10h16M9 10v9"/>',
  gala:'<path d="M8 4.5h8v4a4 4 0 0 1-8 0z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3M16 6h2.5a2.5 2.5 0 0 1-2.6 3"/><path d="M12 12.5v4M8.5 19.5h7M10 16.5h4"/>',
  owner:'<path d="M12 4l7 2.5v5c0 4.2-2.9 7.2-7 8.5-4.1-1.3-7-4.3-7-8.5v-5z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
  go:'<path d="M9 6l6 6-6 6"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>'
};
const phSvg=k=>`<svg class="ph-i" viewBox="0 0 24 24" aria-hidden="true">${PH_IC[k]}</svg>`;
const phOn=()=>PH_MQ.matches;

/* ---------- the apps ---------- */
function phCount(id){const el=document.querySelector(`.appstrip [data-tab="${id}"] .cnt`);return el&&el.textContent?`<small class="ph-cnt">${esc(el.textContent)}</small>`:"";}
/* One app per group of pages this person can open. A group with a single page takes that page's name
   (Today, Bill Watch). Today first, then the sections in Home's order, then the rest. */
function phApps(){
  const secs=TM_SECTIONS.map(s=>s.id),names=ROWS.slice();
  APPS.forEach(a=>{if(a.row&&!names.some(r=>r[0]===a.row))names.push([a.row,a.row]);});
  const rank=id=>id==="campaign"?-1:secs.includes(id)?secs.indexOf(id):100+names.findIndex(r=>r[0]===id);
  return names.slice().sort((a,b)=>rank(a[0])-rank(b[0])).map(([id,name])=>{
    const sec=TM_SECTIONS.find(s=>s.id===id),first=sec?sec.apps:id==="role"?TM_ROLE_APPS:id==="tools"?["resources","guide",...TM_TOOL_APPS]:[];
    const all=APPS.filter(a=>(PH_HOME[a.id]||a.row)===id&&appOK(a)&&!a.ext),at=a=>{const i=first.indexOf(a.id);return i<0?first.length:i;};
    const pages=all.slice().sort((x,y)=>at(x)-at(y));if(!pages.length)return null;
    const one=pages.length===1;let stat="";
    if(sec){try{stat=tmSectionStat(sec)||"";}catch(e){}}
    return {id,pages,name:one?appName(pages[0]):name,tc:(sec&&sec.tc)||pages[0].tc,note:(sec&&sec.blurb)||PH_NOTE[id]||(one?pages[0].desc:"")||"",stat};
  }).filter(Boolean);
}
const phAppOf=tab=>phApps().find(g=>g.pages.some(p=>p.id===tab))||null;
/* The apps on their own pages. The account menu already knows who may open each one. */
function phOutside(){
  const gala=document.querySelector('#acctMenu a[href*="gala.html"]'),own=document.querySelector('#acctMenu a[href*="admin.html"]'),L=[];
  if(gala)L.push({k:"gala",n:"Work the Room",d:"The gala game",href:gala.getAttribute("href")});
  if(own)L.push({k:"owner",n:"Owner page",d:"Let people in",href:own.getAttribute("href")});
  return L;
}

/* ---------- what the panel shows ---------- */
function phAppsHtml(){
  const here=S.tab==="home"?null:phAppOf(S.tab);
  const mark=cur=>cur?`<span class="ph-here">You are here</span>`:`<span class="ph-arrow">${phSvg("go")}</span>`;
  const card=g=>{const cur=!!(here&&here.id===g.id);
    return `<div class="ph-card${cur?" cur":""}" style="--tc:var(--t-${g.tc})"><button type="button" class="ph-go" data-ph="go" data-id="${esc(g.pages[0].id)}"><span class="ph-ic">${tileFace(g.pages[0])}</span><span class="ph-t"><b>${esc(g.name)}</b><small>${esc(g.note)}</small></span>${mark(cur)}</button>${g.pages.length>1?`<div class="ph-chips">${g.pages.map(p=>`<button type="button" class="ph-chip" data-ph="go" data-id="${esc(p.id)}"${S.tab===p.id?' aria-current="page"':""}>${esc(appName(p))}${phCount(p.id)}</button>`).join("")}</div>`:""}</div>`;};
  const out=phOutside();
  return `<div class="ph-card${S.tab==="home"?" cur":""}"><button type="button" class="ph-go" data-ph="home"><span class="ph-ic ph-ic-hub">${phSvg("hub")}</span><span class="ph-t"><b>LEAD home</b><small>Today's numbers and every app</small></span>${mark(S.tab==="home")}</button></div>
  ${phApps().map(card).join("")}
  ${out.map(x=>`<div class="ph-card"><a class="ph-go ph-out" href="${esc(x.href)}"><span class="ph-ic ph-ic-${x.k}">${phSvg(x.k)}</span><span class="ph-t"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></span><span class="ph-arrow">${phSvg("go")}</span></a></div>`).join("")}`;
}
function phMeHtml(){
  const me=ME(),x=tmX(),inn=!!(x&&tmAmIn()),dark=document.documentElement.dataset.theme==="dark";
  const who=[FB&&FB.owner?"Owner":"",FB?TM_ROLE_LABEL[FB.role]||"":"",FB&&FB.center&&FB.center!=="all"?tmCenterName(FB.center):""].filter(Boolean).join(" · ");
  const views=FB?FB.views:VIEW_ORDER,acct=!!document.querySelector(".acct-btn"),out=!!document.querySelector("[data-acct-out]");
  const st=document.getElementById("statusText");
  const row=(act,title,sub)=>`<button type="button" class="ph-go" data-ph="${act}"><span class="ph-t"><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span><span class="ph-arrow">${phSvg("go")}</span></button>`;
  return `<div class="ph-who"><span class="acct-av ph-av">${esc(tmInitials(me.name||tmMe()))}</span><div><b>${esc(me.name||tmMe()||"You")}</b><small>${esc(who)}</small></div></div>
  <div class="ph-card">
    ${x?row(inn?"out":"in",inn?"Check out":"I'm in today",inn?"You're checked in at the office":"Tell the team you're at the office"):""}
    ${acct?row("acct","Account and centers",tmMe()):""}
    ${views.length>1?`<div class="ph-view">${viewSelect("light")}</div>`:""}
    ${row("theme",dark?"Light look":"Dark look","")}
  </div>
  <div class="ph-card">
    ${row("tour","Take the tutorial","A guided tour, about three minutes")}
    ${row("guide","How to use LEAD","The written guide")}
    ${row("feedback","Give feedback","Two minutes")}
    ${row("contacts","LEAD contacts and links","Phones, the team and LEAD's pages")}
  </div>
  ${out?`<div class="ph-card">${row("signout","Sign out","")}</div>`:""}
  ${st&&st.textContent?`<p class="ph-note">${esc(st.textContent)}</p>`:""}`;
}

/* ---------- the panel: a full screen on a phone, a drawer on a wide screen ---------- */
function phOpen(kind){
  const p=document.getElementById("phPanel");if(!p)return;
  PH.panel=kind;const title=kind==="me"?"Me":"Apps";
  p.innerHTML=`<div class="ph-panel-in" role="dialog" aria-modal="true" aria-label="${title}"><div class="ph-panel-h"><h2>${title}</h2><button type="button" class="ph-x" data-ph="close" aria-label="Close">${phSvg("x")}</button></div><div class="ph-panel-b">${kind==="me"?phMeHtml():phAppsHtml()}</div></div>`;
  p.dataset.kind=kind;p.hidden=false;document.documentElement.classList.add("ph-open");
  phSync();
  const body=p.querySelector(".ph-panel-b"),cur=p.querySelector(".ph-card.cur");
  if(body&&cur)body.scrollTop=Math.max(0,cur.offsetTop-body.offsetTop-12);
  const f=p.querySelector(".ph-x");if(f&&!phOn())f.focus();
}
function phClose(){
  if(!PH.panel)return;
  PH.panel="";const p=document.getElementById("phPanel");if(p){p.hidden=true;p.innerHTML="";}
  document.documentElement.classList.remove("ph-open");phSync();
}
function phSync(){
  const cur=PH.panel==="me"?"me":PH.panel==="apps"?"apps":S.tab==="home"?"home":"apps";
  document.querySelectorAll("#phBar [data-phb]").forEach(b=>b.setAttribute("aria-current",b.dataset.phb===cur?"page":"false"));
  const m=document.getElementById("phMenuBtn");if(m)m.setAttribute("aria-expanded",String(PH.panel==="apps"&&!phOn()));
}
function phFind(){
  phClose();closeOverlay();
  if(S.tab!=="home")go("home");
  const i=document.getElementById("hq");if(i){i.focus();try{i.select();}catch(e){}}
}
function phAct(a,el){
  if(a==="close"){phClose();return;}
  if(a==="home"){phClose();go("home");return;}
  if(a==="go"){phClose();go(el.dataset.id);return;}
  if(a==="in"||a==="out"){phClose();tmCheckIn(a==="in");return;}
  if(a==="acct"){phClose();const b=document.querySelector(".acct-btn");if(b)setTimeout(()=>b.click(),0);return;}
  if(a==="theme"){setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");phOpen("me");return;}
  if(a==="tour"){phClose();if(S.tab!=="home")go("home");ttStart(0);return;}
  if(a==="guide"){phClose();go("guide");return;}
  if(a==="feedback"){phClose();tmFeedback();return;}
  if(a==="contacts"){phClose();openSheet("LEAD contacts and links",`<div class="ph-contacts">${tmFoot()}</div>`);return;}
  if(a==="signout"){const b=document.querySelector("[data-acct-out]");phClose();if(b)b.click();return;}
}

/* ---------- Home on a phone: today, your apps, this week ---------- */
function phHomeApps(){
  const L=phApps().filter(g=>g.id!=="campaign"),out=phOutside();     // Today opens from the Today card above
  return `<section class="sec ph-home" aria-label="Your apps"><div class="h"><h2>Your apps</h2></div>
    <div class="ph-grid">${L.map(g=>`<button type="button" class="ph-tile" data-go2="${esc(g.pages[0].id)}" style="--tc:var(--t-${g.tc})"><span class="ph-ic">${tileFace(g.pages[0])}</span><b>${esc(g.name)}</b><small>${g.stat||esc(g.note)}</small></button>`).join("")}${out.map(x=>`<a class="ph-tile" href="${esc(x.href)}"><span class="ph-ic ph-ic-${x.k}">${phSvg(x.k)}</span><b>${esc(x.n)}</b><small>${esc(x.d)}</small></a>`).join("")}</div>
  </section>`;
}
{const phCampaign0=tmCampaign;tmCampaign=function(){return phOn()?`${tmTodayPanel()}${phHomeApps()}${tmWeek()}`:phCampaign0();};}

/* ---------- inside an app, on a phone: that app's own pages along the top ---------- */
function phTabs(){
  const v=document.getElementById("view");if(!v)return;
  v.querySelectorAll(":scope>.ph-tabs").forEach(n=>n.remove());
  if(!phOn()||S.tab==="home")return;
  const g=phAppOf(S.tab);if(!g||g.pages.length<2)return;
  const n=document.createElement("nav");n.className="ph-tabs";n.setAttribute("aria-label",g.name+": pages");
  n.innerHTML=g.pages.map(p=>`<button type="button" data-ph-tab="${esc(p.id)}"${p.id===S.tab?' aria-current="page"':""}>${esc(appName(p))}${phCount(p.id)}</button>`).join("");
  v.insertBefore(n,v.firstChild);
  const cur=n.querySelector("[aria-current]");if(cur)n.scrollLeft=Math.max(0,cur.offsetLeft-(n.clientWidth-cur.offsetWidth)/2);
}

/* ---------- putting it on the page ---------- */
(function phMount(){
  const root=document.documentElement;
  const apply=()=>root.classList.toggle("ph",phOn());
  apply();
  if(!document.getElementById("phBar")){
    const bar=document.createElement("nav");bar.id="phBar";bar.className="ph-bar";bar.setAttribute("aria-label","Main");
    bar.innerHTML=[["home","Home"],["apps","Apps"],["find","Find"],["me","Me"]].map(([k,l])=>`<button type="button" data-phb="${k}">${phSvg(k)}<span>${l}</span></button>`).join("");
    const panel=document.createElement("div");panel.id="phPanel";panel.className="ph-panel";panel.hidden=true;
    document.body.append(panel,bar);
    bar.addEventListener("click",e=>{const b=e.target.closest("[data-phb]");if(!b)return;const k=b.dataset.phb;
      if(typeof TT!=="undefined"&&TT.on)ttEnd(true);
      if(k==="home"){phClose();closeOverlay();go("home");}
      else if(k==="find")phFind();
      else if(PH.panel===k)phClose();
      else{closeOverlay();phOpen(k);}});
    panel.addEventListener("click",e=>{
      if(e.target===panel){phClose();return;}
      if(e.target.closest("a.ph-out")){phClose();return;}
      const el=e.target.closest("[data-ph]");if(el)phAct(el.dataset.ph,el);});
    panel.addEventListener("change",e=>{if(e.target.closest("[data-viewsel]"))setTimeout(phClose,0);});
  }
  const top=document.querySelector(".topbar");
  if(top&&!document.getElementById("phMenuBtn")){
    const b=document.createElement("button");b.type="button";b.id="phMenuBtn";b.className="ph-menu-btn";b.title="Apps: every app and page";
    b.setAttribute("aria-label","Apps");b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-expanded","false");b.innerHTML=phSvg("menu");
    top.insertBefore(b,top.firstChild);
    b.addEventListener("click",()=>{if(PH.panel==="apps")phClose();else phOpen("apps");});
  }
  /* On a phone the LEAD name at the top of Home opens the Apps list. On a wide screen it goes Home, as before. */
  const brand=document.getElementById("brandBtn");
  if(brand)brand.addEventListener("click",e=>{if(!phOn())return;e.stopImmediatePropagation();e.preventDefault();if(PH.panel==="apps")phClose();else phOpen("apps");},true);
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-ph-tab]");if(b&&b.dataset.phTab!==S.tab)go(b.dataset.phTab);});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&PH.panel&&!$("#overlay").innerHTML.trim()){e.preventDefault();e.stopImmediatePropagation();phClose();const m=document.getElementById("phMenuBtn");if(m&&!phOn())m.focus();}},true);
  PH_MQ.addEventListener("change",()=>{apply();phClose();render();});
})();
{const phGo0=go;go=function(tab,keep){phClose();return phGo0(tab,keep);};}
{const phChrome0=shellChrome;shellChrome=function(){phChrome0();phTabs();phSync();};}
/* On a phone the tutorial is under Me, so the hub's own reminders say so. */
{const phToast0=toast;toast=function(m){return phToast0(phOn()&&typeof m==="string"?m.replace("Tutorial at the top","Me at the bottom"):m);};}

/* The guided tour, on a phone: its "getting around" steps point at the bottom buttons and the Apps list. */
if(typeof ttSteps==="function"){const phSteps0=ttSteps;ttSteps=function(){
  const L=phSteps0();if(!phOn())return L;
  L.forEach(s=>{if(typeof s.text==="string")s.text=s.text.replace("<b>Tutorial</b> at the top","<b>Me</b> at the bottom");});
  const mine=[
    {ch:"Getting around",target:"#phBar",home:"campaign",title:"Four buttons at the bottom",
      text:"<b>Home</b> brings you back here. <b>Apps</b> lists every app and its pages. <b>Find</b> searches people, events, tasks and pages. <b>Me</b> has check-in, the dark look, this tutorial and feedback."},
    {ch:"Getting around",target:".ph-home",home:"campaign",title:"Your apps",
      text:"Each part of LEAD is its own app: Events, Programming, Meetings, Canvassing, Bill Watch. Tap one to open it. Inside an app, its pages run along the top."}];
  const i=L.findIndex(s=>s.title==="Home is one tap away");
  if(i>=0)L.splice(i,1,...mine);else L.splice(Math.min(1,L.length),0,...mine);
  return L;};}

/* A link that ends in #bills, #team, #events and so on opens the hub straight into that app. The short
   addresses (bills.html, canvass.html ...) and the Apps list on the gala game and the owner page use it. */
const PH_START=typeof window.__LEAD_START==="string"?window.__LEAD_START:(location.hash||"").slice(1);   // js/gate.js notes it before sign-in
(function phDeepLink(){
  if(!/^[a-z]+$/.test(PH_START)||PH_START==="home")return;
  const t0=Date.now(),iv=setInterval(()=>{
    if(Date.now()-t0>60000){clearInterval(iv);return;}
    const g=document.getElementById("gate");if(g&&!g.hidden)return;
    clearInterval(iv);
    const a=appById(PH_START);if(a&&appOK(a)&&!a.ext&&S.tab==="home")go(a.id);
  },250);
})();
