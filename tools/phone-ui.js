/* LEAD — each function as its own app, on a phone and on a laptop.

   Each function of the hub is one app: Today, Events, Programming, Meetings, Canvassing, Bill Watch,
   My role, and Tools & resources. An app is a group of the hub's pages (the same groups Home has always
   had), so nothing about the data changes: every app reads and saves to the one team database.

   What this adds, on top of the hub and the team code:
     The start screen. After sign-in, "Where to?" shows one big button per app this person can open,
     plus the LEAD hub and the apps on their own pages (Work the Room, the Owner page). The same screen
     opens from the Apps button, to swap apps.
     Inside an app. Only that app shows: its name and color, and its own pages as the buttons. On a
     phone the pages are the buttons along the bottom; on a laptop they are a row under the top bar.
     The LEAD hub (Home). Still the place with quick links to everything. On a phone it is shorter:
     today's numbers, each app with its pages, this week.
     A phone top bar with only what a phone needs. The tutorial, feedback, dark look, check-in, the
     account menu and sign-out are under Me.

   How it tells a phone from a laptop: the width of the screen, nothing else (PH_MQ below). It checks
   again whenever the width changes, such as when a phone is turned sideways.

   Nothing here reads or writes the team database. tools/fold_phone.py puts this file and
   tools/phone.css into the built hub. js/switch.js is the same Apps list for the pages outside the hub. */
const PH_MQ=matchMedia("(max-width:700px)");
const PH={panel:"",start:false,afterTour:false};
const PH_NOTE={campaign:"The numbers across your centers",role:"Your hours and your notes",tools:"Training, who's who, links and settings",runs:"How the center runs"};
const PH_HOME={ready:"events"};          // Event readiness sits with the Events app
const PH_SHORT={approved:"Approved",board:"Board",people:"People",programs:"Programs",letters:"Letters",resources:"Resources",guide:"Guide",sig:"Signature",playbook:"Training",org:"Who's who",ready:"Readiness",hours:"Hours",team:"Canvass",center:"Calendar",cultures:"Cultures",settings:"Settings",proposals:"Proposals",meetings:"Meetings",events:"Events",tasks:"Tasks",bills:"Bill Watch",today:"Today",map:"Map",log:"Notes"};
const PH_DEST="lead_dest";               // this browser tab has already picked where to go
const PH_IC={
  home:'<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/>',
  apps:'<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  find:'<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
  me:'<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1-3.5 4-5 7-5s6 1.5 7 5"/>',
  menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',
  more:'<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>',
  hub:'<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 10h16M9 10v9"/>',
  gala:'<path d="M8 4.5h8v4a4 4 0 0 1-8 0z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3M16 6h2.5a2.5 2.5 0 0 1-2.6 3"/><path d="M12 12.5v4M8.5 19.5h7M10 16.5h4"/>',
  owner:'<path d="M12 4l7 2.5v5c0 4.2-2.9 7.2-7 8.5-4.1-1.3-7-4.3-7-8.5v-5z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
  go:'<path d="M9 6l6 6-6 6"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>'
};
const phSvg=k=>`<svg class="ph-i" viewBox="0 0 24 24" aria-hidden="true">${PH_IC[k]}</svg>`;
const phOn=()=>PH_MQ.matches;
const phShort=p=>PH_SHORT[p.id]||appName(p);
function phPicked(){try{sessionStorage.setItem(PH_DEST,"hub");}catch(e){}}
function phHasPicked(){try{return sessionStorage.getItem(PH_DEST)==="hub";}catch(e){return true;}}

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
  if(gala)L.push({k:"gala",n:"Work the Room",d:gala.dataset.note||"The game for learning the gala guest list",href:gala.getAttribute("href")});
  if(own)L.push({k:"owner",n:"Owner page",d:"Let people in",href:own.getAttribute("href")});
  return L;
}

/* ---------- what the panel shows ---------- */
/* "Where to?": one big button per app. The start screen, and the way to swap apps. */
function phLauncherHtml(){
  const here=S.tab==="home"?null:phAppOf(S.tab),hub=S.tab==="home"&&!PH.start,mark=cur=>cur?`<span class="ph-here">You are here</span>`:"";
  const tile=g=>{const cur=!!(here&&here.id===g.id);
    return `<button type="button" class="ph-tile${cur?" cur":""}" data-ph="go" data-id="${esc(g.pages[0].id)}" style="--tc:var(--t-${g.tc})"><span class="ph-ic">${tileFace(g.pages[0])}</span><b>${esc(g.name)}</b><small>${g.stat||esc(g.note)}</small>${mark(cur)}</button>`;};
  return `<div class="ph-grid ph-launch">
    <button type="button" class="ph-tile ph-tile-hub${hub?" cur":""}" data-ph="home"><span class="ph-ic ph-ic-hub">${phSvg("hub")}</span><b>LEAD hub</b><small>Today's numbers and quick links to everything</small>${mark(hub)}</button>
    ${phApps().map(tile).join("")}
    ${phOutside().map(x=>`<a class="ph-tile ph-out" href="${esc(x.href)}"><span class="ph-ic ph-ic-${x.k}">${phSvg(x.k)}</span><b>${esc(x.n)}</b><small>${esc(x.d)}</small></a>`).join("")}
  </div>`;
}
/* The rest of this app's pages, when there are more than fit along the bottom of a phone. */
function phMoreHtml(){
  const g=phAppOf(S.tab);if(!g)return "";
  return `<div class="ph-card" style="--tc:var(--t-${g.tc})">${g.pages.map(p=>`<button type="button" class="ph-go" data-ph="go" data-id="${esc(p.id)}"${S.tab===p.id?' aria-current="page"':""}><span class="ph-ic">${tileFace(p)}</span><span class="ph-t"><b>${esc(appName(p))}</b><small>${esc(p.desc||"")}</small></span>${phCount(p.id)}</button>`).join("")}</div>`;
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
    ${row("find","Find","People, events, tasks and pages")}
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

/* ---------- the panel ---------- */
function phOpen(kind,start){
  const p=document.getElementById("phPanel");if(!p)return;
  PH.panel=kind;PH.start=!!start;
  const g=kind==="more"?phAppOf(S.tab):null,first=ME().first;
  const title=kind==="me"?"Me":kind==="more"?(g?g.name:"More"):start?"Where to?":"Apps";
  const sub=kind==="apps"?(start?`${first?esc(first)+", pick":"Pick"} where you want to start. You can swap any time with Apps.`:"Pick an app to swap to."):"";
  p.innerHTML=`<div class="ph-panel-in" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ph-panel-h"><div><h2>${esc(title)}</h2>${sub?`<p>${sub}</p>`:""}</div><button type="button" class="ph-x" data-ph="close" aria-label="Close">${phSvg("x")}</button></div><div class="ph-panel-b">${kind==="me"?phMeHtml():kind==="more"?phMoreHtml():phLauncherHtml()}</div></div>`;
  p.dataset.kind=kind;p.hidden=false;document.documentElement.classList.add("ph-open");
  phSync();
  const f=p.querySelector(".ph-x");if(f&&!phOn())f.focus();
}
function phClose(){
  if(!PH.panel)return;
  if(PH.start)phPicked();
  PH.panel="";PH.start=false;const p=document.getElementById("phPanel");if(p){p.hidden=true;p.innerHTML="";}
  document.documentElement.classList.remove("ph-open");phSync();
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
  if(a==="find"){phFind();return;}
  if(a==="in"||a==="out"){phClose();tmCheckIn(a==="in");return;}
  if(a==="acct"){phClose();const b=document.querySelector(".acct-btn");if(b)setTimeout(()=>b.click(),0);return;}
  if(a==="theme"){setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");phOpen("me");return;}
  if(a==="tour"){phClose();if(S.tab!=="home")go("home");ttStart(0);return;}
  if(a==="guide"){phClose();go("guide");return;}
  if(a==="feedback"){phClose();tmFeedback();return;}
  if(a==="contacts"){phClose();openSheet("LEAD contacts and links",`<div class="ph-contacts">${tmFoot()}</div>`);return;}
  if(a==="signout"){const b=document.querySelector("[data-acct-out]");phClose();if(b)b.click();return;}
}

/* ---------- the buttons along the bottom of a phone ---------- */
/* Apps is always first and Me is always last. In between: Home and Find in the hub, or the app's own pages inside an app. */
function phBarHtml(){
  const btn=(k,face,label,cur,extra)=>`<button type="button" data-phb="${k}"${extra||""} aria-current="${cur?"page":"false"}">${face}<span>${label}</span></button>`;
  const g=S.tab==="home"?null:phAppOf(S.tab),open=PH.panel;
  if(!g)return btn("apps",phSvg("apps"),"Apps",open==="apps")+btn("home",phSvg("home"),"Home",!open&&S.tab==="home")+btn("find",phSvg("find"),"Find",false)+btn("me",phSvg("me"),"Me",open==="me");
  const P=g.pages,shown=P.length<=3?P:P.slice(0,2);
  return btn("apps",phSvg("apps"),"Apps",open==="apps")
    +shown.map(p=>btn("page",`<span class="ph-bi">${tileFace(p)}</span>`,esc(phShort(p)),!open&&S.tab===p.id,` data-id="${esc(p.id)}"`)).join("")
    +(P.length>3?btn("more",phSvg("more"),"More",open==="more"||(!open&&!shown.some(p=>p.id===S.tab))):"")
    +btn("me",phSvg("me"),"Me",open==="me");
}
/* Keeps the page in step with where the person is: the bottom buttons, the app's color, and (on a
   wide screen) the row under the top bar with the app's name and its pages. */
function phSync(){
  const root=document.documentElement,g=S.tab==="home"?null:phAppOf(S.tab);
  root.dataset.app=g?g.id:"";
  if(g)root.style.setProperty("--appc",`var(--t-${g.tc})`);else root.style.removeProperty("--appc");
  const bar=document.getElementById("phBar");if(bar)bar.innerHTML=phBarHtml();
  const m=document.getElementById("phMenuBtn");if(m)m.setAttribute("aria-expanded",String(PH.panel==="apps"));
  const n=document.getElementById("phAppBar");
  if(n){n.setAttribute("aria-label",g?g.name+": pages":"Pages");
    n.innerHTML=!g?"":`<span class="ph-appname"><span class="ph-ic">${tileFace(g.pages[0])}</span>${esc(g.name)}</span>`
      +(g.pages.length>1?g.pages.map(p=>`<button type="button" data-ph-tab="${esc(p.id)}"${p.id===S.tab?' aria-current="page"':""}>${esc(appName(p))}${phCount(p.id)}</button>`).join(""):"")
      +`<span class="sp"></span><button type="button" class="ph-swap" data-ph-open="apps">${phSvg("apps")}Swap app</button>`;}
  const ctx=document.getElementById("pageContext");if(ctx&&g&&phOn()){const t=document.getElementById("pageTitle");ctx.textContent=t&&t.textContent.trim()!==g.name?g.name:"";}   // on a phone: which app this page belongs to
}

/* ---------- the LEAD hub on a phone: today, quick links to every app and page, this week ---------- */
function phHomeLinks(){
  const card=g=>`<div class="ph-card" style="--tc:var(--t-${g.tc})"><button type="button" class="ph-go" data-go2="${esc(g.pages[0].id)}"><span class="ph-ic">${tileFace(g.pages[0])}</span><span class="ph-t"><b>${esc(g.name)}</b><small>${g.stat||esc(g.note)}</small></span><span class="ph-arrow">${phSvg("go")}</span></button>${g.pages.length>1?`<div class="ph-chips">${g.pages.map(p=>`<button type="button" class="ph-chip" data-go2="${esc(p.id)}">${esc(appName(p))}${phCount(p.id)}</button>`).join("")}</div>`:""}</div>`;
  return `<section class="ph-home" aria-label="Quick links"><div class="ph-home-h"><h2>Quick links</h2></div>
    ${phApps().map(card).join("")}
    ${phOutside().map(x=>`<div class="ph-card"><a class="ph-go ph-out" href="${esc(x.href)}"><span class="ph-ic ph-ic-${x.k}">${phSvg(x.k)}</span><span class="ph-t"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></span><span class="ph-arrow">${phSvg("go")}</span></a></div>`).join("")}
  </section>`;
}
{const phCampaign0=tmCampaign;tmCampaign=function(){return phOn()?`${tmTodayPanel()}${phHomeLinks()}${tmWeek()}`:phCampaign0();};}

/* ---------- putting it on the page ---------- */
(function phMount(){
  const root=document.documentElement;
  const apply=()=>root.classList.toggle("ph",phOn());
  apply();
  if(!document.getElementById("phBar")){
    const bar=document.createElement("nav");bar.id="phBar";bar.className="ph-bar";bar.setAttribute("aria-label","Main");
    const panel=document.createElement("div");panel.id="phPanel";panel.className="ph-panel";panel.hidden=true;
    document.body.append(panel,bar);
    const head=document.getElementById("shellTop");
    if(head){const row=document.createElement("nav");row.id="phAppBar";row.className="ph-tabs";head.appendChild(row);}
    bar.addEventListener("click",e=>{const b=e.target.closest("[data-phb]");if(!b)return;const k=b.dataset.phb;
      if(typeof TT!=="undefined"&&TT.on){PH.afterTour=false;phPicked();ttEnd(true);}
      if(k==="home"){phClose();closeOverlay();go("home");}
      else if(k==="page"){closeOverlay();if(PH.panel)phClose();if(b.dataset.id!==S.tab)go(b.dataset.id);else window.scrollTo({top:0});}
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
    const b=document.createElement("button");b.type="button";b.id="phMenuBtn";b.className="ph-menu-btn";b.title="Apps: pick or swap an app";
    b.setAttribute("aria-haspopup","dialog");b.setAttribute("aria-expanded","false");b.innerHTML=phSvg("menu")+"<span>Apps</span>";
    top.insertBefore(b,top.firstChild);
    b.addEventListener("click",()=>{if(PH.panel==="apps")phClose();else phOpen("apps");});
  }
  /* On a phone the LEAD name at the top of the hub opens "Where to?". On a wide screen it goes Home, as before. */
  const brand=document.getElementById("brandBtn");
  if(brand)brand.addEventListener("click",e=>{if(!phOn())return;e.stopImmediatePropagation();e.preventDefault();if(PH.panel==="apps")phClose();else phOpen("apps");},true);
  document.addEventListener("click",e=>{if(!e.target.closest)return;
    const o=e.target.closest("[data-ph-open]");if(o){phOpen(o.dataset.phOpen);return;}
    const b=e.target.closest("[data-ph-tab]");if(b&&b.dataset.phTab!==S.tab)go(b.dataset.phTab);});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&PH.panel&&!$("#overlay").innerHTML.trim()){e.preventDefault();e.stopImmediatePropagation();phClose();const m=document.getElementById("phMenuBtn");if(m&&!phOn())m.focus();}},true);
  PH_MQ.addEventListener("change",()=>{apply();phClose();render();});
})();
{const phGo0=go;go=function(tab,keep){phClose();return phGo0(tab,keep);};}
{const phChrome0=shellChrome;shellChrome=function(){phChrome0();phSync();};}
/* On a phone the tutorial is under Me, so the hub's own reminders say so. */
{const phToast0=toast;toast=function(m){return phToast0(phOn()&&typeof m==="string"?m.replace("Tutorial at the top","Me at the bottom"):m);};}

/* The guided tour starts from the hub, never on top of "Where to?". A first visit gets the tour
   first and "Where to?" right after it. The "getting around" steps point at the Apps button on a wide
   screen, and at the bottom buttons and the quick links on a phone. */
if(typeof ttStart==="function"){const phTour0=ttStart;ttStart=function(at){if(PH.panel)phClose();return phTour0(at);};}
if(typeof ttEnd==="function"){const phTourEnd0=ttEnd;ttEnd=function(f){const was=typeof TT!=="undefined"&&TT.on,r=phTourEnd0(f);
  if(was&&PH.afterTour){PH.afterTour=false;if(!phHasPicked()&&S.tab==="home")phOpen("apps",true);}return r;};}
if(typeof ttSteps==="function"){const phSteps0=ttSteps;ttSteps=function(){
  const L=phSteps0(),i=L.findIndex(s=>s.title==="Home is one tap away");
  if(!phOn()){
    const mine={ch:"Getting around",target:"#phMenuBtn",home:"campaign",title:"Apps: pick or swap",
      text:"Each part of LEAD is its own app: Events, Programming, Meetings, Canvassing, Bill Watch. <b>Apps</b> opens “Where to?”, with a button for each one. Inside an app, its pages sit in a row under the top bar."};
    L.splice(i>=0?i+1:Math.min(1,L.length),0,mine);return L;}
  L.forEach(s=>{if(typeof s.text==="string")s.text=s.text.replace("<b>Tutorial</b> at the top","<b>Me</b> at the bottom");});
  const mine=[
    {ch:"Getting around",target:"#phBar",home:"campaign",title:"The buttons at the bottom",
      text:"<b>Apps</b> opens “Where to?”, with a button for every app. <b>Home</b> is the LEAD hub. <b>Find</b> searches people, events, tasks and pages. <b>Me</b> has check-in, the dark look, this tutorial and feedback. Inside an app, the middle buttons become that app's own pages."},
    {ch:"Getting around",target:".ph-home",home:"campaign",title:"Quick links",
      text:"Each part of LEAD is its own app: Events, Programming, Meetings, Canvassing, Bill Watch. Tap one to open it, or tap one of its pages to go straight there."}];
  if(i>=0)L.splice(i,1,...mine);else L.splice(Math.min(1,L.length),0,...mine);
  return L;};}

/* Where to start. A link that ends in #bills, #team, #events and so on opens the hub straight into
   that app: the short addresses (bills.html, canvass.html ...) and the Apps list on the gala game and
   the owner page use it. Otherwise the first thing after sign-in is "Where to?", once per browser tab. */
const PH_START=typeof window.__LEAD_START==="string"?window.__LEAD_START:(location.hash||"").slice(1);   // js/gate.js notes it before sign-in
(function phStartUp(){
  const t0=Date.now(),iv=setInterval(()=>{
    if(Date.now()-t0>60000){clearInterval(iv);return;}
    const g=document.getElementById("gate");if(g&&!g.hidden)return;
    clearInterval(iv);
    const a=/^[a-z]+$/.test(PH_START)&&PH_START!=="home"?appById(PH_START):null;
    if(a&&appOK(a)&&!a.ext){phPicked();if(S.tab==="home")go(a.id);return;}
    if(new URLSearchParams(location.search).has("hub"))phPicked();
    if(phHasPicked()||S.tab!=="home")return;
    if((typeof TT!=="undefined"&&TT.on)||(typeof ttSeen==="function"&&!ttSeen())){PH.afterTour=true;return;}   // the tour goes first
    phOpen("apps",true);
  },250);
})();
