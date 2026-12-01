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
