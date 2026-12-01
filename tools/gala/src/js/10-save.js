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
