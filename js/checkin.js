/* LEAD — Gala check-in (checkin.html): find a guest by name, see their table, check them in.

   Every laptop at the door has this page open, signed in with its own LEAD account. A check-in is one
   small record in the team database (arrivals/{guest id}); every open page listens to those records, so
   when one laptop checks someone in, the other five see it a second later.

   The guest list is copied in from the planning Google Sheet (download it as a .csv, or copy and paste the
   cells) by the owner, a coordinator or an executive, under "Guest list". The sheet itself is never
   touched and nothing is printed. The list is stored in guestList/list, never in the code (this repo is
   public). firestore.rules decides who can read and change each of these.

   Signing in happens on the LEAD front page: someone who isn't signed in, or hasn't been let in yet, is
   sent there with ?next=checkin and comes back here once they're in.

   Trying it on this computer without Firebase: http://localhost:8766/checkin.html?offline&as=owner */
const VERSION = new URL(import.meta.url).searchParams.get("v") || "";
const stamped = p => p + (VERSION ? "?v=" + encodeURIComponent(VERSION) : "");
const HOSTNAME = location.hostname;
const LOCAL_HOST = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(HOSTNAME) || HOSTNAME.endsWith(".localhost");
const QS = new URLSearchParams(location.search);
const OFFLINE = LOCAL_HOST && QS.has("offline");
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

/* Addresses: the offline test settings ride along, nothing else does. */
function keepQ() { const q = new URLSearchParams(OFFLINE ? location.search : ""); q.delete("next"); q.delete("hub"); return q.toString().replace(/=(?=&|$)/g, ""); }
function front(extra) {
  const q = new URLSearchParams(keepQ());
  if (extra) q.set(extra, extra === "next" ? "checkin" : "");
  const s = q.toString().replace(/=(?=&|$)/g, "");
  return "./" + (s ? "?" + s : "");
}
const withQ = page => { const k = keepQ(); return page + (k ? "?" + k : ""); };
function gate(title, text, btn) {
  $("#gate").hidden = false; $("#app").hidden = true;
  $("#gateBody").innerHTML = `<h2>${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ""}${btn || ""}`;
}
const retry = '<button class="btn pri" type="button" onclick="location.reload()">Try again</button>';
const toFront = () => `<a class="btn" href="${esc(front("hub"))}">Back to LEAD</a>`;

let FBX = null, SEAT = null, current = null, started = false, toastTimer = 0, yayTimer = 0;
const S = {
  me: { email: "", name: "" }, lead: false,
  info: {}, list: null, cols: [],          // the guest list: [{id, n, t, x, key, toks}]
  arr: new Map(),                          // guest id → arrival record
  idx: new Map(), plusIdx: new Map(),      // guest id → guest; guest id → their +1s
  walk: [], walkIdx: new Map(), walkPlus: new Map(),   // the same for people added at the door
  q: "", f: "all", v: "names", table: null,
  tables: {}, marks: [], moves: {}, listRev: "",  // seating: each table's seats; seat changes made at the gala
  tf: "all", tv: "map", redraw: null,             // the Tables tab's filter and view; the open card's redraw
  sel: null, pending: false, cache: false, failed: false, claiming: null,
};

// ---------------------------------------------------------------- words and names
const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’`.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const initials = n => { const w = String(n || "").trim().split(/\s+/).filter(Boolean); return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
const firstName = n => String(n || "").trim().split(/\s+/)[0] || "";
const time = ms => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const tableNum = t => String(t || "").replace(/^\s*table\s*(#|no\.?|number)?\s*/i, "").trim();
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
const lastKey = g => { const w = g.key.split(" "); return w[w.length - 1] + " " + g.key; };
function slug(name, taken) {
  let s = norm(name).replace(/ /g, "-").slice(0, 70);
  if (!s) { let h = 0; for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) >>> 0; s = "g" + h.toString(36); }
  let id = s, n = 2;
  while (taken.has(id)) id = s + "-" + n++;
  taken.add(id);
  return id;
}
/* A guest. h is the id of the guest they came with, for a +1 (a +1 is a guest of their own, at the same
   table, so they are counted and checked in on their own and can't be counted twice). */
const guest = (id, n, t, x, walkin, h, m) => ({ id, n: String(n || ""), t: tableNum(t), t0: tableNum(t), x: x || {}, walkin: !!walkin, h: h || "", m: m || {}, key: norm(n), toks: norm(n).split(" ") });
const byId = id => S.idx.get(id) || S.walkIdx.get(id) || null;
const plusOf = g => [...(S.plusIdx.get(g.id) || []), ...(S.walkPlus.get(g.id) || [])];
/* A +1 added at the door is stored as "Name (+1 with Guest)"; on screen it shows as just "Name". */
const disp = g => (g.h ? g.n.replace(/\s*\(\+1 with .+\)$/, "") : g.n);
const hostOf = g => (g.h ? byId(g.h) : null);

/* Everyone on the list, plus the walk-ins added at the door. */
const everyone = () => [...(S.list || []), ...S.walk];
/* Rebuilt whenever the list or the check-ins change: the people added at the door, and which of them
   are a +1 ("Name (+1 with Guest)" is linked to that guest, listed or added at the door). */
function rebuildWalkins() {
  const have = new Set((S.list || []).map(g => g.id));
  S.walk = []; S.walkPlus = new Map();
  for (const [id, a] of S.arr) if (a.walkin && !have.has(id)) S.walk.push(guest(id, a.name, a.table, {}, true));
  const named = new Map([...(S.list || []), ...S.walk].map(g => [g.n.toLowerCase(), g]));
  for (const g of S.walk) {
    const m = /\(\+1 with (.+)\)$/.exec(g.n), h = m && named.get(m[1].toLowerCase());
    if (h && h.id !== g.id && !h.h) { g.h = h.id; if (!S.walkPlus.has(h.id)) S.walkPlus.set(h.id, []); S.walkPlus.get(h.id).push(g); }
  }
  S.walkIdx = new Map(S.walk.map(g => [g.id, g]));
  applySeats();
}
/* A guest's table is the one on the list (or the one typed for a walk-in), unless staff moved them at the
   gala: that change lives in guestList/seats and wins, so loading the sheet again never undoes it. */
function applySeats() { for (const g of everyone()) { const mv = S.moves[g.id]; g.t = mv ? tableNum(mv.t) : g.t0; } }
const isIn = id => !!(S.arr.get(id) || {}).in;

/* A name matches when every word typed starts one of the name's words ("mar lop" finds Maria Lopez),
   or the whole thing appears inside the name. A number on its own finds that table too. */
function score(g, qn, qt) {
  if (!qn) return 3;
  if (g.key.startsWith(qn)) return 0;
  if (qt.every(w => g.toks.some(t => t.startsWith(w)))) return 1;
  if (qn.length >= 3 && g.key.replace(/ /g, "").includes(qn.replace(/ /g, ""))) return 2;
  const tq = qn.replace(/^table /, "");
  if (/^\d+[a-z]?$/.test(tq) && norm(g.t) === tq) return 2;
  // A +1 also turns up when someone searches for the guest they came with.
  const h = hostOf(g);
  if (h && qt.every(w => h.toks.some(t => t.startsWith(w)))) return 2.5;
  return -1;
}
function mark(name, qt) {
  if (!qt.length) return esc(name);
  return String(name).split(/(\s+)/).map(w => {
    const n = norm(w), hit = qt.find(q => q && n.startsWith(q));
    if (!hit) return esc(w);
    let i = 0, c = 0;                       // how many of the original letters cover the typed part
    while (i < w.length && c < hit.length) { if (norm(w[i])) c += norm(w[i]).length; i++; }
    return `<mark>${esc(w.slice(0, i))}</mark>${esc(w.slice(i))}`;
  }).join("");
}

// ---------------------------------------------------------------- drawing the page
function render() {
  if (!started) return;
  const all = everyone(), here = all.filter(g => isIn(g.id)).length, total = all.length;
  $("#nHere").textContent = here;
  $("#nLeft").textContent = Math.max(0, total - here);
  const plus = all.filter(g => g.h).length;
  $("#nOf").textContent = total ? `of ${total} guests${plus ? ` (${plus === 1 ? "1 is a +1" : plus + " are +1s"})` : ""}` : "no guest list yet";
  $("#barFill").style.width = total ? (100 * here / total).toFixed(1) + "%" : "0";
  $("#sub").textContent = [S.info.title || "LEAD Gala", S.info.date ? new Date(S.info.date + "T12:00:00").toLocaleDateString([], { month: "long", day: "numeric", year: "numeric" }) : ""].filter(Boolean).join(" · ");
  liveLight();
  document.querySelectorAll("[data-f]").forEach(b => b.classList.toggle("on", b.dataset.f === S.f));
  document.querySelectorAll("[data-v]").forEach(b => b.classList.toggle("on", b.dataset.v === S.v));
  $("#tableChip").innerHTML = S.table != null ? `<span class="tchip">Table ${esc(S.table || "not set")} <button type="button" data-untable aria-label="Show every table">×</button></span>` : "";
  $("#qClear").hidden = !S.q;

  // Just arrived: the last few check-ins, from any laptop.
  const recent = [...S.arr.entries()].filter(([id, a]) => a.in && all.some(g => g.id === id)).sort((a, b) => b[1].at - a[1].at).slice(0, 8);
  $("#recent").hidden = !!S.q || !recent.length || S.v !== "names";
  $("#recent").innerHTML = recent.length ? `<span class="lbl">Just arrived</span>` + recent.map(([id, a]) => {
    const g = all.find(x => x.id === id);
    return `<button type="button" class="rc" data-id="${esc(id)}"><span class="ck">✓</span>${esc(disp(g))}${g.h ? " (+1)" : ""}<small>${g.t ? "T" + esc(g.t) + " · " : ""}${esc(time(a.at))}${a.byName ? " · " + esc(firstName(a.byName)) : ""}</small></button>`;
  }).join("") : "";

  const empty = $("#empty"), list = $("#list");
  if (!S.list) {
    list.innerHTML = "";
    empty.hidden = false;
    empty.innerHTML = S.lead
      ? `<h2>Load the guest list</h2><p>Bring in the guest list from the Google Sheet. The sheet itself won't change.</p><button class="btn pri" type="button" data-openlist>Load the guest list</button>`
      : `<h2>The guest list isn't loaded yet</h2><p>A coordinator loads it. This page fills in on its own once they do.</p>`;
    return;
  }
  if (S.v === "tables") return renderTracker();

  const qn = norm(S.q), qt = qn ? qn.split(" ") : [];
  // A party is a guest with their +1s, shown together: the guest, then each +1 indented under them.
  const sc = new Map(all.map(g => [g.id, score(g, qn, qt)]));
  const okF = g => (S.f === "all" || isIn(g.id) === (S.f === "in")) && (S.table == null || g.t === S.table);
  let rows = all.filter(g => !g.h || !byId(g.h)).map(g => {
    const ps = g.h ? [] : plusOf(g), members = [g, ...ps];
    const s = Math.min(...members.map(m => (sc.get(m.id) >= 0 ? sc.get(m.id) : 99)));
    return { g, ps, s, show: s < 99 && members.some(okF) };
  }).filter(r => r.show);
  rows.sort((a, b) => a.s - b.s || natural(lastKey(a.g), lastKey(b.g)));
  const CAP = 300, shown = rows.slice(0, CAP);
  // Enter opens the closest match: in the top party, whoever's name matched best (the +1 if you typed theirs).
  const top = shown[0], best = top && qn ? [top.g, ...top.ps].reduce((a, m) => ((sc.get(m.id) >= 0 ? sc.get(m.id) : 99) < (sc.get(a.id) >= 0 ? sc.get(a.id) : 99) ? m : a)).id : top && top.g.id;
  const statusPill = a => (a && a.in ? "Here · " + esc(time(a.at)) : "Not here yet");
  list.innerHTML = shown.map(({ g, ps }) => {
    const a = S.arr.get(g.id), inn = !!(a && a.in);
    const sub = [ps.length ? "+1: " + ps.map(disp).join(", ") : "", Object.values(g.x).filter(Boolean)[0] || ""].filter(Boolean).join(" · ");
    return `<button type="button" class="row${inn ? " in" : ""}${ps.length ? " host" : ""}" data-id="${esc(g.id)}"${g.id === best ? " data-best" : ""}>
      <span class="av">${inn ? CHECK : esc(initials(g.n))}</span>
      <span class="who"><b>${mark(g.n, qt)}${g.walkin ? '<span class="walk">Walk-in</span>' : ""}${badges(g)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>
      <span class="tb${g.t ? "" : " none"}"><small>Table</small><b>${g.t ? esc(g.t) : "Not set"}</b></span>
      <span class="st">${statusPill(a)}</span></button>`
    + ps.map(p => {
      const pa = S.arr.get(p.id), pin = !!(pa && pa.in);
      return `<button type="button" class="row sub${pin ? " in" : ""}" data-id="${esc(p.id)}"${p.id === best ? " data-best" : ""}>
        <span class="av">${pin ? CHECK : "+1"}</span>
        <span class="who"><b>${mark(disp(p), qt)}</b><small>+1 with ${esc(firstName(g.n))}</small></span>
        <span class="tb${p.t ? "" : " none"}"><small>Table</small><b>${p.t ? esc(p.t) : "Not set"}</b></span>
        <span class="st">${statusPill(pa)}</span></button>`;
    }).join("");
  }).join("") + (rows.length > CAP ? `<p class="more">Showing ${CAP} of ${rows.length}. Type more of the name to narrow it down.</p>` : "");
  empty.hidden = rows.length > 0;
  if (!rows.length) {
    const what = S.q ? `No one on the list matches “${esc(S.q)}”` : S.f === "in" ? "No one is checked in yet" : S.f === "out" ? "Everyone is here" : "No guests";
    empty.innerHTML = `<h2>${what}</h2>${S.q ? `<p>Try the last name, or fewer letters.</p>` : ""}${S.q ? (S.lead ? `<button class="btn" type="button" data-walkin>Not on the list? Add “${esc(S.q)}” as a walk-in</button>` : `<p class="note">Not on the list? Ask a coordinator to add them.</p>`) : ""}`;
  }
}

function liveLight() {
  const el = $("#live"), off = S.failed || !navigator.onLine || S.cache;
  el.className = "live" + (off ? " off" : S.pending ? " wait" : "");
  $("#liveText").textContent = off ? "Offline · check-ins send when back" : S.pending ? "Sending…" : "Live";
}

// ---------------------------------------------------------------- one guest
function openGuest(id) {
  const g = everyone().find(x => x.id === id);
  if (!g) return;
  S.redraw = null;
  S.sel = id;
  drawGuest(g);
}
function drawGuest(g) {
  const a = S.arr.get(g.id), inn = !!(a && a.in);
  const xtra = Object.entries(g.x).filter(([, v]) => v);
  const host = hostOf(g), party = host ? [host, ...plusOf(host).filter(x => x.id !== g.id)] : plusOf(g);
  const waiting = party.filter(x => !isIn(x.id)), first = firstName(disp(g));
  const pill = x => { const r = S.arr.get(x.id); return r && r.in ? `<span class="st on">Here · ${esc(time(r.at))}</span>` : `<span class="st">Not here yet</span>`; };
  const partyHtml = party.length ? `<div class="party"><p class="kick">${host ? "Came with" : "Their +1" + (party.length > 1 ? "s" : "")}</p>${party.map(x => `<button type="button" class="pm" data-id="${esc(x.id)}"><b>${esc(disp(x))}</b>${x.h ? '<span class="walk plus1">+1</span>' : ""}${pill(x)}</button>`).join("")}</div>` : "";
  const ids = list => list.map(x => x.id).join(",");
  const btnTxt = t => CHECK.replace("<svg", '<svg width="30" height="30" style="fill:none;stroke:#fff;stroke-width:3;stroke-linecap:round;stroke-linejoin:round"') + " " + esc(t);
  // What the big button does: the guest and whoever in their party isn't here yet, or the rest of the party.
  let acts;
  if (!inn) {
    acts = waiting.length
      ? `<button type="button" class="btn go" data-in="${esc(ids([g, ...waiting]))}">${btnTxt(`Check in ${first} + ${waiting.length}`)}</button>
         <div class="acts" style="margin-top:10px"><button type="button" class="btn" data-in="${esc(g.id)}">Only ${esc(first)} for now</button></div>`
      : `<button type="button" class="btn go" data-in="${esc(g.id)}">${btnTxt("Check in")}</button>`;
    acts += `<p class="hint">Press Enter to check in${waiting.length ? " everyone" : ""} · Esc to go back</p>`;
  } else {
    acts = `<div class="was in"><span class="ck">✓</span><span>Already checked in at ${esc(time(a.at))}${a.byName ? " by " + esc(firstName(a.byName)) : ""}.</span></div>`
      + (waiting.length ? `<button type="button" class="btn go" data-in="${esc(ids(waiting))}" style="margin-bottom:10px">${btnTxt(waiting.length === 1 ? `Check in ${disp(waiting[0])}` : `Check in the other ${waiting.length}`)}</button>` : "")
      + `<div class="acts"><button type="button" class="btn${waiting.length ? "" : " pri"}" data-close>Done</button><button type="button" class="btn" data-undo="${esc(g.id)}">Undo check-in</button></div>`;
  }
  if (S.lead && !host && !g.walkin) acts += `<div class="acts" style="margin-top:10px"><button type="button" class="btn sm" data-addplus="${esc(g.id)}">+ Add a +1 at the door</button></div>`;
  acts += seatActions(g);
  sheet(`<div class="card" role="dialog" aria-modal="true" aria-labelledby="gName">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">${hostOf(g) ? "+1 guest" : g.walkin ? "Walk-in" : "Guest"}</p>
    <h2 id="gName">${esc(disp(g))}${badges(g)}</h2>
    <div class="tbig${g.t ? "" : " none"}"><small>Table</small><b>${g.t ? esc(g.t) : "No table on the list"}</b></div>
    ${xtra.length ? `<dl class="xtra">${xtra.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    ${partyHtml}
    ${acts}
  </div>`);
  const b = $("#sheet .btn.go") || $("#sheet [data-close].pri");
  if (b) b.focus();
}

/* With Wi-Fi, the database checks first and saves only if no other laptop got there first, so two laptops
   tapping the same guest at the same moment can't both welcome them: the second one is told who did.
   Without Wi-Fi (or if the database takes more than 4 seconds), the check-in is saved on this laptop and
   sent when the connection is back, so the line keeps moving. */
const online = () => navigator.onLine && !S.cache && !S.failed;
async function checkIn(idList) {
  const group = String(idList).split(",").map(byId).filter(Boolean);
  if (!group.length || S.claiming) return;
  const todo = group.filter(g => !isIn(g.id));
  if (!todo.length) { drawGuest(group[0]); toast("Already checked in"); return; }
  // A walk-in's record keeps the table they were added at (t0); a later move lives in guestList/seats. The
  // database lets staff check a walk-in in or undo it only when those details stay the same.
  const rec = g => Object.assign({ in: true, byName: S.me.name.slice(0, 80) }, g.walkin ? { walkin: true, name: g.n.slice(0, 120), table: g.t0.slice(0, 20) } : {});
  const btn = $("#sheet .btn.go");
  if (btn) { btn.disabled = true; btn.lastChild.textContent = " Checking…"; }
  $("#sheet").querySelectorAll("[data-in]").forEach(b => { b.disabled = true; });
  let res = null;
  if (online()) {
    S.claiming = group[0].id;
    try { res = await Promise.race([Promise.all(todo.map(g => FBX.claimArrival(g.id, rec(g)))), new Promise(done => setTimeout(() => done(null), 4000))]); }
    catch (e) {
      console.warn("[checkin]", (e && e.code) || e);
      if (e && e.code === "permission-denied") { S.claiming = null; toast("The database said no. Ask a coordinator."); drawGuest(group[0]); return; }
    }
    S.claiming = null;
  }
  let done = todo;
  if (res) {
    const taken = todo.filter((g, i) => !res[i].ok);
    taken.forEach(g => S.arr.set(g.id, res[todo.indexOf(g)].rec));
    done = todo.filter((g, i) => res[i].ok);
    if (taken.length) {
      const by = firstName(res[todo.indexOf(taken[0])].rec.byName) || "Someone";
      toast(`${by} just checked in ${taken.map(g => g.n).join(" and ")} on another laptop.`);
    }
    if (!done.length) { render(); drawGuest(group[0]); return; }
  } else {
    // No connection, or too slow: keep them on this laptop; the database gets them when the Wi-Fi is back.
    todo.forEach(g => FBX.setArrival(g.id, rec(g)).catch(e => { console.warn("[checkin]", e); toast("That check-in didn't save. Try again."); }));
  }
  closeSheet();
  yay(done);
}

/* A +1 nobody listed: added at the door as a walk-in at the guest's table, and checked in. */
function addPlusForm(hostId) {
  const h = byId(hostId); if (!h) return;
  sheet(`<div class="card" role="dialog" aria-modal="true" aria-labelledby="pTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">With ${esc(h.n)}</p><h2 id="pTitle">Add a +1</h2>
    <form id="pForm">
      <label class="field"><span>The +1's name (if they give it)</span><input name="n" maxlength="80" autocomplete="off" placeholder="Leave blank if not sure"></label>
      <button class="btn go" type="submit">Add and check in</button>
      <p class="hint">They sit at ${h.t ? "table " + esc(h.t) : "the same table"}. The Google Sheet doesn't change.</p>
    </form></div>`);
  const f = $("#pForm");
  requestAnimationFrame(() => f.n.focus());
  f.addEventListener("submit", e => {
    e.preventDefault();
    const name = (f.n.value.trim() || "Guest") + " (+1 with " + h.n + ")";
    const id = "walkin-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const g = guest(id, name.slice(0, 120), h.t, {}, true, h.id);
    FBX.setArrival(id, { in: true, byName: S.me.name.slice(0, 80), walkin: true, name: g.n, table: g.t.slice(0, 20) })
      .catch(err => { console.warn("[checkin]", err); toast("That +1 didn't save. Try again."); });
    closeSheet();
    yay([g]);
  });
}
function undo(id) {
  const g = everyone().find(x => x.id === id);
  if (!g) return;
  const rec = { in: false, byName: S.me.name.slice(0, 80) };
  if (g.walkin) Object.assign(rec, { walkin: true, name: g.n.slice(0, 120), table: g.t0.slice(0, 20) });
  FBX.setArrival(id, rec).catch(e => { console.warn("[checkin]", e); toast("Couldn't undo it. Try again."); });
  closeSheet();
  toast(`Check-in undone for ${g.n}`);
  backToSearch();
}

/* The welcome: a check drawn in a green ring, their table, and a burst in LEAD's colors. */
function yay(group) {
  const g = group[0], more = group.slice(1);
  const colors = ["#FAAB0B", "#35AD2F", "#F65F0B", "#2F60DB"];
  const bits = Array.from({ length: 22 }, (_, i) => {
    const ang = (i / 22) * Math.PI * 2, r = 120 + Math.random() * 90;
    return `<i style="background:${colors[i % 4]};--x:${(Math.cos(ang) * r).toFixed(0)}px;--y:${(Math.sin(ang) * r).toFixed(0)}px"></i>`;
  }).join("");
  const el = $("#yay");
  el.innerHTML = `<div class="yay-card" role="alertdialog" aria-labelledby="yayT"><div class="bits">${bits}</div>
    <svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle class="c1" cx="50" cy="50" r="44" transform="rotate(-90 50 50)"/><path class="c2" d="M30 52l13 13 27-29"/></svg>
    <h2 id="yayT">You're checked in!</h2>
    <p class="nm">Welcome, ${esc(disp(g))}${more.length ? `<br><small>+ ${esc(more.map(disp).join(", "))}</small>` : ""}</p>
    <div class="tbig${g.t ? "" : " none"}"><small>Your table</small><b>${g.t ? esc(g.t) : "Ask the host"}</b></div>
    <p class="tap">Tap anywhere or press any key to keep going</p></div>`;
  el.hidden = false;
  clearTimeout(yayTimer);
  yayTimer = setTimeout(endYay, 3200);
}
function endYay() {
  if ($("#yay").hidden) return;
  clearTimeout(yayTimer);
  $("#yay").hidden = true;
  backToSearch();
}
function backToSearch() {
  S.q = ""; $("#q").value = ""; S.sel = null;
  render();
  $("#q").focus();
}

// ---------------------------------------------------------------- walk-ins
function walkinForm(name) {
  sheet(`<div class="card" role="dialog" aria-modal="true" aria-labelledby="wTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Not on the list</p><h2 id="wTitle">Add a guest</h2>
    <form id="wForm">
      <label class="field"><span>Their name</span><input name="n" required maxlength="100" value="${esc(name || "")}" autocomplete="off"></label>
      <label class="field"><span>Table (if you know it)</span><input name="t" maxlength="20" autocomplete="off" placeholder="Leave blank if not sure"></label>
      <label class="chk"><input type="checkbox" name="plus"> They brought a +1</label>
      <label class="field" id="wPlusName" hidden><span>The +1's name (if they give it)</span><input name="p" maxlength="80" autocomplete="off" placeholder="Leave blank if not sure"></label>
      <div id="wMsg"></div>
      <button class="btn go" type="submit">Add and check in</button>
      <p class="hint">This adds them here only. The Google Sheet doesn't change.</p>
    </form></div>`);
  const f = $("#wForm");
  requestAnimationFrame(() => { f.n.focus(); f.n.select(); });
  f.plus.addEventListener("change", () => { $("#wPlusName").hidden = !f.plus.checked; if (f.plus.checked) f.p.focus(); });
  f.p.addEventListener("input", () => { if (f.p.value.trim()) f.plus.checked = true; });
  f.t.addEventListener("input", () => { delete f.dataset.over; $("#wMsg").innerHTML = ""; });
  f.addEventListener("submit", async e => {
    e.preventDefault();
    if (f.dataset.busy) return;
    const n = f.n.value.trim(); if (!n) return;
    const mk = (nm, t) => guest("walkin-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nm.slice(0, 120), t, {}, true);
    const g = mk(n, f.t.value.trim()), group = [g];
    if (f.plus.checked || f.p.value.trim()) { const p1 = mk((f.p.value.trim() || "Guest") + " (+1 with " + n + ")", g.t); p1.h = g.id; group.push(p1); }
    // A table typed in: check it has room (warn once), then hold the seats in the database so two laptops
    // can't fill the same last seat. Offline, they're added with the table and the counts catch up later.
    if (g.t) {
      const s = stats().tables.find(x => x.t === g.t), warn = (a, c, raced) => { f.dataset.over = "1"; $("#wMsg").innerHTML = `<p class="warnbar">${raced ? "Another laptop just took the last seat. " : ""}${esc(roomMsg(g.t, a, c, group.length))} Press the button again to seat them there anyway, or change the table.</p>`; };
      if (s && s.assigned + group.length > s.cap && !f.dataset.over) return warn(s.assigned, s.cap);
      if (online()) {
        f.dataset.busy = "1";
        const r = await doSeat(group.map(x => x.id), g.t, !!f.dataset.over, true);
        delete f.dataset.busy;
        if (r && r.full) return warn(r.full.assigned, r.full.cap, true);
      } else toast("Offline: their seat isn't confirmed yet. The counts catch up once the Wi-Fi is back.");
    }
    group.forEach(x => FBX.setArrival(x.id, { in: true, byName: S.me.name.slice(0, 80), walkin: true, name: x.n, table: x.t.slice(0, 20) })
      .catch(err => { console.warn("[checkin]", err); toast("That guest didn't save. Try again."); }));
    closeSheet();
    yay(group);
  });
}

// ---------------------------------------------------------------- the guest list (owner, coordinators, executives)
const letter = i => (i >= 26 ? letter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
/* Finds the header row and guesses which columns hold the name and the table. */
function readSheet(rows) {
  // The header is the row near the top with the most column-name words in it (a title row above it is skipped).
  let hi = -1, best = 0;
  rows.slice(0, 8).forEach((r, i) => {
    const hits = r.filter(c => /\b(name|guest|table|first|last|attendee|organi[sz]ation|title|company|seat)\b/i.test(c) && c.length < 40).length;
    if (r.filter(Boolean).length >= 2 && hits > best) { best = hits; hi = i; }
  });
  const width = Math.max(...rows.map(r => r.length));
  const head = Array.from({ length: width }, (_, i) => (hi >= 0 && rows[hi][i]) || "Column " + letter(i));
  const body = rows.slice(hi + 1).map(r => Array.from({ length: width }, (_, i) => r[i] || ""));
  const find = re => head.findIndex(h => re.test(h));
  const full = find(/^(full\s*name|name|guest(\s*name)?|attendee(\s*name)?|guest\s*full\s*name)$/i);
  const fi = find(/first/i), la = find(/last|surname/i), anyName = find(/name|guest|attendee/i);
  const name = full >= 0 ? "c" + full : fi >= 0 && la >= 0 ? `fl${fi}-${la}` : anyName >= 0 ? "c" + anyName : "c0";
  let table = find(/^\s*table\s*(#|no\.?|num(ber)?)?\s*$/i);
  if (table < 0) table = find(/table/i);
  const plus = find(/\+\s*1|plus[\s-]*one|companion|guest\s*of|bringing/i);
  return { head, body, name, table, plus, hadHead: hi >= 0 };
}
function nameOf(r, pick) {
  if (pick.startsWith("fl")) { const [a, b] = pick.slice(2).split("-").map(Number); return [r[a], r[b]].filter(Boolean).join(" "); }
  return r[Number(pick.slice(1))] || "";
}
function usedCols(pick, table, plus) {
  const u = new Set(pick.startsWith("fl") ? pick.slice(2).split("-").map(Number) : [Number(pick.slice(1))]);
  if (table >= 0) u.add(table);
  if (plus >= 0) u.add(plus);
  return u;
}
/* What a +1 cell means: a name (or names split by ; or ,), a yes, or a number of unnamed +1s. */
function plusNames(cell, host) {
  const v = String(cell || "").trim();
  if (!v || /^(no|n|none|0|false|-|n\/a)$/i.test(v)) return [];
  if (/^(yes|y|x|true|✓|✔|\+1)$/i.test(v)) return [`Guest of ${host}`];
  if (/^\+?\d$/.test(v)) { const k = Math.min(9, Number(v.replace("+", ""))); return Array.from({ length: k }, (_, i) => `Guest${k > 1 ? " " + (i + 1) : ""} of ${host}`); }
  return v.split(/\s*[;,]\s*|\s+(?:and|&)\s+(?=[A-Z])/).map(x => x.trim()).filter(Boolean).slice(0, 9);
}
/* Turns the sheet into the guest list, keeping each guest's id the same as last time when the name is the
   same, so check-ins already made stay with the right person if the list is loaded again. */
function buildList(P) {
  const taken = new Set(), out = [], extra = [...P.extra];
  let last = "";
  for (const r of P.body) {
    const n = nameOf(r, P.name).trim();
    let t = P.table >= 0 ? r[P.table] : "";
    if (!t && P.fill) t = last; else if (t) last = t;
    if (!n || /^(name|guest|full name)$/i.test(n)) continue;
    const x = {}; extra.forEach(i => { if (r[i]) x[P.head[i]] = r[i].slice(0, 160); });
    const g = guest(slug(n, taken), n.slice(0, 120), String(t).slice(0, 20), x);
    out.push(g);
    if (P.plus >= 0) plusNames(r[P.plus], g.n).forEach(pn => out.push(guest(slug(pn, taken), pn.slice(0, 120), g.t, {}, false, g.id)));
  }
  return out;
}

function listPanel() {
  const L = S.list ? S.list.length : 0, on = !!S.info.on;
  sheet(`<div class="card big" role="dialog" aria-modal="true" aria-labelledby="lTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Owner, coordinators and executives</p><h2 id="lTitle">Guest list</h2>
    <div class="box"><p><b>${L ? `${L} guests loaded` : "No guest list yet"}</b>${S.info.loadedBy && L ? ` · by ${esc(firstName(S.info.loadedBy))}` : ""}</p>
      <p class="note">${on ? "Check-in is open to everyone who's been let in to LEAD." : "Check-in is closed. Only the owner, coordinators and executives can open this page."}</p>
      <div class="acts" style="margin-top:10px"><button type="button" class="btn sm${on ? "" : " pri"}" data-onoff>${on ? "Close check-in" : "Open check-in to the team"}</button></div></div>

    <h3>1. Bring in the list</h3>
    <p class="note">Best: in the planning sheet, <b>File → Download → Microsoft Excel (.xlsx)</b>, then pick that file. The <b>Editable Floor Plan</b> tab is read table by table. A .csv, or cells copied from the sheet and pasted, work too. The sheet itself doesn't change.</p>
    <label class="field"><span>The file (.xlsx or .csv)</span><input type="file" id="lFile" accept=".xlsx,.csv,.tsv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>
    <label class="field"><span>Or paste the cells here</span><textarea id="lPaste" placeholder="Name	Table	Organization"></textarea></label>
    <div id="lMap"></div>

    <h3>Download who came</h3>
    <div class="two"><label class="field"><span>Who</span><select id="xScope"><option value="all">Everyone</option><option value="in">Guests who came</option><option value="out">Guests who haven't arrived</option><option value="table">One table</option></select></label>
      <label class="field" id="xTableBox" hidden><span>Table</span><select id="xTable">${stats().tables.map(s => `<option>${esc(s.t)}</option>`).join("")}</select></label></div>
    ${S.pending || !online() ? `<p class="warnbar">This laptop still has check-ins on their way to the database. Download again once the light says Live.</p>` : ""}
    <div class="acts"><button type="button" class="btn sm pri" data-xport="xlsx">Excel (.xlsx)</button><button type="button" class="btn sm" data-xport="guests">Guests (.csv)</button>
      <button type="button" class="btn sm" data-xport="tables">Tables (.csv)</button><button type="button" class="btn sm" data-xport="summary">Summary (.csv)</button></div>
    <p class="note" style="margin-top:8px">The Excel file has three tabs: every guest, the event summary and the table summary.</p>

    <h3>Event name</h3>
    <div class="two"><label class="field"><span>Shown at the top</span><input id="lTitleIn" maxlength="80" value="${esc(S.info.title || "LEAD Gala")}"></label>
      <label class="field"><span>Date</span><input id="lDate" type="date" value="${esc(S.info.date || "")}"></label></div>
    <button type="button" class="btn sm" data-savename>Save the name and date</button>

    <h3>After the gala</h3>
    <div class="acts"><button type="button" class="btn sm warn" data-clear>Clear every check-in</button></div>
    <p class="note" style="margin-top:8px">Clear the practice check-ins after the training, so the count starts at zero on gala night.</p>
  </div>`);
  const file = $("#lFile"), paste = $("#lPaste"), box = $("#lMap");
  file.addEventListener("change", async () => {
    const f = file.files[0]; if (!f) return;
    box.innerHTML = `<p class="note">Reading ${esc(f.name)}…</p>`;
    try {
      if (/\.xlsx$/i.test(f.name)) pickTab(await SEAT.readXlsx(await f.arrayBuffer()), f.name);
      else fromGrid(SEAT.readCells(await f.text()), f.name);
    } catch (e) { console.warn("[checkin]", e); box.innerHTML = `<p class="warnbar">Couldn't read that file. Download it again as .xlsx or .csv and try once more. Nothing was changed.</p>`; }
  });
  paste.addEventListener("input", () => { if (paste.value.trim()) fromGrid(SEAT.readCells(paste.value), "the pasted cells"); });
  const sc = $("#xScope"); sc.addEventListener("change", () => { $("#xTableBox").hidden = sc.value !== "table"; });
}

/* An .xlsx has tabs: the Editable Floor Plan is picked when it's there. */
function pickTab(books, fileName) {
  if (!books.length) throw new Error("no tabs");
  const pick = books.find(b => /editable\s*floor\s*plan/i.test(b.name)) || books.find(b => SEAT.readFloorPlan(b.grid)) || books[0];
  const go = b => { fromGrid(b.grid, `“${b.name}” in ${fileName}`); const sel = $("#lTab"); if (sel) sel.value = b.name; };
  go(pick);
  const box = $("#lMap");
  box.insertAdjacentHTML("afterbegin", `<label class="field"><span>Tab</span><select id="lTab">${books.map(b => `<option${b === pick ? " selected" : ""}>${esc(b.name)}</option>`).join("")}</select></label>`);
  $("#lTab").onchange = e => { const b = books.find(x => x.name === e.target.value); fromGrid(b.grid, `“${b.name}” in ${fileName}`); };
}
function fromGrid(grid, source) {
  const fp = SEAT.readFloorPlan(grid);
  const keepTab = $("#lTab") && $("#lTab").closest(".field").outerHTML;
  if (fp) preview({ entries: SEAT.planEntries(fp), fp, source }, "", keepTab);
  else mapStep(grid.map(r => r.map(c => String(c || "").replace(/\s+/g, " ").trim())).filter(r => r.some(Boolean)), source, keepTab);
}

/* A plain list (one guest per row): pick the name and table columns, then the same check as the floor plan. */
function mapStep(rows, source, keepTab) {
  const box = $("#lMap");
  if (rows.length < 1) { box.innerHTML = (keepTab || "") + `<p class="note">Nothing to read there.</p>`; return; }
  const R = readSheet(rows);
  const used = usedCols(R.name, R.table, R.plus);
  const P = { ...R, fill: false, extra: R.head.map((h, i) => i).filter(i => !used.has(i) && R.body.some(r => r[i])).slice(0, 4) };
  const nameOpts = R.head.map((h, i) => [`c${i}`, h]);
  const fi = R.head.findIndex(h => /first/i.test(h)), la = R.head.findIndex(h => /last|surname/i.test(h));
  if (fi >= 0 && la >= 0) nameOpts.unshift([`fl${fi}-${la}`, `${R.head[fi]} + ${R.head[la]}`]);
  const draw = () => {
    const list = buildList(P), blank = list.filter(g => !g.t && !g.h).length, u = usedCols(P.name, P.table, P.plus), np = list.filter(g => g.h).length;
    box.innerHTML = (keepTab || "") + `<h3>2. Check the columns</h3>
      <div class="two"><label class="field"><span>Guest's name</span><select id="mName">${nameOpts.map(([v, l]) => `<option value="${v}"${v === P.name ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      <label class="field"><span>Table</span><select id="mTable"><option value="-1">No table column</option>${R.head.map((h, i) => `<option value="${i}"${i === P.table ? " selected" : ""}>${esc(h)}</option>`).join("")}</select></label></div>
      <label class="field"><span>+1s (a name, "yes", or how many)</span><select id="mPlus"><option value="-1">No +1 column</option>${R.head.map((h, i) => `<option value="${i}"${i === P.plus ? " selected" : ""}>${esc(h)}</option>`).join("")}</select></label>
      <p class="note" style="margin:0 0 4px">Also show on the guest's card:</p>
      ${R.head.map((h, i) => u.has(i) ? "" : `<label class="chk"><input type="checkbox" data-x="${i}"${P.extra.includes(i) ? " checked" : ""}> ${esc(h)}</label>`).join("")}
      ${blank ? `<label class="chk"><input type="checkbox" id="mFill"${P.fill ? " checked" : ""}> ${blank} guests have no table. Use the table from the row above (for sheets where a table is written once per group).</label>` : ""}
      <table class="prev"><thead><tr><th>Name</th><th>Table</th>${P.extra.map(i => `<th>${esc(R.head[i])}</th>`).join("")}</tr></thead>
        <tbody>${list.slice(0, 6).map(g => `<tr><td>${esc(g.n)}${g.h ? " <small>(+1)</small>" : ""}</td><td>${esc(g.t)}</td>${P.extra.map(i => `<td>${esc(g.x[R.head[i]] || "")}</td>`).join("")}</tr>`).join("")}</tbody></table>
      <p class="note">${list.length} guests found${np ? `, ${np} of them +1s` : ""}${R.hadHead ? "" : " (no header row found, so the columns are named by letter)"}.</p>
      <button type="button" class="btn pri wide" id="mNext"${list.length ? "" : " disabled"}>Next: see what changes</button>`;
    $("#mName").onchange = e => { P.name = e.target.value; draw(); };
    $("#mTable").onchange = e => { P.table = Number(e.target.value); draw(); };
    $("#mPlus").onchange = e => { P.plus = Number(e.target.value); P.extra = P.extra.filter(i => i !== P.plus); draw(); };
    box.querySelectorAll("[data-x]").forEach(c => c.onchange = () => { P.extra = [...box.querySelectorAll("[data-x]:checked")].map(x => Number(x.dataset.x)); draw(); });
    if ($("#mFill")) $("#mFill").onchange = e => { P.fill = e.target.checked; draw(); };
    $("#mNext").onclick = () => {
      const at = new Map(list.map((g, i) => [g.id, i]));
      const entries = SEAT.keyEntries(list.map(g => ({ name: g.n, t: g.t, x: g.x, m: g.h && /^Guest( \d+)? of /.test(g.n) ? { ph: 1 } : {}, host: g.h ? at.get(g.h) ?? -1 : -1 })));
      preview({ entries, fp: null, source, cols: P.extra.map(i => R.head[i]) }, "", keepTab);
    };
  };
  draw();
}

/* The check before anything is saved: who's new, who changes, who needs a person to decide. Nothing on
   the list is removed, check-ins and walk-ins aren't touched, and seat changes made at the gala stay. */
let IMP = null;
const forMerge = () => [
  ...(S.list || []).map(g => ({ id: g.id, n: g.n, t: g.t0, x: g.x, h: g.h, m: g.m })),
  ...S.walk.map(g => ({ id: g.id, n: g.n, t: g.t0, x: {}, h: g.h, m: {}, walkin: true })),
];
function preview(src, note, keepTab) {
  const existing = forMerge();
  IMP = { src, existing, plan: SEAT.merge(existing, src.entries, { moves: S.moves, isIn }), base: S.listRev, picks: new Map(), replace: false, keepTab: keepTab || "" };
  drawPreview(note);
}
function drawPreview(note) {
  const { src, existing, plan } = IMP, c = SEAT.mergeCounts(plan), byEx = new Map(existing.map(g => [g.id, g]));
  const isOwnerNow = S.owner, rows = plan.rows.map((r, i) => [r, i]);
  const list = (kind, fmt) => rows.filter(([r]) => r.kind === kind).map(([r, i]) => fmt(r, i)).join("");
  const exName = id => { const g = byEx.get(id); return g ? `${disp(g)} (${g.t ? "table " + g.t : "no table"}${isIn(id) ? ", checked in" : ""}${g.walkin ? ", added at the door" : ""})` : id; };
  const fp = src.fp, chosen = new Set([...IMP.picks.values()]), missing = plan.missing.filter(id => !chosen.has(id));
  const willAdd = c.new + rows.filter(([r, i]) => r.kind === "review" && (IMP.picks.get(i) === "new")).length;
  const willUpd = c.update + rows.filter(([r, i]) => r.kind === "review" && IMP.picks.get(i) && !["new", "skip"].includes(IMP.picks.get(i))).length;
  $("#lMap").innerHTML = IMP.keepTab + `<h3>2. Check what changes</h3>
    ${note ? `<p class="warnbar">${esc(note)}</p>` : ""}
    <p class="note">From ${esc(src.source || "the file")}${fp ? `: ${fp.tables.length} tables, ${src.entries.length} guests, ${SEAT.planOpenSeats(fp)} seats marked open` : `: ${src.entries.length} guests`}.</p>
    <div class="imp">
      <div class="tile g"><b>${c.new}</b><small>New guests</small></div>
      <div class="tile b"><b>${c.update}</b><small>Updated</small></div>
      <div class="tile"><b>${c.same}</b><small>No change</small></div>
      <div class="tile o"><b>${c.review}</b><small>Need a look</small></div>
      <div class="tile"><b>${missing.length}</b><small>Not in this file (kept)</small></div>
    </div>
    ${fp && fp.outside.length ? `<p class="warnbar">${fp.outside.length} line${fp.outside.length > 1 ? "s sit" : " sits"} outside every table and won't load: ${fp.outside.map(o => `${esc(o.at)} “${esc(o.text)}”`).join("; ")}.</p>` : ""}
    ${c.review ? `<details class="dl" open><summary>Need a look (${c.review}): nothing happens to these until you pick</summary>${list("review", (r, i) => `<div class="rv"><b>${esc(r.entry.name)}</b> · table ${esc(r.entry.t || "none")}<br><small class="note">${esc(r.why)}</small><br>
      <select data-pickrow="${i}"><option value="skip">Leave it out for now</option>${r.cands.map(id => `<option value="${esc(id)}"${IMP.picks.get(i) === id ? " selected" : ""}>Same person as ${esc(exName(id))}</option>`).join("")}<option value="new"${IMP.picks.get(i) === "new" ? " selected" : ""}>Add as a new guest</option></select></div>`)}</details>` : ""}
    ${c.update ? `<details class="dl"><summary>Updated (${c.update})</summary>${list("update", r => `<div class="rv"><b>${esc(r.entry.name)}</b>${r.here ? ' <span class="badge">checked in, stays checked in</span>' : ""}<br><small class="note">${esc(r.changes.join(" · "))}</small></div>`)}</details>` : ""}
    ${c.new ? `<details class="dl"><summary>New guests (${c.new})</summary><table class="prev"><tbody>${list("new", r => `<tr><td>${esc(r.entry.name)}${r.entry.host >= 0 ? " <small>(+1)</small>" : ""}</td><td>${esc(r.entry.t || "no table")}</td></tr>`)}</tbody></table></details>` : ""}
    ${missing.length ? `<details class="dl"><summary>Not in this file (${missing.length}): kept</summary><p class="note">Nobody is removed by loading a sheet. To free one of their seats, open the guest and choose Release seat.</p><p>${missing.map(id => esc(exName(id))).join(" · ")}</p></details>` : ""}
    ${isOwnerNow && S.list ? `<label class="chk"><input type="checkbox" id="impRep"${IMP.replace ? " checked" : ""}> Owner only: replace the whole list instead (removes the ${missing.length} guests not in this file)</label>
      <label class="field" id="impRepBox"${IMP.replace ? "" : " hidden"}><span>Type REPLACE to confirm</span><input id="impRepTxt" autocomplete="off"></label>` : ""}
    <button type="button" class="btn pri wide" id="impGo"${willAdd + willUpd || IMP.replace || !S.list ? "" : " disabled"}>${IMP.replace ? "Replace the whole list" : willAdd + willUpd ? `Apply: add ${willAdd}, update ${willUpd}` : "Nothing to change"}</button>
    <p class="note" style="margin-top:8px">Check-ins, walk-ins, +1s and seat changes made at the gala stay as they are. Before saving, the database is checked again; if the list changed in the meantime, you'll see this summary again.</p>`;
  $("#lMap").querySelectorAll("[data-pickrow]").forEach(sel => sel.onchange = () => { IMP.picks.set(Number(sel.dataset.pickrow), sel.value); drawPreview(note); });
  if ($("#lTab")) $("#lTab").onchange = e => { const f = $("#lFile").files[0]; if (f) f.arrayBuffer().then(SEAT.readXlsx).then(bs => { const b = bs.find(x => x.name === e.target.value); fromGrid(b.grid, `“${b.name}” in ${f.name}`); }); };
  if ($("#impRep")) $("#impRep").onchange = e => { IMP.replace = e.target.checked; drawPreview(note); };
  $("#impGo").onclick = applyImport;
}
async function applyImport() {
  if (IMP.replace && ($("#impRepTxt") || {}).value !== "REPLACE") { toast("Type REPLACE to confirm, or untick the replace box."); return; }
  const btn = $("#impGo"); btn.disabled = true; btn.textContent = "Saving…";
  const next = SEAT.applyMerge(IMP.existing, IMP.src.entries, IMP.plan, i => IMP.picks.get(i) || "skip", IMP.replace);
  const json = JSON.stringify(next.map(g => { const r = [g.id, g.n, g.t || "", g.x || {}, g.h || ""]; if (g.m && Object.keys(g.m).length) r.push(g.m); return r; }));
  if (json.length > 900000) { toast("That list is too big to load in one go. Nothing was changed."); btn.disabled = false; return; }
  const fp = IMP.src.fp, rev = new Date().toISOString() + "-" + Math.random().toString(36).slice(2, 6);
  try {
    const res = await FBX.importTxn(cur => {
      if (((cur.list && cur.list.rev) || "") !== IMP.base) return { changed: true };
      const tdoc = { tables: { ...(cur.tables.tables || {}) }, marks: cur.tables.marks || [] };
      if (fp) { for (const [t, d] of Object.entries(SEAT.planTables(fp))) tdoc.tables[t] = { ...(tdoc.tables[t] || {}), ...d }; tdoc.marks = fp.marks; }
      return { list: { json, cols: IMP.src.cols || S.cols || [], count: next.length, rev }, tables: tdoc };
    });
    if (res && res.changed) { preview(IMP.src, "The list changed on another laptop while you were looking. This is the summary again, against the latest list. Nothing was saved yet.", IMP.keepTab); return; }
    await FBX.setGuestInfo({ on: true, count: next.length, loadedBy: S.me.name.slice(0, 80) }).catch(() => {});
    S.info = { ...S.info, on: true, count: next.length, loadedBy: S.me.name };
    closeSheet();
    toast(`Saved. ${next.length} guests on the list. Check-ins are unchanged.`);
  } catch (e) {
    console.warn("[checkin]", e);
    toast(e && e.code === "permission-denied" ? "The database said no. Nothing was changed." : "Couldn't save the list. Nothing was changed. Try again.");
    btn.disabled = false; btn.textContent = "Try again";
  }
}

// ---------------------------------------------------------------- downloads
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportFile(kind) {
  const scope = { kind: $("#xScope").value, t: $("#xTable") ? $("#xTable").value : "" };
  const book = SEAT.exportBook({ G: everyone(), arr: id => S.arr.get(id) || null, tables: S.tables, scope, pending: S.pending || !online(), title: S.info.title || "LEAD Gala" });
  const who = { all: "everyone", in: "who came", out: "not arrived", table: "table " + scope.t }[scope.kind];
  const base = `Gala check-in - ${who} (${new Date().toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }).replace(/,/g, "")})`;
  if (kind === "xlsx") {
    const bytes = SEAT.writeXlsx([{ name: "Guests", rows: book.guests, widths: [32, 8, 16, 14, 10, 20, 20, 28, 32] }, { name: "Event summary", rows: book.summary, widths: [40, 60] }, { name: "Tables", rows: book.tables, widths: [8, 42, 10, 10, 10, 10, 15, 16] }]);
    download(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), base + ".xlsx");
  } else download(new Blob([SEAT.toCsv(book[kind])], { type: "text/csv" }), `${base} - ${kind}.csv`);
  toast("Downloaded. Guest names are in that file: keep it on LEAD's drives only.");
}

// ---------------------------------------------------------------- the Tables tab: the table tracker
const stats = () => SEAT.tableStats(everyone(), S.tables, isIn);
const badges = g => (g.m && g.m.hold ? '<span class="badge hold">Seat on hold</span>' : "") + (g.m && g.m.nom ? '<span class="badge nom">Nominee</span>' : "");
/* "Table 5 is full (10 of 10)." or "Table 5 has 1 open seat; this is 2 people." */
const roomMsg = (t, a, c, n) => a < c ? `Table ${t} has ${c - a} open seat${c - a > 1 ? "s" : ""}, and this is ${n} people (${a + n} at a ${c}-seat table).` : `Table ${t} is full (${a} of ${c}).`;
const openTxt = s => s.status === "over" ? `${s.assigned - s.cap} over` : s.open ? `${s.open} open` : "Full";
const FILTERS = [["all", "All tables"], ["open", "Open seats"], ["full", "Full"], ["over", "Overcrowded"], ["few", "Few here"], ["holds", "Holds"]];
const fits = (s, f) => f === "all" || (f === "open" && s.open > 0) || (f === "full" && s.status === "full") || (f === "over" && s.status === "over")
  || (f === "few" && s.assigned > 0 && s.here / s.assigned < 0.5) || (f === "holds" && s.holds > 0);
function renderTracker() {
  const st = stats(), T = st.tot;
  $("#empty").hidden = true;
  const tile = (n, label, cls, attr) => `<${attr ? "button type=\"button\" " + attr : "div"} class="tile ${cls || ""}"><b>${n}</b><small>${label}</small></${attr ? "button" : "div"}>`;
  const shown = st.tables.filter(s => fits(s, S.tf));
  if (S.tf === "few") shown.sort((a, b) => a.here / a.assigned - b.here / b.assigned);
  $("#list").innerHTML = `<div class="trk">
    <div class="tiles">${tile(T.tables, "Tables")}${tile(T.seats, "Seats")}${tile(T.assigned, "Seated")}${tile(T.here, "Here", "g")}${tile(T.expected, "Expected", "b")}${tile(T.open, "Open seats")}${tile(T.unseated, "No table", T.unseated ? "o" : "", "data-unseated")}</div>
    ${!online() ? `<p class="warnbar">Offline: these counts may be out of date, and seats can't be changed until the Wi-Fi is back.</p>` : ""}
    ${T.over ? `<p class="warnbar">${T.over} table${T.over > 1 ? "s are" : " is"} overcrowded.</p>` : ""}
    <div class="chips">${FILTERS.map(([k, l]) => `<button type="button" class="chip${S.tf === k ? " on" : ""}" data-tf="${k}">${l}</button>`).join("")}<span class="grow"></span>
      <button type="button" class="chip${S.tv === "map" ? " on" : ""}" data-tv="map">Floor map</button><button type="button" class="chip${S.tv === "list" ? " on" : ""}" data-tv="list">List</button>
      ${S.lead ? `<button type="button" class="chip add" data-addtable>+ Add a table</button>` : ""}</div>
    ${!st.tables.length ? `<p class="empty">No tables yet. They come in with the guest list.</p>` : S.tv === "map" ? mapHtml(st.tables, s => fits(s, S.tf)) : `<div class="tlist">${shown.map(rowHtml).join("") || `<p class="note">No tables match.</p>`}</div>`}
    <p class="legend"><span><i style="background:var(--green)"></i>Here</span><span><i style="background:var(--blue)"></i>Expected (seat held)</span><span><i style="background:var(--surface2);border:1px solid var(--line)"></i>Open</span><span>Tap a table to see who's there.</span></p>
  </div>`;
}
function ring(s) {
  const tot = Math.max(s.cap, s.assigned) || 1, a = (360 * s.here / tot).toFixed(1), b = (360 * s.assigned / tot).toFixed(1);
  return `conic-gradient(var(--green) 0 ${a}deg, var(--blue) ${a}deg ${b}deg, var(--surface2) ${b}deg 360deg)`;
}
function node(s, style, dim) {
  return `<button type="button" class="tbn ${s.status}${dim ? " dim" : ""}" data-tsheet="${esc(s.t)}" style="${style}" aria-label="Table ${esc(s.t)}: ${s.assigned} of ${s.cap} seated, ${s.here} here, ${esc(openTxt(s))}">
    <span class="ring" style="background:${ring(s)}"><span class="hole"><b>${esc(s.t)}</b><small>${s.here}/${s.assigned}</small></span></span>
    <span class="cap">${esc(openTxt(s))}${s.holds ? ` · ${s.holds} hold` : ""}</span></button>`;
}
/* The picture of the room, laid out the way the floor plan tab lays it out (each table's cell position). */
function mapHtml(list, match) {
  const placed = list.filter(s => s.pos), loose = list.filter(s => !s.pos);
  let html = "";
  if (placed.length) {
    const rows = [...new Set(placed.map(s => s.pos[0]))].sort((a, b) => a - b), tcols = [...new Set(placed.map(s => s.pos[1]))];
    const marks = (S.marks || []).filter(m => Number.isFinite(m.r) && Number.isFinite(m.c));
    const strips = marks.filter(m => !tcols.includes(m.c) && m.r >= rows[0] && m.r <= rows[rows.length - 1]);
    const banners = marks.filter(m => !strips.includes(m));
    const cols = [...new Set([...tcols, ...strips.map(m => m.c)])].sort((a, b) => a - b);
    const allRows = [...new Set([...rows, ...banners.map(m => m.r)])].sort((a, b) => a - b);
    const R = r => allRows.indexOf(r) + 1, Cc = c => cols.indexOf(c) + 1;
    html += `<div class="fmapwrap"><div class="fmap" style="grid-template-columns:${cols.map(c => strips.some(m => m.c === c) ? "34px" : "minmax(54px,1fr)").join(" ")}">`
      + banners.map(m => `<div class="mk" style="grid-row:${R(m.r)};grid-column:1/-1">${esc(m.text)}</div>`).join("")
      + strips.map(m => `<div class="mk strip" style="grid-row:${R(rows[0])}/${R(rows[rows.length - 1]) + 1};grid-column:${Cc(m.c)}">${esc(m.text)}</div>`).join("")
      + placed.map(s => node(s, `grid-row:${R(s.pos[0])};grid-column:${Cc(s.pos[1])}`, !match(s))).join("") + `</div></div>`;
  }
  if (loose.length) html += `${placed.length ? `<p class="kick" style="margin-top:6px">Other tables</p>` : ""}<div class="fmap loose">${loose.map(s => node(s, "", !match(s))).join("")}</div>`;
  return html;
}
function rowHtml(s) {
  const tot = Math.max(s.cap, s.assigned) || 1;
  return `<button type="button" class="trow ${s.status}" data-tsheet="${esc(s.t)}"><span class="n">${esc(s.t)}</span><span class="lb">${esc(s.label || "")}</span>
    <span class="bar3"><i class="h" style="width:${(100 * s.here / tot).toFixed(1)}%"></i><i class="e" style="width:${(100 * s.expected / tot).toFixed(1)}%"></i></span>
    <span class="st3">${s.here} here · ${s.expected} expected · ${esc(openTxt(s))}${s.holds ? ` · ${s.holds} hold` : ""}</span></button>`;
}

/* One table: who's there, who's here, and seat someone. */
function tableSheet(t, capEdit) {
  const st = stats(), s = st.tables.find(x => x.t === t) || { t, label: "", cap: SEAT.DEFAULT_CAP, guests: [], assigned: 0, here: 0, expected: 0, open: SEAT.DEFAULT_CAP, holds: 0, status: "open" };
  const cap = capEdit != null ? capEdit : s.cap;
  // Each guest followed by their +1s; parties here first.
  const lead = g => hostOf(g) || g, gs = [...s.guests].sort((a, b) => (isIn(lead(b).id) - isIn(lead(a).id)) || natural(disp(lead(a)), disp(lead(b))) || (!!a.h - !!b.h) || natural(disp(a), disp(b)));
  const pill = g => { const r = S.arr.get(g.id); return r && r.in ? `<span class="st on">Here · ${esc(time(r.at))}</span>` : `<span class="st">Expected</span>`; };
  sheet(`<div class="card big" role="dialog" aria-modal="true" aria-labelledby="tTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Table</p><h2 id="tTitle">${esc(t)}${s.label ? ` <small class="lbl2">${esc(s.label)}</small>` : ""}</h2>
    <div class="imp"><div class="tile"><b>${s.cap}</b><small>Seats</small></div><div class="tile"><b>${s.assigned}</b><small>Seated</small></div><div class="tile g"><b>${s.here}</b><small>Here</small></div><div class="tile b"><b>${s.expected}</b><small>Expected</small></div><div class="tile${s.status === "over" ? " o" : ""}"><b>${s.status === "over" ? "+" + (s.assigned - s.cap) : s.open}</b><small>${s.status === "over" ? "Over" : "Open seats"}</small></div></div>
    ${!online() ? `<p class="warnbar">Offline: these counts may be out of date.</p>` : ""}
    <div class="party">${gs.map(g => `<button type="button" class="pm" data-id="${esc(g.id)}"><b>${esc(disp(g))}</b>${g.h ? '<span class="walk plus1">+1</span>' : ""}${g.walkin && !g.h ? '<span class="walk">Walk-in</span>' : ""}${badges(g)}${pill(g)}</button>`).join("") || `<p class="note">No one is seated here.</p>`}</div>
    <div class="acts" style="margin-top:12px">${S.lead ? `<button type="button" class="btn pri" data-seathere="${esc(t)}">Seat someone here</button>` : ""}<button type="button" class="btn" data-table="${esc(t)}">Show in Names</button></div>
    ${S.lead ? `<h3>Seats at this table</h3><div class="capbox"><button type="button" class="btn sm" data-capstep="-1" aria-label="One seat fewer">−</button><b id="capN">${cap}</b><button type="button" class="btn sm" data-capstep="1" aria-label="One seat more">+</button><button type="button" class="btn sm${cap !== s.cap ? " pri" : ""}" data-capsave="${esc(t)}"${cap !== s.cap ? "" : " disabled"}>Save</button></div>` : ""}
  </div>`);
  S.redraw = () => tableSheet(t, S.capEdit);
  S.openT = t; S.capEdit = capEdit;
}

/* Who can move whom: seating, moving and releasing are for the owner, coordinators and executives only
   (Malachi, Dec 10: no one else adds guests, adds a +1 or changes a table). */
const canMove = () => S.lead;
function seatActions(g) {
  const b = [];
  if (canMove(g)) b.push(`<button type="button" class="btn sm" data-seat="${esc(g.id)}">${g.t ? "Change table" : "Seat at a table"}</button>`);
  if (S.lead && g.t && !isIn(g.id)) b.push(`<button type="button" class="btn sm" data-release="${esc(g.id)}">Release seat</button>`);
  return b.length ? `<div class="acts" style="margin-top:10px">${b.join("")}</div>` : "";
}
const party = g => { const h = hostOf(g) || g; return [h, ...plusOf(h)]; };

/* Pick a table for a guest (and their party). Tables with open seats come first. */
function seatPicker(id) {
  const g = byId(id); if (!g) return;
  const P = party(g);
  sheet(`<div class="card big" role="dialog" aria-modal="true" aria-labelledby="sTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Seat · now ${g.t ? "table " + esc(g.t) : "no table"}</p><h2 id="sTitle">${esc(disp(g))}</h2>
    ${!online() ? `<p class="warnbar">You're offline. Seats can't be checked right now, so they can't be changed. Try again when the light says Live.</p>` : ""}
    ${P.length > 1 ? `<label class="chk"><input type="checkbox" id="spParty" checked> Move the whole party (${P.length}: ${esc(P.map(disp).join(", "))})</label>` : ""}
    <label class="field"><span>Table number</span><input id="spQ" inputmode="numeric" autocomplete="off" placeholder="Type a number, or pick below"></label>
    <div id="spMsg"></div><div class="pick" id="spList"></div>
  </div>`);
  const ids = () => (P.length > 1 && $("#spParty") && $("#spParty").checked ? P : [g]).map(x => x.id);
  const draw = () => {
    const q = ($("#spQ").value || "").trim().toLowerCase(), list = stats().tables.filter(s => !q || s.t.toLowerCase().startsWith(q) || norm(s.label).includes(norm(q)));
    list.sort((a, b) => (b.open > 0) - (a.open > 0) || natural(a.t, b.t));
    $("#spList").innerHTML = list.map(s => `<button type="button" class="pk ${s.status}${s.t === g.t ? " cur" : ""}" data-pick="${esc(s.t)}"><b>${esc(s.t)}</b><span>${esc(s.label || "")}</span><em>${esc(openTxt(s))}</em></button>`).join("") || `<p class="note">No table ${esc(q)}.${S.lead ? " Add it from the Tables tab." : ""}</p>`;
    $("#spList").querySelectorAll("[data-pick]").forEach(b => b.onclick = () => choose(b.dataset.pick, false));
  };
  const choose = async (t, force) => {
    if (!online()) { toast("You're offline. Seats can't be changed until the Wi-Fi is back."); return; }
    const I = ids(), s = stats().tables.find(x => x.t === t), need = I.filter(x => (byId(x) || {}).t !== t).length;
    if (!force && s && s.assigned + need > s.cap) return askFull(t, s.assigned, s.cap, I.length);
    const r = await doSeat(I, t, force);
    if (r && r.full) askFull(t, r.full.assigned, r.full.cap, I.length, true);
    else if (r === true) closeSheet();
  };
  const askFull = (t, a, c, n, raced) => {
    $("#spMsg").innerHTML = `<div class="warnbar">${raced ? `Another laptop just took the last seat. ` : ""}${esc(roomMsg(t, a, c, n))} Seat ${n > 1 ? "them" : esc(firstName(disp(g)))} anyway?
      <div class="acts" style="margin-top:8px"><button type="button" class="btn sm warn" id="spForce">Seat anyway (${a + n} at a ${c}-seat table)</button><button type="button" class="btn sm" id="spOther">Pick another table</button></div></div>`;
    $("#spForce").onclick = () => choose(t, true);
    $("#spOther").onclick = () => { $("#spMsg").innerHTML = ""; $("#spQ").focus(); };
  };
  $("#spQ").addEventListener("input", draw);
  $("#spQ").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const b = $("#spList [data-pick]"); if (b) b.click(); } });
  if ($("#spParty")) $("#spParty").onchange = draw;
  draw();
  S.redraw = draw;
  requestAnimationFrame(() => $("#spQ").focus());
}

/* Pick a guest for a table: guests with no table first. */
function guestPicker(t) {
  sheet(`<div class="card big" role="dialog" aria-modal="true" aria-labelledby="gpTitle">
    <button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Table ${esc(t)}</p><h2 id="gpTitle">Seat someone here</h2>
    ${!online() ? `<p class="warnbar">You're offline. Seats can't be changed until the Wi-Fi is back.</p>` : ""}
    <label class="field"><span>Find a guest</span><input id="gpQ" autocomplete="off" placeholder="Type a name"></label>
    <div id="gpMsg"></div><div class="party" id="gpList"></div>
    <p class="note">Walk-ins and guests with no table are listed first.</p>
  </div>`);
  const draw = () => {
    const qn = norm($("#gpQ").value), qt = qn ? qn.split(" ") : [];
    const list = everyone().filter(g => g.t !== t && (!qn || score(g, qn, qt) >= 0 && score(g, qn, qt) < 3))
      .sort((a, b) => (!!a.t - !!b.t) || natural(lastKey(a), lastKey(b))).slice(0, 60);
    $("#gpList").innerHTML = list.map(g => `<button type="button" class="pm" data-gp="${esc(g.id)}"${canMove(g) ? "" : " disabled"}><b>${esc(disp(g))}</b>${g.walkin ? '<span class="walk">Walk-in</span>' : ""}${badges(g)}<span class="st">${g.t ? "Table " + esc(g.t) : "No table"}</span></button>`).join("") || `<p class="note">No one matches.</p>`;
    $("#gpList").querySelectorAll("[data-gp]").forEach(b => b.onclick = () => pickGuest(b.dataset.gp, false));
  };
  const pickGuest = async (id, force) => {
    if (!online()) { toast("You're offline. Seats can't be changed until the Wi-Fi is back."); return; }
    const s = stats().tables.find(x => x.t === t), g = byId(id);
    if (!force && s && s.assigned + 1 > s.cap) return ask(id, s.assigned, s.cap);
    const r = await doSeat([id], t, force);
    if (r && r.full) ask(id, r.full.assigned, r.full.cap, true);
    else if (r === true) { toast(`${disp(g)} is now at table ${t}`); tableSheet(t); }
  };
  const ask = (id, a, c, raced) => {
    $("#gpMsg").innerHTML = `<div class="warnbar">${raced ? "Another laptop just took the last seat. " : ""}Table ${esc(t)} is full (${a} of ${c}). Seat ${esc(disp(byId(id)))} anyway?
      <div class="acts" style="margin-top:8px"><button type="button" class="btn sm warn" id="gpForce">Seat anyway</button><button type="button" class="btn sm" id="gpNo">Cancel</button></div></div>`;
    $("#gpForce").onclick = () => pickGuest(id, true);
    $("#gpNo").onclick = () => { $("#gpMsg").innerHTML = ""; };
  };
  $("#gpQ").addEventListener("input", draw);
  draw();
  S.redraw = draw;
  requestAnimationFrame(() => $("#gpQ").focus());
}

/* The seat change itself: a database transaction that counts the table again with the latest data, so two
   laptops can't both take the last seat. Returns true, {full} when the table filled up, or false. */
function txnState(cur) {
  const guests = (cur.list || []).map(r => ({ id: r[0], t: tableNum(r[2]) })), have = new Set(guests.map(g => g.id));
  S.walk.forEach(w => { if (!have.has(w.id)) guests.push({ id: w.id, t: w.t0 }); });
  return { guests, moves: cur.moves || {}, tables: cur.tables || {} };
}
async function doSeat(ids, t, force, quiet) {
  try {
    const res = await FBX.seatTxn(cur => SEAT.planSeat(txnState(cur), ids, tableNum(t), force, { by: S.me.name.slice(0, 60) }), S.me.name);
    if (res && res.full) return res;
    if (!quiet) toast(t ? `Seated at table ${t}.` : "Seat released.");
    return true;
  } catch (e) {
    console.warn("[checkin]", (e && e.code) || e);
    if (!quiet) toast(e && e.code === "permission-denied" ? "Only a coordinator can change seats right now." : "Couldn't save the seat. Try again.");
    return e && e.code === "permission-denied" ? "denied" : false;
  }
}
function releaseSeat(id) {
  const g = byId(id); if (!g) return;
  sheet(`<div class="card" role="dialog" aria-modal="true" aria-labelledby="rTitle"><button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Release a seat</p><h2 id="rTitle">${esc(disp(g))}</h2>
    <p>Their seat at table ${esc(g.t)} becomes open for someone else. They stay on the list with no table, and can be seated again later.</p>
    <div class="acts"><button type="button" class="btn warn" id="rGo">Release the seat</button><button type="button" class="btn" data-id="${esc(g.id)}">Keep it</button></div></div>`);
  $("#rGo").onclick = async () => { if (!online()) { toast("You're offline. Try again when the light says Live."); return; } if ((await doSeat([g.id], "", true)) === true) closeSheet(); };
}
async function saveCap(t, n) {
  try {
    await FBX.tablesTxn(cur => { const tables = { ...(cur.tables || {}) }; tables[t] = { ...(tables[t] || {}), cap: n }; return { tables: { tables, marks: cur.marks || [] } }; });
    toast(`Table ${t} now has ${n} seats.`); S.capEdit = null; tableSheet(t);
  } catch (e) { console.warn("[checkin]", e); toast("Couldn't save that. Try again."); }
}
function addTableForm() {
  sheet(`<div class="card" role="dialog" aria-modal="true" aria-labelledby="aTitle"><button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Tables</p><h2 id="aTitle">Add a table</h2>
    <form id="aForm"><div class="two"><label class="field"><span>Table number</span><input name="t" required maxlength="6" autocomplete="off"></label>
      <label class="field"><span>Seats</span><input name="cap" type="number" min="1" max="30" value="${SEAT.DEFAULT_CAP}"></label></div>
      <label class="field"><span>Name (optional)</span><input name="label" maxlength="80" autocomplete="off" placeholder="Overflow, School name…"></label>
      <button class="btn pri wide" type="submit">Add the table</button></form></div>`);
  const f = $("#aForm");
  requestAnimationFrame(() => f.t.focus());
  f.onsubmit = async e => {
    e.preventDefault();
    const t = tableNum(f.t.value), cap = Math.max(1, Math.min(30, Number(f.cap.value) || SEAT.DEFAULT_CAP));
    if (!t) return;
    try {
      const res = await FBX.tablesTxn(cur => { const tables = { ...(cur.tables || {}) }; if (tables[t]) return { exists: true }; tables[t] = { cap, label: f.label.value.trim().slice(0, 80) }; return { tables: { tables, marks: cur.marks || [] } }; });
      if (res && res.exists) { toast(`There's already a table ${t}.`); return; }
      closeSheet(); toast(`Table ${t} added with ${cap} seats.`);
    } catch (err) { console.warn("[checkin]", err); toast("Couldn't add it. Try again."); }
  };
}
function unseatedSheet() {
  const st = stats();
  sheet(`<div class="card big" role="dialog" aria-modal="true" aria-labelledby="uTitle"><button type="button" class="close" data-close aria-label="Close">×</button>
    <p class="kick">Tables</p><h2 id="uTitle">No table yet (${st.unseated.length})</h2>
    <div class="party">${st.unseated.map(g => `<button type="button" class="pm" data-seat="${esc(g.id)}"${S.lead ? "" : " disabled"}><b>${esc(disp(g))}</b>${g.walkin ? '<span class="walk">Walk-in</span>' : ""}${badges(g)}<span class="st">${!S.lead ? (isIn(g.id) ? "Here" : "No table") : isIn(g.id) ? "Here · seat them" : "Seat them"}</span></button>`).join("") || `<p class="note">Everyone has a table.</p>`}</div></div>`);
  S.redraw = unseatedSheet;
}

let clearArmed = 0;
function clearAll(btn) {
  const ids = [...S.arr.keys()];
  if (!ids.length) { toast("There are no check-ins to clear."); return; }
  if (Date.now() - clearArmed > 5000) { clearArmed = Date.now(); btn.textContent = `Tap again to clear all ${ids.length}`; return; }
  clearArmed = 0;
  btn.disabled = true; btn.textContent = "Clearing…";
  FBX.clearArrivals(ids).then(() => { toast("Every check-in is cleared. The count is back to zero."); closeSheet(); })
    .catch(e => { console.warn("[checkin]", e); toast("Couldn't clear them. Try again."); btn.disabled = false; btn.textContent = "Clear every check-in"; });
}

// ---------------------------------------------------------------- the sheet, the toast
function sheet(html) { const el = $("#sheet"); S.redraw = null; el.innerHTML = html; el.hidden = false; }
function closeSheet() { $("#sheet").hidden = true; $("#sheet").innerHTML = ""; S.sel = null; S.redraw = null; S.openT = null; S.capEdit = null; }
/* The open card follows the database too: a table's list, the seat picker's counts. */
const redrawOpen = () => { if (S.redraw && !$("#sheet").hidden) S.redraw(); };
function toast(text) {
  const el = $("#toast"); el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

// ---------------------------------------------------------------- wiring
function wire() {
  const q = $("#q");
  q.addEventListener("input", () => { S.q = q.value; render(); });
  q.addEventListener("keydown", e => {
    // Enter opens the top match (or the walk-in form). Its default is stopped so the same key press
    // can't also press the button or send the form that just opened.
    if (e.key === "Enter") { e.preventDefault(); const first = $("#list [data-best]") || $("#list .row"); if (first) openGuest(first.dataset.id); else if (S.lead && S.q && $("#empty [data-walkin]")) walkinForm(S.q); }
    if (e.key === "Escape" && q.value) { e.preventDefault(); backToSearch(); }
    if (e.key === "ArrowDown") { const first = $("#list .row, #list .tt"); if (first) { e.preventDefault(); first.focus(); } }
  });
  $("#qClear").addEventListener("click", backToSearch);
  document.addEventListener("click", e => {
    const t = e.target.closest("button, [data-close]");
    if (e.target.id === "sheet") { closeSheet(); q.focus(); return; }
    if (!t) return;
    // Adding guests, +1s and table changes are for coordinators and executives only.
    if (!S.lead && t.matches("[data-seat], [data-release], [data-seathere], [data-gp], [data-addplus], [data-walkin], [data-addtable], [data-capstep], [data-capsave]")) { toast("Ask a coordinator to do that."); return; }
    if (t.matches("[data-tsheet]")) tableSheet(t.dataset.tsheet);
    else if (t.matches("[data-seat]")) seatPicker(t.dataset.seat);
    else if (t.matches("[data-release]")) releaseSeat(t.dataset.release);
    else if (t.matches("[data-seathere]")) guestPicker(t.dataset.seathere);
    else if (t.matches("[data-tf]")) { S.tf = t.dataset.tf; render(); }
    else if (t.matches("[data-tv]")) { S.tv = t.dataset.tv; render(); }
    else if (t.matches("[data-addtable]")) addTableForm();
    else if (t.matches("[data-unseated]")) unseatedSheet();
    else if (t.matches("[data-xport]")) exportFile(t.dataset.xport);
    else if (t.matches("[data-capstep]")) { const s0 = stats().tables.find(x => x.t === S.openT); tableSheet(S.openT, Math.max(1, Math.min(30, (S.capEdit ?? (s0 ? s0.cap : SEAT.DEFAULT_CAP)) + Number(t.dataset.capstep)))); }
    else if (t.matches("[data-capsave]")) saveCap(t.dataset.capsave, S.capEdit);
    else if (t.matches("[data-addplus]")) addPlusForm(t.dataset.addplus);
    else if (t.matches("[data-id]")) openGuest(t.dataset.id);
    else if (t.matches("[data-in]")) checkIn(t.dataset.in);
    else if (t.matches("[data-undo]")) undo(t.dataset.undo);
    else if (t.matches("[data-close]")) { closeSheet(); q.focus(); }
    else if (t.matches("[data-f]")) { S.f = t.dataset.f; render(); }
    else if (t.matches("[data-v]")) { S.v = t.dataset.v; render(); }
    else if (t.matches("[data-table]")) { closeSheet(); S.table = t.dataset.table; S.v = "names"; render(); window.scrollTo(0, 0); }
    else if (t.matches("[data-untable]")) { S.table = null; render(); }
    else if (t.matches("[data-walkin]")) walkinForm(S.q);
    else if (t.matches("[data-openlist]") || t.id === "btnList") listPanel();
    else if (t.matches("[data-onoff]")) FBX.setGuestInfo({ on: !S.info.on }).then(() => { S.info.on = !S.info.on; listPanel(); toast(S.info.on ? "Check-in is open to the team." : "Check-in is closed."); }).catch(() => toast("Couldn't change that. Try again."));
    else if (t.matches("[data-savename]")) {
      const title = $("#lTitleIn").value.trim().slice(0, 80) || "LEAD Gala", date = $("#lDate").value;
      FBX.setGuestInfo({ title, date }).then(() => { S.info.title = title; S.info.date = date; render(); toast("Saved."); }).catch(() => toast("Couldn't save that. Try again."));
    }
    else if (t.matches("[data-clear]")) clearAll(t);
  });
  $("#yay").addEventListener("click", endYay);
  document.addEventListener("keydown", e => {
    // The welcome goes away on any key; a letter typed starts the next search straight away.
    if (!$("#yay").hidden) { e.preventDefault(); endYay(); if (e.key.length === 1 && e.key !== " ") { q.value = e.key; S.q = e.key; render(); } return; }
    if (!$("#sheet").hidden) {
      if (e.key === "Escape") { closeSheet(); q.focus(); }
      else if (e.key === "Enter" && !e.target.closest("form, textarea, select, input, .card.big")) { const b = $("#sheet .btn.go"); if (b) { e.preventDefault(); b.click(); } }
      return;
    }
    if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); }
  });
  addEventListener("online", liveLight); addEventListener("offline", liveLight);
}

/* The Apps button: the way to the hub's apps, and back here. */
async function mountApps(acc, isOwner) {
  try {
    const { switchButton } = await import(stamped("./switch.js"));
    let gameOn = isOwner || S.lead;
    if (!gameOn) try { const g = await FBX.getGalaInfo(); gameOn = !!(g && g.on); } catch (e) { /* the game's note can't be read */ }
    const btn = switchButton({ here: "checkin", hub: front("hub"), game: gameOn ? withQ("gala.html") : "", checkin: "",
      admin: isOwner ? withQ("admin.html") : "", staff: isOwner || ["exec", "coord", "asst"].includes(acc.role), canvass: acc.role === "canv" });
    btn.style.background = "rgba(255,255,255,.1)"; btn.style.color = "#fff"; btn.style.borderColor = "rgba(255,255,255,.25)";
    $("#topBtns").appendChild(btn);
  } catch (e) { console.warn("[checkin] the Apps button didn't load", e); }
}

function setList(d) {
  if (!d || !d.json) { S.list = null; S.cols = []; S.listRev = d ? d.rev || "" : ""; S.idx = new Map(); S.plusIdx = new Map(); rebuildWalkins(); return; }
  S.listRev = d.rev || "";
  try { S.list = JSON.parse(d.json).map(([id, n, t, x, h, m]) => guest(id, n, t, x, false, h, m)); S.cols = d.cols || []; }
  catch (e) { console.warn("[checkin] the guest list couldn't be read", e); S.list = null; }
  S.idx = new Map((S.list || []).map(g => [g.id, g])); S.plusIdx = new Map();
  (S.list || []).forEach(g => { if (g.h) { if (!S.plusIdx.has(g.h)) S.plusIdx.set(g.h, []); S.plusIdx.get(g.h).push(g); } });
  rebuildWalkins();
  if (S.sel) { const g = everyone().find(x => x.id === S.sel); if (g && !$("#sheet").hidden) drawGuest(g); }
}
function fail(e) {
  console.warn("[checkin]", (e && e.code) || e);
  S.failed = true; liveLight();
  if (e && e.code === "permission-denied")
    gate("Can't open the check-in list", S.lead ? "The database doesn't allow it yet. Publish the new database rules (firestore.rules) in the Firebase console, then try again." : "Ask a coordinator to make sure check-in is set up, then try again.", retry + toFront());
}

async function start(u, acc, isOwner, ROLES) {
  if (started) return;
  S.lead = isOwner || !!(ROLES[acc.role] || {}).lead; S.owner = !!isOwner;
  S.me = { email: u.email, name: String(acc.name || u.name || u.email).trim() };
  let info = null;
  try { info = await FBX.getGuestInfo(); } catch (e) { if (!S.lead) return fail(e); }
  S.info = info || {};
  if (!S.lead && !S.info.on) return gate("Gala check-in isn't open yet", "A coordinator opens it once the guest list is loaded. Check back soon.", retry + toFront());
  started = true;
  $("#gate").hidden = true; $("#app").hidden = false;
  $("#hubLink").href = front("hub");
  $("#btnList").hidden = !S.lead;
  document.querySelectorAll(".chip.add[data-walkin]").forEach(b => { b.hidden = !S.lead; });   // adding guests: coordinators only
  wire();
  mountApps(acc, isOwner);
  render();
  FBX.watchGuestList(d => { setList(d); render(); redrawOpen(); }, fail);
  FBX.watchSeats(d => { S.moves = (d && d.moves) || {}; applySeats(); render(); redrawOpen(); if (S.sel && !$("#sheet").hidden) { const g = byId(S.sel); if (g) drawGuest(g); } }, e => console.warn("[checkin] seats", (e && e.code) || e));
  FBX.watchTables(d => { S.tables = (d && d.tables) || {}; S.marks = (d && d.marks) || []; render(); redrawOpen(); }, e => console.warn("[checkin] tables", (e && e.code) || e));
  FBX.watchArrivals((rows, pending, cache) => {
    S.failed = false;
    S.arr = new Map(rows.map(r => [r.id, r]));
    rebuildWalkins();
    S.pending = !!pending; S.cache = !!cache;
    render();
    // Someone on another laptop checked in the guest whose card is open here: show it.
    if (S.sel && S.sel !== S.claiming && !$("#sheet").hidden) { const g = everyone().find(x => x.id === S.sel); if (g) drawGuest(g); }
    else redrawOpen();
  }, fail);
  $("#q").focus();
}

async function enter(u) {
  const [{ ROLES }, owner, acc] = await Promise.all([import(stamped("./lead-core.js")), FBX.getOwner(), FBX.getAccess(u.email)]);
  const isOwner = !!(owner && owner.email === u.email);
  const until = acc && acc.until && FBX.toDate(acc.until);
  const live = !!(acc && ROLES[acc.role] && !(until && until.getTime() < Date.now()));
  // Waiting to be let in, a finished trial, or a hub nobody owns yet: the front page explains each one.
  if (!live || !u.verified) { location.replace(front("next")); return; }
  return start(u, acc, isOwner, ROLES);
}

async function main() {
  try { [FBX, SEAT] = await Promise.all([import(stamped(OFFLINE ? "./dev/mock-fb.js" : "./lead-fb.js")), import(stamped("./seating.js"))]); }
  catch (e) { return gate("Couldn't load this page", "Check your connection and try again.", retry); }
  if (!FBX.configured()) return gate("Almost ready", "The team site is still being set up. Check back soon.", toFront());
  try { await FBX.init(); } catch (e) { return gate("Couldn't reach the team database", "Check your connection and try again.", retry); }
  FBX.onUser(u => {
    const email = u ? u.email : null;
    if (email === current) return;
    if (current) { location.reload(); return; }                    // signed out or switched account in another tab
    current = email;
    if (!u) { location.replace(front("next")); return; }            // the front page signs them in, then sends them back
    enter(u).catch(e => { console.error("[checkin]", e); gate("Something went wrong", (e && e.message) || "", retry + toFront()); });
  });
}
main();
