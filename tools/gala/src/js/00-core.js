'use strict';
/* The guest list. In the one-file version it is embedded here. On a hosted site the page can leave this
   empty and hand the game a WTR_HOST object instead (guest list, saved progress and scores from a database). */
var EMBED = /*__DATA__*/null;
var HOST = window.WTR_HOST || null;
var DATA = null, ORIG = {}, IMG = {};
var BUILD = 'Build 3, Dec 1, 2026';

/* ---------- small helpers ---------- */
var $ = function(s){ return document.querySelector(s); };
function $$(s, root){ return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function shuffle(a){ a = a.slice(); for(var i=a.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t; } return a; }
function reduced(){ return window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches; }
function fmt(n){ return Number(n).toLocaleString('en-US'); }
function round5(n){ return Math.round(n / 5) * 5; }
function clock(sec){ sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + ('0' + (sec % 60)).slice(-2); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth()+1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function dayOf(ms){ var d = new Date(ms); return d.getFullYear() + '-' + ('0' + (d.getMonth()+1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

/* ---------- saved progress ---------- */
/* on the team site each person has their own saved game in this browser, so a shared computer never mixes two people up */
var KEY = 'work-the-room-gala-2026' + (HOST && HOST.user && HOST.user.email ? ':' + String(HOST.user.email).toLowerCase() : '');
function blank(){ return {v:2, name:'', facts:{}, levels:{}, edits:{}, points:0, runs:[], team:{}, seen:{}, sound:true, theme:'auto', unlockAll:false, rev:'', tbl:{}, updated:0}; }
/* Older saves keep working: version 1 had no career score, so it starts from the best scores already earned. */
function migrate(s){
  var b = blank();
  if(!s || typeof s !== 'object') return b;
  if(s.v === 1){
    b.facts = s.facts || {}; b.levels = s.levels || {}; b.edits = s.edits || {}; b.sound = s.sound !== false; b.theme = s.theme || 'auto'; b.unlockAll = !!s.unlockAll;
    Object.keys(b.levels).forEach(function(k){ b.points += (b.levels[k] && b.levels[k].best) || 0; });
    if(Object.keys(b.levels).length) b.seen.door = true;
    return b;
  }
  if(s.v === 2){
    Object.keys(b).forEach(function(k){ if(s[k] === undefined || s[k] === null) s[k] = b[k]; });
    if(!Array.isArray(s.runs)) s.runs = [];
    s.points = Math.max(0, +s.points || 0); s.name = String(s.name || '').slice(0, 20);
    return s;
  }
  return b;
}
var S = (function(){ try{ return migrate(JSON.parse(localStorage.getItem(KEY) || 'null')); }catch(e){ return blank(); } })();
/* on a hosted site, nothing is sent up until the saved game there has been checked, so a fresh browser can never overwrite it */
var pushT = 0, hostReady = !(HOST && HOST.loadSave), bootStamp = S.updated || 0;
function save(){
  S.updated = Date.now();
  try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){}
  if(HOST && HOST.pushSave && DATA && hostReady){ clearTimeout(pushT); pushT = setTimeout(function(){ try{ HOST.pushSave(JSON.parse(JSON.stringify(S)), scoreCard(), false); }catch(e){} }, 1500); }
}
function applyTheme(){ if(S.theme === 'light' || S.theme === 'dark') document.documentElement.setAttribute('data-theme', S.theme); else document.documentElement.removeAttribute('data-theme'); }
applyTheme();

/* ---------- people ---------- */
var STATUS = {plan:'On the seating plan', hold:'On hold, not confirmed', out:'Not coming'};
function people(){ return DATA.people.map(function(p){ var e = S.edits[p.id]; var o = Object.assign({}, p); if(e){ o.table = e.table; o.status = e.status; o.edited = true; } return o; }); }
function going(){ return people().filter(function(p){ return p.status !== 'out'; }); }
function person(id){ return people().filter(function(p){ return p.id === id; })[0]; }
function roleLine(p){ return p.roleShort + (p.detail ? ', ' + p.detail : ''); }
function roleFull(p){ return p.role + (p.detail ? ', ' + p.detail : ''); }

/* what you know: 0 not tried, 1 learning, 2 known (right first time, twice running) */
function rec(pid, k, ok){ var f = S.facts[pid] || (S.facts[pid] = {}); var a = f[k] || (f[k] = []); a.push(ok ? 1 : 0); if(a.length > 3) a.shift(); }
function lvl(pid, k){ var a = (S.facts[pid] || {})[k] || []; if(!a.length) return 0; return (a.length >= 2 && a[a.length-1] === 1 && a[a.length-2] === 1) ? 2 : 1; }
function known(k){ return going().filter(function(p){ return lvl(p.id, k) === 2; }).length; }
function daysToGala(){ var g = DATA.gala.split('-').map(Number), a = new Date(g[0], g[1]-1, g[2]), n = new Date(), b = new Date(n.getFullYear(), n.getMonth(), n.getDate()); return Math.round((a - b) / 864e5); }

/* ---------- icons ---------- */
var I = {
  heart:'<svg viewBox="0 0 24 24" class="{c}" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
  star:'<svg viewBox="0 0 24 24" class="{c}" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.6 1.2 6.6-5.9-3.1-5.9 3.1 1.2-6.6-4.8-4.6 6.6-.9z"/></svg>',
  lock:'<svg viewBox="0 0 24 24" class="lock" aria-hidden="true"><path d="M7 10V7a5 5 0 0110 0v3h1.5v11h-13V10H7zm2 0h6V7a3 3 0 00-6 0v3z"/></svg>',
  play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 100 20 10 10 0 000-20zm-2 5.5l7 4.5-7 4.5v-9z"/></svg>',
  son:'<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM16 9a4.2 4.2 0 010 6M18.5 6.5a8 8 0 010 11"/></svg>',
  soff:'<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4H4zM16 9.5l5 5M21 9.5l-5 5"/></svg>',
  me:'<svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0114.4 0"/></svg>'
};
function stars(n, cls){ var h = '<span class="stars ' + (cls||'') + '" role="img" aria-label="' + n + ' of 3 stars">'; for(var i=0;i<3;i++) h += I.star.replace('{c}', i < n ? 'on' : ''); return h + '</span>'; }
function hearts(have, of){ var h = ''; for(var i=0;i<of;i++) h += I.heart.replace('{c}', i < have ? '' : 'off'); return h; }

/* ---------- sound ---------- */
var AC = null;
function tone(f, t, d, type, vol){ var o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || .09, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + d + .02); }
function sfx(name){
  if(!S.sound) return;
  try{
    if(!AC){ var Ctx = window.AudioContext || window.webkitAudioContext; if(!Ctx) return; AC = new Ctx(); }
    if(AC.state === 'suspended') AC.resume();
    var t = AC.currentTime;
    if(name === 'tap') tone(440, t, .05, 'sine', .05);
    else if(name === 'flip') tone(520, t, .05, 'triangle', .05);
    else if(name === 'ok'){ tone(660, t, .09); tone(880, t+.08, .14); }
    else if(name === 'bad') tone(170, t, .2, 'square', .05);
    else if(name === 'seat'){ tone(523, t, .09); tone(659, t+.07, .09); tone(784, t+.14, .2); }
    else if(name === 'walk'){ tone(330, t, .16, 'triangle'); tone(233, t+.15, .28, 'triangle'); }
    else if(name === 'win'){ [523,659,784,1047].forEach(function(f,i){ tone(f, t+i*.11, .24); }); }
  }catch(e){}
}
function buzz(){ try{ if(navigator.vibrate) navigator.vibrate(40); }catch(e){} }

/* ---------- screens, popups, toast ---------- */
var SCREEN = 'home';
function show(which){
  SCREEN = which;
  $('#home').hidden = which !== 'home'; $('#game').hidden = which !== 'game'; $('#stage').hidden = which !== 'stage';
  document.body.classList.toggle('in-game', which !== 'home'); window.scrollTo(0,0);
}
var pops = [];
function openPop(o){ pops.push(o); drawPop(); }
function drawPop(){
  var el = $('#pop');
  $('#coach').style.visibility = pops.length ? 'hidden' : '';
  if(!pops.length){ el.hidden = true; if(SCREEN === 'home') renderHome(); return; }
  var top = pops[pops.length-1];
  el.hidden = false; $('#popX').hidden = !!top.sticky;
  var b = $('#popBody'); b.innerHTML = ''; top.render(b);
  el.querySelector('.pop-in').scrollTop = 0;
}
function closePop(){ var top = pops.pop(); if(top && top.onClose) top.onClose(); drawPop(); }
function closeAllPops(){ pops.length = 0; $('#pop').hidden = true; $('#coach').style.visibility = ''; }
$('#popX').onclick = closePop;
$('#pop').addEventListener('click', function(e){ if(e.target === this && pops.length && !pops[pops.length-1].sticky) closePop(); });

var toastT = 0;
function clearToast(){ $$('.toast,.pts,.fly').forEach(function(e){ e.remove(); }); clearTimeout(toastT); }
function toast(msg, img, ms){
  var old = document.querySelector('.toast'); if(old) old.remove();
  var t = document.createElement('div'); t.className = 'toast' + (img ? '' : ' plain'); t.setAttribute('role','status');
  t.innerHTML = (img ? '<img src="' + img + '" alt="">' : '') + '<span>' + msg + '</span>';
  document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, ms || 3000);
}
function floatPts(el, txt){
  var r = el.getBoundingClientRect(), d = document.createElement('div'); d.className = 'pts'; d.textContent = txt;
  d.style.left = (r.left + r.width/2) + 'px'; d.style.top = (r.top + r.height/2) + 'px';
  document.body.appendChild(d); setTimeout(function(){ d.remove(); }, reduced() ? 600 : 820);
}
function miniFace(p, sub){ return '<button class="mini" data-p="' + p.id + '"><img src="' + IMG[p.id] + '" alt="">' + esc(p.name) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</button>'; }
function bindMini(b){ $$('.mini', b).forEach(function(m){ m.onclick = function(){ openPerson(m.dataset.p); }; }); }
