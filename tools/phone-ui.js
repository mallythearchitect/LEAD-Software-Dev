/* LEAD — each function as its own app, on a phone and on a laptop.

   Each function of the hub is one app: Events, Meetings & programs, Canvassing, Bill Watch, and
   Tools & resources. An app is a group of the hub's pages (the same groups Home has), so nothing about
   the data changes: every app reads and saves to the one team database.

   What this adds, on top of the hub and the team code:
     "Where to?". After sign-in, the same card as the sign-in screen (LEAD's logo, the person's name,
     a short list of big rows with a picture each) lists LEAD (the hub), one row per app this person
     can open, and the apps on their own pages (Work the Room, the Owner page). The hub's own row is
     called "Central hub". The same card opens
     from the Apps button, to swap apps.
     Meetings and Programming are one app, on Home and everywhere else.
     My profile. The person's own pages (hours, notes) are not an app: they open from the person's
     name on "Where to?", and from Me on a phone.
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
const PH_SIDE={campaign:"hub",role:"me"}; // not rows on "Where to?": Today is part of LEAD, and My role is the person's profile
const PH_SHORT={approved:"Approved",board:"Board",people:"People",programs:"Programs",letters:"Letters",resources:"Resources",guide:"Guide",sig:"Signature",playbook:"Training",org:"Who's who",ready:"Readiness",hours:"Hours",team:"Canvass",center:"Calendar",cultures:"Cultures",settings:"Settings",proposals:"Score",meetings:"Meetings",events:"Find events",tasks:"Tasks",bills:"Bill Watch",today:"Today",map:"Map",log:"Notes"};
const PH_HIDE={ready:"approved",programs:"center"};   // not pages of their own any more: readiness opens from an approved event, programs live on the calendar
const phTab=()=>PH_HIDE[S.tab]||S.tab;                 // the page to light up for where the person is
const PH_DEST="lead_dest";               // this browser tab has already picked where to go
/* For now only the owner, executives and coordinators can open the apps. Everyone else always lands on
   "Where to?" with every row except Work the Room behind a "Not available" banner, and no way past it
   (no close, no Escape, no bottom buttons, no tour, direct addresses go to the card too). To open the apps
   to another level, add it here ("asst", "special", "canv", "trial"); to open them to one person, add their
   email to PH_OPEN_PEOPLE. This locks the screens only: what
   each level may read is still set by the database rules. */
const PH_OPEN=["exec","coord"];
const PH_OPEN_PEOPLE=["staylor@ctlead.org","mcedillo@ctlead.org"];   // Saquan and Marcela: open to everything, whatever their level
const phLocked=()=>!!FB&&!FB.owner&&!PH_OPEN.includes(FB.role)&&!PH_OPEN_PEOPLE.includes(String(tmMe()||"").trim().toLowerCase());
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

/* The pictures on "Where to?": a navy square with LEAD's four colors, the same family as the two the
   sign-in card had (the stacked bars for LEAD, the ring of seats for Work the Room). */
const PH_ART={
  checkin:'<rect x="13" y="9" width="38" height="46" rx="8" fill="#f3e8d2"/><rect x="24" y="5" width="16" height="9" rx="4.5" fill="#FAAB0B"/><circle cx="32" cy="34" r="13" fill="#35AD2F"/><path d="M26 34.5l4.2 4.2 8-8.4" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>',
  hub:'<rect x="9" y="11" width="32" height="9" rx="4.5" fill="#FAAB0B"/><rect x="9" y="22.5" width="37" height="9" rx="4.5" fill="#35AD2F"/><rect x="9" y="34" width="42" height="9" rx="4.5" fill="#F65F0B"/><rect x="9" y="45.5" width="46" height="9" rx="4.5" fill="#2F60DB"/>',
  gala:["#FAAB0B","#35AD2F","#F65F0B","#2F60DB","#FAAB0B","#35AD2F","#F65F0B","#2F60DB"].map((c,i)=>`<circle cx="${(32+22*Math.cos(i*Math.PI/4)).toFixed(1)}" cy="${(32+22*Math.sin(i*Math.PI/4)).toFixed(1)}" r="4.2" fill="${c}"/>`).join("")+'<circle cx="32" cy="32" r="13.5" fill="#f3e8d2"/>',
  events:'<rect x="20" y="9" width="5" height="11" rx="2.5" fill="#FAAB0B"/><rect x="39" y="9" width="5" height="11" rx="2.5" fill="#FAAB0B"/><rect x="11" y="14" width="42" height="40" rx="8" fill="#f3e8d2"/><path d="M11 22a8 8 0 0 1 8-8h26a8 8 0 0 1 8 8v5H11z" fill="#F65F0B"/><circle cx="22" cy="36" r="3.6" fill="#2F60DB"/><circle cx="32" cy="36" r="3.6" fill="#35AD2F"/><circle cx="42" cy="36" r="3.6" fill="#FAAB0B"/><circle cx="22" cy="46" r="3.6" fill="#35AD2F"/><circle cx="32" cy="46" r="3.6" fill="#F65F0B"/>',
  meetings:'<rect x="9" y="10" width="33" height="21" rx="8" fill="#FAAB0B"/><path d="M15 28v9l9-9z" fill="#FAAB0B"/><rect x="15" y="16" width="21" height="3.6" rx="1.8" fill="#193069" opacity=".55"/><rect x="15" y="22.5" width="13" height="3.6" rx="1.8" fill="#193069" opacity=".55"/><rect x="23" y="33" width="32" height="20" rx="8" fill="#35AD2F"/><path d="M49 51v7l-9-7z" fill="#35AD2F"/><circle cx="32" cy="43" r="2.7" fill="#f3e8d2"/><circle cx="39" cy="43" r="2.7" fill="#f3e8d2"/><circle cx="46" cy="43" r="2.7" fill="#f3e8d2"/>',
  canvassing:'<rect x="15" y="13" width="34" height="42" rx="7" fill="#f3e8d2"/><rect x="24" y="8" width="16" height="10" rx="4.5" fill="#F65F0B"/><rect x="21" y="25" width="22" height="4.6" rx="2.3" fill="#2F60DB"/><rect x="21" y="34" width="22" height="4.6" rx="2.3" fill="#35AD2F"/><rect x="21" y="43" width="14" height="4.6" rx="2.3" fill="#FAAB0B"/>',
  advocacy:'<path d="M32 9 55 24H9z" fill="#FAAB0B"/><rect x="13" y="27" width="6.5" height="19" rx="2.5" fill="#f3e8d2"/><rect x="23.5" y="27" width="6.5" height="19" rx="2.5" fill="#f3e8d2"/><rect x="34" y="27" width="6.5" height="19" rx="2.5" fill="#f3e8d2"/><rect x="44.5" y="27" width="6.5" height="19" rx="2.5" fill="#f3e8d2"/><rect x="9" y="48.5" width="46" height="6.5" rx="3.2" fill="#F65F0B"/>',
  tools:'<rect x="10" y="10" width="20" height="20" rx="6" fill="#FAAB0B"/><rect x="34" y="10" width="20" height="20" rx="6" fill="#35AD2F"/><rect x="10" y="34" width="20" height="20" rx="6" fill="#F65F0B"/><rect x="34" y="34" width="20" height="20" rx="6" fill="#2F60DB"/>',
  owner:'<path d="M32 9l18 6.5V30c0 12-7.5 20-18 25-10.5-5-18-13-18-25V15.5z" fill="#f3e8d2"/><path d="M23.5 31.5l6.5 6.5L41.5 25" fill="none" stroke="#35AD2F" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>'
};
/* The apps a locked level can still open: the gala's two. */
const PH_OUT_OPEN=["gala","checkin"];
const phArt=(k,g)=>PH_ART[k]?`<svg class="ph-art" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#193069"/>${PH_ART[k]}</svg>`:`<span class="ph-art ph-art-any">${g?tileFace(g.pages[0]):""}</span>`;

/* ---------- Meetings and Programming are one app ---------- */
/* One section on Home, one row on "Where to?", one set of pages inside. The pages themselves are
   untouched; only the grouping and the name change. */
(function phFold(){
  const m=TM_SECTIONS.find(s=>s.id==="meetings"),i=TM_SECTIONS.findIndex(s=>s.id==="programming");
  if(!m||i<0)return;
  const both=[...m.apps,...TM_SECTIONS[i].apps].filter(id=>!PH_HIDE[id]),order=["meetings","tasks","center","board"];
  m.apps=[...order.filter(id=>both.includes(id)),...both.filter(id=>!order.includes(id))];
  m.name="Meetings & programs";m.blurb="Meetings, the center calendar and who does what";
  TM_SECTIONS.splice(i,1);
  APPS.forEach(a=>{if(a.row==="programming")a.row="meetings";});
  const r=ROWS.findIndex(x=>x[0]==="programming");if(r>=0)ROWS.splice(r,1);
  const n=ROWS.find(x=>x[0]==="meetings");if(n)n[1]=m.name;
})();
{const phStat0=tmSectionStat;tmSectionStat=function(s){let r=phStat0(s)||"";
  if(s&&s.id==="meetings"){try{const ws=weekStart(),we=addDays(ws,6),c=S.sessions.filter(x=>x.date>=ws&&x.date<=we).length;r+=`${r?" · ":""}${c} class${c===1?"":"es"} this week`;}catch(e){}}
  return r;};}

/* ---------- the apps ---------- */
function phCount(id){const el=document.querySelector(`.appstrip [data-tab="${id}"] .cnt`);return el&&el.textContent?`<small class="ph-cnt">${esc(el.textContent)}</small>`:"";}
/* One app per group of pages this person can open. A group with a single page takes that page's name
   (Bill Watch). The sections come in Home's order, then the rest. "side" marks the two groups that are
   not rows on "Where to?": Today (part of LEAD) and the person's own pages (My profile). */
function phApps(){
  const secs=TM_SECTIONS.map(s=>s.id),names=ROWS.slice();
  APPS.forEach(a=>{if(a.row&&!names.some(r=>r[0]===a.row))names.push([a.row,a.row]);});
  const rank=id=>id==="campaign"?-1:secs.includes(id)?secs.indexOf(id):100+names.findIndex(r=>r[0]===id);
  return names.slice().sort((a,b)=>rank(a[0])-rank(b[0])).map(([id,name])=>{
    const sec=TM_SECTIONS.find(s=>s.id===id),first=sec?sec.apps:id==="role"?TM_ROLE_APPS:id==="tools"?["resources","guide",...TM_TOOL_APPS]:[];
    const all=APPS.filter(a=>(PH_HOME[a.id]||a.row)===id&&appOK(a)&&!a.ext&&!PH_HIDE[a.id]),at=a=>{const i=first.indexOf(a.id);return i<0?first.length:i;};
    const pages=all.slice().sort((x,y)=>at(x)-at(y));if(!pages.length)return null;
    const one=pages.length===1;let stat="";
    if(sec){try{stat=tmSectionStat(sec)||"";}catch(e){}}
    return {id,pages,side:PH_SIDE[id]||"",name:id==="role"?"My profile":one?appName(pages[0]):name,tc:(sec&&sec.tc)||pages[0].tc,note:(sec&&sec.blurb)||PH_NOTE[id]||(one?pages[0].desc:"")||"",stat};
  }).filter(Boolean);
}
const phAppOf=tab=>{const t=PH_HIDE[tab]||tab;return phApps().find(g=>g.pages.some(p=>p.id===t))||null;};
const phProfile=()=>phApps().find(g=>g.side==="me")||null;
/* The apps on their own pages. The account menu already knows who may open each one. */
function phOutside(){
  const gala=document.querySelector('#acctMenu a[href*="gala.html"]'),own=document.querySelector('#acctMenu a[href*="admin.html"]'),L=[];
  if(gala)L.push({k:"gala",n:"Work the Room",d:"The game for learning the gala guest list."+(gala.dataset.note?" "+gala.dataset.note+".":""),href:gala.getAttribute("href")});
  const ci=document.querySelector('#acctMenu a[href*="checkin.html"]');
  if(ci)L.push({k:"checkin",n:"Gala check-in",d:"Find a guest, see their table, check them in. Live on every laptop.",href:ci.getAttribute("href")});
  if(own)L.push({k:"owner",n:"Owner page",d:"Let people in, and set levels and centers.",href:own.getAttribute("href")});
  return L;
}
const phWho=()=>[FB&&FB.owner?"Owner":"",FB?TM_ROLE_LABEL[FB.role]||"":"",FB&&FB.center&&FB.center!=="all"?tmCenterName(FB.center):""].filter(Boolean).join(" · ");

/* ---------- what the panel shows ---------- */
/* "Where to?": the sign-in card's look. LEAD's logo, the person (their name opens My profile), then
   one big row per place to go. It is the start screen, and the way to swap apps. */
function phWhereHtml(){
  const me=ME(),start=PH.start,g0=S.tab==="home"?null:phAppOf(S.tab),here=start?"":!g0||g0.side==="hub"?"hub":g0.id;
  const mark=cur=>cur?`<em class="ph-here">You are here</em>`:"",lock=phLocked();
  const row=(tag,cur,attrs,art,name,desc,shut)=>shut
    ?`<div class="ph-dest ph-shut" aria-disabled="true">${art}<span class="ph-dest-t"><b>${esc(name)}</b><small>${esc(desc)}</small></span><span class="ph-na">Not available</span></div>`
    :`<${tag} class="ph-dest${cur?" cur":""}" ${attrs}>${art}<span class="ph-dest-t"><b>${esc(name)}</b><small>${esc(desc)}</small></span>${mark(cur)}</${tag}>`;
  const outs=phOutside();
  const rows=[row("button",here==="hub",'type="button" data-ph="home"',phArt("hub"),"Central hub","Today, the calendar, and quick links to everything.",lock),
    ...phApps().filter(g=>!g.side).map(g=>row("button",here===g.id,`type="button" data-ph="go" data-id="${esc(g.pages[0].id)}"`,phArt(g.id,g),g.name,g.note,lock)),
    ...outs.map(x=>row("a",false,`href="${esc(x.href)}" data-out="${x.k}"`,phArt(x.k),x.n,x.d,lock&&!PH_OUT_OPEN.includes(x.k)))];
  const prof=lock?null:phProfile(),email=tmMe(),name=me.name||email||"You",out=!!document.querySelector("[data-acct-out]");
  const whoIn=`<span class="acct-av">${esc(tmInitials(name))}</span><span class="ph-who-t"><b>${esc(name)}</b><small>${esc(phWho()||email)}</small></span>`;
  return `<div class="ph-wt${rows.length>5?" ph-wt-2":""}" role="dialog" aria-modal="true" aria-labelledby="phWtTitle" tabindex="-1">
    ${start||lock?"":`<button type="button" class="ph-x ph-wt-x" data-ph="close" aria-label="Close">${phSvg("x")}</button>`}
    <img class="ph-wt-logo" src="img/lead-logo.png" alt="LEAD">
    <h2 id="phWtTitle">Where to?</h2>
    ${lock?`<p class="ph-wt-lock">${outs.some(x=>PH_OUT_OPEN.includes(x.k))?"Right now you can open "+outs.filter(x=>PH_OUT_OPEN.includes(x.k)).map(x=>x.n).join(" and ")+". The rest of LEAD is not open to your level yet.":"Nothing is open to your level yet."}</p>`:""}
    ${prof?`<button type="button" class="ph-wt-who${here==="role"?" cur":""}" data-ph="go" data-id="${esc(prof.pages[0].id)}">${whoIn}<span class="ph-wt-prof">My profile${phSvg("go")}</span></button>`:`<div class="ph-wt-who">${whoIn}</div>`}
    <div class="ph-wt-list ph-launch">${rows.join("")}</div>
    <div class="ph-wt-foot">${email?`<span>Signed in as ${esc(email)}</span>`:""}${out?`<button type="button" data-ph="signout">Sign out</button>`:""}</div>
  </div>`;
}
/* The rest of this app's pages, when there are more than fit along the bottom of a phone. */
function phMoreHtml(){
  const g=phAppOf(S.tab);if(!g)return "";
  return `<div class="ph-card" style="--tc:var(--t-${g.tc})">${g.pages.map(p=>`<button type="button" class="ph-go" data-ph="go" data-id="${esc(p.id)}"${phTab()===p.id?' aria-current="page"':""}><span class="ph-ic">${tileFace(p)}</span><span class="ph-t"><b>${esc(appName(p))}</b><small>${esc(p.desc||"")}</small></span>${phCount(p.id)}</button>`).join("")}</div>`;
}
function phMeHtml(){
  const me=ME(),x=tmX(),inn=!!(x&&tmAmIn()),dark=document.documentElement.dataset.theme==="dark",prof=phProfile();
  const views=FB?FB.views:VIEW_ORDER,acct=!!document.querySelector(".acct-btn"),out=!!document.querySelector("[data-acct-out]");
  const st=document.getElementById("statusText");
  const row=(act,title,sub,id)=>`<button type="button" class="ph-go" data-ph="${act}"${id?` data-id="${esc(id)}"`:""}><span class="ph-t"><b>${esc(title)}</b>${sub?`<small>${esc(sub)}</small>`:""}</span><span class="ph-arrow">${phSvg("go")}</span></button>`;
  return `<div class="ph-who"><span class="acct-av ph-av">${esc(tmInitials(me.name||tmMe()))}</span><div><b>${esc(me.name||tmMe()||"You")}</b><small>${esc(phWho())}</small></div></div>
  ${prof?`<div class="ph-card ph-prof"><p class="ph-card-h">My profile</p>${prof.pages.map(p=>row("go",appName(p),p.desc||"",p.id)).join("")}</div>`:""}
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
    ${row("contacts","LEAD contacts and links","Phones, the team and LEAD's pages")}
  </div>
  ${out?`<div class="ph-card">${row("signout","Sign out","")}</div>`:""}
  ${st&&st.textContent?`<p class="ph-note">${esc(st.textContent)}</p>`:""}`;
}

/* ---------- the panel ---------- */
function phOpen(kind,start){
  const p=document.getElementById("phPanel");if(!p)return;
  PH.panel=kind;PH.start=!!start;
  if(kind==="apps")p.innerHTML=phWhereHtml();
  else{const g=kind==="more"?phAppOf(S.tab):null,title=kind==="me"?"Me":g?g.name:"More";
    p.innerHTML=`<div class="ph-panel-in" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="ph-panel-h"><div><h2>${esc(title)}</h2></div><button type="button" class="ph-x" data-ph="close" aria-label="Close">${phSvg("x")}</button></div><div class="ph-panel-b">${kind==="me"?phMeHtml():phMoreHtml()}</div></div>`;}
  p.dataset.kind=kind;p.dataset.rows=String(phOutside().length);p.hidden=false;p.scrollTop=0;document.documentElement.classList.add("ph-open");
  phSync();
  const f=p.querySelector(kind==="apps"?".ph-wt":".ph-x");if(f&&!phOn()){try{f.focus({preventScroll:true});}catch(e){}}
}
/* The account menu (which says who may open Work the Room and the Owner page) is put on the page a
   moment after the hub starts. If "Where to?" opened first, draw it again once those rows are known. */
function phWhereRefresh(){
  const p=document.getElementById("phPanel");
  if(p&&PH.panel==="apps"&&p.dataset.rows!==String(phOutside().length))phOpen("apps",PH.start);
}
function phClose(force){
  if(!PH.panel)return;
  if(!force&&PH.panel==="apps"&&phLocked())return;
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
  if(a==="contacts"){phClose();openSheet("LEAD contacts and links",`<div class="ph-contacts">${tmFoot()}</div>`);return;}
  if(a==="signout"){const b=document.querySelector("[data-acct-out]");phClose(true);if(b)b.click();return;}
}

/* ---------- the buttons along the bottom of a phone ---------- */
/* Apps is always first and Me is always last. In between: Home and Find in the hub, or the app's own pages inside an app. */
function phBarHtml(){
  const btn=(k,face,label,cur,extra)=>`<button type="button" data-phb="${k}"${extra||""} aria-current="${cur?"page":"false"}">${face}<span>${label}</span></button>`;
  const g=S.tab==="home"?null:phAppOf(S.tab),open=PH.panel;
  if(!g)return btn("apps",phSvg("apps"),"Apps",open==="apps")+btn("home",phSvg("home"),"Home",!open&&S.tab==="home")+btn("find",phSvg("find"),"Find",false)+btn("me",phSvg("me"),"Me",open==="me");
  const P=g.pages,shown=P.length<=3?P:P.slice(0,2);
  return btn("apps",phSvg("apps"),"Apps",open==="apps")
    +shown.map(p=>btn("page",`<span class="ph-bi">${tileFace(p)}</span>`,esc(phShort(p)),!open&&phTab()===p.id,` data-id="${esc(p.id)}"`)).join("")
    +(P.length>3?btn("more",phSvg("more"),"More",open==="more"||(!open&&!shown.some(p=>p.id===phTab()))):"")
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
      +(g.pages.length>1?g.pages.map(p=>`<button type="button" data-ph-tab="${esc(p.id)}"${p.id===phTab()?' aria-current="page"':""}>${esc(appName(p))}${phCount(p.id)}</button>`).join(""):"")
      +`<span class="sp"></span><button type="button" class="ph-swap" data-ph-open="apps">${phSvg("apps")}Swap app</button>`;}
  const ctx=document.getElementById("pageContext");if(ctx&&g&&phOn()){const t=document.getElementById("pageTitle");ctx.textContent=t&&t.textContent.trim()!==g.name?g.name:"";}   // on a phone: which app this page belongs to
}

/* ---------- the LEAD hub on a phone: today, quick links to every app and page, this week ---------- */
/* My profile is not in this list: on a phone it sits under Me. */
function phHomeLinks(){
  const card=g=>`<div class="ph-card" style="--tc:var(--t-${g.tc})"><button type="button" class="ph-go" data-go2="${esc(g.pages[0].id)}"><span class="ph-ic">${tileFace(g.pages[0])}</span><span class="ph-t"><b>${esc(g.name)}</b><small>${g.stat||esc(g.note)}</small></span><span class="ph-arrow">${phSvg("go")}</span></button>${g.pages.length>1?`<div class="ph-chips">${g.pages.map(p=>`<button type="button" class="ph-chip" data-go2="${esc(p.id)}">${esc(appName(p))}${phCount(p.id)}</button>`).join("")}</div>`:""}</div>`;
  return `<section class="ph-home" aria-label="Quick links"><div class="ph-home-h"><h2>Quick links</h2></div>
    ${phApps().filter(g=>g.side!=="me").map(card).join("")}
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
      if(e.target.closest("a[data-out],a.ph-out")){phClose();return;}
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
   screen, and at the bottom buttons and the quick links on a phone. The Home step for Meetings now
   covers the folded-in programs too. */
if(typeof ttStart==="function"){const phTour0=ttStart;ttStart=function(at){if(phLocked())return;if(PH.panel)phClose();return phTour0(at);};}
if(typeof ttEnd==="function"){const phTourEnd0=ttEnd;ttEnd=function(f){const was=typeof TT!=="undefined"&&TT.on,r=phTourEnd0(f);
  if(was&&PH.afterTour){PH.afterTour=false;if(!phHasPicked()&&S.tab==="home")phOpen("apps",true);}return r;};}
if(typeof ttSteps==="function"){const phSteps0=ttSteps;ttSteps=function(){
  const L=phSteps0(),i=L.findIndex(s=>s.title==="Home is one tap away");
  L.forEach(s=>{if(s.target==='.th-sec2[aria-label="Meetings"]'){s.target='.th-sec2[aria-label="Meetings & programs"]';s.title="Meetings & programs";
    s.text="Meetings: what was decided and who does what. One tap turns a meeting's next step into a task. Programs: the center's classes and videos, and the Calendar with registration and the keyholder codes.";}});
  if(!phOn()){
    const mine={ch:"Getting around",target:"#phMenuBtn",home:"campaign",title:"Apps: pick or swap",
      text:"Each part of LEAD is its own app: Events, Meetings & programs, Canvassing, Bill Watch. <b>Apps</b> opens “Where to?”, with a row for each one. Your name on that card opens My profile. Inside an app, its pages sit in a row under the top bar."};
    L.splice(i>=0?i+1:Math.min(1,L.length),0,mine);return L;}
  L.forEach(s=>{if(typeof s.text==="string")s.text=s.text.replace("<b>Tutorial</b> at the top","<b>Me</b> at the bottom");});
  const mine=[
    {ch:"Getting around",target:"#phBar",home:"campaign",title:"The buttons at the bottom",
      text:"<b>Apps</b> opens “Where to?”, with a row for every app. <b>Home</b> is the Central hub. <b>Find</b> searches people, events, tasks and pages. <b>Me</b> has My profile, check-in, the dark look and this tutorial. Feedback is in the Ask LEAD button. Inside an app, the middle buttons become that app's own pages."},
    {ch:"Getting around",target:".ph-home",home:"campaign",title:"Quick links",
      text:"Each part of LEAD is its own app: Events, Meetings & programs, Canvassing, Bill Watch. Tap one to open it, or tap one of its pages to go straight there."}];
  if(i>=0)L.splice(i,1,...mine);else L.splice(Math.min(1,L.length),0,...mine);
  return L;};}

/* Where to start. A link that ends in #bills, #team, #events and so on opens the hub straight into
   that app: the short addresses (bills.html, canvass.html ...) and the Apps list on the gala game and
   the owner page use it. Otherwise the first thing after sign-in is "Where to?", once per browser tab.
   It is decided the moment the sign-in card goes away, so the hub does not flash by first. */
const PH_START=typeof window.__LEAD_START==="string"?window.__LEAD_START:(location.hash||"").slice(1);   // js/gate.js notes it before sign-in
(function phStartUp(){
  const g=document.getElementById("gate");let done=false;
  const run=()=>{
    if(done||(g&&!g.hidden))return;
    done=true;
    if(phLocked()){   // locked levels: always "Where to?", whatever the address or this tab picked before
      document.documentElement.classList.add("ph-lock");
      if(S.tab!=="home")go("home");
      phOpen("apps",true);setTimeout(phWhereRefresh,0);setTimeout(phWhereRefresh,400);return;
    }
    const a=/^[a-z]+$/.test(PH_START)&&PH_START!=="home"?appById(PH_START):null;
    if(a&&appOK(a)&&!a.ext){phPicked();if(S.tab==="home")go(a.id);return;}
    if(new URLSearchParams(location.search).has("hub"))phPicked();
    if(phHasPicked()||S.tab!=="home")return;
    if((typeof TT!=="undefined"&&TT.on)||(typeof ttSeen==="function"&&!ttSeen())){PH.afterTour=true;return;}   // the tour goes first
    phOpen("apps",true);
    setTimeout(phWhereRefresh,0);setTimeout(phWhereRefresh,400);
  };
  if(g&&!g.hidden&&typeof MutationObserver==="function"){
    const mo=new MutationObserver(()=>{if(g.hidden){mo.disconnect();queueMicrotask(run);}});
    mo.observe(g,{attributes:true,attributeFilter:["hidden"]});
  }
  const t0=Date.now(),iv=setInterval(()=>{if(done||Date.now()-t0>60000){clearInterval(iv);return;}run();},250);
})();
