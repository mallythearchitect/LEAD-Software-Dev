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
