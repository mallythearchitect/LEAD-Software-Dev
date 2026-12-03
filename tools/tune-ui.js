/* ============ Tune-up (Dec 3, 2026): Central hub, one calendar, relatability score ============
   The fourth layer on the hub. It changes what people asked to change after using the apps:
   - The hub's own row is "Central hub". Events is "Find events near me" (a magnifying glass), then
     "See approved events", then "Relatability score" (it was Proposals).
   - Event readiness and Programs are no longer pages of their own. A readiness checklist opens from an
     approved or upcoming event; programs sit on the calendar. Video tracking is gone for now.
   - One calendar (Day, Week, Month) holds meetings, the center's programs and approved events. It is
     on the Central hub above the apps, on the Meetings page and on My role. It takes a calendar file
     (.ics) and can hand one back. Today's numbers count from the same calendar.
   - "Do now" is gone. My role is one section after another: my day, the calendar, tasks.
   - Relatability score: upload what a group sent (or paste a link or the words) and the hub scores it
     out of 16 by LEAD's own rubric, with one reason per point. Submit sends it to the coordinators.
   - Readiness steps are the standard ones, and a step can be added or removed for one event.
   - What gets submitted goes to the people in TU_ROUTE below. Change the levels there.
   - The top bar is lighter: feedback lives in the Ask LEAD button, the top search shows only where it
     filters a list. (The View, the centers and the Saved light moved into the profile menu: js/gate.js.)
   No personal data in here. Nothing is sent anywhere outside the team database. */

const TU={date:"",view:{},busy:false};
const TU_ROUTE={ready:["coord"],score:["coord"]};        // who gets what is submitted, by level. S.settings.routes can override it.
const TU_VIEW_KEY="lead_cal_view",TU_ME_KEY="lead_cal_me",TU_ICS_MAX=300;
const TU_MONTHS=["January","February","March","April","May","June","July","August","September","October","November","December"];
const TU_KINDS={meeting:"Meeting",program:"Program",event:"Event",me:"Only you"};
const tuPad=n=>String(n).padStart(2,"0");
const tuISO=d=>d.getFullYear()+"-"+tuPad(d.getMonth()+1)+"-"+tuPad(d.getDate());
const tuHm=hm=>{if(!hm)return "";const [h,m]=hm.split(":").map(Number);return (h%12||12)+":"+tuPad(m||0)+(h<12?" AM":" PM");};
function tuHash(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))>>>0;return h.toString(36);}
function tuStore(key,val){try{if(val===undefined){const v=localStorage.getItem(key);return v?JSON.parse(v):null;}localStorage.setItem(key,JSON.stringify(val));}catch(e){}return null;}

/* ---------- 1. names, and the two pages that stopped being pages ---------- */
TITLES.events="Find events near me";TITLES.approved="See approved events";TITLES.proposals="Relatability score";
PAGE_CONTEXT.events="What's coming up around you";PAGE_CONTEXT.approved="Events LEAD said yes to";PAGE_CONTEXT.proposals="How well a request fits LEAD";
IC.events='<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>';
(function tuNames(){
  const set=(id,desc)=>{const a=appById(id);if(a)a.desc=desc;};
  set("events","Search what's coming up near you: where to show up and where LEAD can set up a table.");
  set("approved","Events LEAD said yes to. Each one opens its readiness checklist.");
  set("proposals","Upload what a group sent and get a score out of 16, with the reasons.");
  set("meetings","The calendar of meetings and programs, and the notes from each meeting.");
  const strip=document.getElementById("appStrip");
  if(strip)[["events",TITLES.events],["approved",TITLES.approved],["proposals",TITLES.proposals]].forEach(([id,l])=>{const b=strip.querySelector(`[data-tab="${id}"]`);if(!b)return;if(b.firstChild&&b.firstChild.nodeType===3)b.firstChild.nodeValue=l+" ";else b.prepend(l+" ");});
})();
{const ok0=tabOK;tabOK=function(t){return t==="programs"?false:ok0(t);};}
{const go0=go;go=function(tab,keep){
  if(tab==="programs"){TU.date=todayISO();tab="home";}
  if(tab==="ready"&&!(S.rd&&S.rd.open&&rdDoc(S.rd.open)))tab=tabOK("approved")?"approved":"home";
  return go0(tab,keep);};}
{const r0=rReady;rReady=function(){if(S.rd&&S.rd.open&&rdDoc(S.rd.open))return r0();setTimeout(()=>{if(S.tab==="ready")go("approved");},0);return "";};}

/* ---------- 2. where a submitted thing goes ---------- */
function tuRouteTo(kind){const st=((S.settings||{}).routes||{})[kind],roles=Array.isArray(st)&&st.length?st:(TU_ROUTE[kind]||["coord"]);
  return (TM.directory||[]).filter(p=>roles.includes(p.role)&&p.id!==tmMe());}
async function tuSend(kind,text){const x=tmX();let sent=0;if(x){for(const p of tuRouteTo(kind)){try{await x.sendMessage(p,text);sent++;}catch(e){}}}return sent;}
const tuSentNote=n=>n?`Sent to ${n} coordinator${n===1?"":"s"}.`:"Saved and logged in Activity. No coordinator has signed in yet to message.";

/* ---------- 3. what is on the calendar ---------- */
const tuMeKey=()=>TU_ME_KEY+":"+(tmMe()||"me");
function tuMeItems(){const L=tuStore(tuMeKey());return Array.isArray(L)?L:[];}
let TU_NOW=null;                                           // one look-up per redraw: approved events and my own items
function tuData(){if(TU_NOW)return TU_NOW;TU_NOW={ev:tabOK("events")?allE().filter(e=>e.date&&tmApproved(e)):[],me:tuMeItems()};Promise.resolve().then(()=>{TU_NOW=null;});return TU_NOW;}
function tuItemsOn(d){
  const out=[],key=t=>tm24(t)||"99:99",short=t=>t&&tm24(t)?tmClock(t):"",D=tuData();
  if(tabOK("meetings"))S.meetings.forEach(m=>{if(m.date!==d)return;const k=m.kind==="program"?"program":"meeting";
    out.push({k,s:key(m.time),t:short(m.time),n:m.title||TU_KINDS[k],sub:[m.where,m.with?"with "+m.with:""].filter(Boolean).join(" · "),attr:`data-tm="mtg" data-id="${esc(m.id)}"`});});
  let progs=[];try{progs=ctrOn(d);}catch(e){}
  progs.forEach(p=>out.push({k:"program",s:p.start||"99:98",t:ctrStart(p),n:p.short||p.name,sub:p.name&&p.name!==p.short?p.name:"",attr:`data-ctr="${esc(p.id)}" data-d="${d}"`}));
  S.sessions.forEach(x=>{if(x.date!==d)return;if(progs.some(p=>p.name===x.program||p.short===x.program))return;
    out.push({k:"program",s:"99:97",t:"",n:[x.program,x.topic].filter(Boolean).join(": ")||"Class",sub:[+x.participants?x.participants+" people":"",x.where].filter(Boolean).join(" · "),attr:`data-act="ses-open" data-id="${esc(x.id)}"`});});
  D.ev.forEach(e=>{if(!(e.date===d||(e.end_date&&e.date<=d&&e.end_date>=d)))return;
    out.push({k:"event",s:key(e.time),t:short(e.time),n:e.name||"Event",sub:townOf(e)||"",attr:`data-open="${esc(e.id)}"`});});
  D.me.forEach(x=>{if(x.date!==d)return;out.push({k:"me",s:key(x.time),t:short(x.time),n:x.title||"Busy",sub:x.where||"",attr:`data-tu="me-open" data-id="${esc(x.id)}"`});});
  return out.sort((a,b)=>a.s<b.s?-1:a.s>b.s?1:0);
}
tmProgramsOn=function(d){return tuItemsOn(d).filter(x=>x.k==="program").map(x=>({n:x.n,t:x.t,k:"Program"}));};
{const up0=tmUpcoming;tmUpcoming=function(){return up0().filter(m=>m.kind!=="program");};}

/* ---------- 4. the calendar: Day, Week, Month ---------- */
function tuView(where){
  if(!TU.view._read){TU.view=tuStore(TU_VIEW_KEY)||{};TU.view._read=1;}
  const v=TU.view[where];return ["day","week","month"].includes(v)?v:(where==="meetings"?"month":"week");
}
function tuCal(where){
  const t0=todayISO(),cur=TU.date||t0,view=tuView(where),d0=parseISO(cur),can=S.canWrite!==false&&tabOK("meetings");
  const chip=x=>`<button type="button" class="tu-chip k-${x.k}" ${x.attr} title="${esc((x.t?x.t+" · ":"")+x.n)}">${x.t?`<span class="t">${esc(x.t.replace(":00",""))}</span>`:""}<span class="n">${esc(x.n)}</span></button>`;
  let label="",body="";
  if(view==="month"){
    const y=d0.getFullYear(),m=d0.getMonth(),first=y+"-"+tuPad(m+1)+"-01",lead=parseISO(first).getDay(),start=addDays(first,-lead),weeks=Math.ceil((lead+new Date(y,m+1,0).getDate())/7);
    label=TU_MONTHS[m]+" "+y;let cells="";
    for(let i=0;i<weeks*7;i++){const d=addDays(start,i),its=tuItemsOn(d);
      cells+=`<div class="tu-cell${d.slice(0,7)===first.slice(0,7)?"":" out"}${d===t0?" today":""}${its.length?" has":""}" data-tu="cal-day" data-d="${d}" role="button" tabindex="0" aria-label="${esc(fmtDate(d))}${its.length?", "+its.length+" on the calendar":""}"><span class="tu-dn">${+d.slice(8)}</span><span class="tu-its">${its.slice(0,3).map(chip).join("")}</span>${its.length>3?`<span class="tu-more">+${its.length-3} more</span>`:""}</div>`;}
    body=`<div class="tu-mo"><div class="tu-dow" aria-hidden="true">${DOW.map(x=>`<span>${x}</span>`).join("")}</div><div class="tu-grid">${cells}</div></div>`;
  }else if(view==="week"){
    const ws=weekKey(cur),we=addDays(ws,6),a=parseISO(ws),b=parseISO(we);
    label=MON[a.getMonth()]+" "+a.getDate()+" – "+(a.getMonth()===b.getMonth()?"":MON[b.getMonth()]+" ")+b.getDate()+", "+b.getFullYear();
    body=`<div class="tu-wk">${Array.from({length:7},(_,i)=>{const d=addDays(ws,i),x=parseISO(d),its=tuItemsOn(d);
      return `<div class="tu-col${d===t0?" today":""}"><button type="button" class="tu-col-h" data-tu="cal-day" data-d="${d}" aria-label="${esc(fmtDate(d))}"><small>${DOW[x.getDay()]}</small><b>${x.getDate()}</b></button><div class="tu-col-b">${its.slice(0,6).map(chip).join("")}${its.length>6?`<button type="button" class="tu-more" data-tu="cal-day" data-d="${d}">+${its.length-6} more</button>`:""}${its.length?"":`<span class="tu-none">—</span>`}</div></div>`;}).join("")}</div>`;
  }else{
    const its=tuItemsOn(cur);label=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"][d0.getDay()]+", "+MON[d0.getMonth()]+" "+d0.getDate()+(cur===t0?" · Today":"");
    body=`<div class="tu-day">${its.map(x=>`<button type="button" class="tu-row k-${x.k}" ${x.attr}><span class="t">${esc(x.t||"All day")}</span><span class="b"><b>${esc(x.n)}</b>${x.sub?`<small>${esc(x.sub)}</small>`:""}</span><span class="tu-kind">${TU_KINDS[x.k]}</span></button>`).join("")||`<p class="empty">Nothing on the calendar this day.</p>`}</div>`;
  }
  const seg=[["day","Day"],["week","Week"],["month","Month"]].map(([k,l])=>`<button type="button" data-tu="cal-view" data-v="${k}" data-w="${where}" aria-pressed="${view===k}">${l}</button>`).join("");
  return `<section class="sec tu-cal" data-view="${view}" data-where="${where}" aria-label="Calendar">
    <div class="tu-cal-h"><h2>Calendar</h2><span class="tu-range" aria-live="polite">${esc(label)}</span><span class="sp"></span>
      <div class="tu-nav"><button type="button" data-tu="cal-prev" data-w="${where}" aria-label="Earlier">‹</button><button type="button" class="t" data-tu="cal-today" data-w="${where}" data-keep="1">Today</button><button type="button" data-tu="cal-next" data-w="${where}" aria-label="Later">›</button></div>
      <div class="tu-seg" role="group" aria-label="Calendar view">${seg}</div></div>
    ${body}
    <div class="tu-cal-f"><span class="tu-leg">${["meeting","program","event","me"].filter(k=>k!=="me"||tuData().me.length).map(k=>`<span class="k-${k}"><i></i>${TU_KINDS[k]}</span>`).join("")}</span><span class="sp"></span>${can?`<button type="button" class="btn sm pri" data-tu="cal-add" data-w="${where}">+ Add</button>`:""}<button type="button" class="btn sm" data-tu="ics">Calendar file</button></div>
  </section>`;
}
function tuCalGo(where,fn){fn();tuStore(TU_VIEW_KEY,{...TU.view,_read:undefined});render();}
function tuCalShow(){const el=document.querySelector(".tu-cal");if(el)el.scrollIntoView({block:"start",behavior:"smooth"});}

/* ---------- 5. calendar files (.ics): in and out ---------- */
const TU_TZ={"Eastern Standard Time":"America/New_York","Central Standard Time":"America/Chicago","Mountain Standard Time":"America/Denver","Pacific Standard Time":"America/Los_Angeles","UTC":"UTC","GMT Standard Time":"Europe/London"};
function tuTzOffset(ms,tz){
  const f=new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}),p={};
  f.formatToParts(new Date(ms)).forEach(x=>{p[x.type]=+x.value;});
  return (Date.UTC(p.year,p.month-1,p.day,p.hour%24,p.minute,p.second)-ms)/60000;
}
function tuIcsProp(line){
  let i=-1,q=false;for(let j=0;j<line.length;j++){const c=line[j];if(c==='"')q=!q;else if(c===":"&&!q){i=j;break;}}
  if(i<0)return null;const head=line.slice(0,i).split(";"),params={};
  head.slice(1).forEach(p=>{const k=p.indexOf("=");if(k>0)params[p.slice(0,k).toUpperCase()]=p.slice(k+1).replace(/^"|"$/g,"");});
  return {name:head[0].trim().toUpperCase(),params,value:line.slice(i+1)};
}
const tuIcsText=s=>String(s||"").replace(/\\n/gi,"\n").replace(/\\([,;\\])/g,"$1").trim();
function tuIcsDate(value,params){
  const m=String(value||"").trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);if(!m)return null;
  const [,Y,Mo,D,h,mi,,z]=m;
  if(h===undefined||(params||{}).VALUE==="DATE")return {date:`${Y}-${Mo}-${D}`,hm:"",allDay:true};
  let tz=z?"UTC":((params||{}).TZID||"");tz=TU_TZ[tz]||tz;
  if(tz){try{const guess=Date.UTC(+Y,+Mo-1,+D,+h,+mi);let inst=guess-tuTzOffset(guess,tz)*60000;inst=guess-tuTzOffset(inst,tz)*60000;
    const L=new Date(inst);return {date:tuISO(L),hm:tuPad(L.getHours())+":"+tuPad(L.getMinutes()),allDay:false};}catch(e){}}
  return {date:`${Y}-${Mo}-${D}`,hm:`${h}:${mi}`,allDay:false};
}
function tuIcsExpand(start,rule,from,to,max){
  const R={};String(rule||"").split(";").forEach(p=>{const i=p.indexOf("=");if(i>0)R[p.slice(0,i).toUpperCase()]=p.slice(i+1);});
  const freq=(R.FREQ||"").toUpperCase(),step=Math.max(1,+R.INTERVAL||1),count=+R.COUNT||0,DAYS=["SU","MO","TU","WE","TH","FR","SA"];
  const until=R.UNTIL&&R.UNTIL.length>=8?R.UNTIL.slice(0,4)+"-"+R.UNTIL.slice(4,6)+"-"+R.UNTIL.slice(6,8):"",end=until&&until<to?until:to;
  const out=[],s=parseISO(start);let n=0;
  const push=d=>{n++;if((count&&n>count)||d>end)return false;if(d>=from)out.push(d);return out.length<max;};
  if(freq==="DAILY"){for(let d=start,i=0;i<5000;i++,d=addDays(d,step))if(!push(d))break;}
  else if(freq==="WEEKLY"){
    const by=(R.BYDAY?R.BYDAY.split(",").map(x=>DAYS.indexOf(x.trim().slice(-2).toUpperCase())).filter(x=>x>=0):[s.getDay()]).sort((a,b)=>a-b);
    let wk=addDays(start,-s.getDay());
    outer:for(let i=0;i<1500;i++,wk=addDays(wk,7*step)){if(wk>end)break;for(const dow of by){const d=addDays(wk,dow);if(d<start)continue;if(!push(d))break outer;}}
  }
  else if(freq==="MONTHLY"){
    let y=s.getFullYear(),m=s.getMonth();
    const bd=R.BYDAY?R.BYDAY.split(",").map(x=>{const mm=x.trim().toUpperCase().match(/^(-?\d)?(SU|MO|TU|WE|TH|FR|SA)$/);return mm?{n:+(mm[1]||0),dow:DAYS.indexOf(mm[2])}:null;}).filter(Boolean):null;
    const bmd=R.BYMONTHDAY?R.BYMONTHDAY.split(",").map(Number).filter(Boolean):null,pos=+R.BYSETPOS||0;
    outer:for(let i=0;i<600;i++){
      const dim=new Date(y,m+1,0).getDate();let days=[];
      if(bd&&bd.length){bd.forEach(b=>{const all=[];for(let d=1;d<=dim;d++)if(new Date(y,m,d).getDay()===b.dow)all.push(d);
          if(b.n>0){if(all[b.n-1])days.push(all[b.n-1]);}else if(b.n<0){if(all[all.length+b.n])days.push(all[all.length+b.n]);}else days.push(...all);});
        days.sort((a,b)=>a-b);if(pos){const pick=pos>0?days[pos-1]:days[days.length+pos];days=pick?[pick]:[];}}
      else if(bmd&&bmd.length){bmd.forEach(d=>{const x=d>0?d:dim+d+1;if(x>=1&&x<=dim)days.push(x);});days.sort((a,b)=>a-b);}
      else if(s.getDate()<=dim)days=[s.getDate()];
      for(const d of days){const iso=y+"-"+tuPad(m+1)+"-"+tuPad(d);if(iso<start)continue;if(!push(iso))break outer;}
      m+=step;y+=Math.floor(m/12);m%=12;if(y+"-"+tuPad(m+1)+"-01">end)break;
    }
  }
  else if(freq==="YEARLY"){for(let i=0;i<80;i++){const y=s.getFullYear()+i*step,d=y+"-"+tuPad(s.getMonth()+1)+"-"+tuPad(s.getDate());if(y+"-01-01">end)break;const x=parseISO(d);if(x&&x.getMonth()===s.getMonth()){if(!push(d))break;}}}
  else push(start);
  return out;
}
function tuIcsRead(text,from,to){
  const lines=String(text||"").replace(/\r\n?/g,"\n").replace(/\n[ \t]/g,"").split("\n"),evs=[];let cur=null,depth=0;
  for(const ln of lines){const u=ln.trim().toUpperCase();
    if(u==="BEGIN:VEVENT"){cur={ex:[]};depth=0;continue;}
    if(u==="END:VEVENT"){if(cur)evs.push(cur);cur=null;continue;}
    if(!cur)continue;
    if(u.startsWith("BEGIN:")){depth++;continue;}if(u.startsWith("END:")){depth=Math.max(0,depth-1);continue;}if(depth)continue;
    const p=tuIcsProp(ln);if(!p)continue;
    if(p.name==="SUMMARY")cur.title=tuIcsText(p.value);
    else if(p.name==="LOCATION")cur.where=tuIcsText(p.value);
    else if(p.name==="DESCRIPTION")cur.notes=tuIcsText(p.value).slice(0,600);
    else if(p.name==="UID")cur.uid=p.value.trim();
    else if(p.name==="DTSTART")cur.start=tuIcsDate(p.value,p.params);
    else if(p.name==="DTEND")cur.end=tuIcsDate(p.value,p.params);
    else if(p.name==="RRULE")cur.rule=p.value.trim();
    else if(p.name==="EXDATE")p.value.split(",").forEach(v=>{const d=tuIcsDate(v,p.params);if(d)cur.ex.push(d.date);});
    else if(p.name==="RECURRENCE-ID"){const d=tuIcsDate(p.value,p.params);cur.rid=d?d.date:"x";}
    else if(p.name==="STATUS")cur.status=p.value.trim().toUpperCase();
  }
  const skip={};evs.forEach(e=>{if(e.rid&&e.uid)(skip[e.uid]=skip[e.uid]||new Set()).add(e.rid);});
  const out=[];let repeats=0,found=0;
  for(const e of evs){
    if(!e.start)continue;found++;if(e.status==="CANCELLED")continue;
    const base={title:(e.title||"(no title)").slice(0,140),where:(e.where||"").slice(0,200),notes:e.notes||"",time:e.start.allDay?"":tuHm(e.start.hm),ends:e.end&&!e.end.allDay&&e.end.date===e.start.date?tuHm(e.end.hm):""};
    let dates=[e.start.date];
    if(e.rule&&!e.rid){dates=tuIcsExpand(e.start.date,e.rule,from,to,TU_ICS_MAX).filter(d=>!e.ex.includes(d)&&!(skip[e.uid]&&skip[e.uid].has(d)));if(dates.length>1)repeats++;}
    else if(e.start.allDay&&e.end&&e.end.allDay&&e.end.date>addDays(e.start.date,1)){dates=[];for(let d=e.start.date;d<e.end.date&&dates.length<31;d=addDays(d,1))dates.push(d);}
    dates.forEach(d=>{if(d<from||d>to)return;out.push({...base,date:d,id:"ics_"+tuHash((e.uid||base.title)+"|"+d+"|"+base.time)});});
  }
  const seen=new Set(),uniq=out.filter(x=>seen.has(x.id)?false:(seen.add(x.id),true)).sort((a,b)=>(a.date+(tm24(a.time)||"99"))<(b.date+(tm24(b.time)||"99"))?-1:1);
  return {items:uniq.slice(0,TU_ICS_MAX),found,repeats,cut:uniq.length>TU_ICS_MAX};
}
function tuIcsMake(){
  const t0=addDays(todayISO(),-30),stamp=new Date().toISOString().replace(/[-:]/g,"").slice(0,15)+"Z",fold=s=>s.replace(/(.{70})(?=.)/g,"$1\r\n "),tx=s=>String(s||"").replace(/\\/g,"\\\\").replace(/\n/g,"\\n").replace(/([,;])/g,"\\$1");
  const L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//LEAD//Central hub//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:LEAD"];let n=0;
  const add=(id,title,date,time,where,notes)=>{const d=date.replace(/-/g,""),hm=tm24(time);n++;
    L.push("BEGIN:VEVENT","UID:"+id+"@lead-hub","DTSTAMP:"+stamp);
    if(hm){const [h,m]=hm.split(":").map(Number),e=new Date(2000,0,1,h,m+60);L.push("DTSTART:"+d+"T"+tuPad(h)+tuPad(m)+"00","DTEND:"+d+"T"+tuPad(e.getHours())+tuPad(e.getMinutes())+"00");}
    else L.push("DTSTART;VALUE=DATE:"+d,"DTEND;VALUE=DATE:"+addDays(date,1).replace(/-/g,""));
    L.push(fold("SUMMARY:"+tx(title)));if(where)L.push(fold("LOCATION:"+tx(where)));if(notes)L.push(fold("DESCRIPTION:"+tx(String(notes).slice(0,500))));L.push("END:VEVENT");};
  if(tabOK("meetings"))S.meetings.forEach(m=>{if(m.date&&m.date>=t0)add(m.id,m.title||"Meeting",m.date,m.time,m.where,m.notes);});
  if(tabOK("events"))allE().forEach(e=>{if(e.date&&e.date>=t0&&tmApproved(e))add(e.id,e.name||"Event",e.date,e.time,[e.venue,townOf(e)].filter(Boolean).join(", "),"");});
  L.push("END:VCALENDAR");return {text:L.join("\r\n")+"\r\n",n};
}
function tuDownload(name,text,type){const a=document.createElement("a"),u=URL.createObjectURL(new Blob([text],{type:type||"text/plain"}));a.href=u;a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(u);a.remove();},800);}
function tuIcsMine(){const me=tmMe();return S.meetings.filter(m=>m.src==="ics"&&(!me||m.by===me));}
function tuIcsSheet(found){
  const team=S.canWrite!==false&&tabOK("meetings"),mineN=tuMeItems().length,teamN=tuIcsMine().length;
  let inner;
  if(found){const L=found.items,a=L[0],b=L[L.length-1];
    inner=L.length?`<div class="tu-ics">
      <p class="tu-big"><b>${L.length}</b> item${L.length===1?"":"s"} from ${esc(fmtDate(a.date))} to ${esc(fmtDate(b.date,true))}${found.repeats?` · ${found.repeats} repeat${found.repeats===1?"s":""}`:""}${found.cut?` · only the first ${TU_ICS_MAX}`:""}</p>
      <div class="rows tu-ics-l">${L.slice(0,6).map(x=>`<div class="row static"><div><div class="n">${esc(x.title)}</div><div class="d">${esc(x.where||"")}</div></div><div class="r">${esc(fmtDate(x.date)+(x.time?" · "+x.time:""))}</div></div>`).join("")}${L.length>6?`<p class="small muted" style="margin:8px 2px 0">and ${L.length-6} more</p>`:""}</div>
      <h3>Who should see these?</h3>
      <div class="tu-pick" role="radiogroup" aria-label="Who should see these">
        <label><input type="radio" name="tuIcsTo" value="me" checked><span><b>Only me</b><small>Stays on this device. Nobody else sees it.</small></span></label>
        ${team?`<label><input type="radio" name="tuIcsTo" value="meeting"><span><b>My team, as meetings</b><small>Everyone at your center sees them.</small></span></label>
        <label><input type="radio" name="tuIcsTo" value="program"><span><b>My team, as programs</b><small>Classes and programs at the center. Everyone sees them.</small></span></label>`:""}
      </div>
      <p class="note tu-warn" id="tuIcsWarn" hidden>Your team will see every item in this file. Don't add a personal calendar this way.</p></div>`
      :`<div class="tu-ics"><p class="empty">No items between now and ${esc(fmtDate(addDays(todayISO(),180),true))} in that file. (${found.found} found in all.)</p></div>`;
    openSheet("Add these to the calendar?",inner,{btns:`${L.length?`<button class="btn pri" id="tuIcsGo">Add ${L.length} to the calendar</button>`:""}<button class="btn ghost" data-close="1">Cancel</button>`});
    const ov=$("#overlay");ov.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeOverlay));
    ov.querySelectorAll('input[name="tuIcsTo"]').forEach(r=>r.addEventListener("change",()=>{const w=$("#tuIcsWarn");if(w)w.hidden=r.value==="me"||!r.checked;}));
    const goB=$("#tuIcsGo");if(goB)goB.addEventListener("click",async()=>{const to=(ov.querySelector('input[name="tuIcsTo"]:checked')||{}).value||"me";goB.disabled=true;goB.textContent="Adding…";await tuIcsAdd(L,to);});
    return;
  }
  inner=`<div class="tu-ics">
    <label class="tu-drop"><input type="file" id="tuIcsFile" accept=".ics,.ical,.ifb,text/calendar"><b>Choose a calendar file</b><small>The file name ends in .ics. Google, Outlook and Apple calendars can all save one.</small></label>
    <details class="tu-how"><summary>How do I get that file?</summary>
      <p><b>Google Calendar</b> (on a computer): Settings → Import &amp; export → Export. Open the .zip it gives you; the .ics files are inside.</p>
      <p><b>Outlook</b>: File → Save Calendar, or on the web: Settings → Calendar → Shared calendars → Publish, then download the ICS link.</p>
      <p><b>Apple Calendar</b> (Mac): pick the calendar, then File → Export → Export.</p>
      <p>A calendar <i>link</i> can't be read from here; the other site blocks it. Download the file, then choose it.</p></details>
    <h3>Take LEAD's calendar with you</h3>
    <p class="small muted">A file of the meetings, programs and approved events here, for your own calendar app.</p>
    <button class="btn" id="tuIcsOut">Download LEAD's calendar</button>
    ${mineN||teamN?`<h3>What you added from a file</h3>
    ${mineN?`<div class="tu-rm"><span>${mineN} only you see</span><button class="btn sm" data-tu-rm="me">Remove</button></div>`:""}
    ${teamN?`<div class="tu-rm"><span>${teamN} your team sees</span><button class="btn sm" data-tu-rm="team">Remove</button></div>`:""}`:""}
  </div>`;
  openSheet("Calendar file",inner);
  const ov=$("#overlay");ov.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeOverlay));
  $("#tuIcsFile").addEventListener("change",async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;
    try{const txt=await f.text();if(!/BEGIN:VCALENDAR/i.test(txt)){toast("That isn't a calendar file. Its name should end in .ics.");return;}
      tuIcsSheet(tuIcsRead(txt,addDays(todayISO(),-7),addDays(todayISO(),180)));}
    catch(er){toast("Couldn't read that file: "+((er&&er.message)||er));}});
  $("#tuIcsOut").addEventListener("click",()=>{const f=tuIcsMake();if(!f.n){toast("Nothing on the calendar to download yet.");return;}tuDownload("LEAD calendar.ics",f.text,"text/calendar");toast(`Downloaded ${f.n} item${f.n===1?"":"s"}. Open the file to add them to your calendar.`);});
  ov.querySelectorAll("[data-tu-rm]").forEach(b=>b.addEventListener("click",async()=>{b.disabled=true;
    if(b.dataset.tuRm==="me"){tuStore(tuMeKey(),[]);toast("Removed from your calendar.");}
    else{const L=tuIcsMine();let n=0;for(const m of L){if(await remove("meetings",m.id))n++;}S.meetings=S.meetings.filter(m=>!L.some(x=>x.id===m.id));if(n)tmLog("meeting",`removed ${n} calendar item${n===1?"":"s"} added from a file`);toast(`Removed ${n} of ${L.length}.`);}
    closeOverlay();render();}));
}
async function tuIcsAdd(L,to){
  if(to==="me"){const cur=tuMeItems(),ids=new Set(cur.map(x=>x.id)),add=L.filter(x=>!ids.has(x.id)).map(x=>({...x,src:"ics"}));
    tuStore(tuMeKey(),[...cur,...add].slice(-600));closeOverlay();render();toast(add.length?`Added ${add.length}. Only you see them, on this device.`:"Those were already on your calendar.");tuCalShow();return;}
  const have=new Set(S.meetings.map(m=>m.id)),todo=L.filter(x=>!have.has(x.id));let n=0;
  for(let i=0;i<todo.length;i+=8){const res=await Promise.all(todo.slice(i,i+8).map(x=>write("meetings",x.id,{title:x.title,date:x.date,time:x.time,ends:x.ends||"",where:x.where,notes:x.notes,with:"",kind:to==="program"?"program":"",mine:false,src:"ics",by:tmMe(),createdAt:todayISO()})));
    const ok=res.filter(Boolean).length;n+=ok;if(!ok)break;}
  closeOverlay();if(n)tmLog("meeting",`added ${n} ${to==="program"?"program":"meeting"}${n===1?"":"s"} from a calendar file`);
  render();toast(n?`Added ${n} for your team.${todo.length-n?` ${todo.length-n} couldn't be saved.`:""}`:todo.length?"Couldn't save those.":"Those were already on the calendar.");tuCalShow();
}
function tuMeSheet(id){const x=tuMeItems().find(y=>y.id===id);if(!x)return;
  openSheet(x.title||"Busy",`<div class="ms"><div class="ms-top"><span class="ev-em big">📌</span><div><div class="ms-when">${esc(tmWhen(x.date,x.time))}${x.ends?" – "+esc(x.ends):""}</div><div class="muted small">${esc(x.where||"")}</div></div></div>${x.notes?`<h3>Notes</h3><p class="ms-notes">${esc(x.notes)}</p>`:""}<p class="muted small" style="margin-top:12px">Only you see this, on this device. It came from a calendar file.</p></div>`,
    {btns:`<button class="btn" id="tuMeDel">Remove</button><button class="btn ghost" data-close="1">Close</button>`});
  $("#overlay").querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeOverlay));
  $("#tuMeDel").addEventListener("click",()=>{tuStore(tuMeKey(),tuMeItems().filter(y=>y.id!==id));closeOverlay();render();});
}

/* ---------- 6. the Central hub, My role, Meetings: one section after another ---------- */
tmDoNowBlock=function(){return "";};
tmTodayPanel=function(){
  const st=S.settings||{},goal=st.sigGoal||500,sg=sigTotals(),pct=Math.min(1,sg.all/goal),t0=todayISO();
  const its=tuItemsOn(t0),mt=its.filter(x=>x.k==="meeting"||x.k==="me"),pr=its.filter(x=>x.k==="program"),inn=tmInToday(),plus=tmSigsToday();
  const line=L=>esc(L.slice(0,2).map(x=>(x.t?x.t.replace(":00","")+" ":"")+x.n).join(" · "))+(L.length>2?` +${L.length-2}`:"");
  const cal=h=>h.replace('data-tm="tu-cal"','data-tu="cal-today"'),cards=[];
  cards.push(tmMetric({l:"Signatures so far",v:`${sg.all}<small> / ${goal}</small>`,s:`<span class="th-bar"><i style="width:${(pct*100).toFixed(1)}%"></i></span>${plus?`+${plus} logged today`:"as of today"}`,go:tabOK("team")?"team":"today",tc:"blue"}));
  if(tabOK("meetings"))cards.push(cal(tmMetric({l:"Meetings today",v:mt.length,s:mt.length?line(mt):"Nothing on the calendar",act:"tu-cal",tc:"orange"})));
  if(tabOK("events")){const ne=tmNextEvent(),d=ne?parseISO(ne.date):null,dn=ne?daysFromToday(ne.date):null;
    cards.push(tmMetric({l:dn!==null&&dn<0?"Happening now":"Next event",v:ne?esc(dn<=0?"Today":dn===1?"Tomorrow":MON[d.getMonth()]+" "+d.getDate()):"—",s:ne?esc((ne.name||"Event")+(ne.time?" · "+ne.time:"")+" · "+townOf(ne)+(dn<0&&ne.end_date?" · through "+fmtDate(ne.end_date):"")):"Nothing on the calendar yet",act:ne?"ev-next":"",go:ne?"":"events",tc:"gold"}));}
  cards.push(cal(tmMetric({l:"Programs today",v:pr.length,s:pr.length?line(pr):"No classes or programs on the calendar today",act:"tu-cal",tc:"green"})));
  cards.push(tmMetric({l:"In the office",v:tmX()?inn.length:"—",s:tmX()?(inn.length?esc(inn.slice(0,4).map(p=>(p.name||"").split(/\s+/)[0]).join(", "))+(inn.length>4?` +${inn.length-4}`:""):"Nobody checked in yet")+` · <u>${tmAmIn()?"Check out":"I'm in today"}</u>`:"Check-ins work on the team site",act:tmX()?(tmAmIn()?"out":"in"):"",tc:"gold"}));
  let byc="";
  if(FB&&tmLeadish()){const m=tmSigsByCenter(),keys=Object.keys(m).filter(Boolean).sort((a,b)=>m[b]-m[a]);
    if(keys.length>1)byc=`<div class="th-byc" aria-label="Signatures by center"><span class="l">By center</span>${keys.map(k=>`<span><b class="num">${m[k]}</b> ${esc(tmCenterName(k))}</span>`).join("")}</div>`;}
  return `<section class="th-today" aria-label="Today">
    <div class="th-h"><h2>Today</h2><span class="meta">${esc(FB?FB.centerLabel||"":"")}${tmDemo()?` <span class="pill sand">Demo data</span>`:""}</span><span class="sp"></span>${tabOK("today")?`<button class="btn sm" data-go2="today">Open Today</button>`:""}</div>
    <div class="th-ms">${cards.join("")}</div>${byc}
  </section>`;
};
tmCampaign=function(){
  return `${tmTodayPanel()}${tuCal("home")}${phOn()?phHomeLinks():`<div class="th-secs2">${TM_SECTIONS.map(tmSectionBlock).join("")}</div>`}`;
};
tmRole=function(){
  const t0=todayISO(),ws=weekStart(),we=addDays(ws,6),up=tabOK("meetings")?tmUpcoming():[];
  const myNx=up.find(tmMine)||null,nx=myNx||up[0]||null;
  const own=S.tasks.filter(t=>t.section==="My role"&&t.status!=="done"),teamOpen=S.tasks.filter(t=>t.section!=="My role"&&t.status!=="done");
  const mine=(own.length?own:teamOpen).map(t=>({...t,_x:taskDue(t)})).sort((a,b)=>(a._x.date||"9")<(b._x.date||"9")?-1:1);
  const dueNow=mine.filter(t=>t._x.days!==null&&t._x.days<=0).length,cards=[];
  if(tabOK("meetings")){const day=nx?tmWhen(nx.date,""):"";cards.push(tmMetric({l:myNx?"My next meeting":"Next team meeting",v:nx?esc(nx.time?tmClock(nx.time):day):"—",s:nx?esc((nx.title||"Meeting")+(nx.time?" · "+day:"")):"Nothing scheduled",go:"meetings",tc:"orange"}));}
  cards.push(tmMetric({l:own.length?"My tasks":"Open tasks",v:mine.length,s:dueNow?`<span class="late">${dueNow} due today or late</span>`:own.length?"open, in My role":"at your center · yours show here once you add some",go:tabOK("tasks")?"tasks":"",tc:"blue"}));
  if(tabOK("hours")){const hw=S.hours.filter(x=>x.date>=ws&&x.date<=we).reduce((a,x)=>a+(+x.hours||0),0),ui=uninvoiced();
    cards.push(tmMetric({l:"Hours this week",v:Math.round(hw*10)/10,s:FB&&FB.owner?`${ui.h}h not invoiced yet ($${ui.amt})`:(hw?"logged by you":"Log your hours in Hours"),go:"hours",tc:"slate"}));}
  cards.push(tmMetric({l:"Today",v:esc(fmtDate(t0)),s:tmX()?(tmAmIn()?"You're checked in · <u>Check out</u>":"<u>I'm in the office today</u>"):"",act:tmX()?(tmAmIn()?"out":"in"):"",tc:"gold"}));
  const tiles=tmApps([...TM_ROLE_APPS,"tasks","center","sig"]);
  const tl=FB&&FB.owner?S.playbook.find(p=>tmPbIs(p,TM_PB_ROLE)):null;
  return `<section class="th-today"><div class="th-h"><h2>My day</h2><span class="meta">${esc([ME().title,FB&&FB.center&&FB.center!=="all"?tmCenterName(FB.center):""].filter(Boolean).join(" · "))}</span></div><div class="th-ms">${cards.join("")}</div></section>
  ${tabOK("meetings")?tuCal("role"):""}
  ${tabOK("tasks")?`<section class="sec do"><div class="h"><h2>${own.length?"My tasks":"Open tasks"}</h2><span class="meta">${mine.length} open${own.length?"":" · the team's, until you add your own"}</span><span class="sp"></span><button class="btn sm" data-tm="my-task">+ Task</button></div>
      <div class="rows">${mine.slice(0,8).map(t=>`<div class="row static"><button class="ck" data-act="task-done" data-id="${t.id}" aria-label="Done"></button><div><div class="n" data-act="task-edit" data-id="${t.id}" style="cursor:pointer">${esc(t.title)}</div><div class="d">${esc(t.notes||"")}</div></div><div class="r">${t._x.date?esc(fmtDate(t._x.date))+"<br>"+esc(rel(t._x.days)):""}</div></div>`).join("")||`<p class="empty">Nothing on your own list. Tasks in the "My role" section only show for you.</p>`}</div>
      ${mine.length>8?`<div class="small" style="margin-top:8px"><button class="linkbtn" data-go2="tasks">See all ${mine.length}</button></div>`:""}
    </section>`:""}
  ${tl?`<section class="sec"><div class="h"><h2>${esc(tl.title)}</h2><span class="meta">only you see this</span></div><p class="ms-notes" style="font-size:14px">${linkify(tl.body||"")}</p></section>`:""}
  ${tiles.length?`<section class="sec"><div class="h"><h2>Mine</h2></div><div class="th-apps th-apps-big">${tiles.map(a=>`<button data-go2="${a.id}" style="--tc:var(--t-${a.tc})"><span class="ic">${icon(a.id)}</span><span class="n">${esc(appName(a))}</span><span class="d">${esc(a.desc)}</span></button>`).join("")}</div></section>`:""}`;
};
rMeetings=function(){
  const t0=todayISO(),key=m=>(m.date||"")+(tm24(m.time)||"99"),M=S.meetings.filter(m=>m.kind!=="program");
  const past=M.filter(m=>!m.date||m.date<t0).sort((a,b)=>key(a)<key(b)?1:-1);
  return `${tuCal("meetings")}
  <section class="sec"><div class="h"><h2>Notes from past meetings</h2><span class="meta">${past.length}</span></div>
  ${past.length?`<div class="ev-grid">${past.slice(0,30).map(tmMeetingTile).join("")}</div>`:`<p class="empty">${S.loaded.meetings?"No past meetings yet. After a meeting, open it and add what was decided.":ld()}</p>`}</section>`;
};
rPrograms=function(){return tuCal("meetings");};
{const st0=tmSectionStat;tmSectionStat=function(s){
  if(s.id!=="meetings")return st0(s);
  try{const nx=tmNextMeeting(),ws=weekStart();let n=0;for(let i=0;i<7;i++)n+=tuItemsOn(addDays(ws,i)).filter(x=>x.k==="program").length;
    return (nx?`Next: <b>${esc(tmWhen(nx.date,nx.time))}</b>`:"No meetings coming up")+` · ${n} program${n===1?"":"s"} this week`;}catch(e){return st0(s);}};}
meetingForm=function(m,pre){const isNew=!m;m=m||pre||{};
  form({title:isNew?"Add to the calendar":"Edit",fields:[{key:"title",label:"What it is",required:true,wide:true},{key:"kind",label:"Kind",type:"select",options:[["","Meeting"],["program","Program or class"]]},{key:"date",label:"Date",type:"date",default:todayISO()},{key:"time",label:"Time",placeholder:"2:00 PM"},{key:"mine",label:"Whose",type:"select",options:[["","The team's"],["1","Mine"]]},{key:"with",label:"With"},{key:"where",label:"Where",wide:true},{key:"notes",label:"Notes",type:"textarea",rows:5,wide:true},{key:"takeaways",label:"Takeaways (one per line)",type:"textarea",rows:3,wide:true},{key:"next",label:"Next steps (one per line)",type:"textarea",rows:3,wide:true}],
    values:{...m,mine:m.mine?"1":"",kind:m.kind==="program"?"program":""},
    onSave:async v=>{const ok=await write("meetings",m.id||uid("m"),{...m,...v,kind:v.kind==="program"?"program":"",mine:v.mine==="1",by:m.by||tmMe(),createdAt:m.createdAt||todayISO()});if(ok)tmLog("meeting",`${isNew?"added":"updated"} the ${v.kind==="program"?"program":"meeting"} "${v.title}"${v.date?" for "+fmtDate(v.date):""}`);return ok;},onDelete:isNew?null:()=>remove("meetings",m.id)});};

/* ---------- 7. Relatability score: upload, score, reasons, submit ---------- */
const TU_PILLARS=[["Financial Literacy",/financ\w*|money|budget\w*|credit|\btax\w*|banking|small business|entrepreneur\w*|saving\w*|invest\w*/i],["Civic Engagement",/citizenship|immigra\w*|civic\w*|advoca\w*|voter registration|community engagement|town hall|know your rights/i],["Health & Wellbeing",/health\w*|wellness|zumba|pilates|fitness|mental|nutrition|exercise|yoga|senior\w*|support group/i],["Educational Options",/english|\besl\b|esol|tutor\w*|school\w*|college|career\w*|classes|literacy|\bstem\b|coding|youth program|education\w*/i],["History & culture",/heritage|cultur\w*|history|celebrat\w*|festival|\bart\b|music|dance/i]];
function tuFind(re,s,max){const out=[],seen=new Set(),r=new RegExp(re.source,"gi");let m;
  while((m=r.exec(String(s||"")))){if(m.index===r.lastIndex)r.lastIndex++;const w=m[0].trim().toLowerCase();if(!w||seen.has(w))continue;seen.add(w);out.push(m[0].trim());if(out.length>=(max||4))break;}return out;}
const tuQ=L=>L.map(w=>"“"+w+"”").join(", "),tuTrim=w=>String(w||"").trim().replace(/[.,;:]+$/,"");
function tuScoreText(txt){
  const all=String(txt||"").replace(/\r/g,"").trim(),sp=splitProposal(all),a=sp.found>=2?sp.a:{};
  const part=k=>(a[k]||"").trim()||all,r={},why={},set=(k,n,w)=>{r[k]=n;why[k]=w;};
  const sell=/\b(sell|selling|sales pitch|purchase|buy our|our products?|paid membership|consultation fee)\b/i.exec(all);
  const mis=tuFind(/educat\w*|school\w*|student\w*|famil\w*|parent\w*|youth|cultur\w*|heritage|health\w*|wellness|civic\w*|literacy|advoca\w*|communit\w*/i,part("s1"),4);
  if(sell&&mis.length<2)set("s1",0,`Reads like it is mainly selling something: ${tuQ([sell[0]])}.`);
  else if(mis.length>=2)set("s1",2,`Their work matches LEAD's. It says ${tuQ(mis.slice(0,3))}.`);
  else if(mis.length===1)set("s1",1,`Only one link to LEAD's work: ${tuQ(mis)}.`);
  else set("s1",0,"Nothing about education, families, culture, health or civic work.");
  let best=null;TU_PILLARS.forEach(([name,re])=>{const f=tuFind(re,part("s2")+(a.s1&&a.s2?"\n"+a.s1:""),4);if(f.length&&(!best||f.length>best.f.length))best={name,f};});
  if(best&&best.f.length>=2)set("s2",2,`Fits the ${best.name} pillar. It says ${tuQ(best.f.slice(0,3))}.`);
  else if(best)set("s2",1,`Loosely fits ${best.name}: only ${tuQ(best.f)}.`);
  else set("s2",0,"Doesn't match any of LEAD's five pillars.");
  if(/east hartford/i.test(all))set("s3",2,"Names East Hartford.");
  else{const t=/\b(greater hartford|hartford|manchester|glastonbury|wethersfield|windsor|new britain|bloomfield|newington|connecticut)\b/i.exec(all);
    if(t)set("s3",1,`Names ${t[0]}, not East Hartford.`);else set("s3",0,"No town named.");}
  const fam=tuFind(/famil\w*|parent\w*|student\w*|youth|kids|children|teen\w*/i,part("s4"),3),pp=propPeople(part("s4"))||propPeople(all),big=!!(pp&&pp.n>=10);
  if(fam.length&&big)set("s4",2,`Serves ${tuQ(fam.slice(0,2))} and expects ${pp.txt}.`);
  else if(fam.length)set("s4",1,`Serves ${tuQ(fam.slice(0,2))}, but ${pp?"only expects "+pp.txt:"gives no headcount"}.`);
  else if(big)set("s4",1,`Expects ${pp.txt}, but doesn't name families, parents or students.`);
  else set("s4",0,pp?`Expects ${pp.txt} and doesn't name families or students.`:"Doesn't say who it serves or how many.");
  const p5=part("s5"),day=/\b(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\b\.?(\s+\d{1,2})?|\bmay\s+\d{1,2}\b|\b(mon|tues?|wednes|thurs?|fri|satur|sun)days?\b|\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/i.exec(p5),tim=/\b\d{1,2}(:\d{2})?\s?(a\.?m\.?|p\.?m\.?)(?![a-z])|\bnoon\b/i.exec(p5),heavy=/\b(all[- ]day|full[- ]day|overnight|load[- ]in|hours of set ?up|multi[- ]day)\b/i.exec(p5);
  if(heavy)set("s5",0,`Heavy on the calendar. It says ${tuQ([heavy[0]])}.`);
  else if(day&&tim)set("s5",2,`Clear on when: ${tuQ([tuTrim(day[0]),tuTrim(tim[0])])}.`);
  else if(day||tim)set("s5",1,day?`Gives a day (${tuTrim(day[0])}) but no time.`:`Gives a time (${tuTrim(tim[0])}) but no day.`);
  else if(/flexib|open to|any (day|time)|\btbd\b|to be determined/i.test(p5))set("s5",1,"Dates are flexible or not set yet.");
  else set("s5",0,"No dates or times given.");
  const p6=part("s6"),eq=tuFind(/projector|screen|microphone|\bmic\b|sound system|speakers?|tables?|chairs?|kitchen|wi-?fi|\ba\/?v\b|laptops?|computers?/i,p6,5),stf=tuFind(/\bstaff\w*|volunteers? from|support from|childcare|set ?up help|security|custodial|janitor\w*/i,p6,3),spc=tuFind(/\brooms?\b|\bspace\b|classroom|\bhall\b|facility|\bgym\b|auditorium/i,p6,2);
  if(stf.length&&eq.length>=3)set("s6",0,`A heavy ask: LEAD's people (${tuQ(stf.slice(0,2))}) plus ${eq.length} kinds of equipment.`);
  else if(stf.length)set("s6",1,`Asks for LEAD's people: ${tuQ(stf.slice(0,2))}.`);
  else if(eq.length)set("s6",1,`Asks for equipment: ${tuQ(eq.slice(0,3))}.`);
  else if(spc.length)set("s6",2,`A light ask. Only ${tuQ(spc.slice(0,2))}.`);
  else set("s6",0,"Doesn't say what it needs from LEAD.");
  const p7=part("s7"),free=/\bfree\b(?! to\b)|no cost|no charge|free of charge/i.exec(p7),cost=/\$\s?\d[\d,.]*|\bfees?\b|\bticket\w*|cost per|tuition|admission/i.exec(p7),small=/small fee|suggested donation|sliding scale|\$\s?(?:[1-9]|1\d|20)(?![\d,])/i.exec(p7),fund=/sponsor\w*|grant\w*|\bfund\w*/i.exec(p7),ask=/\b(stipend|honorarium)\b|lead (to|will|would|could) (pay|cover|fund)/i.exec(p7);
  if(ask)set("s7",0,`Asks LEAD to pay. It says ${tuQ([ask[0]])}.`);
  else if(free&&!cost)set("s7",2,`Free for families. It says ${tuQ([free[0]])}.`);
  else if(free&&cost)set("s7",1,`Says ${tuQ([free[0]])} but also mentions ${tuQ([cost[0]])}.`);
  else if(cost&&small)set("s7",1,`A small cost: ${tuQ([small[0]])}.`);
  else if(cost)set("s7",0,`Has a cost. It says ${tuQ([cost[0]])}.`);
  else if(fund)set("s7",1,`Still lining up the money. It says ${tuQ([fund[0]])}.`);
  else set("s7",0,"Doesn't say if it's free.");
  const p8=part("s8"),co=tuFind(/co-?host\w*|co-?lead\w*|partner\w* with|together with|collaborat\w*|champions?|joint\w*/i,p8,3),pro=tuFind(/promot\w*|flyers?|social media|outreach|newsletter|\blogo\b|recruit\w*|spread the word/i,p8,3);
  if(co.length)set("s8",2,`More than space. It says ${tuQ(co.slice(0,2))}${pro.length?" and "+tuQ(pro.slice(0,1)):""}.`);
  else if(pro.length)set("s8",1,`Some promotion: ${tuQ(pro.slice(0,2))}.`);
  else set("s8",0,"Only asks for space. Nothing LEAD and the group would do together.");
  const pol=/\b(candidate|election|endorse\w*|vote for|political|ballot)\b/i.exec(all),flags={};if(pol)flags.political="Yes";if(sell)flags.selling="Yes";
  const mail=(all.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)||[""])[0].replace(/[.,;]+$/,"");
  return {a:sp.found>=2?sp.a:{s2:all},r,why,flags,pol:pol?pol[0]:"",sell:sell?sell[0]:"",pillar:best?best.name:"",people:pp?String(pp.n):"",email:mail};
}
function tuScoreOf(p){
  const have=PROP_KEYS.every(k=>(p.r||{})[k]!==undefined&&(p.r||{})[k]!==""&&(p.r||{})[k]!==null);
  if(have&&p.why)return {r:p.r,why:p.why,flags:p.flags||{},pol:p.pol||"",sell:p.sell||""};
  const txt=p.raw||PROP_SECS.map(([k,l])=>(p.a||{})[k]?l+": "+p.a[k]:"").filter(Boolean).join("\n\n"),sc=tuScoreText(txt),r={...sc.r},why={...sc.why};
  PROP_KEYS.forEach(k=>{const v=(p.r||{})[k];if(v!==undefined&&v!==""&&v!==null){r[k]=+v;why[k]="Scored by hand.";}});
  return {r,why,flags:{...sc.flags,...(p.flags||{})},pol:sc.pol,sell:sc.sell};
}
const tuScoreSum=p=>{const sc=tuScoreOf(p);return {sc,ps:propScore({...p,r:sc.r,flags:sc.flags})};};
const TU_TONE={go:"green",fit:"blue",hold:"orange",skip:"red"};
function tuScoreCard(p){
  const {sc,ps}=tuScoreSum(p),can=S.canWrite!==false,tone=TU_TONE[ps.cls]||"grey";
  const meta=[p.file?"From "+p.file:"",p.received?"Added "+fmtDate(p.received):"",p.by?"by "+String(p.by).split("@")[0]:""].filter(Boolean).join(" · ");
  return `<section class="tu-res t-${tone}" id="tuRes" aria-label="Score for ${esc(propName(p))}">
    <div class="tu-res-h"><div class="tu-res-n"><h2>${esc(propName(p))}</h2><p>${esc(meta)}${p.link?` · <a href="${esc(p.link)}" target="_blank" rel="noopener">Open the link</a>`:""}</p></div>
      <div class="tu-res-s"><b class="num">${ps.score}</b><small>out of 16</small></div></div>
    <div class="tu-meter" role="img" aria-label="${ps.score} out of 16"><i style="width:${Math.round(ps.score/16*100)}%"></i></div>
    <p class="tu-verdict"><span class="pill ${tone}">${esc(ps.v||"Score")}</span> ${esc(ps.label)}</p>
    ${sc.flags.political==="Yes"?`<p class="note tu-flag">Heads up: the text says ${esc(tuQ([sc.pol||"something political"]))}. LEAD stays neutral, so the exec team should see this first.${can?` <button type="button" class="linkbtn" data-tu="score-flag" data-id="${esc(p.id)}">It isn't political</button>`:""}</p>`:""}
    ${sc.flags.selling==="Yes"&&sc.sell?`<p class="note tu-flag">Heads up: it may be selling something. The text says ${esc(tuQ([sc.sell]))}.</p>`:""}
    <h3>Why it got this score</h3>
    <ol class="tu-why">${PROP_KEYS.map(k=>`<li><span class="tu-pt" role="group" aria-label="Points for: ${esc(PROP_Q[k][0])}">${[0,1,2].map(n=>`<button type="button" data-tu="score-pt" data-id="${esc(p.id)}" data-k="${k}" data-n="${n}" aria-pressed="${+sc.r[k]===n}" ${can?"":"disabled"}>${n}</button>`).join("")}</span><span class="tu-wt"><b>${esc(PROP_Q[k][0])}</b><span>${esc(sc.why[k]||"")}</span></span></li>`).join("")}</ol>
    <p class="tu-fine">A first read by LEAD's own rules, not by a person. Each line gets 0, 1 or 2 points. Tap a number to change it.</p>
    <div class="tu-res-a">${can?`<button type="button" class="btn pri" data-tu="score-send" data-id="${esc(p.id)}">${p.sentAt?"Send again":"Submit to the coordinators"}</button>`:""}${p.sentAt?`<span class="pill green">Sent ${esc(fmtDate(p.sentAt))}</span>`:""}<span class="sp"></span>${can?`<button type="button" class="btn sm ghost" data-tu="score-name" data-id="${esc(p.id)}">Rename</button><button type="button" class="btn sm ghost" data-tu="score-del" data-id="${esc(p.id)}">Delete</button>`:""}</div>
  </section>`;
}
rProposals=function(){
  const can=S.canWrite!==false,cur=S.prop?propById(S.prop):null,stamp=p=>(p.createdAt||p.received||"")+"|"+(p.updatedAt||"");
  const L=[...S.proposals].sort((a,b)=>stamp(a)<stamp(b)?1:-1);
  const row=p=>{const {ps}=tuScoreSum(p),tone=TU_TONE[ps.cls]||"grey";
    return `<div class="row tu-srow${cur&&cur.id===p.id?" cur":""}" data-tu="score-open" data-id="${esc(p.id)}" role="button" tabindex="0"><div><div class="n">${esc(propName(p))}</div><div class="d">${esc([p.received?"Added "+fmtDate(p.received):"",p.sentAt?"sent to the coordinators":"not sent yet"].filter(Boolean).join(" · "))}</div></div><div class="r"><b class="num">${ps.score}</b><small> / 16</small> <span class="pill ${tone}">${esc(ps.v||"")}</span></div></div>`;};
  return `<div class="tu-rs">
  <section class="tu-up"><div class="tu-up-t"><h2>How well does it fit LEAD?</h2><p>Upload what a group sent you. LEAD reads it and gives a score out of 16, with a reason for every point.</p></div>
    ${can?`<div class="tu-up-a"><label class="btn pri tu-up-btn"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg><span>Upload</span><input type="file" id="tuScoreFile" accept=".pdf,.docx,.txt,.md,.rtf,.html,.htm,.eml,application/pdf,text/plain"></label>
      <form class="tu-up-f" id="tuScoreForm"><textarea id="tuScoreIn" rows="2" placeholder="Or paste a link, or the words, here" aria-label="Paste a link or the words"></textarea><button class="btn" type="submit">Score it</button></form></div>
      <p class="tu-fine" id="tuScoreNote" role="status">PDF, Word (.docx) or text. The file is read on this device.</p>`:`<p class="tu-fine">Your level can read the scores, not add one.</p>`}
  </section>
  ${cur?tuScoreCard(cur):""}
  <section class="sec"><div class="h"><h2>Scored so far</h2><span class="meta">${L.length}</span></div>
    <div class="rows">${L.map(row).join("")||`<p class="empty">${S.loaded.proposals===false?ld():"Nothing scored yet. Upload the first one above."}</p>`}</div></section></div>`;
};
propBind=function(){};
function tuHtmlText(h){const d=new DOMParser().parseFromString(String(h||""),"text/html");d.querySelectorAll("script,style,noscript,nav,header,footer,svg").forEach(x=>x.remove());d.querySelectorAll("p,div,li,br,h1,h2,h3,h4,h5,tr").forEach(x=>x.append("\n"));return (d.body?d.body.textContent:"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();}
async function tuUnzip(buf,name){
  const dv=new DataView(buf),u8=new Uint8Array(buf);let i=u8.length-22;
  for(;i>=0&&dv.getUint32(i,true)!==0x06054b50;i--);if(i<0)throw new Error("That file isn't a Word .docx file.");
  const n=dv.getUint16(i+10,true);let p=dv.getUint32(i+16,true);
  for(let k=0;k<n;k++){if(p+46>u8.length||dv.getUint32(p,true)!==0x02014b50)break;
    const method=dv.getUint16(p+10,true),csize=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),off=dv.getUint32(p+42,true);
    if(new TextDecoder().decode(u8.subarray(p+46,p+46+nl))===name){
      const start=off+30+dv.getUint16(off+26,true)+dv.getUint16(off+28,true),data=u8.subarray(start,start+csize);
      if(method===0)return new TextDecoder().decode(data);
      if(typeof DecompressionStream!=="function")throw new Error("This browser can't open Word files. Save it as a PDF, or paste the words.");
      return new TextDecoder().decode(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());}
    p+=46+nl+el+cl;}
  throw new Error("That Word file has no text in it.");
}
async function tuReadDocx(buf){const xml=await tuUnzip(buf,"word/document.xml");
  return xml.replace(/<w:tab\/>/g,"\t").replace(/<w:br[^>]*\/>/g,"\n").replace(/<\/w:p>/g,"\n").replace(/<[^>]+>/g,"").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&").replace(/\n{3,}/g,"\n\n").trim();}
async function tuReadPdf(buf){
  const base=new URL("js/vendor/",document.baseURI).href,lib=await import(base+"pdf.min.mjs");lib.GlobalWorkerOptions.workerSrc=base+"pdf.worker.min.mjs";
  const doc=await lib.getDocument({data:buf,isEvalSupported:false}).promise;let out="";
  for(let i=1;i<=Math.min(doc.numPages,40);i++){const tc=await (await doc.getPage(i)).getTextContent();let line="";
    tc.items.forEach(it=>{if(typeof it.str!=="string")return;line+=it.str;if(it.hasEOL){out+=line.trimEnd()+"\n";line="";}});out+=line+"\n\n";}
  out=out.replace(/\n{3,}/g,"\n\n").trim();
  if(out.replace(/\s/g,"").length<40)throw new Error("That PDF is pictures of pages, so there are no words to read. Paste the words instead.");
  return out;
}
async function tuReadFile(f){
  const name=f.name||"",ext=(name.split(".").pop()||"").toLowerCase();
  if(f.size>15*1024*1024)throw new Error("That file is over 15 MB. Try a smaller one, or paste the words.");
  if(ext==="pdf"||f.type==="application/pdf")return tuReadPdf(await f.arrayBuffer());
  if(ext==="docx")return tuReadDocx(await f.arrayBuffer());
  if(ext==="doc"||ext==="pages")throw new Error("That kind of file can't be read here. Save it as a PDF or .docx, or paste the words.");
  if(/^image\//.test(f.type||""))throw new Error("A photo or scan can't be read here. Paste the words instead.");
  let t=await f.text();
  if(ext==="html"||ext==="htm"||/<html|<body|<p[ >]/i.test(t.slice(0,2000)))t=tuHtmlText(t);
  else if(ext==="rtf")t=t.replace(/\\par[d]?\b/g,"\n").replace(/\{\\\*[^{}]*\}/g,"").replace(/\\'[0-9a-f]{2}/gi,"").replace(/\\[a-z]+-?\d* ?/gi,"").replace(/[{}]/g,"");
  return t;
}
async function tuReadLink(url){const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),9000);
  try{const r=await fetch(url,{signal:ctl.signal,credentials:"omit"});if(!r.ok)throw new Error("status "+r.status);
    const ct=r.headers.get("content-type")||"";if(/pdf/i.test(ct))return tuReadPdf(await r.arrayBuffer());
    const txt=await r.text();return /html/i.test(ct)||/<html|<body/i.test(txt.slice(0,800))?tuHtmlText(txt):txt;}
  finally{clearTimeout(tm);}}
const tuScoreNote=t=>{const n=$("#tuScoreNote");if(n)n.textContent=t;};
async function tuScoreNew(text,src){
  const t=String(text||"").replace(/\u0000/g,"").trim();src=src||{};
  if(t.replace(/\s/g,"").length<40){toast("There aren't enough words there to score.");tuScoreNote("Not enough words to score. Try another file, or paste the words.");return false;}
  const sc=tuScoreText(t),id=uid("pr"),first=(t.split("\n").map(x=>x.trim()).find(x=>x.length>2)||"").replace(/^(subject|re|fwd?)\s*:\s*/i,"");
  const fname=(src.file||"").replace(/\.[a-z0-9]{2,5}$/i,"").replace(/[_-]+/g," ").trim();
  const name=(first.length>=3&&first.length<=60&&/[a-z]/i.test(first)?first.replace(/[.:,;]+$/,""):fname)||(first?first.split(/\s+/).slice(0,7).join(" ")+"…":"")||"Untitled";
  S.prop=id;
  const ok=await propSave(id,{org:name,contact_name:"",email:sc.email||"",phone:"",received:todayISO(),status:"new",a:sc.a,r:sc.r,why:sc.why,pol:sc.pol,sell:sc.sell,pillar:sc.pillar,flags:sc.flags,tags:{},title:"",date:"",time:"",people:sc.people,notes:"",raw:t.slice(0,20000),link:src.link||"",file:src.file||"",auto:true,by:tmMe(),createdAt:todayISO()});
  render();setTimeout(()=>{const el=document.getElementById("tuRes");if(el)el.scrollIntoView({block:"start",behavior:"smooth"});},60);
  if(ok!==false)tmLog("proposal",`scored "${name}" for fit`);
  return true;
}
function tuScorePaste(link){
  openSheet("Paste the words",`<p class="small muted">LEAD couldn't open that link from here; the other site blocks it. Open the page, copy the words, and paste them below. The link is kept with the score.</p><textarea id="tuPasteIn" style="width:100%;min-height:220px;background:var(--surface2);border:1px solid var(--line);border-radius:8px;padding:10px;font:inherit"></textarea>`,{btns:`<button class="btn pri" id="tuPasteGo">Score it</button><button class="btn ghost" data-close="1">Cancel</button>`});
  $("#overlay").querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",closeOverlay));
  $("#tuPasteGo").addEventListener("click",async()=>{const v=$("#tuPasteIn").value;if(await tuScoreNew(v,{link}))closeOverlay();});
  const ta=$("#tuPasteIn");if(ta)ta.focus();
}
async function tuScoreFromFile(f){if(!f||TU.busy)return;TU.busy=true;tuScoreNote("Reading "+f.name+"…");
  try{await tuScoreNew(await tuReadFile(f),{file:f.name});}
  catch(e){const m=(e&&e.message)||String(e);toast(m);tuScoreNote(m);}
  finally{TU.busy=false;}}
async function tuScoreFromBox(v){
  v=String(v||"").trim();if(!v||TU.busy)return;
  if(/^https?:\/\/\S+$/i.test(v)){TU.busy=true;tuScoreNote("Opening the link…");
    try{const t=await tuReadLink(v);TU.busy=false;if(!(await tuScoreNew(t,{link:v})))tuScorePaste(v);}
    catch(e){TU.busy=false;tuScoreNote("That link can't be opened from here. Paste the words instead.");tuScorePaste(v);}
    return;}
  await tuScoreNew(v,{});
}
async function tuScoreSend(id){const p=propById(id);if(!p)return;const {ps}=tuScoreSum(p),sc=tuScoreOf(p);
  const sent=await tuSend("score",`Relatability score submitted: ${propName(p)}. ${ps.score} out of 16${ps.v?", "+ps.v:""}. Open Relatability score in LEAD to read the reasons.`);
  const ok=await propSave(id,{r:sc.r,why:sc.why,flags:sc.flags,status:(p.status||"new")==="new"?"review":p.status,sentAt:todayISO(),sentBy:tmMe()});
  if(ok===false)return;tmLog("proposal",`submitted the relatability score for "${propName(p)}" (${ps.score}/16)`);toast("Submitted. "+tuSentNote(sent));
}

/* ---------- 8. readiness: opens from an event, steps can be added or removed ---------- */
rdNa=function(key,on){return `<button class="rd-na" data-rdna="${key}" aria-pressed="${!!on}" title="${on?"Put this step back":"Remove this step for this event"}">${on?"Put back":"Remove"}</button>`;};
{const s0=rdScore;rdScore=function(d){const sc=s0(d),t0=todayISO();
  (d.extra||[]).forEach((x,i)=>{if(!x||!sc.secs[x.s])return;sc.secs[x.s].t++;sc.total++;const late=!!(x.due&&!x.ok&&x.due<t0);
    if(x.ok){sc.secs[x.s].d++;sc.done++;}else{sc.gaps.push({s:x.s,t:(x.label||"Added step")+(late?" (overdue)":""),el:"rd-x-"+i,late});if(late)sc.overdue++;}});
  sc.pct=sc.total?Math.round(sc.done/sc.total*100):0;return sc;};}
{const d0=rdDetail;rdDetail=function(d){let h=d0(d);const can=S.canWrite!==false,ex=d.extra||[];
  h=h.replace('data-rd-back="1">← All checklists','data-rd-back="1">← Approved events');
  RD_SECS.forEach(([s])=>{const at=h.indexOf(`<section class="rd-sec" id="rd-${s}">`);if(at<0)return;const end=h.indexOf("</section>",at);if(end<0)return;
    const rows=ex.map((x,i)=>x&&x.s===s?`<div class="rd-ck tu-x ${x.ok?"is-done":""}" id="rdrow-x-${i}"><label for="rd-x-${i}"><input type="checkbox" id="rd-x-${i}" data-rdf="extra.${i}.ok" ${x.ok?"checked":""}><span>${esc(x.label||"Added step")}</span></label>${rdIn("rd-x-"+i+"-who","extra."+i+".who",x.who,`class="rd-x" list="rdPeople" placeholder="Who" autocomplete="off" aria-label="Who"`)}${rdIn("rd-x-"+i+"-due","extra."+i+".due",x.due,`class="rd-x sm" type="date" aria-label="Due"`)}${can?`<button type="button" class="rd-na" data-tu="rd-x-del" data-i="${i}" title="Delete this step">Delete</button>`:""}</div>`:"").join("");
    h=h.slice(0,end)+`<div class="tu-xs">${rows}${can?`<button type="button" class="btn sm tu-x-add" data-tu="rd-x-add" data-s="${s}">+ Add a step</button>`:""}</div>`+h.slice(end);});
  return h;};}
{const f0=rdFullText;rdFullText=function(d){const ex=(d.extra||[]).filter(Boolean);return f0(d)+(ex.length?"\nADDED STEPS\n"+ex.map(x=>`${x.ok?"[x]":"[ ]"} ${x.label||"Added step"}${x.who?" – "+x.who:""}${x.due?" (due "+fmtDate(x.due)+")":""}`).join("\n")+"\n":"");};}
function tuStepAdd(s){const id=S.rd&&S.rd.open,d=id&&rdDoc(id);if(!d)return;
  form({title:"Add a step",fields:[{key:"label",label:"The step",required:true,wide:true,placeholder:"What has to be done"},{key:"who",label:"Who"},{key:"due",label:"Due",type:"date"}],
    extra:`<p class="small muted">This step is only for this event. It goes under “${esc((RD_SECS.find(x=>x[0]===s)||[])[1]||"")}”.</p>`,
    onSave:async v=>{const cur=rdDoc(id);if(!cur)return false;rdEdit(id,"extra",[...(cur.extra||[]),{id:uid("x"),s,label:String(v.label||"").trim().slice(0,160),who:v.who||"",due:v.due||"",ok:false}],true);render();return true;}});}
tmRdSubmit=async function(id){const d=rdDoc(id);if(!d)return;const sc=rdScore(d);
  const sent=await tuSend("ready",`Readiness checklist submitted: ${d.name||"Untitled event"}${d.date?" ("+fmtDate(d.date)+")":""}. ${sc.pct}% ready, ${sc.total-sc.done} open${sc.overdue?", "+sc.overdue+" overdue":""}. Open the event in LEAD to see it.`);
  const {id:_i,...rest}=d;const ok=await write("ready",id,{...rest,submittedAt:todayISO(),submittedBy:tmMe()});
  if(!ok)return;tmLog("ready",`submitted the readiness checklist for "${d.name||"an event"}"`);toast("Submitted. "+tuSentNote(sent));render();};
rApproved=function(){
  const t0=todayISO(),E=allE().filter(e=>e.date&&(e.date>=t0||(e.end_date&&e.end_date>=t0))).sort((a,b)=>(a.date||"9")<(b.date||"9")?-1:1);
  const ok=E.filter(tmApproved),rest=E.filter(e=>!tmApproved(e)).slice(0,24),can=S.canWrite!==false;
  return `<div class="toolrow"><span class="muted small">Events LEAD said yes to. Tap <b>Start readiness</b> on one to open its checklist, then submit it to the coordinators.</span><span class="sp"></span><span class="small muted">${ok.length}</span></div>
  ${ok.length?`<div class="ev-grid" style="margin-top:12px">${ok.map(tmEventTileRd).join("")}</div>`:`<p class="empty">Nothing approved and coming up yet.${tmLeadish()?" Approve one below.":""}</p>`}
  ${rest.length?`<h3 class="ev-wk">Coming up, not approved yet</h3><div class="rows">${rest.map(e=>`<div class="row tu-up-row" data-open="${e.id}"><div><div class="n">${esc(e.name)}</div><div class="d">${esc([fmtDate(e.date),e.time,townOf(e)].filter(Boolean).join(" · "))}</div></div><div class="r">${can?`<button class="btn sm" data-act="noop" data-tm="rd" data-id="${e.id}">Start readiness</button>`:""}${tmLeadish()&&can?` <button class="btn sm" data-act="noop" data-tm="approve" data-id="${e.id}" data-on="0">Approve</button>`:""}</div></div>`).join("")}</div>`:""}`;
};

/* ---------- 9. the top bar, the tutorial and the written guide ---------- */
function tuChrome(){
  const root=document.documentElement;root.dataset.tab=S.tab;
  const q=document.getElementById("q");if(q){const ph=S.tab==="events"?"Find an event by name or town":S.tab==="people"?"Find a person or group":"Search";if(q.placeholder!==ph){q.placeholder=ph;q.setAttribute("aria-label",ph);}}
  const fb=document.getElementById("tbFeedback");if(fb)fb.remove();
}
{const sc0=shellChrome;shellChrome=function(){const r=sc0.apply(this,arguments);tuChrome();return r;};}
{const tt0=ttSteps;ttSteps=function(){
  const drop=new Set(["#tbFeedback",".th-week",".th-do",".topbar .status"]);
  const L=(tt0.apply(this,arguments)||[]).filter(s=>!(typeof s.target==="string"&&drop.has(s.target)));
  L.forEach(s=>{
    if(s.target===".acct"){s.title="Your profile";s.text="Tap your name for your profile: your level and center, the View, the centers to show and <b>Sign out</b>. The green <b>Saved for the team</b> light is in here too: green means LEAD is connected, and what you add is saved right away for your teammates.";}
    else if(s.target==="#askBtn"&&typeof s.text==="string"&&!/feedback/i.test(s.text))s.text+=" <b>Give feedback</b> is in here too.";
    else if(typeof s.target==="string"&&s.target.includes('aria-label="Events"'))s.text="Find events near you, see the ones LEAD approved (each opens its readiness checklist), and get a relatability score for what a group sends.";
    else if(typeof s.target==="string"&&s.target.includes("Meetings"))s.text="The calendar of meetings and programs, the notes from each meeting, tasks, and the center's own calendar.";
    if(s.ch==="My role"&&s.target===".th-today"&&typeof s.text==="string")s.text="Your next meeting, your tasks, your hours this week, and check-in. Below it: the calendar, then your tasks. Your hours are yours alone; nobody else sees them.";
  });
  const i=L.findIndex(s=>s.target===".th-today"&&s.home==="campaign");
  L.splice(i<0?L.length:i+1,0,{ch:"Home",target:".tu-cal",home:"campaign",title:"The calendar",
    text:"Meetings, the center's programs and approved events in one place. Switch between <b>Day</b>, <b>Week</b> and <b>Month</b>, and tap a day to open it. <b>Calendar file</b> adds items from a calendar you already keep. Today's numbers count from here.",
    from:["meetings","calendar","events"]});
  return L;};}
{const g0=rGuide;rGuide=function(){return g0.apply(this,arguments)
  .replace(/<b>Programs &(?:amp;)? videos<\/b>: the center's programs as tiles\.[^"]*?a video a week\./,"<b>Programs</b> sit on the calendar with the meetings. Tap <b>+ Add</b> on the calendar and pick <i>Program or class</i>.")
  .replace("<b>Proposals</b>: when an outside group asks to run something with LEAD, their 8-part proposal goes here, one card per part, with a fit score.","<b>Relatability score</b>: upload what an outside group sent (or paste a link or the words). LEAD scores it out of 16 with a reason for each point. <b>Submit</b> sends it to the coordinators.")
  .replace("<b>Meetings</b> are tiles; tap one to read the notes, takeaways and next steps","<b>Meetings</b> sit on a calendar with Day, Week and Month views; tap one to read the notes, takeaways and next steps")
  .replace("Log a class or a video under a program.","Add a program to the calendar.")
  .replace(/<button[^>]*data-go2="programs"[^>]*>[\s\S]*?<\/button>/g,"");};}

/* ---------- 10. taps ---------- */
document.addEventListener("click",e=>{
  const t=e.target;if(!t||!t.closest)return;
  if(t.closest("[data-rd-back]")&&S.tab==="ready"){e.preventDefault();e.stopImmediatePropagation();S.rd.open=null;S.rd.confirmDel=false;go("approved");return;}
  if(S.tab==="proposals"&&t.closest("#addBtn")){e.preventDefault();e.stopImmediatePropagation();const f=document.getElementById("tuScoreFile");if(f)f.click();return;}
  const chip=t.closest(".tu-chip,.tu-row"),b=chip?(chip.dataset.tu?chip:null):t.closest("[data-tu]");if(!b)return;
  const a=b.dataset.tu,w=b.dataset.w||"home",cur=TU.date||todayISO(),view=tuView(w);
  if(a==="cal-view")tuCalGo(w,()=>{TU.view[w]=b.dataset.v;});
  else if(a==="cal-prev"||a==="cal-next"){const k=a==="cal-prev"?-1:1,d=parseISO(cur);
    tuCalGo(w,()=>{TU.date=view==="month"?tuISO(new Date(d.getFullYear(),d.getMonth()+k,1)):addDays(cur,view==="week"?7*k:k);});}
  else if(a==="cal-today"){const here=b.closest(".tu-cal"),place=here?here.dataset.where:(document.querySelector(".tu-cal")||{dataset:{}}).dataset.where||"home";
    tuCalGo(place,()=>{TU.date=todayISO();if(!b.dataset.keep)TU.view[place]="day";});if(!here)setTimeout(tuCalShow,40);}
  else if(a==="cal-day"){const here=b.closest(".tu-cal"),place=here?here.dataset.where:"home";tuCalGo(place,()=>{TU.date=b.dataset.d;TU.view[place]="day";});}
  else if(a==="cal-add")meetingForm(null,{date:view==="day"?cur:todayISO()});
  else if(a==="ics")tuIcsSheet();
  else if(a==="me-open")tuMeSheet(b.dataset.id);
  else if(a==="score-open"){S.prop=b.dataset.id;render();setTimeout(()=>{const el=document.getElementById("tuRes");if(el)el.scrollIntoView({block:"start",behavior:"smooth"});},40);}
  else if(a==="score-pt"){const p=propById(b.dataset.id);if(!p)return;const sc=tuScoreOf(p),k=b.dataset.k,n=+b.dataset.n;if(+sc.r[k]===n)return;
    propSave(p.id,{r:{...sc.r,[k]:n},why:{...sc.why,[k]:String(sc.why[k]||"").replace(/ \(Changed by hand[^)]*\)$/,"")+` (Changed by hand to ${n}.)`},flags:sc.flags});}
  else if(a==="score-flag"){const p=propById(b.dataset.id);if(p)propSave(p.id,{flags:{...(tuScoreOf(p).flags||{}),political:"No"}});}
  else if(a==="score-send"){b.disabled=true;tuScoreSend(b.dataset.id);}
  else if(a==="score-name"){const p=propById(b.dataset.id);if(!p)return;
    form({title:"Rename",fields:[{key:"org",label:"Group or name",required:true,wide:true},{key:"contact_name",label:"Contact"},{key:"email",label:"Email"},{key:"phone",label:"Phone"}],values:p,onSave:async v=>{const ok=await propSave(p.id,{org:v.org,contact_name:v.contact_name||"",email:v.email||"",phone:v.phone||""});return ok!==false;}});}
  else if(a==="score-del"){const p=propById(b.dataset.id);if(!p)return;
    if(b.dataset.sure!=="1"){b.dataset.sure="1";b.textContent="Tap again to delete";b.classList.add("danger");setTimeout(()=>{if(b.isConnected){b.dataset.sure="";b.textContent="Delete";b.classList.remove("danger");}},4000);return;}
    S.proposals=S.proposals.filter(x=>x.id!==p.id);S.prop=null;render();remove("proposals",p.id).then(ok=>{if(ok)toast("Deleted");});}
  else if(a==="rd-x-add")tuStepAdd(b.dataset.s);
  else if(a==="rd-x-del"){const id=S.rd&&S.rd.open,d=id&&rdDoc(id);if(!d)return;const arr=(d.extra||[]).slice();arr.splice(+b.dataset.i,1);rdEdit(id,"extra",arr,true);render();}
},true);
document.addEventListener("keydown",e=>{if(e.key!=="Enter"&&e.key!==" ")return;const t=e.target;if(!t||!t.matches||!t.matches(".tu-cell,.tu-srow"))return;e.preventDefault();t.click();});
document.addEventListener("change",e=>{const t=e.target;if(t&&t.id==="tuScoreFile"){const f=t.files&&t.files[0];t.value="";tuScoreFromFile(f);}});
document.addEventListener("submit",e=>{const f=e.target;if(!f||f.id!=="tuScoreForm")return;e.preventDefault();const i=document.getElementById("tuScoreIn");if(i)tuScoreFromBox(i.value);});
document.addEventListener("dragover",e=>{if(S.tab==="proposals"&&e.dataTransfer&&[...e.dataTransfer.types].includes("Files"))e.preventDefault();});
document.addEventListener("drop",e=>{if(S.tab!=="proposals"||!e.dataTransfer||!e.dataTransfer.files||!e.dataTransfer.files.length)return;e.preventDefault();tuScoreFromFile(e.dataTransfer.files[0]);});
