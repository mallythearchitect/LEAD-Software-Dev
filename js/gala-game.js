/* Work the Room: the game. Built by tools/gala/build_gala.py from tools/gala/src, don't edit by hand. No guest list in here. */
(function(){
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

/* ---------- artwork: LEAD's four colors, the ballroom, rank badges, game pictures ---------- */
var LOGO = "data:image/png;base64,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";      /* the LEAD wordmark, embedded so the page needs no other files */
var LC = {yellow:'#FAAB0B', green:'#35AD2F', orange:'#F65F0B', blue:'#2F60DB', navy:'#193069', sand:'#f3e8d2', ink:'#15213a'};
var BARS = '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';

/* a round table seen at an angle, with a chair in each LEAD color */
function artTable(cx, cy, rx, ry, op){
  var cols = [LC.yellow, LC.green, LC.orange, LC.blue], h = '<g opacity="' + op + '">';
  for(var i=0;i<8;i++){ var a = (i * 45 + 22) * Math.PI / 180; h += '<ellipse cx="' + (cx + (rx + 8) * Math.cos(a)).toFixed(1) + '" cy="' + (cy + (ry + 5) * Math.sin(a)).toFixed(1) + '" rx="4.2" ry="3" fill="' + cols[i % 4] + '"/>'; }
  return h + '<ellipse cx="' + cx + '" cy="' + (cy + 3) + '" rx="' + rx + '" ry="' + ry + '" fill="#0c1222"/><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + LC.sand + '"/></g>';
}
function heroArt(){
  return '<svg class="hero-art" viewBox="0 0 360 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">' +
    '<defs><radialGradient id="heroGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + LC.yellow + '" stop-opacity=".4"/><stop offset="1" stop-color="' + LC.yellow + '" stop-opacity="0"/></radialGradient></defs>' +
    '<circle cx="312" cy="68" r="44" fill="url(#heroGlow)"/>' +
    '<path d="M302 44h20M312 44v8" stroke="' + LC.sand + '" stroke-width="2.4" stroke-linecap="round"/><circle cx="312" cy="54" r="3.5" fill="' + LC.sand + '"/>' +
    '<path d="M290 62q22 16 44 0M299 56q13 10 26 0" fill="none" stroke="' + LC.sand + '" stroke-width="2.2" stroke-linecap="round"/>' +
    '<g fill="' + LC.yellow + '"><circle cx="290" cy="65" r="3.2"/><circle cx="301" cy="71" r="3.2"/><circle cx="312" cy="73.5" r="3.2"/><circle cx="323" cy="71" r="3.2"/><circle cx="334" cy="65" r="3.2"/></g>' +
    artTable(286, 104, 17, 6.5, .6) + artTable(318, 128, 34, 12.5, 1) + '</svg>';
}

var RANK_COL = ['#8a98b8', LC.yellow, LC.green, LC.orange, LC.blue, LC.navy];
function rankBadge(i){
  var top = i === 5;
  return '<svg class="badge" viewBox="0 0 40 46" aria-hidden="true"><path d="M12 27l-5 17 7.5-4 3 6 5-15zM28 27l5 17-7.5-4-3 6-5-15z" fill="' + (top ? LC.yellow : LC.blue) + '"/>' +
    '<circle cx="20" cy="17" r="15" fill="' + RANK_COL[i] + '" stroke="' + (top ? LC.yellow : LC.sand) + '" stroke-width="2.5"/>' +
    (top ? '<path d="M20 7l3 6.300 6.900.900-5 4.800 1.200 6.900-6.100-3.300-6.100 3.300 1.200-6.900-5-4.800 6.900-.900z" fill="' + LC.yellow + '"/>'
         : '<text x="20" y="23" text-anchor="middle" font-family="Bricolage Grotesque,Arial,sans-serif" font-weight="800" font-size="17" fill="' + (i === 1 ? LC.ink : '#fff') + '">' + (i + 1) + '</text>') + '</svg>';
}

/* one picture per game, each on its own LEAD color */
var FACE = function(cx, cy, s, fill){ return '<circle cx="' + cx + '" cy="' + (cy - s * .34) + '" r="' + (s * .3) + '" fill="' + fill + '"/><path d="M' + (cx - s * .5) + ' ' + (cy + s * .62) + 'a' + (s * .5) + ' ' + (s * .52) + ' 0 01' + s + ' 0z" fill="' + fill + '"/>'; };
var PICS = {
  door:function(){ var h = '', cols = [LC.yellow, LC.sand, LC.orange, LC.green]; for(var i=0;i<8;i++){ var a = (i * 45) * Math.PI / 180; h += '<circle cx="' + (32 + 21 * Math.cos(a)).toFixed(1) + '" cy="' + (32 + 21 * Math.sin(a)).toFixed(1) + '" r="3.800" fill="' + cols[i % 4] + '"/>'; } return h + '<circle cx="32" cy="34" r="13" fill="' + LC.navy + '" opacity=".35"/><circle cx="32" cy="32" r="13" fill="' + LC.sand + '"/>'; },
  match:function(){ return '<rect x="12" y="17" width="23" height="31" rx="5" fill="' + LC.navy + '"/><circle cx="23.500" cy="32.500" r="6" fill="none" stroke="' + LC.sand + '" stroke-width="2.400" stroke-dasharray="0.1 4.600" stroke-linecap="round"/><rect x="29" y="14" width="23" height="31" rx="5" fill="' + LC.sand + '" stroke="' + LC.navy + '" stroke-width="1.500"/>' + FACE(40.5, 31, 11, LC.navy); },
  reveal:function(){ return '<rect x="13" y="13" width="38" height="38" rx="7" fill="' + LC.sand + '"/>' + FACE(32, 34, 17, LC.navy) + '<path d="M13 20a7 7 0 017-7h5.500v12.500H13zM38.500 13H44a7 7 0 017 7v5.500H38.500zM13 38.500h12.500V51H20a7 7 0 01-7-7zM25.500 25.500h13v13h-13z" fill="' + LC.navy + '"/>'; },
  round:function(){ var h = '', pick = {1:1, 3:1, 5:1, 7:1}; for(var i=0;i<9;i++){ var x = 16 + (i % 3) * 16, y = 16 + Math.floor(i / 3) * 16; h += pick[i] ? '<circle cx="' + x + '" cy="' + y + '" r="5.800" fill="#fff" stroke="' + LC.navy + '" stroke-width="3"/>' : '<circle cx="' + x + '" cy="' + y + '" r="5.500" fill="' + LC.navy + '" opacity=".55"/>'; } return h; }
};
var MODE_COL = {door:LC.blue, match:LC.green, reveal:LC.orange, round:LC.yellow};
function modePic(mid, cls){ return '<svg class="' + (cls || 'pic') + '" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="' + MODE_COL[mid] + '"/>' + PICS[mid]() + '</svg>'; }
var DOOR_ICON = '<svg class="door-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5.500A2.500 2.500 0 016.500 3h11A2.500 2.500 0 0120 5.500V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 3v18M2.500 21h19" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9.300" cy="12.500" r="1.100" fill="currentColor"/><circle cx="14.700" cy="12.500" r="1.100" fill="currentColor"/></svg>';

/* ---------- career score and saved data ---------- */
var RANKS = [[0,'New on the floor'],[10000,'Greeter'],[30000,'Host'],[75000,'Floor lead'],[150000,'Room captain'],[300000,'Runs the room']];
function rankOf(p){ var i = 0; for(var k=0;k<RANKS.length;k++) if(p >= RANKS[k][0]) i = k; return {i:i, name:RANKS[i][1], at:RANKS[i][0], next:RANKS[i+1] || null}; }
function starLevels(){ return LEVELS.filter(function(L){ return !L.noStars; }); }
function starTotal(){ return starLevels().reduce(function(n, L){ return n + ((S.levels[L.id] || {}).stars || 0); }, 0); }
function starMax(){ return starLevels().length * 3; }
function totalPlays(){ return Object.keys(S.levels).reduce(function(n, k){ return n + ((S.levels[k] || {}).plays || 0); }, 0); }
function scoreCard(){
  return {name:S.name || '', points:S.points, faces:known('name'), roles:known('role'), tables:known('table'), of:going().length, stars:starTotal(), games:totalPlays(), date:today()};
}
/* Every finished game lands here: best score and stars for the level, points added to the career total, a line in the log. */
function endRun(id, score, st, cleared){
  var prev = S.levels[id] || {stars:0, best:0, plays:0}, before = rankOf(S.points).i;
  var isBest = score > prev.best && prev.plays > 0;
  S.levels[id] = {stars:Math.max(prev.stars || 0, st), best:Math.max(prev.best || 0, score), plays:(prev.plays || 0) + 1};
  S.points += score;
  S.runs.push({t:Date.now(), id:id, s:score, st:st, ok:cleared ? 1 : 0});
  if(S.runs.length > 80) S.runs = S.runs.slice(-80);
  save();
  var after = rankOf(S.points);
  if(HOST && HOST.pushSave && hostReady){ clearTimeout(pushT); try{ HOST.pushSave(JSON.parse(JSON.stringify(S)), scoreCard(), true); }catch(e){} }
  return {best:S.levels[id].best, isBest:isBest, gained:score, rankUp:after.i > before ? after.name : ''};
}

/* score codes: a short line someone can text to whoever keeps the board. A typo check, not a lock. */
function b64e(str){ return btoa(unescape(encodeURIComponent(str))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64d(s){ s = s.replace(/-/g,'+').replace(/_/g,'/'); while(s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
function sum4(str){ var h = 2166136261; for(var i=0;i<str.length;i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return ('0000000' + (h >>> 0).toString(16)).slice(-8).slice(0, 4); }
function makeCode(){ var c = scoreCard(), body = b64e(JSON.stringify([c.name, c.points, c.faces, c.roles, c.tables, c.of, c.stars, c.games, c.date])); return 'WTR1.' + body + '.' + sum4(body); }
function readCode(code){
  var m = /^WTR1\.([A-Za-z0-9_-]+)\.([0-9a-f]{4})$/.exec(String(code).trim());
  if(!m || sum4(m[1]) !== m[2]) return null;
  try{
    var a = JSON.parse(b64d(m[1])); if(!Array.isArray(a) || a.length < 9) return null;
    return {name:String(a[0]).slice(0, 20), points:Math.max(0, +a[1] || 0), faces:+a[2] || 0, roles:+a[3] || 0, tables:+a[4] || 0, of:+a[5] || 0, stars:+a[6] || 0, games:+a[7] || 0, date:String(a[8]).slice(0, 10)};
  }catch(e){ return null; }
}

/* save file: the whole save as one file, to back up or move to another phone */
function saveText(){ return JSON.stringify({app:'work-the-room', v:2, saved:new Date().toISOString(), state:S}); }
function readSave(text){ try{ var o = JSON.parse(text); if(!o || o.app !== 'work-the-room' || !o.state || typeof o.state !== 'object') return null; return migrate(o.state); }catch(e){ return null; } }
function download(name, text){
  try{
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:'application/json'})); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function(){ try{ URL.revokeObjectURL(a.href); }catch(e){} a.remove(); }, 800); return true;
  }catch(e){ return false; }
}
function copyText(text, input){
  var done = function(){ toast('Copied.'); }, fall = function(){ if(input){ input.focus(); input.select(); } toast('Select it and copy.'); };
  try{ if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fall); else fall(); }catch(e){ fall(); }
}

var HBOARD = null;   /* live rows from the host site, when there is one */
function boardRows(){
  var me = scoreCard(); me.you = true; if(!me.name) me.name = 'You';
  var rows;
  if(HBOARD){ rows = HBOARD.filter(function(r){ return !r.you; }).map(function(r){ return Object.assign({}, r); }); }
  else rows = Object.keys(S.team).map(function(k){ return Object.assign({}, S.team[k]); }).filter(function(r){ return r.name.toLowerCase() !== (S.name || '').toLowerCase(); });
  rows.push(me);
  return rows.sort(function(a,b){ return b.points - a.points; });
}
function runName(id){ var L = LVof(id); return L ? modeOf(L.mode).name + ', ' + L.name : id; }
function openMe(){ openPop({render:drawMe}); }
function drawMe(b){
  var c = scoreCard(), rk = rankOf(S.points), runs = S.runs.slice(-6).reverse(), rows = boardRows(), pending = null;
  b.innerHTML =
    '<div class="art-row">' + rankBadge(rk.i) + '<h2>Your score</h2></div>' +
    '<label class="fld"><span>Your name</span><input id="meName" type="text" maxlength="20" autocomplete="off" placeholder="First name" value="' + esc(S.name) + '"></label>' +
    '<div class="tiles" style="grid-template-columns:repeat(2,1fr)">' +
      '<div class="tile"><b class="num">' + fmt(S.points) + '</b><span>Career points</span></div>' +
      '<div class="tile"><b class="txt">' + esc(rk.name) + '</b><span>Rank ' + (rk.i + 1) + ' of ' + RANKS.length + '</span></div>' +
      '<div class="tile"><b class="num">' + c.stars + '<small>of ' + starMax() + '</small></b><span>Stars</span></div>' +
      '<div class="tile"><b class="num">' + c.games + '</b><span>Games played</span></div></div>' +
    '<p class="muted small">' + (rk.next ? fmt(rk.next[0] - S.points) + ' points to ' + esc(rk.next[1]) + '.' : 'Top rank reached.') + ' Every game you finish adds its score.</p>' +
    '<h3>Last games</h3>' + (runs.length ? '<div class="know">' + runs.map(function(r){ return '<div><span>' + esc(runName(r.id)) + '</span><span class="num">' + fmt(r.s) + '</span></div>'; }).join('') + '</div>' : '<p class="muted small">No games yet.</p>') +
    '<h3>Team board</h3>' +
    (HBOARD ? '<p class="muted small">Live from the team site.</p>'
            : '<p class="muted small">Send your score code to whoever keeps the board. Paste teammates’ codes here to rank everyone.</p>' +
              '<div class="code-row"><input id="myCode" readonly aria-label="Your score code" value="' + esc(makeCode()) + '"><button class="btn" id="cpCode">Copy</button></div>' +
              '<textarea id="inCodes" aria-label="Paste score codes" placeholder="Paste score codes here, one per line"></textarea>' +
              '<div class="acts" style="margin-top:8px"><button class="btn" id="addCodes">Add to board</button>' + (Object.keys(S.team).length ? '<button class="btn" id="clrCodes">Clear board</button>' : '') + '</div>') +
    '<div class="tboard">' + rows.map(function(r, i){
      return '<div class="br' + (r.you ? ' you' : '') + '"><span class="num muted">' + (i+1) + '</span><span><b>' + esc(r.name) + (r.you && S.name ? ' (you)' : '') + '</b><small>Faces ' + r.faces + ', roles ' + r.roles + ', tables ' + r.tables + ' of ' + r.of + '. ' + r.stars + ' stars.</small></span><span class="pt num">' + fmt(r.points) + '</span></div>';
    }).join('') + '</div>' +
    '<h3>Keep your save</h3><p class="muted small">Progress saves in this browser as you play' + (HOST && HOST.pushSave ? ' and to your team account' : '') + '. A save file backs it up or moves it to another phone.</p>' +
    '<div class="acts" style="margin-top:8px"><button class="btn" id="svDown">Download save file</button><button class="btn" id="svUp">Load a save file</button></div><input type="file" id="svFile" accept=".json,application/json" hidden>' +
    '<div id="svAsk"></div>' +
    (HOST && HOST.signOut ? '<h3>Account</h3><p class="muted small">Signed in' + (HOST.user && HOST.user.email ? ' as ' + esc(HOST.user.email) : '') + '.</p><div class="acts" style="margin-top:8px"><button class="btn" id="meOut">Sign out</button></div>' : '') +
    '<details class="more"><summary>Download not working? Use text</summary><textarea id="svText" readonly aria-label="Your save as text"></textarea><div class="acts" style="margin-top:8px"><button class="btn" id="svCopy">Copy save text</button></div><textarea id="svPaste" aria-label="Paste a save" placeholder="Paste save text here to load it"></textarea><div class="acts" style="margin-top:8px"><button class="btn" id="svLoadText">Load pasted save</button></div></details>';
  var nm = b.querySelector('#meName');
  /* no redraw here: a redraw would swallow the tap on whatever button they press next */
  nm.oninput = function(){ S.name = nm.value.trim().slice(0, 20); var mc = b.querySelector('#myCode'); if(mc) mc.value = makeCode(); var yo = b.querySelector('.br.you b'); if(yo) yo.textContent = S.name ? S.name + ' (you)' : 'You'; };
  nm.onchange = function(){ nm.oninput(); save(); };
  var ask = function(st){
    pending = st;
    b.querySelector('#svAsk').innerHTML = '<p class="note" style="display:block">This replaces the progress on this device with the save from ' + esc(String(st.name || 'that file')) + ' (' + fmt(st.points) + ' points). <span class="acts" style="margin-top:8px"><button class="btn pri" id="svYes">Load it</button><button class="btn" id="svNo">Cancel</button></span></p>';
    b.querySelector('#svYes').onclick = function(){ S = pending; save(); applyTheme(); toast('Save loaded.'); drawPop(); };
    b.querySelector('#svNo').onclick = function(){ b.querySelector('#svAsk').innerHTML = ''; };
  };
  if(!HBOARD){
    b.querySelector('#cpCode').onclick = function(){ if(!S.name){ toast('Add your name first.'); nm.focus(); return; } copyText(makeCode(), b.querySelector('#myCode')); };
    b.querySelector('#addCodes').onclick = function(){
      var lines = b.querySelector('#inCodes').value.split(/\s+/).filter(Boolean), ok = 0, bad = 0;
      lines.forEach(function(l){ var c = readCode(l); if(c && c.name){ S.team[c.name.toLowerCase()] = c; ok++; } else bad++; });
      if(ok) save();
      toast(ok ? ok + ' added to the board.' + (bad ? ' ' + bad + ' could not be read.' : '') : 'No score codes found. They start with WTR1.');
      if(ok) drawPop();
    };
    var cl = b.querySelector('#clrCodes'); if(cl) cl.onclick = function(){ S.team = {}; save(); drawPop(); };
  }
  var so = b.querySelector('#meOut'); if(so) so.onclick = function(){ HOST.signOut(); };
  b.querySelector('#svDown').onclick = function(){ var ok = download('work-the-room-save-' + (S.name || 'me').toLowerCase().replace(/[^a-z0-9]+/g,'-') + '-' + today() + '.json', saveText()); toast(ok ? 'Save file downloaded.' : 'Could not download here. Use the text option below.'); };
  b.querySelector('#svUp').onclick = function(){ b.querySelector('#svFile').click(); };
  b.querySelector('#svFile').onchange = function(){
    var f = this.files && this.files[0]; if(!f) return;
    var r = new FileReader(); r.onload = function(){ var st = readSave(String(r.result)); if(st) ask(st); else toast('That is not a Work the Room save file.'); }; r.readAsText(f);
  };
  b.querySelector('details.more').addEventListener('toggle', function(){ if(this.open) b.querySelector('#svText').value = saveText(); });
  b.querySelector('#svCopy').onclick = function(){ copyText(saveText(), b.querySelector('#svText')); };
  b.querySelector('#svLoadText').onclick = function(){ var st = readSave(b.querySelector('#svPaste').value); if(st) ask(st); else toast('That text is not a Work the Room save.'); };
}

/* ---------- games and levels ---------- */
var MODES = [
  {id:'door', name:'Door duty', blurb:'Greet them at the door. Walk them to their table.'},
  {id:'match', name:'Match up', blurb:'Flip the cards. Pair each face with its match.'},
  {id:'reveal', name:'Slow reveal', blurb:'The photo uncovers bit by bit. Call it early.'},
  {id:'round', name:'Round up', blurb:'Tap everyone who fits before the bar runs out.'}
];
var LEVELS = [
  {id:'l1', mode:'door', name:'Rehearsal', blurb:'Name tags on. Their table lights up.', ask:[], tags:true, hint:'glow', hearts:0, patience:0, spawn:2.5,
    rules:['Everyone wears a name tag.','Their table lights up. Walk them over.','Nothing to lose. Learn the room.']},
  {id:'l2', mode:'door', name:'Name tags off', blurb:'Greet each one by name.', ask:['name'], tags:false, hint:'text', hearts:3, patience:38, spawn:6,
    rules:['No name tags. Say who walked in.','A wrong pick costs them patience.','If someone walks off, you lose a heart.']},
  {id:'l3', mode:'door', name:'No seating chart', blurb:'Seat them from memory.', ask:['table'], tags:true, hint:null, hearts:3, patience:34, spawn:5,
    rules:['Name tags are back on.','No table numbers. Seat them from memory.','A wrong table costs them patience.']},
  {id:'l4', mode:'door', name:'Who’s who', blurb:'Name, then role.', ask:['name','role'], tags:false, hint:'text', hearts:3, patience:50, spawn:8,
    rules:['Say their name, then their role.','You still get the table number.','Three hearts.']},
  {id:'l5', mode:'door', name:'Gala night', blurb:'Name, role and table. No help.', ask:['name','role','table'], tags:false, hint:null, hearts:3, patience:54, spawn:8,
    rules:['Name, role and table from memory.','No name tags. No table numbers.','Three hearts. This is the real thing.']},
  {id:'rush', mode:'door', name:'Rush hour', blurb:'90 seconds. Seat as many as you can.', ask:['name','table'], tags:false, hint:null, hearts:0, patience:0, spawn:1.2, rush:90, noStars:true,
    rules:['90 seconds on the clock.','Name, then table. Go fast.','A wrong pick costs 3 seconds.']},
  {id:'m1', mode:'match', name:'Names', blurb:'Six faces, six names.', fact:'name',
    rules:['Twelve cards, face down.','Tap two. A face and its name make a pair.','Fewer misses and a faster finish score more.']},
  {id:'m2', mode:'match', name:'Roles', blurb:'Six faces, six roles.', fact:'role',
    rules:['Pair each face with their role.','Two faces or two roles is a miss.','Fewer misses and a faster finish score more.']},
  {id:'m3', mode:'match', name:'Tables', blurb:'Six faces, six table cards.', fact:'table',
    rules:['Pair each face with their table.','Tablemates can share a table card.','Fewer misses and a faster finish score more.']},
  {id:'v1', mode:'reveal', name:'Names', blurb:'Name them before the photo clears.', fact:'name', hearts:5,
    rules:['The photo is covered. Tiles drop one at a time.','Pick the name as soon as you know it.','A wrong pick or a slow call costs a heart. You have five.']},
  {id:'v2', mode:'reveal', name:'Roles', blurb:'Call their role early.', fact:'role', hearts:5,
    rules:['Same photo, harder ask: their role.','Earlier calls score more.','Five hearts.']},
  {id:'v3', mode:'reveal', name:'Tables', blurb:'Call their table early.', fact:'table', hearts:5,
    rules:['Pick the table they sit at.','Earlier calls score more.','Five hearts.']},
  {id:'u1', mode:'round', name:'By name', blurb:'Find the one face.', kind:'name', hearts:3,
    rules:['A name goes up. Tap that face.','The faces move every round.','A wrong face costs time. If the bar runs out, you lose a heart.']},
  {id:'u2', mode:'round', name:'By table', blurb:'Find everyone at the table.', kind:'table', hearts:3,
    rules:['A table goes up. Tap everyone who sits there.','The counter shows how many you have found.','A wrong face costs time. If the bar runs out, you lose a heart.']},
  {id:'u3', mode:'round', name:'Everything', blurb:'Tables, roles, towns and names.', kind:'mix', hearts:3,
    rules:['Tables, roles, towns and names, mixed.','Tap every face that fits.','A wrong face costs time. Three hearts.']}
];
function LVof(id){ return LEVELS.filter(function(L){ return L.id === id; })[0]; }
function modeOf(id){ return MODES.filter(function(M){ return M.id === id; })[0]; }
function levelsOf(mode){ return LEVELS.filter(function(L){ return L.mode === mode; }); }
function unlocked(id){ var L = LVof(id), list = levelsOf(L.mode), i = list.indexOf(L); if(i <= 0 || S.unlockAll) return true; var r = S.levels[list[i-1].id]; return !!(r && r.stars >= 1); }
function play(id){
  var L = LVof(id); if(!L) return;
  if(L.mode === 'door'){ if(!S.seen.door) startDoorTut(); else start(id); }
  else if(L.mode === 'match') matchStart(L);
  else if(L.mode === 'reveal') revealStart(L);
  else roundStart(L);
}
function nextDoor(){
  var list = levelsOf('door');
  for(var i=0;i<list.length;i++){ var L = list[i], r = S.levels[L.id]; if(L.rush) return L; if(!r || !r.stars) return unlocked(L.id) ? L : list[Math.max(0, i-1)]; }
  return list[list.length-1];
}
function modeStars(mid){ var ls = levelsOf(mid).filter(function(L){ return !L.noStars; }); return [ls.reduce(function(n, L){ return n + ((S.levels[L.id] || {}).stars || 0); }, 0), ls.length * 3]; }

/* ---------- home ---------- */
function ring3(pid){
  var r = 29, C2 = 2*Math.PI*r, seg = C2/3 - 7;
  function col(l){ return l === 2 ? 'var(--green)' : l === 1 ? 'var(--orange)' : 'var(--ringoff)'; }
  return '<svg viewBox="0 0 64 64" aria-hidden="true">' + ['name','role','table'].map(function(k, i){
    return '<circle cx="32" cy="32" r="' + r + '" fill="none" stroke="' + col(lvl(pid,k)) + '" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="' + seg.toFixed(1) + ' ' + (C2-seg).toFixed(1) + '" transform="rotate(' + (-90 + i*120 + 7) + ' 32 32)"/>';
  }).join('') + '</svg>';
}
function renderHome(){
  if(!DATA) return;
  var P = people(), n = going().length, d = daysToGala();
  var kn = known('name'), kr = known('role'), kt = known('table');
  var tried = going().some(function(p){ return lvl(p.id,'name') || lvl(p.id,'role') || lvl(p.id,'table'); });
  var day = d > 1 ? d + ' days to the gala.' : d === 1 ? 'The gala is tomorrow.' : d === 0 ? 'The gala is tonight.' : 'The gala was December 12.';
  $('#headline').textContent = (kn === n && kr === n && kt === n && n) ? 'You know all ' + n + ': faces, roles and tables. ' + day
    : tried ? 'You know ' + kn + ' of ' + n + ' faces. ' + day : n + ' officials to learn. ' + day;

  var pb = $('#btnPlay'), nx = nextDoor(); pb.hidden = false;
  if(!S.seen.door){ pb.innerHTML = I.play + '<span><b>Start the walkthrough</b><span>Door duty, step by step. Two minutes.</span></span>'; pb.onclick = startDoorTut; }
  else { pb.innerHTML = I.play + '<span><b>Play: ' + esc(nx.name) + '</b><span>Door duty. ' + esc(nx.blurb) + '</span></span>'; pb.onclick = function(){ play(nx.id); }; }

  var rk = rankOf(S.points), pct = rk.next ? (S.points - rk.at) / (rk.next[0] - rk.at) * 100 : 100, cr = $('#career'); cr.hidden = false;
  cr.innerHTML = '<span class="career-top">' + rankBadge(rk.i) + '<span class="cp"><b class="num">' + fmt(S.points) + '</b><em>career points</em></span><span class="rk">' + esc(rk.name) + '</span></span>' +
    '<span class="bar"><i style="width:' + pct.toFixed(1) + '%"></i></span><small>' + (rk.next ? fmt(rk.next[0] - S.points) + ' points to ' + esc(rk.next[1]) + '.' : 'Top rank reached.') + '</small>';
  cr.onclick = openMe;

  $('#tiles').innerHTML =
    '<button class="tile" data-t="days"><b class="num">' + (d >= 0 ? d : 0) + '</b><span>Days to gala</span></button>' +
    '<button class="tile" data-t="name"><b class="num">' + kn + '<small>of ' + n + '</small></b><span>Faces known</span></button>' +
    '<button class="tile" data-t="role"><b class="num">' + kr + '<small>of ' + n + '</small></b><span>Roles known</span></button>' +
    '<button class="tile" data-t="table"><b class="num">' + kt + '<small>of ' + n + '</small></b><span>Tables known</span></button>';
  $$('#tiles .tile').forEach(function(b){ b.onclick = function(){ openTile(b.dataset.t); }; });

  var ed = (HOST && HOST.saveRoster) ? 0 : Object.keys(S.edits).length;
  $('#edNote').innerHTML = ed ? '<p class="note"><span>Seating edited on this device (' + ed + ').</span><button class="link" id="undoEd">Undo edits</button></p>' : '';
  if(ed) $('#undoEd').onclick = function(){ S.edits = {}; save(); renderHome(); };

  $('#modes').innerHTML = MODES.map(function(M){
    var st = modeStars(M.id);
    return '<button class="mode" data-m="' + M.id + '" style="--mc:' + MODE_COL[M.id] + '">' + modePic(M.id) + '<b>' + esc(M.name) + '</b><span class="m-s">' + I.star.replace('{c}','') + '<span class="num">' + st[0] + ' of ' + st[1] + ' stars</span></span></button>';
  }).join('');
  $$('#modes .mode').forEach(function(b){ b.onclick = function(){ openMode(b.dataset.m); }; });

  $('#lineup').innerHTML = P.map(function(p){
    return '<button class="face' + (p.status === 'out' ? ' out' : '') + '" data-p="' + p.id + '" aria-label="Open this person’s card">' + ring3(p.id) + '<img src="' + IMG[p.id] + '" alt=""></button>';
  }).join('');
  $$('#lineup .face').forEach(function(b){ b.onclick = function(){ openPerson(b.dataset.p); }; });

  $('#src').textContent = DATA.source + (DATA.updated ? ' Guest list updated ' + DATA.updated + '.' : '') + ' ' + BUILD + '.';
  $('#setup').innerHTML = '';
  if(!$('#heroArt').firstChild) $('#heroArt').innerHTML = heroArt();
  var lg = $('#heroLogo'); if(LOGO){ if(!lg.getAttribute('src')) lg.src = LOGO; } else lg.hidden = true;
  if(HOST && HOST.hubUrl){ $('#heroHub').href = HOST.hubUrl; $('#heroHub').setAttribute('aria-label', 'Open the LEAD hub'); var hl = $('#hubLink'); hl.hidden = false; hl.href = HOST.hubUrl; }
  $('#doorLbl').innerHTML = DOOR_ICON + 'The door';
  $('#btnSound').innerHTML = S.sound ? I.son : I.soff;
  $('#btnSound').setAttribute('aria-label', S.sound ? 'Sound is on' : 'Sound is off');
  var me = $('#btnMe'), ini = (S.name || '').trim().split(/\s+/).map(function(w){ return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
  me.innerHTML = ini ? esc(ini) : I.me;
}
$('#btnSound').onclick = function(){ S.sound = !S.sound; save(); renderHome(); if(S.sound) sfx('ok'); };
$('#btnHelp').onclick = function(){ openPop({render:drawHow}); };
$('#btnChart').onclick = function(){ openPop({render:drawChart}); };
$('#btnMe').onclick = function(){ openMe(); };

function openMode(mid){
  openPop({render:function(b){
    var M = modeOf(mid), list = levelsOf(mid);
    b.innerHTML = '<div class="art-row">' + modePic(mid, 'pic lg') + '<div><h2>' + esc(M.name) + '</h2><p class="muted" style="margin-top:2px">' + esc(M.blurb) + '</p></div></div>' +
      '<div class="acts" style="margin:12px 0 14px"><button class="btn" id="mTut">' + (mid === 'door' ? 'Play the walkthrough' : 'Show me how') + '</button></div>' +
      '<div class="levels">' + list.map(function(L, i){
        var r = S.levels[L.id] || {}, open = unlocked(L.id);
        var right = !open ? I.lock : L.noStars ? (r.best ? 'Best ' + fmt(r.best) : 'Not played') : stars(r.stars || 0);
        return '<button class="lv' + (open ? '' : ' locked') + '" data-l="' + L.id + '"><span class="lv-n num">' + (i+1) + '</span><span class="lv-t"><b>' + esc(L.name) + '</b><span>' + esc(L.blurb) + (r.best && !L.noStars ? ' Best ' + fmt(r.best) + '.' : '') + '</span></span><span class="lv-s">' + right + '</span></button>';
      }).join('') + '</div>';
    b.querySelector('#mTut').onclick = function(){ if(mid === 'door') startDoorTut(); else { S.seen[mid] = false; play(list[0].id); } };
    $$('.lv', b).forEach(function(el, i){ el.onclick = function(){ if(unlocked(el.dataset.l)) play(el.dataset.l); else toast('Clear “' + esc(list[i-1].name) + '” first.'); }; });
  }});
}

function openPerson(pid){ openPop({render:function(b){ drawPerson(b, pid); }}); }
function openTile(t){
  openPop({render:function(b){
    if(t === 'days'){
      var d = daysToGala();
      b.innerHTML = '<h2>' + (d > 1 ? d + ' days to go' : d === 1 ? 'Tomorrow' : d === 0 ? 'Tonight' : 'The gala has passed') + '</h2><p>The gala is Saturday, December 12, 2026.</p><p class="muted small">' + esc(DATA.source) + '</p>';
      return;
    }
    var names = {name:'Faces', role:'Roles', table:'Tables'}, list0 = going(), h = '<h2>' + names[t] + ' you know</h2><p class="muted small">Known means right the first time, twice running. Door duty, Slow reveal and Round up all count.</p>';
    [[2,'Known'],[1,'Learning'],[0,'Not tried']].forEach(function(g){
      var list = list0.filter(function(p){ return lvl(p.id,t) === g[0]; });
      h += '<h3><span class="st st' + g[0] + '"><i></i>' + g[1] + ' (' + list.length + ')</span></h3><div class="grid-f">' + (list.map(function(p){ return miniFace(p); }).join('') || '<span class="muted small">Nobody here.</span>') + '</div>';
    });
    b.innerHTML = h; bindMini(b);
  }});
}

function drawPerson(b, pid){
  var p = person(pid), o = ORIG[pid], shared = !!(HOST && HOST.saveRoster), mgr = shared && HOST.canManage;
  var mates = going().filter(function(x){ return x.table === p.table && x.id !== p.id; });
  function m(k){ var l = lvl(pid,k); return '<span class="st st' + l + '"><i></i>' + ['Not tried','Learning','Known'][l] + '</span>'; }
  b.innerHTML =
    '<div class="pp-top"><img src="' + IMG[pid] + '" alt="Photo of ' + esc(p.name) + '"><div><h2 style="padding-right:36px">' + esc(p.name) + '</h2><p class="pp-r">' + esc(roleFull(p)) + '</p><p class="muted small">Town or area: ' + esc(p.area) + '</p></div></div>' +
    '<div class="pp-row"><div class="pp-table"><span class="disc num">' + p.table + '</span><span>Table ' + p.table + '</span></div><span class="st ' + p.status + '"><i></i>' + STATUS[p.status] + '</span></div>' +
    (mates.length && p.status !== 'out' ? '<h3>Also at table ' + p.table + '</h3><div class="mates">' + mates.map(function(x){ return miniFace(x); }).join('') + '</div>' : '') +
    '<h3>What you know</h3><div class="know"><div><span>Face to name</span>' + m('name') + '</div><div><span>Role</span>' + m('role') + '</div><div><span>Table</span>' + m('table') + '</div></div>' +
    (shared && !mgr ? '' : '<details class="edit"><summary>Seating changed?</summary>' +
      '<div class="ed-row"><span>Table</span><div class="stepper"><button data-d="-1" aria-label="One table lower">\u2212</button><input id="edT" type="number" inputmode="numeric" min="1" max="99" value="' + p.table + '" aria-label="Table number"><button data-d="1" aria-label="One table higher">+</button></div></div>' +
      '<div class="ed-row"><span>Status</span><div class="chips">' + ['plan','hold','out'].map(function(s){ return '<button class="chip" data-s="' + s + '" aria-pressed="' + (p.status === s) + '">' + {plan:'On the plan', hold:'On hold', out:'Not coming'}[s] + '</button>'; }).join('') + '</div></div>' +
      '<div class="ed-act"><button class="btn pri" id="edSave">' + (mgr ? 'Save for everyone' : 'Save change') + '</button>' + (p.edited ? '<button class="btn" id="edUndo">Back to the original plan</button>' : '') + '</div>' +
      '<p class="muted small" style="margin:0 0 12px">' + (mgr ? 'This updates the guest list for the whole team.' : 'Saved on this device only.') + '</p></details>') +
    (p.edited ? '<p class="muted small">Edited here. The original plan had table ' + o.table + ', ' + STATUS[o.status].toLowerCase() + '.</p>' : '<p class="muted small">' + esc(DATA.source) + '</p>');
  bindMini(b);
  var st = p.status, inp = b.querySelector('#edT');
  if(!inp) return;
  $$('.stepper button', b).forEach(function(x){ x.onclick = function(){ inp.value = Math.max(1, Math.min(99, (parseInt(inp.value,10) || p.table) + (+x.dataset.d))); }; });
  $$('.chip', b).forEach(function(c){ c.onclick = function(){ st = c.dataset.s; $$('.chip', b).forEach(function(y){ y.setAttribute('aria-pressed', y === c); }); }; });
  b.querySelector('#edSave').onclick = function(){
    var t = parseInt(inp.value, 10); if(!(t >= 1 && t <= 99)){ toast('Enter a table from 1 to 99.'); return; }
    if(t !== p.table && S.facts[pid]) delete S.facts[pid].table;
    if(mgr){
      var btn = this; btn.disabled = true; btn.textContent = 'Saving\u2026';
      o.table = t; o.status = st; DATA.rev = new Date().toISOString(); DATA.updated = today(); S.tbl[pid] = t; S.rev = DATA.rev; save();
      Promise.resolve(HOST.saveRoster(DATA)).then(function(){ toast('Saved for everyone. ' + esc(p.name) + ': table ' + t + ', ' + STATUS[st].toLowerCase() + '.'); drawPop(); },
        function(){ toast('Could not save to the team site. Check your connection and try again.'); btn.disabled = false; btn.textContent = 'Save for everyone'; });
      return;
    }
    if(t === o.table && st === o.status) delete S.edits[pid]; else S.edits[pid] = {table:t, status:st};
    save(); toast('Saved. ' + esc(p.name) + ': table ' + t + ', ' + STATUS[st].toLowerCase() + '.'); drawPop();
  };
  var u = b.querySelector('#edUndo'); if(u) u.onclick = function(){ if(S.facts[pid]) delete S.facts[pid].table; delete S.edits[pid]; save(); drawPop(); };
}

function drawChart(b){
  var list0 = going(), tabs = [];
  list0.forEach(function(p){ if(tabs.indexOf(p.table) < 0) tabs.push(p.table); }); tabs.sort(function(a,c){ return a-c; });
  var out = people().filter(function(p){ return p.status === 'out'; });
  b.innerHTML = '<h2>Seating chart</h2><p class="muted small">' + list0.length + ' officials at ' + tabs.length + ' tables. Tap a face for the details.</p>' +
    tabs.map(function(t){ return '<div class="chart-row"><span class="disc num" role="img" aria-label="Table ' + t + '">' + t + '</span><div class="grid-f">' + list0.filter(function(p){ return p.table === t; }).map(function(p){ return miniFace(p, p.status === 'hold' ? 'On hold' : ''); }).join('') + '</div></div>'; }).join('') +
    (out.length ? '<h3>Not coming</h3><div class="grid-f">' + out.map(function(p){ return miniFace(p); }).join('') + '</div>' : '') +
    '<p class="muted small" style="margin-top:14px">' + esc(DATA.source) + '</p>';
  bindMini(b);
}

function drawHow(b){
  b.innerHTML = '<h2>How it works</h2>' +
    '<ol class="how"><li>Four games, one guest list. Start with the Door duty walkthrough.</li><li>Every game you finish adds its score to your career points. Points move you up the ranks.</li><li>Get a face, role or table right the first time, twice running, and it turns green on the home screen.</li><li>Your progress saves in this browser. Tap your score to back it up or share it.</li></ol>' +
    '<p class="muted small">The floor in Door duty is a game board, not the real floor plan. The extra tables are there to test you.</p>' +
    (HOST && HOST.saveRoster && HOST.canManage ? '<h3>Guest list (coordinators)</h3><p class="muted small">' + DATA.people.length + ' people loaded. Loading a new file replaces the list for the whole team.</p>' +
      '<div class="acts" style="margin-top:8px"><button class="btn" id="glUp">Load a guest list file</button><button class="btn" id="glDown">Download this list</button></div><input type="file" id="glFile" accept=".json,application/json" hidden>' +
      '<div class="set" style="border-top:0"><span>Offer the game at sign-in</span><button class="chip" id="glOn" aria-pressed="true">Checking\u2026</button></div>' : '') +
    '<h3>Settings</h3>' +
    '<div class="set"><span>Sound</span><button class="chip" id="sSound" aria-pressed="' + S.sound + '">' + (S.sound ? 'On' : 'Off') + '</button></div>' +
    '<div class="set"><span>Look</span><div class="chips">' + ['auto','light','dark'].map(function(t){ return '<button class="chip" data-th="' + t + '" aria-pressed="' + (S.theme === t) + '">' + {auto:'Match phone', light:'Light', dark:'Dark'}[t] + '</button>'; }).join('') + '</div></div>' +
    '<div class="set"><span>All levels open</span><button class="chip" id="sUnlock" aria-pressed="' + S.unlockAll + '">' + (S.unlockAll ? 'On' : 'Off') + '</button></div>' +
    '<div class="set"><span>Walkthroughs</span><button class="chip" id="sSeen">Show them again</button></div>' +
    '<div class="set"><span>Progress</span><button class="chip" id="sReset">Start over</button></div>';
  var up = b.querySelector('#glUp');
  if(up){
    up.onclick = function(){ b.querySelector('#glFile').click(); };
    b.querySelector('#glFile').onchange = function(){ rosterFromFile(this.files && this.files[0], function(){ closeAllPops(); }); };
    b.querySelector('#glDown').onclick = function(){ var ok = download('gala-roster.private.json', JSON.stringify(DATA)); toast(ok ? 'Downloaded. Keep this file private.' : 'Could not download here.'); };
    var on = b.querySelector('#glOn'), state = true, paintOn = function(){ on.textContent = state ? 'On' : 'Off'; on.setAttribute('aria-pressed', state); };
    if(HOST.info) Promise.resolve(HOST.info()).then(function(i){ state = !!(i && i.on); paintOn(); }, function(){ paintOn(); }); else paintOn();
    on.onclick = function(){ state = !state; paintOn(); Promise.resolve(HOST.setOn(state)).then(function(){ toast(state ? 'People will be offered the game when they sign in.' : 'The game is hidden at sign-in. This page still works.'); }, function(){ state = !state; paintOn(); toast('Could not save that.'); }); };
  }
  b.querySelector('#sSound').onclick = function(){ S.sound = !S.sound; save(); drawPop(); if(S.sound) sfx('ok'); };
  $$('[data-th]', b).forEach(function(c){ c.onclick = function(){ S.theme = c.dataset.th; save(); applyTheme(); drawPop(); }; });
  b.querySelector('#sUnlock').onclick = function(){ S.unlockAll = !S.unlockAll; save(); drawPop(); };
  b.querySelector('#sSeen').onclick = function(){ S.seen = {}; save(); toast('Each game will walk you through it again.'); };
  var armed = false;
  b.querySelector('#sReset').onclick = function(){ if(!armed){ armed = true; this.textContent = 'Tap again to wipe scores'; return; } var keep = {name:S.name, sound:S.sound, theme:S.theme, edits:S.edits, rev:S.rev}; S = Object.assign(blank(), keep); save(); toast('Progress cleared.'); drawPop(); };
}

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

/* ---------- Door duty ---------- */
var G = null, raf = 0, lastTs = 0, RC = 207.3;

function boardTables(ppl){
  var real = []; ppl.forEach(function(p){ if(real.indexOf(p.table) < 0) real.push(p.table); });
  var set = real.slice(), want = Math.max(12, Math.ceil((real.length + 4) / 4) * 4), offs = [1,-1,2,-2,3,-3,4,-4,5,-5,6,-6];
  outer: for(var i=0;i<offs.length;i++){ for(var j=0;j<real.length;j++){ var c = real[j] + offs[i]; if(c >= 1 && set.indexOf(c) < 0){ set.push(c); if(set.length >= want) break outer; } } }
  return set.sort(function(a,b){ return a-b; });
}
function rushOrder(){
  var here = G.waiting.map(function(g){ return g.pid; });
  return shuffle(G.ppl.filter(function(p){ return here.indexOf(p.id) < 0; })).sort(function(a,b){ return (lvl(a.id,'name') + lvl(a.id,'table')) - (lvl(b.id,'name') + lvl(b.id,'table')); }).map(function(p){ return p.id; });
}
function newGame(cfg, ppl){
  var byId = {}; ppl.forEach(function(p){ byId[p.id] = p; });
  return {cfg:cfg, ppl:ppl, byId:byId, tables:boardTables(ppl), pending:[], waiting:[], active:null, phase:'idle',
          hearts:cfg.hearts, score:0, combo:0, bestCombo:0, served:0, slips:0, missed:{}, seated:{}, spawnT:.4, time:cfg.rush || 0, freeze:0, after:null, paused:true, over:false, uid:0};
}
function newGuest(pid, c){ return {id:++G.uid, pid:pid, max:c.patience, pat:c.patience, clean:true, tried:{}, done:{}, wrong:{name:[], role:[]}, wrongT:[], opts:{}, pts:0, qi:0, t0:0, fresh:true, el:null}; }
/* nothing learned or scored during the walkthrough */
function learn(pid, k, ok){ if(G && G.cfg.tut) return; rec(pid, k, ok); }

function start(id){
  var cfg = LVof(id), ppl = going();
  if(ppl.length < 2){ toast('You need at least two people on the plan to play.'); return; }
  stopAll();
  G = newGame(cfg, ppl); G.pending = shuffle(ppl.map(function(p){ return p.id; }));
  show('game'); drawGame();
  introPop(cfg, 'Open the doors', function(){ G.paused = false; lastTs = 0; raf = requestAnimationFrame(loop); });
}

function loop(ts){
  if(!G || G.over) return;
  raf = requestAnimationFrame(loop);
  var dt = lastTs ? Math.min(.1, (ts - lastTs) / 1000) : 0; lastTs = ts;
  advance(dt);
}
function advance(dt){
  if(!G || G.over || G.paused) return;
  if(G.freeze > 0){ G.freeze -= dt; if(G.freeze <= 0){ var f = G.after; G.after = null; if(f) f(); } return; }
  tick(dt);
}
function tick(dt){
  var c = G.cfg;
  if(c.tut){ paint(); return; }
  if(c.rush && !G.pending.length) G.pending = rushOrder();
  if(G.pending.length && G.waiting.length < 3){ G.spawnT -= dt; if(G.spawnT <= 0 || !G.waiting.length){ spawn(); G.spawnT = c.spawn; } }
  if(c.patience){ var w = G.waiting.slice(); for(var i=0;i<w.length;i++){ w[i].pat -= dt; if(w[i].pat <= 0){ walkOff(w[i]); return; } } }
  if(c.rush){ G.time -= dt; if(G.time <= 0){ G.time = 0; paint(); finish(true); return; } }
  paint();
  if(!c.rush && !G.pending.length && !G.waiting.length) finish(true);
}
function spawn(){
  var pid = G.pending.shift(), c = G.cfg, p = G.byId[pid];
  if(c.rush && G.seated[p.table]){ G.seated[p.table] = G.seated[p.table].filter(function(x){ return x !== pid; }); drawSeats(p.table); }
  G.waiting.push(newGuest(pid, c));
  drawDoor(); setBanner();
}

function pick(g){
  if(!G || G.over || G.paused || G.freeze > 0 || G.active) return;
  if(CO && !coachAllows('pick')) return;
  G.active = g; G.phase = 'card'; g.t0 = performance.now(); sfx('tap'); drawDoor(); $('#card').hidden = false; drawCard(false);
  coachEvent('pick');
}
function closeCard(){ $('#card').hidden = true; }
function cardSteps(){ return G.cfg.ask.filter(function(k){ return k !== 'table'; }); }
function optsFor(g, k){
  if(g.opts[k]) return g.opts[k];
  var me = G.byId[g.pid], others = shuffle(G.ppl.filter(function(p){ return p.id !== g.pid; })), take;
  if(k === 'role'){ var same = others.filter(function(p){ return p.kind === me.kind; }).slice(0,2); take = same.concat(others.filter(function(p){ return same.indexOf(p) < 0; })).slice(0,3); }
  else take = others.slice(0,3);
  return (g.opts[k] = shuffle([me].concat(take)));
}
function drawCard(reveal){
  var g = G.active; if(!g) return;
  var p = G.byId[g.pid], c = G.cfg, qs = cardSteps(), k = reveal ? qs[g.qi-1] : qs[g.qi];
  var showName = c.tags || g.done.name, showRole = c.tags || g.done.role || (g.done.name && qs.indexOf('role') < 0);
  $('#cardImg').src = IMG[p.id];
  $('#pbar').style.visibility = c.patience ? 'visible' : 'hidden';
  var who = '';
  if(showName){
    who = '<div class="nm">' + esc(p.name) + '</div>' + (showRole ? '<div class="rl">' + esc(roleLine(p)) + '<br>' + esc(p.area) + '</div>' : '') +
          (c.hint === 'glow' ? '<div class="tb"><span class="disc num">' + p.table + '</span>Table ' + p.table + '</div>' : '') +
          (p.status === 'hold' ? '<div><span class="pill">On hold, not confirmed</span></div>' : '');
  } else who = '<div class="nm">Who just walked in?</div>';
  $('#cardWho').innerHTML = who;
  var q = $('#cardQ'), o = $('#cardOpts'); q.textContent = ''; o.innerHTML = ''; o.className = 'opts';
  if(k){
    if(k === 'role' && !reveal) q.textContent = 'What’s their role?';
    if(k === 'name') o.className = 'opts two';
    optsFor(g, k).forEach(function(x){
      var b = document.createElement('button'); b.className = 'opt'; b.dataset.o = x.id;
      b.innerHTML = k === 'name' ? esc(x.name) : esc(roleLine(x)) + '<span>' + esc(x.area) + '</span>';
      if(g.wrong[k].indexOf(x.id) >= 0){ b.classList.add('no'); b.disabled = true; }
      if(reveal){ b.disabled = true; b.classList.add(x.id === g.pid ? 'yes' : 'dim'); }
      b.onclick = function(){ answer(k, x.id); };
      o.appendChild(b);
    });
  } else if(c.tags){
    var w = document.createElement('button'); w.className = 'btn pri'; w.id = 'walk';
    w.textContent = c.hint ? 'Walk them to table ' + p.table : 'Walk them to their table';
    w.onclick = function(){ if(G.paused || G.freeze > 0) return; if(CO && !coachAllows('escort')) return; sfx('tap'); toEscort(); };
    o.appendChild(w);
  }
  paint();
}
function answer(k, oid){
  var g = G.active; if(!g || G.phase !== 'card' || G.paused || G.freeze > 0) return;
  if(CO && !coachAllows('escort')) return;
  if(oid === g.pid){
    var first = !g.tried[k]; learn(g.pid, k, first); g.done[k] = true; g.pts += first ? 100 : 40; g.qi++; sfx('ok'); if(!G.cfg.tut) save();
    drawCard(true);
    if(cardSteps()[g.qi]){ G.freeze = .55; G.after = function(){ drawCard(false); }; }
    else { G.freeze = .85; G.after = toEscort; }
  } else {
    if(g.wrong[k].indexOf(oid) >= 0) return;
    g.wrong[k].push(oid); g.tried[k] = true; miss(g, k); drawCard(false);
    coachEvent('wrong');
  }
}
function miss(g, k){
  var c = G.cfg; g.clean = false; G.combo = 0;
  if(c.ask.indexOf(k) >= 0){ (G.missed[g.pid] || (G.missed[g.pid] = {}))[k] = 1; }
  if(c.tut){ if(g.max) g.pat = Math.max(g.max * .15, g.pat - g.max * .2); }
  else if(c.patience) g.pat -= g.max * .2; else if(c.rush) G.time = Math.max(.01, G.time - 3); else G.slips++;
  sfx('bad'); buzz(); drawHud();
}
function toEscort(){
  if(!G || !G.active) return;
  closeCard(); G.phase = 'escort'; setBanner();
  if(G.cfg.hint === 'glow'){ var el = tblEl(G.byId[G.active.pid].table); if(el) el.classList.add('glow'); }
  coachEvent('escort');
}
function tblEl(t){ return document.querySelector('.tbl[data-t="' + t + '"]'); }
function clearMarks(){ $$('.tbl').forEach(function(e){ e.classList.remove('no','glow','shake'); }); }
function tapTable(t){
  var g = G && G.active; if(!g || G.phase !== 'escort' || G.paused || G.freeze > 0) return;
  if(CO && !coachAllows('seat')) return;
  var p = G.byId[g.pid], c = G.cfg, el = tblEl(t), asked = c.ask.indexOf('table') >= 0;
  if(t === p.table){
    var first = !g.tried.table;
    if(asked){ learn(g.pid, 'table', first); g.done.table = true; }
    g.pts += asked ? (first ? 100 : 40) : (first ? 50 : 20);
    seat(g, el);
  } else {
    if(g.wrongT.indexOf(t) >= 0) return;
    g.wrongT.push(t); g.tried.table = true; el.classList.add('no','shake'); setTimeout(function(){ el.classList.remove('shake'); }, 320);
    miss(g, 'table');
    coachEvent('wrongTable');
  }
}
function seat(g, el){
  var p = G.byId[g.pid], c = G.cfg, run = G, bonus = 0;
  if(c.patience) bonus = Math.round(100 * Math.max(0, g.pat) / g.max);
  else if(c.rush) bonus = Math.max(0, Math.round(100 - 8 * (performance.now() - g.t0) / 1000));
  var mult = 1 + .25 * Math.min(G.combo, 8), gain = round5((g.pts + bonus) * mult);
  G.score += gain; G.served++;
  if(g.clean){ G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo); }
  var from = g.el && g.el.btn;
  var done = function(){ if(G !== run) return; (G.seated[p.table] || (G.seated[p.table] = [])).push(p.id); drawSeats(p.table, true); floatPts(el, '+' + gain); };
  fly(from, el, IMG[p.id], done);
  G.waiting = G.waiting.filter(function(x){ return x !== g; }); G.active = null; G.phase = 'idle';
  clearMarks(); sfx('seat'); if(!c.tut) save(); drawDoor(); drawHud(); setBanner();
  coachEvent('seat');
}
function walkOff(g){
  var p = G.byId[g.pid], c = G.cfg; G.combo = 0;
  c.ask.forEach(function(k){ if(!g.done[k]){ rec(g.pid, k, false); (G.missed[g.pid] || (G.missed[g.pid] = {}))[k] = 1; } });
  G.waiting = G.waiting.filter(function(x){ return x !== g; });
  if(G.active === g){ G.active = null; G.phase = 'idle'; closeCard(); clearMarks(); }
  G.pending.push(g.pid);
  if(c.hearts) G.hearts--;
  sfx('walk'); buzz(); save();
  var gm = $('#game'); gm.classList.remove('hit'); void gm.offsetWidth; gm.classList.add('hit');
  toast('<b>' + esc(p.name) + '</b> walked off. ' + esc(roleLine(p)) + ', table ' + p.table + '.', IMG[p.id], 3600);
  drawDoor(); drawHud(); setBanner();
  if(c.hearts && G.hearts <= 0){ G.freeze = 1.3; G.after = function(){ finish(false); }; }
}
function finish(cleared){
  if(!G || G.over) return;
  G.over = true; cancelAnimationFrame(raf); closeCard(); clearToast();
  var R = G, c = G.cfg, st = 0;
  if(cleared && !c.rush) st = c.hearts ? Math.max(1, G.hearts) : (G.slips === 0 ? 3 : G.slips <= 2 ? 2 : 1);
  if(cleared && c.rush) st = 1;
  var r = endRun(c.id, G.score, st, cleared), list = levelsOf('door'), nx = list[list.indexOf(c) + 1];
  showResults({cleared:cleared, mode:'door', where:'Door duty, ' + c.name, r:r, missed:R.missed,
    title:c.rush ? 'Time. ' + R.served + ' seated.' : !cleared ? 'The night ended early' : st === 3 ? 'Clean night. Everyone seated.' : 'Everyone seated',
    stars:c.rush ? null : st,
    tiles:[[R.served, 'Seated', c.rush ? '' : 'of ' + R.ppl.length], [R.bestCombo, 'Best run, no mistakes']],
    review:c.ask.length > 0,
    next:cleared && nx ? {label:nx.name, fn:function(){ play(nx.id); }} : null,
    again:function(){ start(c.id); }});
}

/* drawing the game screen */
function drawGame(){
  var b = $('#board');
  b.innerHTML = G.tables.map(function(t){ return '<button class="tbl" data-t="' + t + '" aria-label="Table ' + t + '"><span class="disc num">' + t + '</span></button>'; }).join('');
  $$('.tbl', b).forEach(function(el){ el.onclick = function(){ tapTable(+el.dataset.t); }; });
  drawDoor(); drawHud(); setBanner(); paint(); sizeBoard();
}
function sizeBoard(){
  var b = $('#board'); if(!G || !b.clientWidth) return;
  var n = G.tables.length, W = b.clientWidth - 12, H = b.clientHeight - 20, best = null;
  [3,4,5,6].forEach(function(c){ var s = Math.min(W / c, H / Math.ceil(n / c)); if(!best || s > best.s + .5) best = {c:c, s:s}; });
  var tb = Math.max(60, Math.min(116, Math.floor(best.s * .9)));
  G.tb = tb; b.style.setProperty('--cols', best.c); b.style.setProperty('--tb', tb + 'px'); b.style.setProperty('--st', Math.round(Math.max(22, tb * .3)) + 'px');
  Object.keys(G.seated).forEach(function(t){ drawSeats(+t); });
}
window.addEventListener('resize', function(){ sizeBoard(); if(typeof revealSize === 'function') revealSize(); });
function drawSeats(t, fresh){
  var el = tblEl(t); if(!el) return;
  $$('.seat', el).forEach(function(s){ s.remove(); });
  var list = (G.seated[t] || []).slice(0, 8), n = list.length, r = (G.tb || 78) * .44;
  list.forEach(function(pid, i){
    var a = (90 + (i - (n-1)/2) * 46) * Math.PI / 180, im = document.createElement('img');
    im.className = 'seat' + (fresh && i === n-1 ? ' new' : ''); im.src = IMG[pid]; im.alt = ''; im.style.setProperty('--x', (r*Math.cos(a)).toFixed(1) + 'px'); im.style.setProperty('--y', (r*Math.sin(a)).toFixed(1) + 'px');
    el.appendChild(im);
  });
}
function drawDoor(){
  var s = $('#slots'), c = G.cfg; s.innerHTML = ''; s.classList.toggle('busy', !!G.active);
  for(var i=0;i<3;i++){
    var g = G.waiting[i], d = document.createElement('div'); d.className = 'slot' + (c.tags ? '' : ' tight');
    if(g){
      var p = G.byId[g.pid];
      d.innerHTML = '<button class="guest' + (G.active === g ? ' on' : '') + '" aria-label="' + (c.tags ? esc(p.name) : 'Guest at the door') + '">' +
        (c.patience ? '<svg viewBox="0 0 72 72" aria-hidden="true"><circle class="trk" cx="36" cy="36" r="33"/><circle class="bar" cx="36" cy="36" r="33" transform="rotate(-90 36 36)"/></svg>' : '') +
        '<img src="' + IMG[p.id] + '" alt=""></button>' + (c.tags ? '<span class="gname">' + esc(p.name) + '</span>' : '');
      if(g.fresh){ d.classList.add('in'); g.fresh = false; }
      var btn = d.querySelector('.guest'); g.el = {btn:btn, ring:d.querySelector('.bar')};
      (function(g){ btn.onclick = function(){ pick(g); }; })(g);
    } else d.innerHTML = '<span class="ghost"></span>';
    s.appendChild(d);
  }
  $('#coming').textContent = (c.rush || c.tut) ? '' : G.pending.length ? G.pending.length + ' still to arrive' : 'Everyone has arrived';
}
function drawHud(){
  var c = G.cfg;
  $('#lives').innerHTML = c.hearts ? hearts(G.hearts, c.hearts) : c.rush ? '' : 'Practice';
  $('#lives').setAttribute('aria-label', c.hearts ? G.hearts + ' hearts left' : '');
  $('#timer').hidden = !c.rush; $('#rushbar').hidden = !c.rush;
  $('#left').textContent = c.tut ? '' : c.rush ? G.served + ' seated' : (G.pending.length + G.waiting.length) + ' left';
  $('#score').textContent = fmt(G.score);
  var cb = $('#combo'); cb.hidden = G.combo < 2; cb.textContent = G.combo + ' in a row';
}
function setBanner(){
  if(!G) return; var el = $('#banner'), g = G.active, h;
  if(g && G.phase === 'escort'){
    var p = G.byId[g.pid];
    h = '<img src="' + IMG[p.id] + '" alt=""><span>' + (G.cfg.hint ? 'Walk <b>' + esc(p.name) + '</b> to <b>table ' + p.table + '</b>.' : 'Where does <b>' + esc(p.name) + '</b> sit? Tap the table.') + '</span>';
    el.className = 'banner go';
  } else { h = '<span>' + (G.waiting.length ? 'Tap someone at the door.' : G.cfg.tut ? 'The doors are about to open.' : 'More guests are on the way.') + '</span>'; el.className = 'banner'; }
  el.innerHTML = h;
}
function paint(){
  if(!G) return; var c = G.cfg;
  if(c.patience){
    var low = 0;
    G.waiting.forEach(function(g){
      var f = Math.max(0, g.pat / g.max);
      if(g.el && g.el.ring){ g.el.ring.style.strokeDashoffset = (RC * (1 - f)).toFixed(1); g.el.btn.classList.toggle('low', f < .35); }
      if(f < .35 && g !== G.active) low++;
    });
    var a = G.active;
    if(a && G.phase === 'card'){
      var bar = $('#pbarI'), f = Math.max(0, a.pat / a.max); bar.style.width = (f*100).toFixed(1) + '%'; bar.classList.toggle('low', f < .35);
      var others = G.waiting.length - 1, w = $('#cardWait');
      w.className = 'wait' + (low ? ' warn' : '');
      w.textContent = low ? 'Someone at the door is running out of patience.' : others > 0 ? others + ' more at the door.' : '';
    }
  } else if($('#cardWait').textContent) $('#cardWait').textContent = '';
  if(c.rush){ var ti = $('#timerI'); ti.style.width = (G.time / c.rush * 100).toFixed(1) + '%'; ti.classList.toggle('low', G.time < 15); $('#timerT').textContent = Math.ceil(G.time) + 's'; }
}
function fly(from, to, src, done){
  if(!from || !to || reduced()){ done(); return; }
  var a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), s = 48, im = document.createElement('img');
  im.className = 'fly'; im.src = src; im.alt = '';
  im.style.cssText = 'left:' + (a.left + a.width/2 - s/2) + 'px;top:' + (a.top + a.height/2 - s/2) + 'px;width:' + s + 'px;height:' + s + 'px';
  document.body.appendChild(im);
  var dx = (b.left + b.width/2) - (a.left + a.width/2), dy = (b.top + b.height/2) - (a.top + a.height/2);
  requestAnimationFrame(function(){ requestAnimationFrame(function(){ im.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(.55)'; }); });
  setTimeout(function(){ im.remove(); done(); }, 440);
}

function pause(){
  if(!G || G.over || G.paused) return;
  G.paused = true;
  var tut = G.cfg.tut;
  openPop({onClose:function(){ if(G){ G.paused = false; lastTs = 0; } }, render:function(b){
    b.innerHTML = '<h2>Paused</h2><p class="muted">' + (tut ? 'Door duty walkthrough.' : esc(G.cfg.name) + '. Score ' + fmt(G.score) + '.') + '</p>' +
      '<div class="set" style="margin-top:14px"><span>Sound</span><button class="chip" id="pSound" aria-pressed="' + S.sound + '">' + (S.sound ? 'On' : 'Off') + '</button></div>' +
      '<div class="acts"><button class="btn pri" id="pGo">Keep ' + (tut ? 'going' : 'playing') + '</button>' + (tut ? '' : '<button class="btn" id="pRe">Start level over</button>') + '<button class="btn warn" id="pQuit">' + (tut ? 'Leave the walkthrough' : 'Quit to home') + '</button></div>';
    b.querySelector('#pSound').onclick = function(){ S.sound = !S.sound; save(); drawPop(); };
    b.querySelector('#pGo').onclick = closePop;
    var re = b.querySelector('#pRe'); if(re) re.onclick = function(){ start(G.cfg.id); };
    b.querySelector('#pQuit').onclick = goHome;
  }});
}
$('#btnPause').onclick = pause;

/* ---------- Door duty walkthrough: three guests, one new idea each ---------- */
var TUT = {id:'tut', mode:'door', name:'Walkthrough', ask:[], tags:true, hint:'glow', hearts:3, patience:0, spawn:9e9, tut:true};
function startDoorTut(){
  var ppl = going();
  if(ppl.length < 3){ S.seen.door = true; save(); start('l1'); return; }
  stopAll();
  var pool = shuffle(ppl.filter(function(p){ return p.status === 'plan'; })); if(pool.length < 3) pool = shuffle(ppl);
  var trio = [];
  pool.forEach(function(p){ if(trio.length < 3 && !trio.some(function(x){ return x.table === p.table; })) trio.push(p); });
  pool.forEach(function(p){ if(trio.length < 3 && trio.indexOf(p) < 0) trio.push(p); });
  var a = trio[0], b = trio[1], c = trio[2];
  G = newGame(Object.assign({}, TUT), ppl); G.paused = false;
  show('game'); drawGame(); lastTs = 0; raf = requestAnimationFrame(loop);
  function arrive(p, flags, frac){
    G.cfg = Object.assign({}, TUT, flags);
    var g = newGuest(p.id, G.cfg); g.pat = g.max * frac; G.waiting.push(g);
    drawDoor(); drawHud(); setBanner(); paint();
  }
  var guest = function(){ var g = document.querySelector('.guest'); return g ? g.parentNode : null; };
  var tb = function(p){ return function(){ return tblEl(p.table); }; };
  var seen = function(){ S.seen.door = true; save(); };
  coachStart([
    {at:'#board', pad:0, place:'bottom', say:'This is the floor. Each circle is a table.'},
    {at:'.door', say:'This is the door. Guests line up here.'},
    {pre:function(){ arrive(a, {}, 1); }, at:guest, expect:'pick', say:'Someone just walked in. <b>Tap them.</b>'},
    {at:'.card-in', expect:'escort', say:'Their card: name, role and table. <b>Tap the blue button.</b>'},
    {at:tb(a), expect:'seat', say:'Their table is lit up. <b>Tap it.</b>',
      onOther:function(n){ if(n === 'wrongTable') coachSay('Not that one. Look for the lit table, number ' + a.table + '.'); }},
    {at:tb(a), say:'Seated. Door, card, table. That is the whole loop.'},
    {pre:function(){ arrive(b, {tags:false, ask:['name'], hint:'text', patience:30}, .7); }, at:guest, say:'New guest, no name tag. The ring is their patience. It drains while they wait.'},
    {at:guest, expect:'pick', say:'<b>Tap them.</b>'},
    {at:'.card-in', expect:'escort', say:'<b>Pick who it is.</b> A wrong pick costs patience.',
      onOther:function(n){ if(n === 'wrong') coachSay('Not them. That cost some patience. <b>Try another name.</b>'); }},
    {at:tb(b), expect:'seat', say:'Right. The line up top says where to walk them. <b>Tap table ' + b.table + '.</b>',
      onOther:function(n){ if(n === 'wrongTable') coachSay('Wrong table. That costs patience too. <b>Find table ' + b.table + '.</b>'); }},
    {at:'#lives', say:'If patience runs out, they walk off and you lose a heart. Lose all three and the night ends.'},
    {at:'#score', say:'Quick seats score more. Seat people in a row with no mistakes and each one is worth more.'},
    {pre:function(){ arrive(c, {ask:['table'], hint:null, patience:30}, 1); }, at:guest, expect:'pick', say:'Last one. <b>Tap them.</b>'},
    {at:'.card-in', expect:'escort', say:'Later levels hide the table. ' + esc(c.name) + ' sits at <b>table ' + c.table + '</b>. Remember it, then <b>tap the blue button.</b>'},
    {at:'#board', pad:0, place:'bottom', expect:'seat', say:'Where does ' + esc(c.name) + ' sit? <b>Tap the table.</b>',
      onOther:function(n){ if(n === 'wrongTable') coachSay('Not that one. ' + esc(c.name) + ' sits at <b>table ' + c.table + '</b>.'); }},
    {at:null, say:'That is everything. Next is Rehearsal: all ' + ppl.length + ' guests, name tags on, nothing to lose.',
      buttons:[{label:'Home', fn:function(){ seen(); goHome(); }}, {label:'Play Rehearsal', pri:true, fn:function(){ seen(); start('l1'); }}]}
  ], null, function(){ seen(); goHome(); openMode('door'); });
}

/* ---------- shared: starting, stopping, intro and results ---------- */
var ST = null, sraf = 0, slast = 0;   /* the three card-and-tap games share one stage */
function stopAll(){ cancelAnimationFrame(raf); cancelAnimationFrame(sraf); coachKill(); closeAllPops(); closeCard(); clearToast(); G = null; ST = null; }
function goHome(){ stopAll(); show('home'); renderHome(); }

function introPop(cfg, goLabel, onGo){
  var M = modeOf(cfg.mode), list = levelsOf(cfg.mode), n = list.indexOf(cfg) + 1;
  openPop({sticky:true, render:function(b){
    b.innerHTML = '<div class="art-row">' + modePic(cfg.mode, 'pic lg') + '<div><p class="muted small" style="margin:0">' + esc(M.name) + ', level ' + n + ' of ' + list.length + '</p><h2>' + esc(cfg.name) + '</h2></div></div><ul class="rules">' + cfg.rules.map(function(r){ return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' +
      '<div class="acts"><button class="btn pri" id="go">' + esc(goLabel) + '</button><button class="btn" id="back">Back</button></div>';
    b.querySelector('#go').onclick = function(){ pops.pop(); drawPop(); sfx('ok'); onGo(); };
    b.querySelector('#back').onclick = goHome;
  }});
}
function showResults(o){
  sfx(o.cleared ? 'win' : 'walk');
  var miss = Object.keys(o.missed || {}), words = {name:'name', role:'role', table:'table'}, r = o.r;
  openPop({sticky:true, render:function(b){
    b.innerHTML = '<div class="res"><div class="art-row">' + modePic(o.mode, 'pic lg') + '<div><p class="muted small" style="margin:0">' + esc(o.where) + '</p><h2 style="padding-right:0">' + o.title + '</h2></div></div>' + (o.stars == null ? '' : stars(o.stars, 'big')) + BARS +
      (r.rankUp ? '<p class="rankup">' + rankBadge(rankOf(S.points).i) + '<span>New rank: <b>' + esc(r.rankUp) + '</b></span></p>' : '') +
      '<div class="tiles" style="grid-template-columns:repeat(2,1fr)">' +
        '<div class="tile"><b class="num">' + fmt(r.gained) + '</b><span>Score' + (r.isBest ? ', new best' : '') + '</span></div>' +
        '<div class="tile"><b class="num">' + fmt(S.points) + '</b><span>Career points</span></div>' +
        o.tiles.map(function(t){ return '<div class="tile"><b class="num">' + t[0] + (t[2] ? '<small>' + t[2] + '</small>' : '') + '</b><span>' + t[1] + '</span></div>'; }).join('') + '</div>' +
      '<p class="muted small" style="margin-top:8px">Best score on this level: ' + fmt(r.best) + '.</p>' +
      (miss.length ? '<h3>Look these over (' + miss.length + ')</h3><div class="grid-f">' + miss.map(function(pid){ return miniFace(person(pid), Object.keys(o.missed[pid]).map(function(k){ return words[k] || k; }).join(', ')); }).join('') + '</div>'
                   : (o.review ? '<p class="muted">No misses. Nothing to review.</p>' : '')) +
      '<div class="acts">' + (o.next ? '<button class="btn pri" id="rNext">Next: ' + esc(o.next.label) + '</button>' : '') +
        '<button class="btn' + (o.next ? '' : ' pri') + '" id="rAgain">Play again</button><button class="btn" id="rHome">Home</button></div></div>';
    bindMini(b);
    var n = b.querySelector('#rNext'); if(n) n.onclick = o.next.fn;
    b.querySelector('#rAgain').onclick = o.again;
    b.querySelector('#rHome').onclick = goHome;
  }});
}

/* ---------- the stage: Match up, Slow reveal and Round up run here ---------- */
function stageStart(cfg, impl){
  if(going().length < 4){ toast('You need at least four people on the plan to play this one.'); return; }
  stopAll();
  ST = {cfg:cfg, impl:impl, score:0, hearts:cfg.hearts || 0, streak:0, bestStreak:0, paused:true, over:false, t:0, freeze:0, after:null, missed:{}};
  show('stage'); $('#sBar').hidden = !impl.bar; $('#sBarI').style.width = '100%'; $('#sBody').innerHTML = '';
  impl.setup(); stageHud();
  var go = function(){ if(!ST) return; ST.paused = false; slast = 0; cancelAnimationFrame(sraf); sraf = requestAnimationFrame(stageLoop); };
  if(!S.seen[cfg.mode] && impl.coach){ var fin = function(){ S.seen[cfg.mode] = true; save(); go(); }; coachStart(impl.coach(), fin, fin); }
  else introPop(cfg, 'Start', go);
}
function stageLoop(ts){
  if(!ST || ST.over) return;
  sraf = requestAnimationFrame(stageLoop);
  var dt = slast ? Math.min(.1, (ts - slast) / 1000) : 0; slast = ts;
  stageAdvance(dt);
}
function stageAdvance(dt){
  if(!ST || ST.over || ST.paused) return;
  if(ST.freeze > 0){ ST.freeze -= dt; if(ST.freeze <= 0){ var f = ST.after; ST.after = null; if(f) f(); } return; }
  ST.t += dt; ST.impl.tick(dt);
}
function stageHud(){
  if(!ST) return; var c = ST.cfg;
  $('#sLives').innerHTML = ST.impl.lives ? ST.impl.lives() : c.hearts ? hearts(ST.hearts, c.hearts) : '';
  $('#sLeft').textContent = ST.impl.left ? ST.impl.left() : '';
  $('#sScore').textContent = fmt(ST.score);
  var cb = $('#sCombo'); cb.hidden = ST.streak < 2; cb.textContent = ST.streak + ' in a row';
}
function stageMiss(pid, k){ (ST.missed[pid] || (ST.missed[pid] = {}))[k] = 1; }
function stageHit(){ var gm = $('#stage'); gm.classList.remove('hit'); void gm.offsetWidth; gm.classList.add('hit'); }
function stageEnd(cleared){
  if(!ST || ST.over) return;
  ST.over = true; cancelAnimationFrame(sraf); clearToast();
  var R = ST, c = ST.cfg, im = ST.impl, st = cleared ? im.stars() : 0;
  var r = endRun(c.id, R.score, st, cleared), list = levelsOf(c.mode), nx = list[list.indexOf(c) + 1];
  showResults({cleared:cleared, mode:c.mode, where:modeOf(c.mode).name + ', ' + c.name, r:r, missed:R.missed, title:im.title(cleared, st), stars:st, tiles:im.tiles(), review:false,
    next:cleared && nx ? {label:nx.name, fn:function(){ play(nx.id); }} : null, again:function(){ play(c.id); }});
}
function stagePause(){
  if(!ST || ST.over || ST.paused) return;
  ST.paused = true;
  openPop({onClose:function(){ if(ST){ ST.paused = false; slast = 0; } }, render:function(b){
    b.innerHTML = '<h2>Paused</h2><p class="muted">' + esc(modeOf(ST.cfg.mode).name + ', ' + ST.cfg.name) + '. Score ' + fmt(ST.score) + '.</p>' +
      '<div class="set" style="margin-top:14px"><span>Sound</span><button class="chip" id="pSound" aria-pressed="' + S.sound + '">' + (S.sound ? 'On' : 'Off') + '</button></div>' +
      '<div class="acts"><button class="btn pri" id="pGo">Keep playing</button><button class="btn" id="pRe">Start level over</button><button class="btn warn" id="pQuit">Quit to home</button></div>';
    b.querySelector('#pSound').onclick = function(){ S.sound = !S.sound; save(); drawPop(); };
    b.querySelector('#pGo').onclick = closePop;
    b.querySelector('#pRe').onclick = function(){ play(ST.cfg.id); };
    b.querySelector('#pQuit').onclick = goHome;
  }});
}
$('#sPause').onclick = stagePause;
document.addEventListener('visibilitychange', function(){ if(document.hidden && !pops.length && !CO){ if(G && !G.over) pause(); if(ST && !ST.over) stagePause(); } });
document.addEventListener('keydown', function(e){
  if(e.key === 'Escape'){ if(pops.length){ if(!pops[pops.length-1].sticky) closePop(); } else if(G) pause(); else if(ST) stagePause(); return; }
  if(G && G.phase === 'card' && !pops.length && /^[1-4]$/.test(e.key)){ var b = $$('#cardOpts .opt')[+e.key - 1]; if(b && !b.disabled) b.click(); }
});

/* shared by the games: three wrong answers to sit beside the right one */
function pickOpts(ppl, me, k){
  var others = shuffle(ppl.filter(function(p){ return p.id !== me.id; })), take;
  if(k === 'role'){ var same = others.filter(function(p){ return p.kind === me.kind; }).slice(0,2); take = same.concat(others.filter(function(p){ return same.indexOf(p) < 0; })).slice(0,3); }
  else take = others.slice(0,3);
  return shuffle([me].concat(take));
}

/* ---------- Match up: flip two cards, pair a face with what goes with it ---------- */
function matchStart(cfg){
  var noun = {name:'names', role:'roles', table:'tables'}[cfg.fact];
  stageStart(cfg, {
    setup:function(){
      var ppl = going(), P = {}; ppl.forEach(function(p){ P[p.id] = p; });
      /* six people, the ones you know least first */
      var six = shuffle(ppl).sort(function(a,b){ return lvl(a.id, cfg.fact) - lvl(b.id, cfg.fact); }).slice(0, Math.min(6, ppl.length));
      var cards = []; six.forEach(function(p){ cards.push({pid:p.id, kind:'face'}); cards.push({pid:p.id, kind:cfg.fact}); });
      ST.P = P; ST.cards = shuffle(cards); ST.cards.forEach(function(c, i){ c.i = i; c.up = false; c.done = false; });
      ST.open = []; ST.pairs = 0; ST.total = six.length; ST.misses = 0; ST.shown = -1;
      $('#sBody').innerHTML = '<div class="mgrid" id="mgrid">' + ST.cards.map(function(c){
        return '<button class="mc" data-i="' + c.i + '" aria-label="Card ' + (c.i + 1) + ', face down"><span class="mc-in"><span class="mc-b"></span><span class="mc-f">' + matchFront(c, P) + '</span></span></button>';
      }).join('') + '</div>';
      $$('#mgrid .mc').forEach(function(el){ el.onclick = function(){ matchFlip(+el.dataset.i); }; });
      $('#sBanner').className = 'banner'; $('#sBanner').innerHTML = '<span>Find the pairs. Tap two cards.</span>';
    },
    tick:function(){ if(Math.floor(ST.t) !== ST.shown){ ST.shown = Math.floor(ST.t); stageHud(); } },
    lives:function(){ return '<span class="clock num" aria-label="Time">' + clock(ST.t) + '</span>'; },
    left:function(){ return ST.pairs + ' of ' + ST.total + ' pairs'; },
    stars:function(){ return ST.misses <= 4 ? 3 : ST.misses <= 8 ? 2 : 1; },
    title:function(ok, st){ return st === 3 ? 'Sharp. All pairs found.' : 'All pairs found'; },
    tiles:function(){ return [[ST.misses, 'Misses'], [clock(ST.t), 'Time']]; },
    coach:function(){ return [
      {at:'#mgrid', place:'inside', say:'Twelve cards, face down. Half are faces. Half are ' + noun + '.'},
      {at:'#mgrid', place:'inside', say:'Tap two cards. A face and its match make a pair. Pairs stay up.'},
      {at:'#stage .hud', say:'Fewer misses and a faster finish score more. The clock starts when you tap Next.'}
    ]; }
  });
}
function matchFront(c, P){
  var p = P[c.pid];
  if(c.kind === 'face') return '<img src="' + IMG[p.id] + '" alt="">';
  if(c.kind === 'name') return esc(p.name);
  if(c.kind === 'role') return esc(roleLine(p)) + '<small>' + esc(p.area) + '</small>';
  return '<span class="disc num">' + p.table + '</span><small>Table ' + p.table + '</small>';
}
function matchLabel(c, P){ var p = P[c.pid]; return c.kind === 'face' ? 'A face' : c.kind === 'name' ? p.name : c.kind === 'role' ? roleLine(p) + ', ' + p.area : 'Table ' + p.table; }
function matchPaint(c){
  var el = document.querySelector('.mc[data-i="' + c.i + '"]'); if(!el) return;
  el.classList.toggle('up', c.up || c.done); el.classList.toggle('done', c.done);
  el.setAttribute('aria-label', (c.up || c.done) ? matchLabel(c, ST.P) + (c.done ? ', matched' : '') : 'Card ' + (c.i + 1) + ', face down');
}
function matchFlip(i){
  if(!ST || ST.over || ST.paused || ST.freeze > 0 || ST.cfg.mode !== 'match') return;
  var c = ST.cards[i]; if(!c || c.up || c.done) return;
  c.up = true; matchPaint(c); sfx('flip'); ST.open.push(c);
  if(ST.open.length < 2) return;
  var a = ST.open[0], b = ST.open[1], P = ST.P;
  var ok = a.kind !== b.kind && (ST.cfg.fact === 'table' ? P[a.pid].table === P[b.pid].table : a.pid === b.pid);
  if(ok){
    a.done = b.done = true; ST.open = []; ST.pairs++; ST.streak++; ST.bestStreak = Math.max(ST.bestStreak, ST.streak);
    var gain = round5(250 * (1 + .2 * Math.min(ST.streak - 1, 5))); ST.score += gain;
    sfx('ok'); matchPaint(a); matchPaint(b); stageHud();
    var el = document.querySelector('.mc[data-i="' + b.i + '"]'); if(el) floatPts(el, '+' + gain);
    if(ST.pairs === ST.total){
      ST.freeze = .7;
      ST.after = function(){ ST.score = round5(Math.max(0, ST.score + Math.max(0, 900 - Math.round(ST.t) * 8) - 30 * ST.misses)); stageEnd(true); };
    }
  } else {
    ST.misses++; ST.streak = 0; sfx('bad'); stageHud();
    ST.freeze = .9; ST.after = function(){ a.up = b.up = false; ST.open = []; matchPaint(a); matchPaint(b); };
  }
}

/* ---------- Slow reveal: the photo uncovers tile by tile. Call it early. ---------- */
function revealStart(cfg){
  var ask = {name:'Who is this?', role:'What is their role?', table:'Which table do they sit at?'}[cfg.fact];
  stageStart(cfg, {
    setup:function(){
      var ppl = going(); ST.P = {}; ppl.forEach(function(p){ ST.P[p.id] = p; });
      /* ten a game, the ones you know least first, then mixed up */
      ST.ppl = ppl; ST.order = shuffle(shuffle(ppl).sort(function(a,b){ return lvl(a.id, cfg.fact) - lvl(b.id, cfg.fact); }).slice(0, 10).map(function(p){ return p.id; })); ST.i = -1; ST.right = 0; ST.cur = null;
      $('#sBody').innerHTML = '<div class="rv"><div class="rv-wrap" id="rvWrap"><div class="rv-photo" id="rvPhoto"><img id="rvImg" alt="Covered photo"><div class="rv-tiles" id="rvTiles"></div></div></div>' +
        '<div class="rv-info" id="rvInfo" aria-live="polite"></div><div class="opts" id="rvOpts"></div></div>';
      $('#sBanner').className = 'banner go'; $('#sBanner').innerHTML = '<span>' + ask + '</span>';
      revealNext(); revealSize();
    },
    tick:function(dt){
      var c = ST.cur; if(!c || c.done) return;
      if(c.covered.length){ c.tk += dt; if(c.tk >= .65){ c.tk = 0; revealDrop(1); } }
      else { c.full += dt; if(c.full >= 3) revealMiss(true); }
    },
    left:function(){ return Math.min(ST.i + 1, ST.order.length) + ' of ' + ST.order.length; },
    stars:function(){ return ST.hearts >= 4 ? 3 : ST.hearts >= 2 ? 2 : 1; },
    title:function(ok){ return !ok ? 'Out of hearts' : ST.hearts === cfg.hearts ? 'Clean sweep' : 'Made it through'; },
    tiles:function(){ return [[ST.right, 'Right first time', 'of ' + ST.order.length], [ST.bestStreak, 'Best run']]; },
    coach:function(){ return [
      {at:'#rvPhoto', say:'The photo is covered. Tiles drop away one at a time.'},
      {at:'#rvOpts', say:'Pick the answer as soon as you know it. The earlier you call it, the more it is worth.'},
      {at:'#sLives', say:'A wrong pick costs a heart. So does waiting too long once the photo is clear. You have five.'}
    ]; }
  });
}
function revealSize(){
  var w = $('#rvWrap'), ph = $('#rvPhoto'); if(!w || !ph || !w.clientWidth) return;
  var s = Math.floor(Math.max(140, Math.min(w.clientWidth, w.clientHeight, 400)));
  ph.style.width = s + 'px'; ph.style.height = s + 'px';
}
function revealNext(){
  ST.i++;
  if(ST.i >= ST.order.length){ stageEnd(true); return; }
  var pid = ST.order[ST.i], p = ST.P[pid], f = ST.cfg.fact, opts;
  if(f === 'table'){
    var real = []; ST.ppl.forEach(function(x){ if(real.indexOf(x.table) < 0) real.push(x.table); });
    var pool = shuffle(real.filter(function(t){ return t !== p.table; }));
    boardTables(ST.ppl).forEach(function(t){ if(pool.length < 3 && t !== p.table && pool.indexOf(t) < 0) pool.push(t); });
    opts = [p.table].concat(pool.slice(0, 3)).sort(function(a,b){ return a-b; });
  } else opts = pickOpts(ST.ppl, p, f);
  var all = []; for(var n=0;n<16;n++) all.push(n);
  ST.cur = {pid:pid, covered:shuffle(all), tk:0, full:0, tried:false, wrong:[], done:false, opts:opts};
  $('#rvTiles').innerHTML = all.map(function(n){ return '<i data-n="' + n + '"></i>'; }).join('');
  $('#rvImg').src = IMG[pid]; $('#rvInfo').innerHTML = '';
  revealOpts(false); revealDrop(2); stageHud();
}
function revealOpts(show){
  var c = ST.cur, f = ST.cfg.fact, o = $('#rvOpts'), p = ST.P[c.pid];
  o.className = 'opts' + (f === 'name' ? ' two' : f === 'table' ? ' discs' : ''); o.innerHTML = '';
  c.opts.forEach(function(x){
    var b = document.createElement('button'), val = f === 'table' ? x : x.id, right = f === 'table' ? x === p.table : x.id === c.pid;
    if(f === 'table'){ b.className = 'optd'; b.innerHTML = '<span class="disc num">' + x + '</span>'; b.setAttribute('aria-label', 'Table ' + x); }
    else { b.className = 'opt'; b.innerHTML = f === 'name' ? esc(x.name) : esc(roleLine(x)) + '<span>' + esc(x.area) + '</span>'; }
    if(c.wrong.indexOf(val) >= 0){ b.classList.add('no'); b.disabled = true; }
    if(show){ b.disabled = true; b.classList.add(right ? 'yes' : 'dim'); }
    b.onclick = function(){ revealAnswer(val); };
    o.appendChild(b);
  });
}
function revealDrop(n){
  var c = ST.cur;
  while(n-- > 0 && c.covered.length){ var t = c.covered.pop(), el = document.querySelector('#rvTiles i[data-n="' + t + '"]'); if(el) el.classList.add('off'); }
}
function revealShow(){
  var c = ST.cur, p = ST.P[c.pid]; c.done = true;
  $$('#rvTiles i').forEach(function(el){ el.classList.add('off'); }); c.covered = [];
  $('#rvInfo').innerHTML = '<b>' + esc(p.name) + '</b>' + esc(roleLine(p)) + ', ' + esc(p.area) + '. Table ' + p.table + '.';
  revealOpts(true);
}
function revealAnswer(v){
  if(!ST || ST.over || ST.paused || ST.freeze > 0 || ST.cfg.mode !== 'reveal') return;
  var c = ST.cur; if(!c || c.done) return;
  var p = ST.P[c.pid], f = ST.cfg.fact, ok = f === 'table' ? v === p.table : v === c.pid;
  if(ok){
    var first = !c.tried, pts = 40 + 15 * c.covered.length;
    if(first){ rec(c.pid, f, true); ST.right++; ST.streak++; ST.bestStreak = Math.max(ST.bestStreak, ST.streak); pts = pts * (1 + .1 * Math.min(ST.streak - 1, 10)); }
    else pts = pts * .5;
    pts = round5(pts); ST.score += pts; sfx('ok'); save();
    revealShow(); floatPts($('#rvPhoto'), '+' + pts); stageHud();
    ST.freeze = 1.2; ST.after = revealNext;
  } else {
    if(c.wrong.indexOf(v) >= 0) return;
    c.wrong.push(v); revealMiss(false);
  }
}
/* a wrong pick, or the photo sat fully clear for too long */
function revealMiss(timedOut){
  var c = ST.cur, f = ST.cfg.fact;
  if(!c.tried){ c.tried = true; rec(c.pid, f, false); save(); }
  stageMiss(c.pid, f); ST.streak = 0; ST.hearts--; sfx(timedOut ? 'walk' : 'bad'); buzz(); stageHit();
  if(ST.hearts <= 0){ revealShow(); stageHud(); ST.freeze = 1.6; ST.after = function(){ stageEnd(false); }; return; }
  if(timedOut){ revealShow(); stageHud(); ST.freeze = 1.6; ST.after = revealNext; }
  else { revealDrop(3); revealOpts(false); stageHud(); }
}

/* ---------- Round up: an ask goes up, tap every face that fits ---------- */
var GROUPS = {rep:['the state representative','the state representatives'], sen:['the state senator','the state senators'], mayor:['the mayor','the mayors'],
              alder:['the alder','the alders and aldermen'], boe:['the Board of Education member','the Board of Education members'], council:['the Common Council member','the Common Council members']};
function roundStart(cfg){
  stageStart(cfg, {
    bar:true,
    setup:function(){
      var ppl = going(); ST.P = {}; ppl.forEach(function(p){ ST.P[p.id] = p; });
      ST.ppl = ppl; ST.asks = roundAsks(cfg.kind, ppl); ST.i = -1; ST.cleared = 0; ST.cur = null;
      $('#sBody').innerHTML = '<div class="rgrid" id="rgrid"></div>';
      roundNext();
    },
    tick:function(dt){
      var c = ST.cur; if(!c || c.done) return;
      c.time -= dt;
      var f = Math.max(0, c.time / c.max), bar = $('#sBarI'); bar.style.width = (f * 100).toFixed(1) + '%'; bar.classList.toggle('low', f < .3);
      if(c.time <= 0) roundFail();
    },
    left:function(){ return Math.min(ST.i + 1, ST.asks.length) + ' of ' + ST.asks.length; },
    stars:function(){ return Math.max(1, ST.hearts); },
    title:function(ok){ return !ok ? 'Out of hearts' : ST.hearts === 3 ? 'Clean sweep' : 'Made it through'; },
    tiles:function(){ return [[ST.cleared, 'Rounds cleared', 'of ' + ST.asks.length], [ST.bestStreak, 'Best run']]; },
    coach:function(){ return [
      {at:'#sBanner', say:'The ask goes up here.'},
      {at:'#rgrid', place:'inside', say:'Tap every face that fits. The faces move each round.'},
      {at:'#sBar', pad:8, say:'Finish before the bar runs out. A wrong face takes time off the bar. If it runs out, you lose a heart.'}
    ]; }
  });
}
function roundAsks(kind, ppl){
  var byT = {}, byG = {}, byA = {};
  ppl.forEach(function(p){ (byT[p.table] = byT[p.table] || []).push(p.id); (byG[p.grp] = byG[p.grp] || []).push(p.id); (byA[p.area] = byA[p.area] || []).push(p.id); });
  var names = shuffle(ppl).map(function(p){ return {h:'Tap <b>' + esc(p.name) + '</b>', ids:[p.id], fact:'name'}; });
  var tables = Object.keys(byT).map(function(t){ return {h:'Tap everyone at <b>table ' + t + '</b>', ids:byT[t], fact:'table'}; });
  var roles = Object.keys(byG).filter(function(g){ return GROUPS[g]; }).map(function(g){ return {h:'Tap <b>' + GROUPS[g][byG[g].length > 1 ? 1 : 0] + '</b>', ids:byG[g], fact:'role'}; });
  var towns = Object.keys(byA).map(function(a){ return {h:byA[a].length > 1 ? 'Tap everyone from <b>' + esc(a) + '</b>' : 'Tap the one from <b>' + esc(a) + '</b>', ids:byA[a], fact:null}; });
  var out;
  if(kind === 'name') out = names.slice(0, 10);
  else if(kind === 'table'){
    out = shuffle(tables); var again = shuffle(tables);
    if(again.length > 1 && again[0] === out[out.length-1]) again.push(again.shift());
    out = out.concat(again).slice(0, 10);
  } else out = shuffle(shuffle(tables).slice(0, 3).concat(shuffle(roles).slice(0, 3), shuffle(towns).slice(0, 2), names.slice(0, 2)));
  return out.map(function(o){ return {h:o.h, ids:o.ids.slice(), fact:o.fact}; });
}
function roundNext(){
  ST.i++;
  if(ST.i >= ST.asks.length){ stageEnd(true); return; }
  var a = ST.asks[ST.i], max = 5 + 2.5 * a.ids.length;
  ST.cur = {a:a, found:[], wrong:0, time:max, max:max, done:false};
  var g = $('#rgrid'), rowsN = Math.ceil(ST.ppl.length / 4);
  g.style.maxHeight = (rowsN * 124 + (rowsN - 1) * 8) + 'px';
  g.innerHTML = shuffle(ST.ppl).map(function(p){ return '<button class="rf" data-p="' + p.id + '" aria-label="A face"><img src="' + IMG[p.id] + '" alt=""></button>'; }).join('');
  $$('.rf', g).forEach(function(el){ el.onclick = function(){ roundTap(el.dataset.p, el); }; });
  $('#sBarI').style.width = '100%'; $('#sBarI').classList.remove('low');
  roundBanner(); stageHud();
}
function roundBanner(){ var c = ST.cur; $('#sBanner').className = 'banner go'; $('#sBanner').innerHTML = '<span>' + c.a.h + '</span><span class="cnt num">' + c.found.length + ' of ' + c.a.ids.length + '</span>'; }
function roundTap(pid, el){
  if(!ST || ST.over || ST.paused || ST.freeze > 0 || ST.cfg.mode !== 'round') return;
  var c = ST.cur; if(!c || c.done) return;
  if(c.a.ids.indexOf(pid) >= 0){
    if(c.found.indexOf(pid) >= 0) return;
    c.found.push(pid); el.classList.add('ok'); sfx('ok'); roundBanner();
    if(c.found.length < c.a.ids.length) return;
    c.done = true; ST.cleared++;
    var clean = c.wrong === 0;
    if(c.a.fact){ c.a.ids.forEach(function(id){ rec(id, c.a.fact, clean); }); save(); }
    if(clean){ ST.streak++; ST.bestStreak = Math.max(ST.bestStreak, ST.streak); }
    var pts = round5((80 * c.a.ids.length + Math.round(100 * Math.max(0, c.time) / c.max)) * (1 + .1 * Math.min(Math.max(ST.streak - 1, 0), 10)));
    ST.score += pts; sfx('seat'); floatPts(el, '+' + pts); stageHud();
    ST.freeze = .6; ST.after = roundNext;
  } else {
    if(el.classList.contains('bad')) return;
    /* a wrong face costs time, not a heart */
    el.classList.add('bad'); c.wrong++; ST.streak = 0; c.time = Math.max(0, c.time - 3); sfx('bad'); buzz();
    if(c.a.fact) c.a.ids.forEach(function(id){ stageMiss(id, c.a.fact); });
    stageHud();
  }
}
/* the bar ran out: lose a heart and show who it was */
function roundFail(){
  var c = ST.cur, a = c.a;
  c.done = true; ST.streak = 0; ST.hearts--; sfx('walk'); buzz(); stageHit();
  if(a.fact){ a.ids.forEach(function(id){ stageMiss(id, a.fact); rec(id, a.fact, false); }); save(); }
  $$('#rgrid .rf').forEach(function(x){ var is = a.ids.indexOf(x.dataset.p) >= 0; if(is && !x.classList.contains('ok')) x.classList.add('miss'); if(!is) x.classList.add('dim'); });
  stageHud(); ST.freeze = 1.7; ST.after = ST.hearts <= 0 ? function(){ stageEnd(false); } : roundNext;
}

/* ---------- start up ---------- */
function goodRoster(d){
  return !!(d && Array.isArray(d.people) && d.people.length >= 2 && d.people.every(function(p){ return p && p.id && p.name && p.photo && +p.table >= 1; }));
}
/* fills in anything a hand-made guest list might leave out */
function tidyRoster(d){
  d.gala = d.gala || '2026-12-12'; d.source = d.source || 'From the team guest list.';
  d.people.forEach(function(p){ p.table = +p.table; p.role = p.role || p.roleShort || ''; p.roleShort = p.roleShort || p.role; p.detail = p.detail || ''; p.area = p.area || ''; p.status = STATUS[p.status] ? p.status : 'plan'; p.kind = p.kind || 'local'; p.grp = p.grp || ''; });
  return d;
}
/* a coordinator picks the private guest list file; it goes to the team database, never into the code */
function rosterFromFile(file, done){
  if(!file) return;
  var r = new FileReader();
  r.onload = function(){
    var d = null; try{ d = JSON.parse(String(r.result)); }catch(e){}
    if(!goodRoster(d)){ toast('That file is not a guest list for this game.'); return; }
    tidyRoster(d); d.rev = new Date().toISOString(); d.updated = today();
    toast('Loading ' + d.people.length + ' people…');
    Promise.resolve(HOST.saveRoster(d)).then(function(){ toast('Guest list loaded for the team: ' + d.people.length + ' people.'); boot(d); if(done) done(); },
      function(){ toast('Could not save the guest list. Check your connection, and that you are a coordinator or the owner.', null, 5000); });
  };
  r.readAsText(file);
}
function setupCard(){
  var mgr = !!(HOST && HOST.saveRoster && HOST.canManage), box = $('#setup');
  $('#btnPlay').hidden = true; $('#career').hidden = true;
  if(!$('#heroArt').firstChild) $('#heroArt').innerHTML = heroArt();
  var lg = $('#heroLogo'); if(LOGO) lg.src = LOGO; else lg.hidden = true;
  if(HOST && HOST.hubUrl){ $('#heroHub').href = HOST.hubUrl; var hl = $('#hubLink'); hl.hidden = false; hl.href = HOST.hubUrl; }
  $('#btnMe').innerHTML = I.me; $('#btnSound').innerHTML = S.sound ? I.son : I.soff;
  if(!HOST){ $('#headline').textContent = 'This copy has no guest list yet.'; return; }
  $('#headline').textContent = mgr ? 'One step left: load the guest list.' : 'The game is not set up yet.';
  box.innerHTML = mgr
    ? '<div class="setup"><p>The guest list (names, roles, tables and photos) lives in the team database, not in the site’s code. Load the private guest list file once and everyone who has been let in can play.</p><div class="acts"><button class="btn pri" id="suUp">Load the guest list file</button></div><input type="file" id="suFile" accept=".json,application/json" hidden></div>'
    : '<div class="setup"><p>A coordinator has to load the guest list first. Check back soon.</p></div>';
  if(mgr){ $('#suUp').onclick = function(){ $('#suFile').click(); }; $('#suFile').onchange = function(){ rosterFromFile(this.files && this.files[0]); }; }
}
function boot(d){
  if(!goodRoster(d)){ DATA = null; setupCard(); return; }
  DATA = tidyRoster(d); ORIG = {}; IMG = {};
  DATA.people.forEach(function(p){ ORIG[p.id] = p; IMG[p.id] = p.photo.indexOf('data:') === 0 || p.photo.indexOf('http') === 0 ? p.photo : 'data:image/jpeg;base64,' + p.photo; });
  /* a newer seating plan replaces table edits made on this device */
  if(S.rev && DATA.rev && S.rev !== DATA.rev && Object.keys(S.edits).length){ S.edits = {}; setTimeout(function(){ toast('The seating plan was updated. Your table edits were cleared.', null, 4500); }, 400); }
  /* if someone's table moved since you last played, what you knew about their table starts over */
  var moved = 0;
  DATA.people.forEach(function(p){ if(S.tbl[p.id] !== undefined && S.tbl[p.id] !== p.table && S.facts[p.id] && S.facts[p.id].table){ delete S.facts[p.id].table; moved++; } S.tbl[p.id] = p.table; });
  if(DATA.rev && S.rev !== DATA.rev) S.rev = DATA.rev;
  if(HOST && HOST.user && HOST.user.name && !S.name) S.name = String(HOST.user.name).split(/\s+/)[0].slice(0, 20);
  try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){}
  if(moved) setTimeout(function(){ toast(moved + (moved === 1 ? ' table has' : ' tables have') + ' changed since you last played.', null, 4500); }, 600);
  if(SCREEN !== 'home'){ stopAll(); show('home'); }
  renderHome();
}
function hostStart(d){
  boot(d);
  if(HOST.watchBoard){ try{ HOST.watchBoard(function(rows){ HBOARD = Array.isArray(rows) ? rows : null; if(pops.length && pops[pops.length-1].render === drawMe) drawPop(); }); }catch(e){} }
  if(HOST.loadSave){
    try{ Promise.resolve(HOST.loadSave()).then(function(remote){
      hostReady = true;
      if(remote && typeof remote === 'object' && (+remote.updated || 0) > bootStamp){
        var tbl = S.tbl; S = migrate(remote); S.tbl = Object.assign({}, S.tbl, tbl);
        try{ localStorage.setItem(KEY, JSON.stringify(S)); }catch(e){}
        applyTheme(); if(DATA && SCREEN === 'home' && !pops.length) renderHome();
      }
    }, function(){ hostReady = true; }); }catch(e){ hostReady = true; }
  }
}
if(HOST && HOST.roster){
  try{ Promise.resolve(HOST.roster()).then(hostStart, function(){ $('#headline').textContent = 'Could not load the guest list. Check your connection and reload.'; }); }
  catch(e){ $('#headline').textContent = 'Could not load the guest list.'; }
} else boot(EMBED);

/* for checking the build: open the page with #test on the end */
if(/[#&?]test\b/.test(location.href)){
  window.WTR = {
    state:function(){ return G; }, stage:function(){ return ST; }, saved:function(){ return S; }, coach:function(){ return CO; }, data:function(){ return DATA; },
    advance:function(sec){ var t = 0; while(t < sec){ if(G && !G.over) advance(.05); else if(ST && !ST.over) stageAdvance(.05); else break; t += .05; } },
    code:makeCode, read:readCode
  };
}

})();
