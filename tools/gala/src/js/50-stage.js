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
