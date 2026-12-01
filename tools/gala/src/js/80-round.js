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
