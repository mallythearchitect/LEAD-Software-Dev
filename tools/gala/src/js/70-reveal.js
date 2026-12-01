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
