/* LEAD — gala seating: reading the planning sheet, merging a new copy of it safely, counting seats,
   and writing Excel files. Used by js/checkin.js.

   No guest data lives here (this repo is public). Everything is read from the sheet at the door and kept
   in the team database. These are plain functions with no page or database in them, so
   tools/gala/seating-test.mjs runs them in Node with made-up guests.

   The planning sheet's "Editable Floor Plan" tab is a picture of the room: a cell with the table number
   (and its label) sits above a cell holding that table's guests, one per line ("3-Name"). readFloorPlan
   finds every such pair wherever it is on the tab, so moving tables around in the sheet still reads. */

export const DEFAULT_CAP = 10;
export const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/['’`.]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const toks = s => norm(s).split(" ").filter(Boolean);
const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
export const newId = () => "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------------------------------------------------------------- one line of a table's guest cell
/* Notes people type after a name. They come off the name (so the name stays the same from one copy of the
   sheet to the next) and are kept as a note on the guest's card. */
const NOTE_RES = [
  /\bchanged\s+(?:from\s+)?(?:table\s+)?\d+\s+to\s+\d+\b/i,
  /\bmoved\s+from\s+table\s+\d+\b/i,
  /\bdeclined\s+paperless\b/i,
  /\bseating\s+with\s+.+?\s+per\s+request\b/i,
  /\(\s*check\s+who\b[^)]*\)/i,
  /\(\s*#\s*\d+\s*\)/,
];
const C = "compa?n?ion";                       // "companion", and the "compaion" typo seen in the sheet
const UNNAMED = /^(?:name\s+)?(?:not\s+provided|pending|unknown|tbd|n\/a)$/i;
const clean = s => String(s || "").replace(/\s+/g, " ").replace(/^[-–—\s]+|[-–—,\s]+$/g, "").trim();

/* Reads one guest line. numbered: the line starts with a seat number ("3-Name", "7Name", "2 Name").
   Returns {open: true} for an open seat, otherwise {name, hold, nominee, note, host, named}.
   host / named are set for a +1 ("Companion of Ana — Luis"): who they came with, and their own name. */
export function parseLine(raw, numbered) {
  let s = String(raw || "").replace(/\s+/g, " ").trim();
  if (numbered) s = s.replace(/^\d{1,2}(?=[\s\-–—.)A-Za-zÀ-ɏ]|$)\s*[-–—.)]*\s*/, "");
  s = s.replace(/^[-–—\s]+/, "");
  const notes = [];
  let hold = false, nominee = false;
  s = s.replace(/\[\s*hold\s*\]/gi, () => { hold = true; return " "; });
  s = s.replace(/[[(]\s*nominee\s*[\])]/gi, () => { nominee = true; return " "; });
  if (/\bopen\s*seat\b/i.test(s) || /^(open|tbd|empty|available)?$/i.test(s.trim())) {
    const who = clean(s.replace(/\b(cancell?ed)\b/gi, "").replace(/\bopen\s*seat\b/gi, ""));
    return { open: true, note: who ? `${who} canceled` : "", raw: String(raw || "") };
  }
  for (const re of NOTE_RES) s = s.replace(re, m => { notes.push(m.replace(/[()]/g, "").trim()); return " "; });
  s = s.replace(/\s+/g, " ").trim();
  let host = "", named = "", m, of = false;
  const R = (src, f) => (m = new RegExp(src, "i").exec(s)) && (f(m), true);
  R(`^${C} of\\s+(.+?)\\s*\\(([^()]+)\\)\\s*$`, x => { host = x[1]; named = x[2]; })
    || R(`^${C} of\\s+(.+?)(?:\\s*[—–]+\\s*|\\s+-+\\s*|\\s*-+\\s+)(.+)$`, x => { host = x[1]; named = x[2]; })
    || R(`^${C} of\\s+(.+)$`, x => { host = x[1]; of = true; })
    || R(`^(.+?)\\s*[—–-]+\\s*${C} of\\s+(.+)$`, x => { named = x[1]; host = x[2]; })
    || R(`^(.+?)['’]s\\s+plus[\\s-]*one,?\\s*(.*)$`, x => { host = x[1]; named = x[2]; })
    || R(`^(.+?)\\s+${C}\\s*[-—–]+\\s*(.+)$`, x => { host = x[1]; named = x[2]; })
    || R(`^(.+?)\\s+${C}\\s+(?!of\\b)(.+)$`, x => { named = x[1]; host = x[2]; })
    || R(`^(.+?)\\s+${C}$`, x => { host = x[1]; })
    || R(`^${C}\\s+(?!of\\b)(.+)$`, x => { host = x[1]; });
  host = clean(host); named = clean(named);
  if (UNNAMED.test(named)) named = "";
  // Anything left in brackets at the end of a name is a note about them ("( Hartford)", "(PCLB)").
  let name = host ? s : s.replace(/\s*\(([^()]*)\)\s*$/, (_, x) => { if (x.trim()) notes.push(x.trim()); return ""; });
  name = clean(name);
  return { open: false, name, hold, nominee, note: notes.join("; "), host, named, of, raw: String(raw || "") };
}

// ---------------------------------------------------------------- the Editable Floor Plan tab
const A1 = (r, c) => { let s = "", n = c + 1; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s + (r + 1); };
/* grid: rows of cell text (a cell can hold several lines). Returns null when it doesn't look like the floor
   plan, otherwise {tables: [{t, label, r, c, entries}], marks: [{text, r, c}], outside: [{at, text}]}.
   marks are the room's landmarks (STAGE, BLUE CARPET, the entry) for the picture; outside are guest-looking
   lines that sit in no table, which are not loaded and are shown in the summary. */
export function readFloorPlan(grid) {
  const at = (r, c) => String(((grid[r] || [])[c]) ?? "");
  const tables = [], used = new Set();
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < (grid[r] || []).length; c++) {
    const lines = at(r, c).split(/\r?\n/).map(x => x.trim());
    if (!/^\d{1,3}$/.test(lines[0] || "")) continue;
    const below = at(r + 1, c).trim();
    if (/^\d{1,3}\s*(\r?\n|$)/.test(below)) continue;                  // another table number: not a pair
    const label = lines.slice(1).join(" ").replace(/\s*\d+\s*confirmed\b.*$/i, "").replace(/\s*·?\s*\d+\s*(open|holds?)\b.*$/i, "").replace(/[\s/·–—-]+$/, "").trim();
    const entries = below.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^\d{1,2}\s*[-–—.]*$/.test(l)).map(l => parseLine(l, true));
    // A numbered line with nothing after it ("10-") is an open seat too.
    const blanks = below.split(/\r?\n/).filter(l => /^\s*\d{1,2}\s*[-–—.]*\s*$/.test(l)).length;
    for (let i = 0; i < blanks; i++) entries.push({ open: true, note: "", raw: "" });
    tables.push({ t: lines[0], label, r, c, entries });
    used.add(r + "," + c); used.add((r + 1) + "," + c);
  }
  if (tables.length < 3) return null;
  const marks = [], outside = [];
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < (grid[r] || []).length; c++) {
    const v = at(r, c).trim();
    if (!v || used.has(r + "," + c)) continue;
    if (v.length <= 24 && /[A-Z]/.test(v) && v === v.toUpperCase() && !/^\d/.test(v) && !/\d+\s*-/.test(v)) marks.push({ text: v, r, c });
    else if (/^\d{1,2}\s*[-–—]/.test(v)) outside.push({ at: A1(r, c), text: v.replace(/\s+/g, " ").slice(0, 120) });
  }
  resolveHosts(tables);
  return { tables, marks, outside };
}

/* Links each +1 to the guest they came with: first at the same table, then anywhere in the plan when only
   one guest fits. "Companion of Leisel Christopher Fairweather" (no dash) is tried as host "Leisel" + name
   "Christopher Fairweather". An unnamed +1 shows as "Companion of <guest>"; a +1 whose guest can't be found
   keeps the line as written. */
function resolveHosts(tables) {
  const all = [];
  tables.forEach(T => T.entries.forEach((e, i) => { if (!e.open) all.push({ T, e, i }); }));
  const fits = (hostTxt, g) => { const h = toks(hostTxt), gt = toks(g.e.name); return h.length > 0 && h.every(w => gt.some(t => t === w || (w.length >= 3 && t.startsWith(w)))); };
  const candidates = (hostTxt, self, T, sameTable) => {
    const pool = all.filter(g => g !== self && !g.e.host);
    const here = pool.filter(g => g.T === T && fits(hostTxt, g));
    if (here.length || sameTable) return here;
    const exact = pool.filter(g => toks(g.e.name).join(" ") === toks(hostTxt).join(" ") || fits(hostTxt, g));
    return exact.length === 1 ? exact : [];
  };
  for (const self of all) {
    const e = self.e;
    if (!e.host) continue;
    let found = candidates(e.host, self, self.T), named = e.named;
    if (!found.length && !named && e.of) {              // "Companion of Leisel Christopher Fairweather"
      const w = e.host.split(" ");
      for (let k = w.length - 1; k >= 1 && !found.length; k--) {
        found = candidates(w.slice(0, k).join(" "), self, self.T, true);
        if (found.length) named = w.slice(k).join(" ");
      }
    }
    const h = found[0];
    if (h) {
      const ht = toks(h.e.name);
      if (named && toks(named).every(w => ht.includes(w))) named = "";   // "Means— Companion of Lee Means"
      e.hostRef = { T: h.T.t, i: h.i };
      e.name = named || `Companion of ${h.e.name}`;
      e.ph = !named;                                      // a placeholder +1 with no name yet
    } else {
      e.name = named || clean(e.name);
      if (named) e.note = [e.note, `+1 of ${e.host}`].filter(Boolean).join("; ");
    }
  }
}

/* The plan as incoming guests for merge(): [{name, key, t, x, m, host}], host being an index in the same
   list. Placeholder +1s of the same guest get a running number in their key so three "Companion of Gina"
   stay three guests. */
export function planEntries(plan) {
  const out = [], pos = new Map();
  for (const T of plan.tables) T.entries.forEach((e, i) => {
    if (e.open) return;
    pos.set(T.t + "|" + i, out.length);
    const x = {}; if (e.note) x.Note = e.note.slice(0, 160);
    const m = {}; if (e.hold) m.hold = 1; if (e.nominee) m.nom = 1; if (e.ph) m.ph = 1;
    out.push({ name: e.name.slice(0, 120), t: String(T.t), x, m, hostRef: e.hostRef || null, host: -1 });
  });
  out.forEach(g => { if (g.hostRef) g.host = pos.get(g.hostRef.T + "|" + g.hostRef.i) ?? -1; delete g.hostRef; });
  keyEntries(out);
  return out;
}
export function keyEntries(list) {
  const seen = new Map();
  list.forEach(g => {
    let k = norm(g.name);
    if (g.m && g.m.ph) { const n = (seen.get(k) || 0) + 1; seen.set(k, n); k += " #" + n; }
    g.key = k;
  });
  return list;
}
export function planOpenSeats(plan) { return plan.tables.reduce((n, T) => n + T.entries.filter(e => e.open).length, 0); }
export function planTables(plan) {
  const out = {};
  for (const T of plan.tables) out[T.t] = { label: T.label.slice(0, 80), pos: [T.r, T.c] };
  return out;
}

// ---------------------------------------------------------------- merging a new copy of the sheet
const lev = (a, b) => {
  if (Math.abs(a.length - b.length) > 3) return 9;
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; }
  }
  return d[b.length];
};
/* Could these be the same person written two ways? A corrected spelling, a title added or dropped, or the
   same last name and first initial at the same table. Never merged on its own: it goes to review. */
/* Words that don't tell two people apart: titles, Jr./Sr., middle initials. */
const NOISE = new Set(["dr", "mr", "mrs", "ms", "miss", "hon", "rev", "pastor", "mayor", "senator", "sen", "rep", "representative", "state", "alder", "alderman", "alderwoman", "councilman", "councilwoman", "jr", "sr", "ii", "iii", "iv"]);
const core = k => k.split(" ").filter(w => w.length > 1 && !NOISE.has(w));
function similar(e, g) {
  const a = e.key.replace(/ #\d+$/, ""), b = g.key.replace(/ #\d+$/, "");
  if (!a || !b) return false;
  const ta = a.split(" "), tb = b.split(" ");
  const [s, l] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  if (s.length >= 2 && s.every(w => l.includes(w))) return true;
  const ca = core(a), cb = core(b), [cs, cl] = ca.length <= cb.length ? [ca, cb] : [cb, ca];
  if (cs.length >= 2 && cs.every(w => cl.includes(w))) return true;
  const len = Math.max(a.length, b.length);
  if (len >= 5 && lev(a, b) <= (len >= 12 ? 3 : 2)) return true;
  if (e.t && e.t === g.t && ta.length >= 2 && tb.length >= 2 && ta[ta.length - 1] === tb[tb.length - 1] && ta[0][0] === tb[0][0]) return true;
  return false;
}

/* existing: the guests on the list now [{id, n, t, x, h, m}] (t is the table the list gave them).
   Walk-ins added at the door can be in existing too (walkin: true): a sheet row with their name is matched
   to them, so their check-in stays with them. They are never "missing" (they were never on the sheet).
   incoming: guests read from the new copy [{name, key, t, x, m, host}].
   Returns the plan: one row per incoming guest, each {kind, id?, cands?, why, changes} with kind one of
     new · update · same · review (a possible match or a possible duplicate: not applied until someone picks)
   and missing: existing guests not in the new copy (kept). Nobody is ever deleted, and an id never moves
   from one person to another without someone choosing it. */
export function merge(existing, incoming, ctx = {}) {
  const moves = ctx.moves || {}, isIn = ctx.isIn || (() => false);
  const ex = existing.map(g => ({ ...g, key: g.key || norm(g.n) }));
  keyExisting(ex);
  const byKey = new Map();
  ex.forEach(g => { if (!byKey.has(g.key)) byKey.set(g.key, []); byKey.get(g.key).push(g); });
  const used = new Set(), rows = incoming.map(entry => ({ entry, kind: "", id: "", cands: [], why: "", changes: [] }));
  const inByKey = new Map();
  rows.forEach((r, i) => { if (!inByKey.has(r.entry.key)) inByKey.set(r.entry.key, []); inByKey.get(r.entry.key).push(i); });

  // 1. The same name: matched table by table, so a reordered sheet can't swap two people with one name.
  for (const [key, ins] of inByKey) {
    const exs = (byKey.get(key) || []).filter(g => !used.has(g.id));
    const left = [];
    for (const i of ins) {
      const g = exs.find(x => !used.has(x.id) && x.t === rows[i].entry.t);
      if (g) { used.add(g.id); rows[i].id = g.id; } else left.push(i);
    }
    const exLeft = exs.filter(g => !used.has(g.id)), paired = ins.length - left.length;
    if (left.length === 1 && exLeft.length === 1) { used.add(exLeft[0].id); rows[left[0]].id = exLeft[0].id; }
    else if (left.length && exLeft.length) left.forEach(i => { rows[i].kind = "review"; rows[i].cands = exLeft.map(g => g.id); rows[i].why = "Same name as more than one guest already on the list"; });
    else if (left.length && ins.length > 1) (paired ? left : left.slice(1)).forEach(i => { rows[i].kind = "review"; rows[i].dupe = true; rows[i].why = `Listed more than once (tables ${ins.map(j => rows[j].entry.t || "none").join(", ")})`; });
  }
  // 2. An unnamed +1 who now has a name: the same seat, so the same guest (their check-in stays with them).
  const idOfRow = new Map(rows.map((r, i) => [i, r.id]));
  rows.forEach(r => {
    if (r.id || r.kind) return;
    const e = r.entry, hid = e.host >= 0 ? idOfRow.get(e.host) : "";
    if (!hid) return;
    const ph = ex.filter(g => !used.has(g.id) && g.h === hid && g.m && g.m.ph);
    if (ph.length && !(e.m && e.m.ph)) { used.add(ph[0].id); r.id = ph[0].id; r.named = true; }
  });
  // 3. Close but not the same: review. Nothing close: a new guest.
  rows.forEach(r => {
    if (r.id || r.kind) return;
    const c = ex.filter(g => !used.has(g.id) && similar(r.entry, g));
    if (c.length) { r.kind = "review"; r.cands = c.map(g => g.id); r.why = c.some(g => g.walkin) ? "Looks like someone added at the door" : "Looks like someone already on the list"; }
    else r.kind = "new";
  });
  // What changes for the ones that matched.
  const exById = new Map(ex.map(g => [g.id, g]));
  rows.forEach(r => {
    if (!r.id) return;
    const g = exById.get(r.id), e = r.entry, ch = [];
    if (g.walkin) ch.push("added at the door; now on the list");
    if (g.n !== e.name) ch.push(r.named ? `named the +1: ${e.name}` : `name: ${g.n} → ${e.name}`);
    if ((g.t || "") !== (e.t || "")) ch.push(moves[g.id] ? `sheet says table ${e.t || "none"}; staff moved them to ${moves[g.id].t || "no table"}, which stays` : `table ${g.t || "none"} → ${e.t || "none"}`);
    const gm = g.m || {}, em = e.m || {};
    if (!!gm.hold !== !!em.hold) ch.push(em.hold ? "seat now on hold" : "hold lifted");
    if (!!gm.nom !== !!em.nom) ch.push(em.nom ? "marked nominee" : "nominee mark removed");
    if ((g.x || {}).Note !== (e.x || {}).Note && (e.x || {}).Note) ch.push(`note: ${e.x.Note}`);
    if (isIn(g.id)) r.here = true;
    r.changes = ch;
    r.kind = ch.length ? "update" : "same";
  });
  const missing = ex.filter(g => !used.has(g.id) && !g.walkin).map(g => g.id);
  return { rows, missing };
}
/* Existing placeholder +1s get the same running number in their key as incoming ones. */
function keyExisting(ex) {
  const seen = new Map();
  ex.forEach(g => { if (g.m && g.m.ph) { const k = norm(g.n), n = (seen.get(k) || 0) + 1; seen.set(k, n); g.key = k + " #" + n; } });
}

/* Builds the new list from the plan. pick(i) is the choice for a review row: "skip", "new" or an existing
   id ("same person"). replace: guests missing from the new copy are dropped (the owner's full replace). */
export function applyMerge(existing, incoming, plan, pick = () => "skip", replace = false, mkId = newId) {
  const out = new Map(existing.filter(g => !g.walkin).map(g => [g.id, { ...g, x: { ...(g.x || {}) }, m: { ...(g.m || {}) } }]));
  const known = new Set(existing.map(g => g.id));
  const ids = plan.rows.map((r, i) => {
    if (r.kind === "new") return mkId();
    if (r.kind === "review") { const p = pick(i); return p === "new" ? mkId() : p && p !== "skip" && known.has(p) ? p : ""; }
    return r.id;
  });
  const taken = new Set();
  plan.rows.forEach((r, i) => {
    const id = ids[i];
    if (!id || taken.has(id)) { ids[i] = ""; return; }
    taken.add(id);
    const e = r.entry, prev = out.get(id);
    const g = prev || { id, n: "", t: "", x: {}, h: "", m: {} };
    delete g.walkin; delete g.key;
    g.n = e.name; g.t = e.t || ""; g.x = { ...(prev ? prev.x : {}), ...(e.x || {}) }; if (!(e.x || {}).Note) delete g.x.Note;
    g.m = { ...(e.m || {}) };
    out.set(id, g);
  });
  plan.rows.forEach((r, i) => {
    const id = ids[i]; if (!id) return;
    const hid = r.entry.host >= 0 ? ids[r.entry.host] : "";
    if (hid && hid !== id) out.get(id).h = hid;
  });
  if (replace) { const keep = new Set(ids.filter(Boolean)); for (const id of [...out.keys()]) if (!keep.has(id)) out.delete(id); }
  // A +1 whose guest is no longer on the list stands on their own.
  for (const g of out.values()) if (g.h && !out.has(g.h)) g.h = "";
  return [...out.values()];
}
export function mergeCounts(plan) {
  const c = { new: 0, update: 0, same: 0, review: 0, dupe: 0, missing: plan.missing.length };
  plan.rows.forEach(r => { c[r.kind]++; if (r.dupe) c.dupe++; });
  return c;
}

// ---------------------------------------------------------------- counting seats
/* guests: everyone with their current table g.t (after staff moves) and g.m.hold. tables: {t: {cap, label,
   pos}}. isIn(id): checked in. A guest who hasn't arrived still holds their seat; a seat is only free when no
   one is assigned to it. Released seats come from staff moving a guest to "no table". */
export function tableStats(guests, tables = {}, isIn = () => false) {
  const by = new Map();
  const T = t => { if (!by.has(t)) { const d = tables[t] || {}; by.set(t, { t, label: d.label || "", cap: Number.isFinite(+d.cap) && d.cap !== "" && d.cap != null ? +d.cap : DEFAULT_CAP, pos: d.pos || null, guests: [], assigned: 0, here: 0, holds: 0 }); } return by.get(t); };
  Object.keys(tables).forEach(T);
  const unseated = [];
  for (const g of guests) {
    if (!g.t) { unseated.push(g); continue; }
    const s = T(g.t); s.guests.push(g); s.assigned++;
    if (isIn(g.id)) s.here++; else if (g.m && g.m.hold) s.holds++;
  }
  const list = [...by.values()].sort((a, b) => natural(a.t, b.t));
  for (const s of list) {
    s.expected = s.assigned - s.here;
    s.open = Math.max(0, s.cap - s.assigned);
    s.status = s.assigned > s.cap ? "over" : s.assigned === s.cap ? "full" : "open";
  }
  const tot = list.reduce((a, s) => ({ seats: a.seats + s.cap, assigned: a.assigned + s.assigned, here: a.here + s.here, open: a.open + s.open, over: a.over + (s.status === "over" ? 1 : 0), holds: a.holds + s.holds }), { seats: 0, assigned: 0, here: 0, open: 0, over: 0, holds: 0 });
  tot.expected = tot.assigned - tot.here; tot.tables = list.length; tot.unseated = unseated.length;
  return { tables: list, unseated, tot };
}

/* Inside the seating transaction: can these guests sit at table t? Counts what the database has right now
   (the list, staff moves, the walk-ins) minus the people being moved. Returns {ok, cap, assigned}. */
export function roomAt(t, ids, cur) {
  const moving = new Set(ids), cap = ((cur.tables || {})[t] || {}).cap;
  const capN = Number.isFinite(+cap) && cap !== "" && cap != null ? +cap : DEFAULT_CAP;
  let assigned = 0;
  for (const g of cur.guests) {
    if (moving.has(g.id)) continue;
    const mv = (cur.moves || {})[g.id], tt = mv ? mv.t : g.t;
    if (tt === t) assigned++;
  }
  return { ok: assigned + ids.length <= capN, cap: capN, assigned };
}

/* The seating decision, run inside the database transaction with what the database has right now.
   ids: the guests to seat; t: the table ("" releases their seats). force: staff saw the table was full and
   chose to seat them anyway. Returns {moves} to save, or {full: {cap, assigned}} when the table filled up
   (for example another laptop just took the last seat). */
export function planSeat(cur, ids, t, force, stamp = {}) {
  if (t && !force) { const r = roomAt(t, ids, cur); if (!r.ok) return { full: r }; }
  const moves = { ...(cur.moves || {}) };
  ids.forEach(id => { moves[id] = { t: String(t || ""), ...stamp }; });
  return { moves };
}

/* What goes in the download. G: everyone (list and walk-ins) with g.t their current table, g.walkin, g.h;
   arr(id): their check-in record or null; scope: {kind: "all" | "in" | "out" | "table", t}.
   Returns {guests, summary, tables} as rows (first row = headings). */
export function exportBook({ G, arr, tables = {}, scope = { kind: "all" }, pending = false, title = "", when = new Date() }) {
  const isIn = id => !!(arr(id) || {}).in;
  const byId = new Map(G.map(g => [g.id, g]));
  const plus = new Map(); G.forEach(g => { if (g.h && byId.has(g.h)) { if (!plus.has(g.h)) plus.set(g.h, []); plus.get(g.h).push(g); } });
  const show = g => scope.kind === "in" ? isIn(g.id) : scope.kind === "out" ? !isIn(g.id) : scope.kind === "table" ? (g.t || "") === String(scope.t || "") : true;
  const nm = g => String(g.n || "").replace(/\s*\(\+1 with .+\)$/, "");
  const dt = ms => { const d = ms ? new Date(ms) : null; return d && !isNaN(d) ? [d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })] : ["", ""]; };
  const guests = [["Guest name", "Table", "Attendance", "Check-in date", "Check-in time", "Checked in by", "Registered or walk-in", "+1 of", "Their +1s"]];
  [...G].filter(show).sort((a, b) => natural(a.t || "~", b.t || "~") || natural(nm(a), nm(b))).forEach(g => {
    const a = arr(g.id), inn = !!(a && a.in), [d, t] = inn ? dt(a.at) : ["", ""];
    guests.push([nm(g), g.t || "", inn ? "Checked in" : "Not checked in", d, t, inn ? (a.byName || a.by || "") : "", g.walkin ? "Walk-in" : "Registered",
      g.h && byId.has(g.h) ? nm(byId.get(g.h)) : "", (plus.get(g.id) || []).map(nm).join(", ")]);
  });
  const st = tableStats(G, tables, isIn), here = G.filter(g => isIn(g.id)).length;
  const summary = [["Item", "Value"],
    ["Event", title], ["Exported", when.toLocaleString("en-US")], ["This file shows", scope.kind === "in" ? "Guests who came" : scope.kind === "out" ? "Guests who haven't arrived" : scope.kind === "table" ? `Table ${scope.t}` : "Everyone"],
    ["Total guests", G.length], ["Checked in", here], ["Not checked in", G.length - here],
    ["Attendance", G.length ? `${(100 * here / G.length).toFixed(1)}%` : "0%"],
    ["Walk-ins (added at the door)", G.filter(g => g.walkin && !g.h).length], ["Additional +1s (added at the door)", G.filter(g => g.walkin && g.h).length],
    ["Tables", st.tot.tables], ["Seats", st.tot.seats], ["Open seats", st.tot.open], ["Guests with no table", st.tot.unseated],
    ["Check-ins still sending from this laptop", pending ? "Yes: some changes haven't reached the database yet. Download again once it says Live." : "No"]];
  const tablesOut = [["Table", "Name", "Capacity", "Assigned", "Arrived", "Expected", "Available seats", "Status"]];
  st.tables.filter(s => scope.kind !== "table" || s.t === String(scope.t)).forEach(s => tablesOut.push([s.t, s.label, s.cap, s.assigned, s.here, s.expected, s.open, s.status === "over" ? "Overcrowded" : s.status === "full" ? "Full" : "Has open seats"]));
  if (scope.kind !== "table" && st.unseated.length) tablesOut.push(["No table", "", "", st.unseated.length, st.unseated.filter(g => isIn(g.id)).length, st.unseated.filter(g => !isIn(g.id)).length, "", ""]);
  return { guests, summary, tables: tablesOut, stats: st };
}

// ---------------------------------------------------------------- reading files
/* CSV / TSV / cells pasted from Google Sheets, keeping line breaks inside a cell (the floor plan has them). */
export function readCells(text) {
  text = String(text || "").replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0] || "";
  const d = (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? "\t" : ",";
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === "") q = true;
    else if (c === d) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.replace(/\r\n?/g, "\n")));
}

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
async function inflate(data) {
  const s = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzip(buf) {
  const b = new Uint8Array(buf), files = new Map();
  let e = b.length - 22;
  while (e >= 0 && u32(b, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error("not a zip file");
  let p = u32(b, e + 16);
  const n = u16(b, e + 10), dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), size = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), off = u32(b, p + 42);
    const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
    files.set(name, { method, off, size });
    p += 46 + nl + xl + cl;
  }
  return {
    has: name => files.has(name),
    text: async name => {
      const f = files.get(name); if (!f) return "";
      const start = f.off + 30 + u16(b, f.off + 26) + u16(b, f.off + 28), raw = b.subarray(start, start + f.size);
      return dec.decode(f.method === 8 ? await inflate(raw) : raw);
    },
  };
}
const unxml = s => String(s).replace(/_x([0-9A-Fa-f]{4})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const attrs = s => { const o = {}; s.replace(/([\w:]+)="([^"]*)"/g, (_, k, v) => { o[k] = unxml(v); }); return o; };
const texts = s => { let out = ""; s.replace(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g, (_, t) => { out += unxml(t); }); return out; };
const colNum = ref => { let n = 0; for (const ch of ref.replace(/\d+$/, "")) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
/* An .xlsx file (from Excel, or Google Sheets → File → Download → Microsoft Excel) as
   [{name, grid}], one per tab, grid being rows of cell text. */
export async function readXlsx(buf) {
  const z = await unzip(buf);
  const shared = []; (await z.text("xl/sharedStrings.xml")).replace(/<si>([\s\S]*?)<\/si>/g, (_, si) => { shared.push(texts(si)); });
  const rels = {}; (await z.text("xl/_rels/workbook.xml.rels")).replace(/<Relationship\b([^>]*)\/?>/g, (_, a) => { const o = attrs(a); rels[o.Id] = o.Target; });
  const out = [];
  for (const [, a] of (await z.text("xl/workbook.xml")).matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const o = attrs(a); let target = rels[o["r:id"]] || ""; if (!target) continue;
    target = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
    const xml = await z.text(target), grid = [];
    xml.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (_, ca, body = "") => {
      const ab = attrs(ca); if (!ab.r) return;
      const r = +ab.r.replace(/^[A-Z]+/, "") - 1, c = colNum(ab.r);
      let v = "";
      if (ab.t === "s") { const m = /<v>([\s\S]*?)<\/v>/.exec(body); v = m ? shared[+m[1]] ?? "" : ""; }
      else if (ab.t === "inlineStr") v = texts(body);
      else { const m = /<v>([\s\S]*?)<\/v>/.exec(body); v = m ? unxml(m[1]) : ""; if (ab.t === "b") v = v === "1" ? "TRUE" : "FALSE"; }
      if (v === "") return;
      while (grid.length <= r) grid.push([]);
      const row = grid[r]; while (row.length <= c) row.push(""); row[c] = v.replace(/\r\n?/g, "\n");
    });
    out.push({ name: o.name || "Sheet", grid });
  }
  return out;
}

// ---------------------------------------------------------------- writing files
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {                                       // stored (no compression): small and simple
  const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
  const le = (n, k) => { const a = []; for (let i = 0; i < k; i++) a.push((n >>> (8 * i)) & 0xff); return a; };
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const head = [...le(0x04034b50, 4), ...le(20, 2), ...le(0x0800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nb.length, 2), ...le(0, 2)];
    parts.push(Uint8Array.from(head), nb, data);
    cd.push(Uint8Array.from([...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...le(0x0800, 2), ...le(0, 2), ...le(0, 2), ...le(0x21, 2), ...le(crc, 4), ...le(data.length, 4), ...le(data.length, 4), ...le(nb.length, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(off, 4)]), nb);
    off += head.length + nb.length + data.length;
  }
  const cdLen = cd.reduce((n, p) => n + p.length, 0);
  const end = Uint8Array.from([...le(0x06054b50, 4), 0, 0, 0, 0, ...le(files.length, 2), ...le(files.length, 2), ...le(cdLen, 4), ...le(off, 4), 0, 0]);
  const all = [...parts, ...cd, end], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let p = 0; for (const a of all) { out.set(a, p); p += a.length; }
  return out;
}
const xe = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
/* sheets: [{name, rows: [[cell, ...], ...], widths: [chars, ...]}]. The first row is bold and stays put
   when scrolling. Numbers stay numbers. Returns the .xlsx file's bytes. */
export function writeXlsx(sheets) {
  const col = i => { let s = "", n = i + 1; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
  const safe = (n, i) => (String(n || "Sheet " + (i + 1)).replace(/[[\]:*?/\\]/g, " ").slice(0, 31).trim() || "Sheet " + (i + 1));
  const files = [];
  files.push(["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`]);
  files.push(["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`]);
  files.push(["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(safe(s.name, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`]);
  files.push(["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`]);
  files.push(["xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]);
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      const ref = col(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : "";
      if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${st}><v>${v}</v></c>`;
      if (v == null || v === "") return "";
      return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    }).join("")}</row>`).join("");
    const cols = (s.widths || []).length ? `<cols>${s.widths.map((w, ci) => `<col min="${ci + 1}" max="${ci + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
    files.push([`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`]);
  });
  return zip(files);
}
export function toCsv(rows) {
  const q = v => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return "﻿" + rows.map(r => r.map(q).join(",")).join("\r\n");
}
