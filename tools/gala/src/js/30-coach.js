/* ---------- coach: step-by-step walkthroughs ----------
   A step lights up one part of the screen and says one thing. A step with `expect` waits for the player
   to do that action in the real game; any other step waits for Next. */
var CO = null, coT = 0;
function coachStart(steps, onDone, onSkip){
  coachKill();
  CO = {steps:steps, i:-1, onDone:onDone, onSkip:onSkip || onDone};
  $('#coach').hidden = false; coT = setInterval(coachPlace, 140); coachNext();
}
function coachKill(){ clearInterval(coT); CO = null; $('#coach').hidden = true; }
function coachNext(){
  if(!CO) return;
  CO.i++;
  if(CO.i >= CO.steps.length){ var f = CO.onDone; coachKill(); if(f) f(); return; }
  var st = CO.steps[CO.i]; if(st.pre) st.pre();
  coachDraw();
}
function coachSay(html){ if(!CO) return; $('#coachTxt').innerHTML = html; coachPlace(); }
function coachDraw(){
  var st = CO.steps[CO.i], acts = $('#coachActs');
  $('#coachTxt').innerHTML = typeof st.say === 'function' ? st.say() : st.say;
  $('#coachN').textContent = (CO.i + 1) + ' of ' + CO.steps.length;
  $('#coachBlock').hidden = !!st.expect;
  acts.innerHTML = '';
  if(st.buttons){
    $('#coachSkip').hidden = true;
    st.buttons.forEach(function(bt){ var b = document.createElement('button'); b.className = 'btn' + (bt.pri ? ' pri' : ''); b.textContent = bt.label; b.onclick = function(){ coachKill(); bt.fn(); }; acts.appendChild(b); });
  } else {
    $('#coachSkip').hidden = false;
    if(st.expect){ var y = document.createElement('span'); y.className = 'coach-turn'; y.textContent = 'Your turn'; acts.appendChild(y); }
    else { var n = document.createElement('button'); n.className = 'btn pri'; n.textContent = 'Next'; n.onclick = coachNext; acts.appendChild(n); }
  }
  coachPlace();
}
/* the games call this when the player does something */
function coachEvent(name, info){
  if(!CO) return; var st = CO.steps[CO.i]; if(!st) return;
  if(st.expect === name) coachNext(); else if(st.onOther) st.onOther(name, info);
}
function coachAllows(name){ if(!CO) return true; var st = CO.steps[CO.i]; return !!(st && st.expect === name); }
function coachPlace(){
  if(!CO) return;
  var st = CO.steps[CO.i]; if(!st) return;
  var el = typeof st.at === 'function' ? st.at() : st.at ? document.querySelector(st.at) : null;
  var hole = $('#coachHole'), bub = $('#coachBub'), vh = window.innerHeight, bh = bub.offsetHeight, top;
  if(!el || !el.getBoundingClientRect().width){ hole.className = 'coach-hole none'; bub.style.top = Math.max(12, (vh - bh) / 2) + 'px'; return; }
  var r = el.getBoundingClientRect(), pad = st.pad == null ? 6 : st.pad;
  hole.className = 'coach-hole' + (st.expect ? ' act' : '');
  hole.style.left = (r.left - pad) + 'px'; hole.style.top = (r.top - pad) + 'px'; hole.style.width = (r.width + 2*pad) + 'px'; hole.style.height = (r.height + 2*pad) + 'px';
  var above = r.top - pad - 12, below = vh - (r.bottom + pad + 12);
  if(st.place === 'bottom') top = vh - bh - 12;
  else if(st.place === 'top') top = 12;
  else if(st.place === 'inside') top = r.top + (r.height - bh) / 2;
  else if(below >= bh + 8 && (above < bh + 8 || r.top + r.height/2 < vh/2)) top = r.bottom + pad + 12;
  else if(above >= bh + 8) top = r.top - pad - 12 - bh;
  else top = r.top + (r.height - bh) / 2;
  bub.style.top = Math.max(8, Math.min(vh - bh - 8, top)) + 'px';
}
$('#coachSkip').onclick = function(){ if(!CO) return; var f = CO.onSkip; coachKill(); if(f) f(); };
