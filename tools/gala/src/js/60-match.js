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
