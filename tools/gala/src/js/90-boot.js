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
