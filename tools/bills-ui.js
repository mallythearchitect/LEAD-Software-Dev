/* ============ Bill Watch: education bills, hearings, city items and who we know ============
   tools/fold_bills.py adds this file to js/app.js just before the hub starts (tools/split_hub.py
   runs it at the end of a full rebuild), so every name the hub and the team code define is there.

   Two halves:
   - The state side fills itself. data/bill-feed.json is rebuilt on a schedule from the Connecticut
     General Assembly's public data files (tools/bills/fetch_bills.py, .github/workflows/bill-watch.yml):
     every education bill, where it stands, each hearing, and the legislators. Public record only.
   - LEAD's side is the team's own: which bills are on our list, who owns each one, where LEAD stands,
     testimony, city items (boards of education, councils) and who at LEAD knows which official.
     That lives in the team database (collection "bills"), for the owner, executives, coordinators and
     assistant coordinators. firestore.rules is the lock.
   No names, numbers or notes of LEAD's are in this file. */

const BW_STAGES=[
  ["committee","In committee","Filed and sent to a committee. No hearing date yet."],
  ["hearing","Hearing","A public hearing is set or was held. The committee hasn't voted yet."],
  ["reported","Out of committee","The committee voted yes. It waits for a vote on the floor."],
  ["one","Passed one chamber","The House or the Senate passed it. The other one still has to."],
  ["both","Passed both","Both chambers passed it. It goes to the Governor."],
  ["law","Became law","Signed by the Governor, or it became law without a signature."]];
const BW_STANCE=[["","Not decided"],["support","Support"],["oppose","Oppose"],["neutral","Watching only"]];
const BW_TESTIFY=[["","Not decided"],["todo","To write"],["draft","Drafting"],["sent","Sent in writing"],["spoke","Spoke at the hearing"],["none","Not needed"]];
const BW_BODY=["Board of Education","City or Town Council","Mayor's office","Other"];
const BW_CSTATUS=[["watch","Watching"],["speak","We plan to speak"],["spoke","We spoke"],["done","Done"]];
const BW_TIE=[["","No tie yet"],["met","We've met"],["strong","Knows them well"]];
const BW_TABS=[["board","Bills"],["clock","Hearings"],["city","City"],["people","Who we know"]];
const BW_SCOPES=[["ours","Our list"],["core","Charter & choice"],["ed","Education Committee"],["all","All education"]];
const BW_FEED="data/bill-feed.json";
const BW_RAW="https://raw.githubusercontent.com/mallythearchitect/LEAD-Software-Dev/main/data/bill-feed.json";
// When the refresh job last ran clean (public information about a public repository). The feed file itself is only
// rewritten when something changed, so this is what makes "checked 12 min ago" true on a quiet day.
const BW_RUNS="https://api.github.com/repos/mallythearchitect/LEAD-Software-Dev/actions/workflows/bill-watch.yml/runs?status=success&per_page=1";
const BW_KEY="lead_hub_bills";
const BW={feed:null,err:"",at:0,ran:"",loading:false,docs:[],ready:false,dbErr:false,q:"",pq:"",past:false,
  ui:(()=>{const d={tab:"board",scope:"",pf:"ED"};try{return Object.assign(d,JSON.parse(localStorage.getItem(BW_KEY)||"{}"));}catch(e){return d;}})()};

/* ---------- small helpers ---------- */
const bwSaveUi=()=>{try{localStorage.setItem(BW_KEY,JSON.stringify(BW.ui));}catch(e){}};
const bwCan=()=>S.canWrite!==false&&(!FB||FB.owner||["exec","coord","asst"].includes(FB.role));
const bwLead=()=>!FB||FB.owner||["exec","coord"].includes(FB.role);
const bwYear=()=>(BW.feed&&BW.feed.session&&BW.feed.session.year)||new Date().getFullYear();
const bwNum=n=>String(n||"").replace(/^([HS]B)0*(\d+)$/,"$1 $2");
const bwBill=n=>((BW.feed&&BW.feed.bills)||[]).find(b=>b.n===n)||null;
const bwTrackId=n=>"t"+bwYear()+"_"+n;
const bwDoc=id=>BW.docs.find(d=>d.id===id)||null;
const bwTrack=n=>bwDoc(bwTrackId(n))||{};
const bwWatched=()=>BW.docs.filter(d=>d.kind==="track"&&d.year===bwYear()&&d.watch);
const bwCity=()=>BW.docs.filter(d=>d.kind==="city");
const bwOfficials=()=>BW.docs.filter(d=>d.kind==="official");
const bwTie=pid=>bwDoc("p_"+pid)||{};
const bwOver=()=>!!(BW.feed&&BW.feed.session&&BW.feed.session.over);
const bwCommName=c=>{const m=(BW.feed&&BW.feed.commNames)||{};return (m[c]||c).replace(/ Committee$/,"");};
const bwDayOf=s=>String(s||"").slice(0,10);
const bwTimeOf=s=>{const t=String(s||"").slice(11,16);return t?tmClock(t):"";};
const bwShort=(s,n)=>{s=String(s||"");return s.length>n?s.slice(0,n-1).trimEnd()+"…":s;};
const bwInitials=s=>String(s||"").split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
function bwAgo(iso){const t=Date.parse(iso);if(!t)return "";const m=Math.round((Date.now()-t)/60000);
  if(m<2)return "just now";if(m<60)return m+" min ago";if(m<36*60)return Math.round(m/60)+" hr ago";return Math.round(m/1440)+" days ago";}
function bwStamp(iso){const d=new Date(iso);if(isNaN(d))return "";return MON[d.getMonth()]+" "+d.getDate()+", "+tmClock(String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"));}
function bwNames(){const out=new Set();try{TM.directory.forEach(p=>{if(p.name&&["exec","coord","asst"].includes(p.role))out.add(p.name);});}catch(e){}
  BW.docs.forEach(d=>{if(d.owner)out.add(d.owner);});if(ME().name)out.add(ME().name);return [...out].sort();}
const bwNextHearing=b=>{const t0=todayISO();return (b.hear||[]).map(h=>h.d).filter(d=>d>=t0).sort()[0]||"";};
const bwLastHearing=b=>(b.hear||[]).map(h=>h.d).sort().pop()||"";
const bwTestifyOpen=t=>!["sent","spoke","none"].includes(t.testimony||"");
const bwBillLink=b=>`https://www.cga.ct.gov/asp/cgabillstatus/cgabillstatus.asp?selBillType=Bill&which_year=${bwYear()}&bill_num=${Number(b.n.slice(2))}`;
const bwTestimonyLink=b=>`https://www.cga.ct.gov/aspx/CGADisplayTestimonies/CGADisplayTestimony.aspx?bill=${b.n.slice(0,2)}-${b.n.slice(2)}&doc_year=${bwYear()}`;
/* Speaker sign-up closed at 3 PM the day before at the Education Committee's 2026 hearings. Each agenda sets its own. */
const bwCutoff=day=>day?addDays(day,-1):"";

/* ---------- the hub's wiring: a page, a section on Home, a button in the strip ---------- */
(function bwSetup(){
  TITLES.bills="Bill Watch";PAGE_CONTEXT.bills="Bills, hearings & testimony";
  IC.bills='<path d="M3.5 20.5h17M5.5 20.5v-7M9.8 20.5v-7M14.2 20.5v-7M18.5 20.5v-7"/><path d="M3.5 13.5h17L12 6.5z"/><path d="M12 6.5V3.5M12 3.5h3"/>';
  if(!APPS.some(a=>a.id==="bills"))APPS.push({id:"bills",row:"advocacy",tc:"teal",desc:"Education bills at the Capitol, the hearings coming up, who owns each one and who we know."});
  if(!ROWS.some(r=>r[0]==="advocacy"))ROWS.push(["advocacy","Advocacy"]);
  if(typeof TM_SECTIONS!=="undefined"&&!TM_SECTIONS.some(s=>s.id==="advocacy"))TM_SECTIONS.push({id:"advocacy",name:"Advocacy",tc:"teal",apps:["bills"],blurb:"Bills, hearings and who speaks for LEAD"});
  // Staff only: canvassers, trials and special assignments don't get this page (the database refuses them too).
  ["canv","trial"].forEach(k=>{if(VIEWS[k]&&!VIEWS[k].hide.includes("bills"))VIEWS[k].hide.push("bills");});
  if(VIEWS.special&&!VIEWS.special.hide.includes("bills"))VIEWS.special.hide.push("bills");
  const strip=document.getElementById("appStrip");
  if(strip&&!strip.querySelector('[data-tab="bills"]')){
    const g=document.createElement("span");g.className="grp";g.textContent="Advocacy";
    const b=document.createElement("button");b.dataset.tab="bills";b.innerHTML='Bill Watch <span class="cnt" id="cBills"></span>';b.addEventListener("click",()=>go("bills"));
    const before=[...strip.querySelectorAll(".grp")].find(x=>x.textContent==="My role")||null;
    strip.insertBefore(g,before);strip.insertBefore(b,before);
  }
})();
if(typeof tmSectionStat==="function"){const bwStat0=tmSectionStat;tmSectionStat=function(s){return s.id==="advocacy"?bwHomeStat():bwStat0(s);};}
function bwHomeStat(){
  const f=BW.feed;if(!f)return "";
  const t0=todayISO(),nx=(f.events||[]).filter(e=>e.k==="hearing"&&bwDayOf(e.start)>=t0)[0],todo=bwTodo().length;
  if(todo)return `<b class="num">${todo}</b> testimony to do`;
  if(nx)return `Next hearing: <b>${esc(tmWhen(bwDayOf(nx.start),""))}</b>`;
  const n=daysFromToday(f.next&&f.next.opens);
  if(n!==null&&n>0)return `Session opens in <b class="num">${n}</b> days`;
  return `<b class="num">${bwWatched().length}</b> on our list`;
}

/* ---------- the two data sources ---------- */
{const bwSub0=subscribe;subscribe=function(){bwSub0();bwSubscribe();};}
function bwSubscribe(){
  if(!S.db)return;
  if(FB&&!FB.owner&&!["exec","coord","asst"].includes(FB.role)){BW.ready=true;return;}      // other levels can't read these notes
  try{S.db.collection("bills").onSnapshot(sn=>{BW.docs=sn.docs.map(d=>({id:d.id,...d.data()}));BW.ready=true;BW.dbErr=false;bwCount();if(S.tab==="bills"||S.tab==="home")render();},
    e=>{BW.dbErr=true;BW.ready=true;console.warn("[hub] bill watch notes",(e&&e.code)||e);if(S.tab==="bills")render();});}
  catch(e){BW.dbErr=true;BW.ready=true;}
}
async function bwLoadFeed(){
  if(BW.loading||location.protocol==="file:")return;
  BW.loading=true;
  const get=async url=>{const r=await fetch(url,{cache:"no-store"});if(!r.ok)throw new Error("HTTP "+r.status);const j=await r.json();if(!j||!Array.isArray(j.bills))throw new Error("not a feed");return j;};
  let best=null,err="";
  try{best=await get(BW_FEED+"?t="+Date.now());}catch(e){err=String(e&&e.message||e);}
  // The same file straight from the repository, in case the site copy is behind.
  if(location.protocol==="https:"&&!/localhost$/.test(location.hostname)){
    try{const r=await get(BW_RAW+"?t="+Math.floor(Date.now()/300000));if(!best||String(r.checked)>String(best.checked))best=r;}catch(e){}
  }
  BW.loading=false;BW.at=Date.now();
  const changed=best&&(!BW.feed||BW.feed.checked!==best.checked);
  if(best){BW.feed=best;BW.err="";}else if(!BW.feed)BW.err=err||"no answer";
  bwCount();
  if((changed||!best)&&(S.tab==="bills"||S.tab==="home")&&!$("#overlay").innerHTML.trim()&&!(document.activeElement&&/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)))render();
}
async function bwCheckRun(force){
  if(!force&&(location.protocol!=="https:"||/localhost$/.test(location.hostname)))return;
  try{const r=await fetch(BW_RUNS,{headers:{Accept:"application/vnd.github+json"}});if(!r.ok)return;
    const run=((await r.json()).workflow_runs||[])[0];
    if(run&&run.updated_at&&run.updated_at!==BW.ran){BW.ran=run.updated_at;const el=document.querySelector('[data-bw="source"]');if(el&&BW.feed)el.textContent="State data checked "+bwAgo(bwChecked());}}catch(e){}
}
const bwChecked=()=>{const f=BW.feed||{};return String(BW.ran||"")>String(f.checked||"")?BW.ran:f.checked;};
function bwFresh(){if(!document.hidden&&Date.now()-BW.at>9*60000){bwLoadFeed();bwCheckRun();}}
setTimeout(()=>{bwLoadFeed();bwCheckRun();},0);setInterval(bwFresh,60000);document.addEventListener("visibilitychange",bwFresh);
function bwCount(){const el=document.getElementById("cBills");if(el)el.textContent=bwTodo().length||bwWatched().length||"";}

/* ---------- what needs someone ---------- */
function bwTodo(){
  const t0=todayISO(),out=[];
  bwWatched().forEach(t=>{const b=bwBill(t.bill);if(!b)return;const d=bwNextHearing(b);if(d&&bwTestifyOpen(t))out.push({kind:"bill",id:b.n,date:d,n:bwNum(b.n)+" · "+b.t,owner:t.owner||""});});
  bwCity().forEach(c=>{if(c.date&&c.date>=t0&&c.status==="speak")out.push({kind:"city",id:c.id,date:c.date,n:(c.town?c.town+": ":"")+(c.title||"City item"),owner:c.owner||""});});
  return out.sort((a,b)=>a.date<b.date?-1:1);
}
function bwNoOwner(){return bwWatched().filter(t=>!t.owner&&bwBill(t.bill)).length+bwCity().filter(c=>!c.owner&&c.status!=="done").length;}
function bwUpcoming(){
  const f=BW.feed||{},t0=todayISO(),out=[];
  (f.events||[]).forEach(e=>out.push({src:"state",k:e.k,date:bwDayOf(e.start),time:bwTimeOf(e.start),end:bwTimeOf(e.end),title:e.title,where:e.where,url:e.url,c:e.c,bills:e.bills||[],id:"e"+e.id}));
  bwCity().forEach(c=>{if(c.date)out.push({src:"city",k:"city",date:c.date,time:c.time?tmClock(c.time):"",title:c.title||"City item",where:[c.body,c.town].filter(Boolean).join(" · "),url:c.link||"",id:c.id,doc:c});});
  const keyDates=[];
  if(f.session&&!f.session.over){keyDates.push([f.session.opens,"The "+f.session.year+" session opens"],[f.session.ends,"The "+f.session.year+" session ends"]);}
  else if(f.next){keyDates.push([f.next.opens,"The "+f.next.year+" session opens"],[f.next.ends,"The "+f.next.year+" session ends"]);}
  keyDates.forEach(([d,t])=>{if(d)out.push({src:"key",k:"key",date:d,time:"",title:t,where:"State Capitol, Hartford",url:"",id:"k"+d});});
  out.sort((a,b)=>(a.date+(tm24(a.time)||"00"))<(b.date+(tm24(b.time)||"00"))?-1:1);
  return {up:out.filter(e=>e.date>=t0),past:out.filter(e=>e.date<t0&&e.src!=="key").reverse()};
}

/* ---------- the page ---------- */
function rBills(){
  if(!BW.feed&&!BW.err&&!BW.loading)bwLoadFeed();
  const f=BW.feed,tab=BW_TABS.some(t=>t[0]===BW.ui.tab)?BW.ui.tab:"board";
  const tabs=`<div class="bw-tabs" role="tablist" aria-label="Bill Watch">${BW_TABS.map(([k,l])=>`<button role="tab" data-bw="tab" data-v="${k}" aria-selected="${k===tab}">${esc(l)}${k==="clock"&&f?bwTabCount(bwUpcoming().up.filter(e=>e.k==="hearing"||e.k==="city").length):k==="city"?bwTabCount(bwCity().filter(c=>c.status!=="done").length):""}</button>`).join("")}<span class="sp"></span><button class="btn sm ghost" data-bw="owners">Who has what</button><button class="btn sm ghost" data-bw="help" aria-label="How Bill Watch works">?</button></div>`;
  const body=tab==="clock"?bwClock():tab==="city"?bwCityTab():tab==="people"?bwPeople():bwBoard();
  return `<div class="bw">${bwStatus()}${bwTiles()}${tabs}<div class="bw-body">${body}</div></div>`;
}
const bwTabCount=n=>n?` <span class="cnt">${n}</span>`:"";
function bwStatus(){
  const f=BW.feed;
  if(!f)return `<div class="bw-status"><span class="bw-dot ${BW.err?"off":""}"></span><span>${BW.err?"The state feed didn't load. Your team notes still work.":"Loading the state feed…"}</span>${BW.err?`<button class="btn sm" data-bw="reload">Try again</button>`:""}</div>`;
  const s=f.session||{},n=f.next||{},dOpen=daysFromToday(n.opens),dEnd=daysFromToday(s.ends);
  let line;
  if(s.over)line=`The ${s.year} session ended ${fmtDate(s.ends)}. <b>${n.year} opens ${fmtDate(n.opens)}</b>${dOpen>0?` (${dOpen} days)`:""}. These are the ${s.year} bills until new ones are filed.`;
  else if(daysFromToday(s.opens)>0)line=`<b>The ${s.year} session opens ${fmtDate(s.opens)}</b> (${daysFromToday(s.opens)} days).`;
  else line=`<b>${s.year} session</b> · ends ${fmtDate(s.ends)}${dEnd>=0?` (${dEnd} days left)`:""}.`;
  const stale=Date.now()-Date.parse(bwChecked())>36*3600000;
  return `<div class="bw-status"><span class="bw-dot ${stale?"off":"on"}"></span><span>${line}</span><button class="linkbtn small" data-bw="source" title="Where this comes from">State data checked ${esc(bwAgo(bwChecked()))}</button></div>${BW.dbErr?`<div class="note">The team's notes can't load yet. The owner has to publish the new database rules once (Firebase console). The state side below works now.</div>`:""}`;
}
function bwTiles(){
  const f=BW.feed,up=f?bwUpcoming().up.filter(e=>e.k==="hearing"||e.k==="city"):[],todo=bwTodo(),nx=up[0],no=bwNoOwner(),mine=bwWatched().length;
  const tile=(act,tc,l,v,s,cls)=>`<button class="th-m ${cls||""}" data-bw="${act}" style="--tc:var(--t-${tc})"><span class="l">${esc(l)}</span><b class="num">${v}</b><span class="s">${s}</span></button>`;
  return `<div class="th-ms bw-tiles">
    ${tile("t-ours","teal","On our list",mine,mine?"bills LEAD is following":"Star a bill to start the list")}
    ${tile("t-clock","indigo","Next hearing",nx?esc(daysFromToday(nx.date)===0?"Today":daysFromToday(nx.date)===1?"Tomorrow":MON[parseISO(nx.date).getMonth()]+" "+parseISO(nx.date).getDate()):"—",nx?esc(bwShort(nx.title,60))+` · ${up.length} coming`:"None on the calendar yet")}
    ${tile("t-todo","orange","Testimony to do",todo.length,todo.length?`<span class="${daysFromToday(todo[0].date)<=3?"late":""}">First due ${esc(fmtDate(todo[0].date))}</span>`:"Nothing waiting on us")}
    ${tile("owners","slate","No owner yet",no,no?"items nobody has picked up":"Everything has a name on it")}
  </div>`;
}

/* ---------- Bills: the board ---------- */
// Which group opens first: our list once there is one, charter and choice until then. Decided once per visit,
// so starring the first bill doesn't make the rest of the board jump away.
function bwScope(){const s=BW.ui.scope;if(BW_SCOPES.some(x=>x[0]===s))return s;if(!BW.auto&&BW.ready&&BW.feed)BW.auto=bwWatched().length?"ours":"core";return BW.auto||"core";}
function bwBills(){
  const f=BW.feed;if(!f)return [];
  const sc=bwScope(),q=BW.q.trim().toLowerCase();
  return f.bills.filter(b=>{
    if(q)return (b.n+" "+bwNum(b.n)+" "+b.t+" "+b.p+" "+(b.why||[]).join(" ")+" "+(bwTrack(b.n).owner||"")).toLowerCase().includes(q);
    if(sc==="ours")return !!bwTrack(b.n).watch;
    if(sc==="core")return b.tier===1;
    if(sc==="ed")return b.tier<=2;
    return true;});
}
function bwCard(b){
  const t=bwTrack(b.n),hd=bwNextHearing(b),dead=bwOver()&&!["law","vetoed"].includes(b.stage);
  const chips=[];
  if(hd)chips.push(`<span class="pill orange">Hearing ${esc(fmtDate(hd))}</span>`);
  if(b.stage==="vetoed")chips.push(`<span class="pill red">Vetoed</span>`);
  if(b.act)chips.push(`<span class="pill green">${esc(b.act)}</span>`);
  if(b.tier===1)chips.push(`<span class="pill blue">${esc((b.why||[])[0]||"Charter & choice")}</span>`);
  if(t.stance==="support")chips.push(`<span class="pill green">We support</span>`);
  if(t.stance==="oppose")chips.push(`<span class="pill red">We oppose</span>`);
  if(t.owner)chips.push(`<span class="pill grey" title="${esc(t.owner)}">${esc(bwInitials(t.owner))}</span>`);
  else if(t.watch)chips.push(`<span class="pill sand">No owner</span>`);
  return `<div class="bw-card ${t.watch?"on":""} ${dead?"dead":""}" role="button" tabindex="0" data-bw="bill" data-id="${b.n}">
    <span class="bw-top"><span class="bw-num num">${esc(bwNum(b.n))}</span>${bwCan()?`<button class="bw-star" data-bw="star" data-id="${b.n}" aria-pressed="${!!t.watch}" aria-label="${t.watch?"Take off our list":"Put on our list"}" title="${t.watch?"On our list":"Put on our list"}">${t.watch?"★":"☆"}</button>`:t.watch?`<span class="bw-star" aria-label="On our list">★</span>`:""}</span>
    <b class="bw-t">${esc(bwShort(b.t,96))}</b>
    <span class="bw-chips">${chips.join("")}</span>
  </div>`;
}
function bwBoard(){
  const f=BW.feed;if(!f)return `<p class="empty">${BW.err?"No state data to show yet.":"Loading…"}</p>`;
  const L=bwBills(),sc=bwScope(),cols=BW_STAGES.map(([k,l,d])=>({k,l,d,items:L.filter(b=>b.stage===k||(k==="both"&&b.stage==="vetoed"))}));
  const counts={ours:f.bills.filter(b=>bwTrack(b.n).watch).length,core:f.bills.filter(b=>b.tier===1).length,ed:f.bills.filter(b=>b.tier<=2).length,all:f.bills.length};
  return `<div class="toolrow bw-tools"><div class="chips">${BW_SCOPES.map(([k,l])=>`<button class="chip ${!BW.q&&sc===k?"on":""}" data-bw="scope" data-v="${k}" aria-pressed="${!BW.q&&sc===k}">${esc(l)} <span class="cnt">${counts[k]}</span></button>`).join("")}</div><span class="sp"></span><input type="search" id="bwQ" class="bw-q" placeholder="Find a bill: number, word or owner" aria-label="Find a bill" value="${esc(BW.q)}"></div>
  ${bwOver()?`<p class="muted small bw-note">Last session's board. A bill that isn't in <b>Became law</b> stopped where it sits.</p>`:""}
  ${L.length?`<div class="bw-board" role="list">${cols.map(c=>`<section class="bw-col" role="listitem" aria-label="${esc(c.l)}"><header title="${esc(c.d)}"><b>${esc(c.l)}</b><span class="cnt">${c.items.length}</span></header><div class="bw-stack">${c.items.map(bwCard).join("")||`<span class="bw-none">—</span>`}</div></section>`).join("")}</div>`
    :`<p class="empty">${BW.q?"No bill matches that.":sc==="ours"?"Nothing on our list yet. Open another group and tap ☆ on the bills LEAD should follow.":f.bills.length?"No bills in this group.":"No education bills are filed yet for "+bwYear()+". They show up here on their own once they are."}</p>`}`;
}
function bwTracker(b){
  const i=BW_STAGES.findIndex(s=>s[0]===(b.stage==="vetoed"?"both":b.stage)),dead=bwOver()&&!["law","vetoed"].includes(b.stage);
  return `<div class="bw-track ${dead?"dead":""}" role="img" aria-label="Where it stands: ${esc(BW_STAGES[i][1])}">${BW_STAGES.map((s,j)=>`<span class="${j<i?"done":j===i?"now":""}"><i></i><em>${esc(s[1])}</em></span>`).join("")}</div>`;
}
function bwBillSheet(n){
  const b=bwBill(n);if(!b)return;
  const t=bwTrack(n),f=BW.feed,hd=bwNextHearing(b),last=bwLastHearing(b),dead=bwOver()&&!["law","vetoed"].includes(b.stage),can=bwCan();
  const ev=hd&&(f.events||[]).find(e=>e.k==="hearing"&&bwDayOf(e.start)===hd&&(e.bills||[]).includes(n));
  const comm=(b.comm||[])[0],cm=comm&&f.committees&&f.committees[comm];
  const sel=(id,opts,v)=>`<select id="${id}">${opts.map(([k,l])=>`<option value="${k}" ${String(v||"")===k?"selected":""}>${esc(l)}</option>`).join("")}</select>`;
  const stageName=(BW_STAGES.find(s=>s[0]===b.stage)||["","Vetoed"])[1];
  openSheet(bwNum(n),`<div class="bw-sheet">
    <h3 class="bw-h">${esc(b.t)}</h3>
    <div class="bw-chips">${b.stage==="vetoed"?`<span class="pill red">Vetoed</span>`:`<span class="pill ${b.stage==="law"?"green":dead?"grey":"blue"}">${esc(dead?"Stopped at: "+stageName:stageName)}</span>`}${b.act?`<span class="pill green">${esc(b.act)}</span>`:""}${(b.why||[]).map(w=>`<span class="pill grey">${esc(w)}</span>`).join("")}</div>
    ${bwTracker(b)}
    ${hd?`<div class="bw-hear"><div class="ev-when"><b>${parseISO(hd).getDate()}</b><small>${MON[parseISO(hd).getMonth()]}</small></div><div><b>Public hearing ${esc(rel(daysFromToday(hd)))}</b><span>${esc([ev&&bwTimeOf(ev.start),ev&&ev.where,bwCommName(comm)].filter(Boolean).join(" · "))}</span><span>Sign up to speak by <b>${esc(fmtDate(bwCutoff(hd)))}, 3 PM</b> (the usual cutoff; the agenda has the real one).</span></div></div>`:last?`<p class="muted small">Public hearing was ${esc(fmtDate(last,true))}.</p>`:""}
    ${b.p?`<p class="bw-purpose">${esc(b.p)}</p>`:""}
    <div class="bw-links"><a class="btn sm" href="${esc(bwBillLink(b))}" target="_blank" rel="noopener">Bill page</a>${ev&&ev.url?`<a class="btn sm" href="${esc(ev.url)}" target="_blank" rel="noopener">Hearing agenda</a>`:""}${cm&&hd?`<a class="btn sm pri" href="${esc(cm.testify)}" target="_blank" rel="noopener">Send testimony</a>`:""}${(b.hear||[]).length?`<a class="btn sm" href="${esc(bwTestimonyLink(b))}" target="_blank" rel="noopener">Testimony on file</a>`:""}</div>
    <details class="bw-more"><summary>Every step (${(b.hist||[]).length})</summary><ol class="bw-hist">${(b.hist||[]).map(h=>`<li><span class="num">${esc(h[0]?fmtDate(h[0]):"")}</span><span>${esc(h[1])}</span></li>`).join("")}</ol><p class="muted small">Official title: ${esc(b.full||"")}</p></details>
    <h4 class="bw-sub">LEAD's plan</h4>
    ${BW.dbErr?`<p class="muted small">Team notes aren't available yet (the database rules need publishing).</p>`:can?`<div class="fields bw-plan">
      <label class="f wide bw-check"><input type="checkbox" id="bwWatch" ${t.watch?"checked":""}> <span>On our list</span></label>
      <div class="f"><label for="bwOwner">Owner</label><input id="bwOwner" list="bwNames" value="${esc(t.owner||"")}" placeholder="Who follows this bill"><datalist id="bwNames">${bwNames().map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
      <div class="f"><label for="bwStance">Where LEAD stands</label>${sel("bwStance",BW_STANCE,t.stance)}</div>
      <div class="f"><label for="bwTest">Testimony</label>${sel("bwTest",BW_TESTIFY,t.testimony)}</div>
      <div class="f"><label for="bwWho">Who testifies</label><input id="bwWho" value="${esc(t.who||"")}" placeholder="Name, or a Champion"></div>
      <div class="f wide"><label for="bwNotes">Notes</label><textarea id="bwNotes" style="min-height:66px" placeholder="Why it matters to LEAD, who to call, what to say">${esc(t.notes||"")}</textarea></div>
    </div>${t.updated?`<p class="muted small">Last changed ${esc(fmtDate(t.updated))}${t.by?" by "+esc(t.by):""}.</p>`:""}`
    :`<p class="muted small">${t.watch?`On our list${t.owner?", owner "+esc(t.owner):""}${t.stance?", "+esc((BW_STANCE.find(x=>x[0]===t.stance)||[])[1]||""):""}.`:"Not on our list."}</p>`}
  </div>`,{btns:`${can&&!BW.dbErr?`<button class="btn pri" id="bwSave">Save</button>`:""}<button class="btn ghost" data-close="1">Close</button>`});
  const sv=$("#bwSave");if(sv)sv.onclick=async()=>{
    const v=id=>($("#"+id)||{}).value||"";
    const next={kind:"track",year:bwYear(),bill:n,watch:$("#bwWatch").checked,owner:v("bwOwner").trim(),stance:v("bwStance"),testimony:v("bwTest"),who:v("bwWho").trim(),notes:v("bwNotes").trim(),updated:todayISO(),by:ME().name||""};
    if(!next.watch&&(next.owner||next.stance||next.testimony||next.notes))next.watch=true;      // a bill with a plan is on the list
    const ok=await write("bills",bwTrackId(n),next);if(ok){closeOverlay();toast(next.watch?"Saved. "+bwNum(n)+" is on our list.":"Saved.");}};
}
async function bwStar(n){
  if(!bwCan())return;const {id,...t}=bwTrack(n),on=!t.watch;
  const ok=await write("bills",bwTrackId(n),{stance:"",testimony:"",who:"",notes:"",owner:"",...t,kind:"track",year:bwYear(),bill:n,watch:on,updated:todayISO(),by:ME().name||""});
  if(ok)toast(on?bwNum(n)+" is on our list.":bwNum(n)+" is off our list.");
}

/* ---------- Hearings: the clock ---------- */
function bwEventRow(e){
  const d=parseISO(e.date),n=daysFromToday(e.date),past=n<0,ours=(e.bills||[]).filter(x=>bwTrack(x).watch),hearing=e.k==="hearing";
  const tone=e.k==="hearing"?"orange":e.k==="city"?"teal":e.k==="key"?"indigo":"slate";
  const kind={hearing:"Public hearing",meeting:"Committee meeting",other:"Forum",city:"City",key:"Key date"}[e.k]||"";
  const pills=[];
  if(hearing&&!past)pills.push(`<span class="pill ${n<=3?"red":"orange"}">Sign up by ${esc(fmtDate(bwCutoff(e.date)))}, 3 PM</span>`);
  if(ours.length)pills.push(`<span class="pill blue">${ours.length} on our list</span>`);
  if((e.bills||[]).length)pills.push(`<span class="pill grey">${e.bills.length} education bill${e.bills.length===1?"":"s"}</span>`);
  if(e.k==="city"&&e.doc){pills.push(`<span class="pill ${e.doc.status==="speak"?"orange":"grey"}">${esc((BW_CSTATUS.find(x=>x[0]===e.doc.status)||["","Watching"])[1])}</span>`);if(e.doc.owner)pills.push(`<span class="pill grey">${esc(e.doc.owner)}</span>`);}
  return `<div class="ev-tile bw-ev ${past?"past":""}" role="button" tabindex="0" data-bw="event" data-id="${esc(e.id)}" style="--tc:var(--t-${tone})">
    <span class="ev-when"><b>${d.getDate()}</b><small>${MON[d.getMonth()]}</small></span>
    <span class="ev-body"><span class="bw-kind">${esc(kind)}${past?"":` · <b>${esc(rel(n))}</b>`}</span><b class="ev-n">${esc(bwShort(e.title,110))}</b><span class="ev-s">${esc([DOW[d.getDay()],e.time&&(e.time+(e.end?" – "+e.end:"")),e.where].filter(Boolean).join(" · "))}</span><span class="ev-pills">${pills.join("")}</span></span>
  </div>`;
}
function bwClock(){
  const f=BW.feed,{up,past}=bwUpcoming(),hear=up.filter(e=>e.k==="hearing"||e.k==="city"),nd=f&&f.session&&f.session.noticeDays;
  const hint=`<p class="muted small bw-note">${nd?`Last session, hearing notices came about <b>${nd} days</b> ahead. `:""}This page checks the state's calendar on its own, so a new hearing shows up here without anyone typing it in.</p>`;
  return `${hint}
  ${up.length?`<div class="ev-grid bw-evs">${up.map(bwEventRow).join("")}</div>`:`<p class="empty">Nothing on the calendar yet.</p>`}
  ${!hear.length&&up.length?`<p class="empty">No public hearings are set yet. Committees start meeting after the session opens.</p>`:""}
  ${past.length?`<div class="toolrow"><button class="btn sm" data-bw="past">${BW.past?"Hide":"Show"} what already happened (${past.length})</button></div>${BW.past?`<div class="ev-grid bw-evs">${past.map(bwEventRow).join("")}</div>`:""}`:""}`;
}
function bwEventSheet(id){
  const {up,past}=bwUpcoming(),e=up.concat(past).find(x=>x.id===id);if(!e)return;
  if(e.k==="city"&&e.doc){bwCityForm(e.doc);return;}
  const f=BW.feed,cm=e.c&&f.committees&&f.committees[e.c],n=daysFromToday(e.date),bills=(e.bills||[]).map(bwBill).filter(Boolean);
  bills.sort((a,b)=>(bwTrack(b.n).watch?1:0)-(bwTrack(a.n).watch?1:0)||a.tier-b.tier);
  openSheet(bwShort(e.title,80),`<div class="bw-sheet">
    <div class="bw-hear"><div class="ev-when"><b>${parseISO(e.date).getDate()}</b><small>${MON[parseISO(e.date).getMonth()]}</small></div><div><b>${esc(fmtLong(e.date))}${n>=0?" · "+esc(rel(n)):""}</b><span>${esc([e.time&&(e.time+(e.end?" – "+e.end:"")),e.where].filter(Boolean).join(" · "))}</span>${e.k==="hearing"&&n>=0?`<span>Sign up to speak by <b>${esc(fmtDate(bwCutoff(e.date)))}, 3 PM</b>. That was the Education Committee's cutoff in 2026; the agenda has the real one. Written testimony can go in any time before the hearing.</span>`:""}</div></div>
    <div class="bw-links">${e.url?`<a class="btn sm" href="${esc(e.url)}" target="_blank" rel="noopener">Agenda</a>`:""}${cm&&e.k==="hearing"&&n>=0?`<a class="btn sm pri" href="${esc(cm.testify)}" target="_blank" rel="noopener">Send testimony</a>`:""}${cm?`<a class="btn sm" href="${esc(cm.page)}" target="_blank" rel="noopener">Committee page</a>`:""}</div>
    ${bills.length?`<h4 class="bw-sub">Education bills on this hearing</h4><div class="rows">${bills.map(b=>`<div class="row" data-bwgo="${b.n}"><div><div class="n">${bwTrack(b.n).watch?"★ ":""}${esc(bwNum(b.n))} · ${esc(bwShort(b.t,80))}</div><div class="d">${esc((b.why||[]).slice(0,2).join(" · "))}${bwTrack(b.n).owner?" · owner "+esc(bwTrack(b.n).owner):""}</div></div><div class="r">Open</div></div>`).join("")}</div>`:e.k==="hearing"?`<p class="muted small">No education bills are tied to this hearing in the state's files yet. The agenda has the full list.</p>`:""}
  </div>`);
  document.querySelectorAll("#overlay [data-bwgo]").forEach(r=>r.addEventListener("click",()=>bwBillSheet(r.dataset.bwgo)));
}

/* ---------- City: boards of education and councils, typed in by the team ---------- */
function bwCityTab(){
  const L=bwCity().sort((a,b)=>((a.date||"9999")+(a.town||""))<((b.date||"9999")+(b.town||""))?-1:1),open=L.filter(c=>c.status!=="done"),done=L.filter(c=>c.status==="done");
  const towns={};open.forEach(c=>(towns[c.town||"No town yet"]=towns[c.town||"No town yet"]||[]).push(c));
  const row=c=>{const n=c.date?daysFromToday(c.date):null;return `<div class="row" data-bw="city" data-id="${esc(c.id)}"><div><div class="n">${esc(c.title||"City item")}</div><div class="d">${esc([c.body,c.date?fmtDate(c.date)+(c.time?" "+tmClock(c.time):""):"No date yet",c.owner?"owner "+c.owner:"no owner"].filter(Boolean).join(" · "))}</div></div><div class="r">${n!==null&&n>=0?`<span class="pill ${n<=3?"red":"orange"}">${esc(rel(n))}</span> `:""}<span class="pill ${c.status==="speak"?"orange":c.status==="spoke"?"green":"grey"}">${esc((BW_CSTATUS.find(x=>x[0]===c.status)||["","Watching"])[1])}</span></div></div>`;};
  return `<div class="toolrow"><span class="muted small">Boards of education and councils don't publish one feed, so city items are typed in here. Everyone on staff sees them.</span><span class="sp"></span>${bwCan()&&!BW.dbErr?`<button class="btn sm pri" data-bw="city-add">+ City item</button>`:""}</div>
  ${Object.keys(towns).sort().map(t=>`<section class="sec bw-town"><div class="h"><h2>${esc(t)}</h2><span class="meta">${towns[t].length}</span></div><div class="rows">${towns[t].map(row).join("")}</div></section>`).join("")||`<p class="empty">${BW.ready?"No city items yet. Add the next board of education or council meeting LEAD should be at.":ld()}</p>`}
  ${done.length?`<details class="bw-more"><summary>Done (${done.length})</summary><div class="rows">${done.map(row).join("")}</div></details>`:""}`;
}
function bwCityForm(c){
  const isNew=!c;c=c||{};
  form({title:isNew?"New city item":"City item",fields:[
    {key:"title",label:"What it is",required:true,wide:true,placeholder:"Board of Education vote on the charter renewal"},
    {key:"town",label:"City or town",placeholder:"Hartford",default:(ME().town||"").replace(/^Connecticut$/,"")},
    {key:"body",label:"Who is meeting",type:"select",options:BW_BODY},
    {key:"date",label:"Date",type:"date"},{key:"time",label:"Time",type:"time"},
    {key:"status",label:"What LEAD does",type:"select",options:BW_CSTATUS,default:"watch"},
    {key:"owner",label:"Owner",placeholder:"Who follows this"},
    {key:"link",label:"Link to the agenda or notice",wide:true,placeholder:"https://"},
    {key:"notes",label:"Notes",type:"textarea",rows:3,wide:true}],
    values:c,extra:`<datalist id="bwNames">${bwNames().map(x=>`<option value="${esc(x)}">`).join("")}</datalist>`,
    onSave:async v=>{if(v.link&&!/^https?:\/\//i.test(v.link))v.link="https://"+v.link;return write("bills",c.id||uid("c"),{...v,kind:"city",updated:todayISO(),by:ME().name||""});},
    onDelete:isNew?null:()=>remove("bills",c.id)});
  const o=$("#f-owner");if(o)o.setAttribute("list","bwNames");
}

/* ---------- Who we know: legislators from the state's list, local officials typed in, and LEAD's ties ---------- */
const bwOrd=d=>d+(["th","st","nd","rd"][(d%100>10&&d%100<14)?0:(d%10<4?d%10:0)]);
const bwParty=p=>({D:"Democrat",R:"Republican"})[p.party]||p.party||"";
function bwRoleLine(p){
  const ed=p.cm&&p.cm.ED;
  return [ed&&ed!=="member"?"Education "+ed:"",(p.ch==="S"?"Sen.":"Rep.")+" "+bwOrd(p.d)+" district",p.party,p.town].filter(Boolean).join(" · ");
}
function bwTiePill(t){return t&&t.strength==="strong"?`<span class="pill green">${esc(t.knows||"LEAD")} knows them</span>`:t&&t.strength==="met"?`<span class="pill blue">${t.knows?esc(t.knows)+" has met them":"We've met"}</span>`:t&&t.knows?`<span class="pill blue">${esc(t.knows)}</span>`:`<span class="pill grey">No tie yet</span>`;}
function bwPeople(){
  const f=BW.feed,P=(f&&f.people)||[],O=bwOfficials(),pf=BW.ui.pf||"ED",q=BW.pq.trim().toLowerCase();
  const rank={chair:0,"vice chair":1,"ranking member":2,member:3};
  let L=P.map(p=>({p,t:bwTie(p.id)}));
  if(q)L=L.filter(x=>(x.p.n+" "+x.p.town+" "+x.p.title+" "+(x.t.knows||"")).toLowerCase().includes(q));
  else if(pf==="ED")L=L.filter(x=>x.p.cm&&x.p.cm.ED).sort((a,b)=>(rank[a.p.cm.ED]-rank[b.p.cm.ED])||(a.p.ch<b.p.ch?1:-1)||a.p.d-b.p.d);
  else if(pf==="ties")L=L.filter(x=>x.t.strength||x.t.knows);
  else if(pf==="local")L=[];
  const OL=O.filter(o=>!q?(pf==="local"||pf==="ties"&&(o.strength||o.knows)||pf==="all"):(o.name+" "+(o.town||"")+" "+(o.role||"")+" "+(o.knows||"")).toLowerCase().includes(q)).sort((a,b)=>((a.town||"")+a.name)<((b.town||"")+b.name)?-1:1);
  const chips=[["ED","Education Committee",P.filter(p=>p.cm&&p.cm.ED).length],["ties","Our ties",P.filter(p=>{const t=bwTie(p.id);return t.strength||t.knows;}).length+O.filter(o=>o.strength||o.knows).length],["local","Local officials",O.length],["all","All legislators",P.length]];
  const card=(id,name,line,t,kind)=>`<button class="bw-person" data-bw="${kind}" data-id="${esc(id)}"><span class="bw-av">${esc(bwInitials(name))}</span><span class="bw-pb"><b>${esc(name)}</b><span>${esc(line)}</span>${bwTiePill(t)}</span></button>`;
  return `<div class="toolrow bw-tools"><div class="chips">${chips.map(([k,l,n])=>`<button class="chip ${!q&&pf===k?"on":""}" data-bw="pf" data-v="${k}" aria-pressed="${!q&&pf===k}">${esc(l)} <span class="cnt">${n}</span></button>`).join("")}</div><span class="sp"></span><input type="search" id="bwPQ" class="bw-q" placeholder="Find a name or town" aria-label="Find a person" value="${esc(BW.pq)}">${bwCan()&&!BW.dbErr?`<button class="btn sm pri" data-bw="off-add">+ Official</button>`:""}</div>
  ${f&&f.peopleAsOf?`<p class="muted small bw-note">Legislators come from the state's own list, last updated ${esc(fmtDate(f.peopleAsOf,true))}. After an election, new members show up when the state updates it.</p>`:""}
  <div class="bw-people">${L.map(x=>card(x.p.id,x.p.n,bwRoleLine(x.p),x.t,"person")).join("")}${OL.map(o=>card(o.id,o.name,[o.role,o.town].filter(Boolean).join(" · "),o,"official")).join("")}</div>
  ${!L.length&&!OL.length?`<p class="empty">${q?"Nobody matches that.":pf==="local"?"No local officials yet. Add mayors, council members and board of education members LEAD works with.":pf==="ties"?"No ties written down yet. Open a person and say who at LEAD knows them.":"Nothing to show."}</p>`:""}
  ${pf==="local"&&bwLead()&&bwCan()&&!BW.dbErr&&FB&&FB.x&&FB.x.getGalaRoster?`<div class="toolrow"><button class="btn sm" data-bw="gala-in">Bring in the gala guest list</button><span class="muted small">Adds the officials from Work the Room, without photos or tables.</span></div>`:""}`;
}
function bwTieFields(t){
  return `<div class="fields bw-plan">
    <div class="f"><label for="bwKnows">Who at LEAD knows them</label><input id="bwKnows" list="bwNames" value="${esc(t.knows||"")}" placeholder="Name"><datalist id="bwNames">${bwNames().map(x=>`<option value="${esc(x)}">`).join("")}</datalist></div>
    <div class="f"><label for="bwStrength">How well</label><select id="bwStrength">${BW_TIE.map(([k,l])=>`<option value="${k}" ${String(t.strength||"")===k?"selected":""}>${esc(l)}</option>`).join("")}</select></div>
    <div class="f"><label for="bwLast">Last time we talked</label><input id="bwLast" type="date" value="${esc(t.last||"")}"></div>
    <div class="f wide"><label for="bwTNotes">Notes</label><textarea id="bwTNotes" style="min-height:60px" placeholder="How we know them, what they care about, what to ask">${esc(t.notes||"")}</textarea></div>
  </div>`;
}
const bwTieValues=()=>({knows:$("#bwKnows").value.trim(),strength:$("#bwStrength").value,last:$("#bwLast").value,notes:$("#bwTNotes").value.trim()});
function bwPersonSheet(pid){
  const p=((BW.feed&&BW.feed.people)||[]).find(x=>x.id===pid);if(!p)return;
  const t=bwTie(pid),can=bwCan()&&!BW.dbErr,cms=Object.entries(p.cm||{}).sort((a,b)=>(a[0]==="ED"?-1:b[0]==="ED"?1:0));
  openSheet(p.n,`<div class="bw-sheet">
    <p class="bw-purpose">${esc([(p.ch==="S"?"State Senator":"State Representative")+", "+bwOrd(p.d)+" district",bwParty(p),p.town,p.title].filter(Boolean).join(" · "))}</p>
    <div class="bw-chips">${cms.map(([c,r])=>`<span class="pill ${c==="ED"?"blue":"grey"}">${esc(bwCommName(c))}${r!=="member"?" ("+esc(r)+")":""}</span>`).join("")}</div>
    <div class="bw-links">${p.phone?`<a class="btn sm" href="tel:${esc(p.phone.replace(/[^\d+]/g,""))}">Office ${esc(p.phone)}</a>`:""}${p.email?`<a class="btn sm" href="mailto:${esc(p.email)}">Email</a>`:p.form?`<a class="btn sm" href="${esc(p.form)}" target="_blank" rel="noopener">Contact form</a>`:""}${p.url?`<a class="btn sm" href="${esc(p.url)}" target="_blank" rel="noopener">Their page</a>`:""}</div>
    <h4 class="bw-sub">LEAD's tie</h4>
    ${can?bwTieFields(t):`<p class="muted small">${t.knows?esc(t.knows)+" knows them.":"No tie written down."}</p>`}
  </div>`,{btns:`${can?`<button class="btn pri" id="bwSave">Save</button>`:""}<button class="btn ghost" data-close="1">Close</button>`});
  const sv=$("#bwSave");if(sv)sv.onclick=async()=>{const ok=await write("bills","p_"+pid,{kind:"tie",pid,name:p.n,...bwTieValues(),updated:todayISO(),by:ME().name||""});if(ok){closeOverlay();toast("Saved.");}};
}
function bwOfficialForm(o){
  const isNew=!o;o=o||{};
  form({title:isNew?"New local official":o.name||"Official",fields:[
    {key:"name",label:"Name",required:true},{key:"role",label:"Role",placeholder:"Mayor, Board of Education chair"},
    {key:"town",label:"City or town",placeholder:"South Windsor"},{key:"level",label:"Level",type:"select",options:[["city","City or town"],["state","State"],["other","Other"]],default:"city"},
    {key:"phone",label:"Office phone"},{key:"email",label:"Office email"},
    {key:"link",label:"Their page",wide:true,placeholder:"https://"},
    {key:"knows",label:"Who at LEAD knows them",placeholder:"Name"},{key:"strength",label:"How well",type:"select",options:BW_TIE},
    {key:"last",label:"Last time we talked",type:"date"},
    {key:"notes",label:"Notes",type:"textarea",rows:3,wide:true}],
    values:o,extra:`<datalist id="bwNames">${bwNames().map(x=>`<option value="${esc(x)}">`).join("")}</datalist>`,
    onSave:async v=>{if(v.link&&!/^https?:\/\//i.test(v.link))v.link="https://"+v.link;return write("bills",o.id||uid("o"),{...v,src:o.src||"",kind:"official",updated:todayISO(),by:ME().name||""});},
    onDelete:isNew?null:()=>remove("bills",o.id)});
  const k=$("#f-knows");if(k)k.setAttribute("list","bwNames");
}
async function bwGalaImport(){
  let data=null;try{data=await FB.x.getGalaRoster();}catch(e){}
  const L=(data&&Array.isArray(data.people))?data.people:[];
  if(!L.length){toast("The gala guest list isn't loaded yet.");return;}
  const norm=s=>String(s||"").toLowerCase().replace(/\b(hon|rep|sen|senator|representative|state|mayor|dr|mr|mrs|ms|jr|sr)\b\.?/g,"").replace(/[^a-z ]/g,"").replace(/\s+/g," ").trim();
  const have=new Set(bwOfficials().map(o=>norm(o.name))),legs=new Map(((BW.feed&&BW.feed.people)||[]).map(p=>[norm(p.n),p]));
  let added=0,matched=0;
  for(const g of L){
    const key=norm(g.name);if(!key)continue;
    const leg=legs.get(key);
    if(leg){matched++;const t=bwTie(leg.id);if(!t.id){await write("bills","p_"+leg.id,{kind:"tie",pid:leg.id,name:leg.n,knows:"",strength:"",last:"",notes:"On the gala guest list.",updated:todayISO(),by:ME().name||""});}continue;}
    if(have.has(key))continue;
    const role=[g.role||g.roleShort||"",g.detail||""].filter(Boolean).join(", ");
    const ok=await write("bills",uid("o"),{kind:"official",name:String(g.name),role,town:g.area||"",level:/senat|represent|state|governor|attorney general|comptroller|treasurer|secretary/i.test(role)?"state":"city",phone:"",email:"",link:"",knows:"",strength:"",last:"",notes:"On the gala guest list.",src:"gala",updated:todayISO(),by:ME().name||""});
    if(!ok)break;have.add(key);added++;
  }
  toast(`Added ${added} official${added===1?"":"s"}${matched?`, matched ${matched} legislator${matched===1?"":"s"}`:""}.`);
}

/* ---------- Who has what ---------- */
function bwOwnersSheet(){
  const groups={},add=(o,x)=>(groups[o||""]=groups[o||""]||[]).push(x);
  bwWatched().forEach(t=>{const b=bwBill(t.bill);if(b)add(t.owner,{k:"bill",id:b.n,n:bwNum(b.n)+" · "+bwShort(b.t,70),d:[(BW_STAGES.find(s=>s[0]===b.stage)||["","Vetoed"])[1],bwNextHearing(b)?"hearing "+fmtDate(bwNextHearing(b)):"",t.testimony?(BW_TESTIFY.find(x=>x[0]===t.testimony)||[])[1]:""].filter(Boolean).join(" · "),lvl:"State"});});
  bwCity().filter(c=>c.status!=="done").forEach(c=>add(c.owner,{k:"city",id:c.id,n:(c.town?c.town+": ":"")+(c.title||"City item"),d:[c.body,c.date?fmtDate(c.date):""].filter(Boolean).join(" · "),lvl:"City"}));
  const keys=Object.keys(groups).sort((a,b)=>a===""?-1:b===""?1:a<b?-1:1);
  openSheet("Who has what",`<div class="bw-sheet">${keys.map(k=>`<h4 class="bw-sub">${k?esc(k):"No owner yet"} <span class="cnt">${groups[k].length}</span></h4><div class="rows">${groups[k].map(x=>`<div class="row" data-bwo="${x.k}" data-id="${esc(x.id)}"><div><div class="n">${esc(x.n)}</div><div class="d">${esc(x.d)}</div></div><div class="r"><span class="pill ${x.lvl==="City"?"sand":"blue"}">${x.lvl}</span></div></div>`).join("")}</div>`).join("")||`<p class="empty">Nothing is on the list yet. Star a bill or add a city item, then put a name on it.</p>`}</div>`);
  document.querySelectorAll("#overlay [data-bwo]").forEach(r=>r.addEventListener("click",()=>{if(r.dataset.bwo==="bill")bwBillSheet(r.dataset.id);else bwCityForm(bwDoc(r.dataset.id));}));
}
function bwHelpSheet(){
  const f=BW.feed||{},c=f.counts||{};
  openSheet("How Bill Watch works",`<div class="bw-sheet bw-help">
    <div class="bw-how"><b>1</b><div><strong>The state side fills itself.</strong><span>Every hour or so on weekdays this page pulls the General Assembly's public files: each education bill, where it stands, and every hearing. Nobody types bills in.</span></div></div>
    <div class="bw-how"><b>2</b><div><strong>Star the bills LEAD follows.</strong><span>Tap ☆ on a bill. Open it to name an owner, say where LEAD stands and track testimony.</span></div></div>
    <div class="bw-how"><b>3</b><div><strong>Watch the hearing clock.</strong><span>Hearings show up with a sign-up date. Sign-up to speak usually closes the day before, so the clock is the point.</span></div></div>
    <div class="bw-how"><b>4</b><div><strong>City items are typed in.</strong><span>Boards of education and councils have no shared feed. Add their meetings by hand under City.</span></div></div>
    <div class="bw-how"><b>5</b><div><strong>Write down who knows whom.</strong><span>Open a legislator or add a local official and say who at LEAD has the tie.</span></div></div>
    <p class="muted small">${c.education!==undefined?`${c.education} of ${c.allBills} bills in the ${bwYear()} session count as education here: anything in the Education, Higher Education or Children's committees that touches schools, plus anything the state indexes under charter schools or school choice. `:""}Who sees this: the owner, executives, coordinators and assistant coordinators.</p>
  </div>`);
}
function bwSourceSheet(){
  const f=BW.feed;if(!f)return;
  openSheet("Where this comes from",`<div class="bw-sheet"><div class="rows">
    <div class="row"><div><div class="n">Last check</div><div class="d">${esc(bwStamp(bwChecked()))} (${esc(bwAgo(bwChecked()))})</div></div></div>
    <div class="row"><div><div class="n">Last time something changed</div><div class="d">${esc(bwStamp(f.checked))}</div></div></div>
    <div class="row"><div><div class="n">Legislator list</div><div class="d">The state's file from ${esc(f.peopleAsOf?fmtDate(f.peopleAsOf,true):"—")}</div></div></div>
    <div class="row"><div><div class="n">In this feed</div><div class="d">${f.bills.length} education bills · ${(f.events||[]).length} committee events · ${(f.people||[]).length} legislators</div></div></div>
  </div><p class="muted small">${esc(f.source||"")}. Checked every hour on weekdays, twice a day on weekends. City items and LEAD's notes are typed in by the team and live in the team database.</p>
  <div class="bw-links"><a class="btn sm" href="https://www.cga.ct.gov/asp/menu/legdownload.asp" target="_blank" rel="noopener">The state's download page</a><button class="btn sm" id="bwReload">Check again now</button></div></div>`);
  const r=$("#bwReload");if(r)r.onclick=async()=>{BW.at=0;await Promise.all([bwLoadFeed(),bwCheckRun()]);closeOverlay();toast("State data checked "+bwAgo(bwChecked())+".");render();};
}

/* ---------- clicks ---------- */
{const bwBind0=bind;bind=function(v){bwBind0(v);bwBind(v);};}
function bwBind(v){
  if(S.tab!=="bills")return;
  bwCount();
  const act={
    tab:el=>{BW.ui.tab=el.dataset.v;bwSaveUi();render();},
    scope:el=>{BW.ui.scope=el.dataset.v;BW.q="";bwSaveUi();render();},
    pf:el=>{BW.ui.pf=el.dataset.v;BW.pq="";bwSaveUi();render();},
    "t-ours":()=>{BW.ui.tab="board";BW.ui.scope="ours";BW.q="";bwSaveUi();render();},
    "t-clock":()=>{BW.ui.tab="clock";bwSaveUi();render();},
    "t-todo":()=>{const L=bwTodo();if(!L.length){BW.ui.tab="clock";bwSaveUi();render();return;}
      openSheet("Testimony to do",`<div class="rows">${L.map(x=>`<div class="row" data-bwo="${x.kind}" data-id="${esc(x.id)}"><div><div class="n">${esc(x.n)}</div><div class="d">${esc(x.owner?"owner "+x.owner:"no owner yet")}</div></div><div class="r"><span class="pill ${daysFromToday(x.date)<=3?"red":"orange"}">${esc(fmtDate(x.date))}</span></div></div>`).join("")}</div>`);
      document.querySelectorAll("#overlay [data-bwo]").forEach(r=>r.addEventListener("click",()=>{if(r.dataset.bwo==="bill")bwBillSheet(r.dataset.id);else bwCityForm(bwDoc(r.dataset.id));}));},
    owners:bwOwnersSheet,help:bwHelpSheet,source:bwSourceSheet,reload:()=>{BW.err="";bwLoadFeed();render();},
    bill:el=>bwBillSheet(el.dataset.id),star:el=>bwStar(el.dataset.id),
    event:el=>bwEventSheet(el.dataset.id),past:()=>{BW.past=!BW.past;render();},
    city:el=>bwCityForm(bwDoc(el.dataset.id)),"city-add":()=>bwCityForm(),
    person:el=>bwPersonSheet(el.dataset.id),official:el=>bwOfficialForm(bwDoc(el.dataset.id)),"off-add":()=>bwOfficialForm(),"gala-in":bwGalaImport
  };
  v.querySelectorAll("[data-bw]").forEach(el=>{const fn=act[el.dataset.bw];if(!fn)return;
    el.addEventListener("click",e=>{if(el.dataset.bw!=="star"&&e.target.closest('[data-bw="star"]'))return;e.stopPropagation();fn(el);});
    if(el.getAttribute("role")==="button")el.addEventListener("keydown",e=>{if(e.target===el&&(e.key==="Enter"||e.key===" ")){e.preventDefault();fn(el);}});});
  const q=v.querySelector("#bwQ");if(q)q.addEventListener("input",()=>{BW.q=q.value;render();});
  const pq=v.querySelector("#bwPQ");if(pq)pq.addEventListener("input",()=>{BW.pq=pq.value;render();});
}
// The top bar's + button adds the thing that fits the tab you're on.
document.addEventListener("click",e=>{if(S.tab!=="bills"||!e.target.closest||!e.target.closest("#addBtn"))return;e.stopPropagation();e.preventDefault();
  if(!bwCan()||BW.dbErr){toast("Your level can't add here.");return;}
  if(BW.ui.tab==="people")bwOfficialForm();else bwCityForm();},true);
