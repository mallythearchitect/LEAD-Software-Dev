/* Offline test double for lead-fb.js: the same functions, made-up people and the demo data, all in
   this browser tab. gate.js and admin.js only load it on localhost with ?offline in the address.
   It refuses what firestore.rules would refuse (using the mirror in lead-core.js), working out
   each person's permissions from the stored access list the way the server does.

   Address options:
     ?offline&as=owner|exec|coord|asst|special|canv|trial|expired|nocenter|pending|out|noowner
     &center=<center id>          the assistant's center (as=asst)
     &pages=today,team,events     the special assignment's pages (as=special)
     &reset                       start over with fresh demo data (needed to try as=noowner)
   Changes last until the tab is closed (sessionStorage), so approving someone on the owner
   page and then opening the hub as them works. */
import { ROLES, CENTER_IDS, ruleRead, ruleWrite, tierAllowed, matches, bundleOps, grantsForPages, RESERVED } from "../lead-core.js";
import { demoBundle } from "../demo-data.js";

export const mode = "offline";
const P = new URLSearchParams(location.search);
const AS = P.get("as") || "owner";
const OWNER = "owner@example.org";
const SKEY = "leadMockStore", OUTKEY = "leadMockSignedOut", LINKKEY = "leadMockLink";
const store = new Map();
const col = c => { if (!store.has(c)) store.set(c, new Map()); return store.get(c); };
const listeners = new Set();
const clone = d => (d === undefined ? undefined : JSON.parse(JSON.stringify(d)));
const userCbs = [];
let user = null;
const err = (msg, code = "permission-denied") => Object.assign(new Error("(offline test) " + msg), { code });
const days = n => new Date(Date.now() + n * 864e5).toISOString();
const later = fn => setTimeout(fn, 0);

const PERSONAS = {
  owner: [OWNER, "Test Owner", null],
  noowner: [OWNER, "Test Owner", null],
  exec: ["exec@example.org", "Test Executive", { role: "exec", center: "all" }],
  coord: ["coord@example.org", "Test Coordinator", { role: "coord", center: "new-britain" }],
  asst: ["asst@example.org", "Test Assistant", { role: "asst", center: P.get("center") || "danbury" }],
  special: ["special@example.org", "Test Special", { role: "special", center: "east-hartford", pages: (P.get("pages") || "today,team,events,playbook").split(",") }],
  canv: ["canv@example.org", "Test Canvasser", { role: "canv", center: "east-hartford" }],
  trial: ["trial@example.org", "Test Trial", { role: "trial", center: "east-hartford", until: days(30) }],
  expired: ["late@example.org", "Test Expired", { role: "trial", center: "east-hartford", until: days(-1) }],
  nocenter: ["new.asst@example.org", "Test Newcomer", { role: "asst", center: "" }],
  pending: ["marlene.o@example.org", "Marlene Ortiz", null],
  out: ["marlene.o@example.org", "Marlene Ortiz", null],
};
const [EMAIL, NAME, ACC] = PERSONAS[AS] || PERSONAS.owner;

// ---------------------------------------------------------------- the pretend database
function save() {
  try { sessionStorage.setItem(SKEY, JSON.stringify([...store].map(([c, m]) => [c, [...m]]))); }
  catch (e) { console.warn("[offline] couldn't keep the test data for the next page", e); }
}
function load() {
  try {
    const a = JSON.parse(sessionStorage.getItem(SKEY) || "null");
    if (!Array.isArray(a)) return false;
    for (const [c, items] of a) store.set(c, new Map(items));
    return true;
  } catch (e) { return false; }
}
function seed() {
  store.clear();
  const { ops } = bundleOps(demoBundle(), null, OWNER, new Date().toISOString());
  for (const o of ops) if (o.op === "set") col(o.col).set(o.id, clone(o.data));
  if (AS !== "noowner") {
    col("system").set("owner", { email: OWNER });
    col("access").set(OWNER, { email: OWNER, name: "Test Owner", role: "asst", title: "Assistant Coordinator", center: "east-hartford", viewCenters: [] });
  }
  // a made-up roster and sign-in requests, to try the name matching on the owner page
  [["Jordan Rivera", "coord", "new-haven"], ["Maya Santos", "asst", "waterbury"], ["Marleny Ortiz", "coord", ""], ["Dee Walker", "exec", ""], ["Sam Okafor", "special", "east-hartford"], ["Rosa Diaz", "asst", "bridgeport"]]
    .forEach(([name, role, center], i) => col("roster").set("r" + i, { name, role, center, notes: "" }));
  [["jrivera@example.org", "Jordan Rivera"], ["chris.unknown@example.org", "Chris Unknown"], ["rosa.d@example.org", "Rosa M. Diaz"]]
    .forEach(([email, googleName]) => col("requests").set(email, { email, googleName, photo: "", at: new Date().toISOString() }));
  // the team list, a check-in, a welcome message and the demo center codes, to try the assistant
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  [["exec@example.org", "Test Executive", "exec", "all"], ["coord@example.org", "Test Coordinator", "coord", "new-britain"], ["asst@example.org", "Test Assistant", "asst", "danbury"],
   ["canv@example.org", "Test Canvasser", "canv", "east-hartford"], ["jrivera@example.org", "Jordan Rivera", "coord", "new-haven"], ["maya.s@example.org", "Maya Santos", "asst", "waterbury"]]
    .forEach(([email, name, role, center]) => col("directory").set(email, { email, name, role, center, title: "", at: Date.now() - 864e5 }));
  col("presence").set("jrivera@example.org", { email: "jrivera@example.org", name: "Jordan Rivera", center: "new-haven", date: today, in: true, at: Date.now() });
  col("messages").set("m-welcome", { from: "coord@example.org", fromName: "Test Coordinator", to: EMAIL, toName: NAME, text: "Welcome to LEAD. Try asking the assistant when the next meeting is.", read: false, at: Date.now() - 36e5 });
  col("codes").set("east-hartford", clone(MOCK_CODES));
  [["coord@example.org", "Test Coordinator", "new-britain", "checkin", "checked in at the office", 50], ["jrivera@example.org", "Jordan Rivera", "new-haven", "task", "moved \"Order more clipboards and pens\" to Done", 130], ["asst@example.org", "Test Assistant", "danbury", "meeting", "added the meeting \"Danbury coordinator sync (demo)\"", 400]]
    .forEach(([email, name, center, kind, text, min], i) => col("activity").set("a-seed" + i, { by: email, name, center, kind, text, at: Date.now() - min * 60000 }));
}
function ensurePersona() {
  if (ACC && !col("access").has(EMAIL)) col("access").set(EMAIL, { email: EMAIL, name: NAME, title: "", viewCenters: [], ...ACC });
}
function changed(c) { save(); for (const l of [...listeners]) if (l.col === c) l.run(); }

/* What the server knows about whoever is signed in: worked out from the stored access list, the
   way firestore.rules does, never from what the page claims. */
function who() {
  if (!user) return { role: "" };
  const a = col("access").get(user.email);
  const owner = (col("system").get("owner") || {}).email === user.email;
  const live = !!(a && ROLES[a.role] && !(a.until && new Date(a.until) < new Date()));
  return { email: user.email, owner, role: live ? a.role : "", center: live ? a.center || "" : "", grants: live && a.role === "special" ? grantsForPages(a.pages) : [] };
}
const signedIn = () => { if (!user) throw err("not signed in", "unauthenticated"); };
const ownerOnly = () => { signedIn(); if (!who().owner) throw err("only the hub's owner can do that"); };

// ---------------------------------------------------------------- the same functions as lead-fb.js
export const configured = () => true;
export async function init() {
  if (P.has("reset") || !load()) {
    seed();
    if (P.has("reset")) { P.delete("reset"); history.replaceState(null, "", location.pathname + "?" + P.toString().replace(/=(?=&|$)/g, "")); }
  }
  ensurePersona(); save();
  if (AS !== "out" && !sessionStorage.getItem(OUTKEY)) user = { email: EMAIL, name: NAME, photo: "", verified: true };
}
export function onUser(cb) { userCbs.push(cb); later(() => cb(user)); return () => {}; }
const setUser = u => { user = u; if (u) sessionStorage.removeItem(OUTKEY); else sessionStorage.setItem(OUTKEY, "1"); userCbs.forEach(cb => later(() => cb(user))); return user; };
export async function setShared() { /* nothing to remember offline */ }
export async function signInGoogle() { return setUser({ email: EMAIL, name: NAME, photo: "", verified: true }); }
export async function sendLink(email) { sessionStorage.setItem(LINKKEY, email); }
export const isLink = () => P.has("link");
export const savedLinkEmail = () => sessionStorage.getItem(LINKKEY) || "";
export async function finishLink(email) {
  sessionStorage.removeItem(LINKKEY);
  P.delete("link"); history.replaceState(null, "", location.pathname + "?" + P.toString().replace(/=(?=&|$)/g, ""));
  return setUser({ email: String(email).toLowerCase(), name: "", photo: "", verified: true });
}
export async function signOut() { setUser(null); }

export async function getOwner() { if (!user) return null; return clone(col("system").get("owner")) || null; }
export async function getAccess(email) {
  if (!user || (email !== user.email && !who().owner)) return null;
  return clone(col("access").get(email)) || null;
}
export function watchAccess(email, cb) {
  const l = { col: "access", run: () => cb(user && (email === user.email || who().owner) ? clone(col("access").get(email)) || null : null) };
  listeners.add(l); later(l.run); return () => listeners.delete(l);
}
export async function claimOwner({ email, name, center }) {
  signedIn();
  if (col("system").has("owner")) throw err("someone already owns this hub");
  if (email !== user.email) throw err("you can only claim the hub for yourself");
  col("access").set(email, { email, name, role: "asst", title: "Assistant Coordinator", center, viewCenters: [], at: new Date().toISOString(), by: email });
  col("system").set("owner", { email, at: new Date().toISOString() });
  changed("access"); changed("system");
}
export async function updateMyAccess(email, patch) {
  signedIn();
  const a = col("access").get(email);
  if (!a) throw err("no access entry for " + email, "not-found");
  if (!who().owner) {
    if (email !== user.email) throw err("you can only change your own entry");
    const ok = ["viewCenters", "center"];
    if (Object.keys(patch).some(k => !ok.includes(k))) throw err("you can only change your center (once) and which centers you look at");
    if ("viewCenters" in patch && !(Array.isArray(patch.viewCenters) && patch.viewCenters.length <= 7)) throw err("pick up to 7 centers");
    if ("center" in patch) {
      if (a.center) throw err("your center is already set; ask the hub's owner to change it");
      const lead = !!(ROLES[a.role] || {}).lead;
      if (!(CENTER_IDS.includes(patch.center) || (lead && patch.center === "all"))) throw err("that isn't one of the centers");
    }
  }
  Object.assign(a, clone(patch)); changed("access");
}
export async function upsertRequest({ email, name, photo }) {
  signedIn(); if (email !== user.email) throw err("you can only ask for yourself");
  col("requests").set(email, { email, googleName: name || "", photo: photo || "", at: new Date().toISOString() }); changed("requests");
}
export async function getRefIndex() { if (!user) return { sets: {} }; return clone(col("system").get("refindex")) || { sets: {} }; }
export async function loadTier(tier, center, parts) {
  if (!tierAllowed(tier, center, who())) throw err(`${tier} data for ${center} isn't open to this level`);
  let s = ""; for (let i = 0; i < parts; i++) s += (col("ref").get(`${tier}~${center}~${i}`) || {}).json || "";
  return JSON.parse(s || "{}");
}

export function backend() {
  return {
    listen(name, filters, onDocs, onErr) {
      const l = { col: name, run: () => {
        const ctx = who();
        const hits = [...col(name)].filter(([, d]) => matches(d, filters));
        const bad = hits.find(([, d]) => !ruleRead(name, d, ctx));
        if (bad) { listeners.delete(l); console.warn("[offline] refused query", name, JSON.stringify(filters), "because of", bad[0]); if (onErr) onErr(err(`a query on ${name} would be refused`)); return; }
        onDocs(hits.map(([id, d]) => ({ id, data: clone(d) })));
      } };
      listeners.add(l); later(l.run); return () => listeners.delete(l);
    },
    listenDoc(name, id, onDoc, onErr) {
      const l = { col: name, run: () => {
        const ctx = who(), d = col(name).get(id);
        const allowed = d ? ruleRead(name, d, ctx) : (ctx.owner || (!!ctx.role && name !== "private"));
        if (!allowed) { listeners.delete(l); if (onErr) onErr(err(`reading ${name}/${id} would be refused`)); return; }
        onDoc({ id, exists: !!d, data: clone(d) });
      } };
      listeners.add(l); later(l.run); return () => listeners.delete(l);
    },
    async set(name, id, d) {
      const ctx = who(), old = col(name).get(id);
      if (!ruleWrite(name, d, ctx) || (old && !ruleWrite(name, old, ctx))) throw err(`saving ${name}/${id} would be refused`);
      col(name).set(id, clone(d)); changed(name);
    },
    async del(name, id) {
      const ctx = who(), old = col(name).get(id);
      if (old && !ruleWrite(name, old, ctx)) throw err(`deleting ${name}/${id} would be refused`);
      if (!old && !ctx.owner && !ctx.role) throw err(`deleting ${name}/${id} would be refused`);
      col(name).delete(id); changed(name);
    },
    async get(name, id) {
      const d = col(name).get(id);
      if (d && !ruleRead(name, d, who())) throw err(`reading ${name}/${id} would be refused`);
      return { id, exists: !!d, data: clone(d) };
    },
  };
}

// ---------------------------------------------------------------- owner page
export async function listCol(c) { ownerOnly(); return [...col(c)].map(([id, d]) => ({ id, ...clone(d) })); }
export async function setRaw(c, id, d, merge) { ownerOnly(); col(c).set(id, merge ? { ...(col(c).get(id) || {}), ...clone(d) } : clone(d)); changed(c); }
export async function delRaw(c, id) { ownerOnly(); col(c).delete(id); changed(c); }
export async function writeMany(ops, onProgress) {
  ownerOnly();
  ops.forEach((o, i) => {
    if (o.op === "del") col(o.col).delete(o.id); else col(o.col).set(o.id, clone(o.data));
    if (onProgress && (i % 200 === 199 || i === ops.length - 1)) onProgress(i + 1, ops.length);
  });
  new Set(ops.map(o => o.col)).forEach(changed);
}
export const stamp = () => new Date().toISOString();
export const when = date => date.toISOString();
export const toDate = t => (t instanceof Date ? t : typeof t === "string" ? new Date(t) : t && typeof t.toDate === "function" ? t.toDate() : null);
export const RESERVED_COLLECTIONS = RESERVED;

// ---------------------------------------------------------------- the team: check-ins, the team list, messages, feedback, codes
// The same functions as lead-fb.js, refusing what firestore.rules would refuse.
const live = () => { signedIn(); const w = who(); if (!w.owner && !w.role) throw err("you're not on the access list yet"); return w; };
const isLead = w => w.owner || !!(ROLES[w.role] || {}).lead;
const tid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function watchCol(c, pick, cb, onErr, need) {
  const l = { col: c, run: () => {
    try { if (need) need(); } catch (e) { listeners.delete(l); if (onErr) onErr(e); return; }
    cb([...col(c)].map(([id, d]) => ({ id, ...clone(d) })).filter(pick));
  } };
  listeners.add(l); later(l.run); return () => listeners.delete(l);
}
export async function setPresence(d) { const w = live(); col("presence").set(w.email, { ...clone(d), email: w.email, at: Date.now() }); changed("presence"); }
export const watchPresence = (date, cb, onErr) => watchCol("presence", p => p.date === date, cb, onErr, live);
export async function joinDirectory(d) {
  const w = live(), a = col("access").get(w.email) || {};
  if (d.role !== a.role || (d.center || "") !== (a.center || "")) throw err("the team list takes the level and center from the access list");
  col("directory").set(w.email, { ...clone(d), email: w.email, at: Date.now() }); changed("directory");
}
export const watchDirectory = (cb, onErr) => watchCol("directory", () => true, cb, onErr, live);
export async function sendMessage(to, toName, text, fromName) {
  const w = live();
  if (!text || text.length > 2000) throw err("a message is 1 to 2000 characters", "invalid-argument");
  col("messages").set(tid("m"), { from: w.email, fromName, to, toName, text, read: false, at: Date.now() }); changed("messages");
}
export const watchInbox = (cb, onErr) => watchCol("messages", m => !!user && m.to === user.email, cb, onErr, signedIn);
export const watchSent = (cb, onErr) => watchCol("messages", m => !!user && m.from === user.email, cb, onErr, signedIn);
export async function markRead(id) { signedIn(); const m = col("messages").get(id); if (!m || m.to !== user.email) throw err("only the person a message is for can mark it read"); m.read = true; changed("messages"); }
export async function sendFeedback(d) { const w = live(); col("feedback").set(tid("f"), { ...clone(d), by: w.email, at: Date.now() }); changed("feedback"); }
export const watchFeedback = (cb, onErr) => watchCol("feedback", () => true, cb, onErr, () => { if (!isLead(live())) throw err("only coordinators, executives and the owner can read feedback"); });
export async function getCodes(center) { const w = live(); if (!(isLead(w) || w.center === center)) throw err("codes for another center aren't open to you"); return clone(col("codes").get(center)) || null; }
export async function listRoster() { live(); return [...col("roster")].map(([id, d]) => ({ id, ...clone(d) })); }
export async function logActivity(d) { const w = live(); if (!d.text || d.text.length > 300) throw err("an activity line is 1 to 300 characters", "invalid-argument"); col("activity").set(tid("a"), { ...clone(d), by: w.email, at: Date.now() }); changed("activity"); }
export const watchActivity = (cb, onErr) => watchCol("activity", () => true, L => cb(L.sort((a, b) => b.at - a.at).slice(0, 40)), onErr, live);
export async function getAI() { live(); return clone(col("system").get("ai")) || null; }
export async function getFeedbackHook() { live(); return clone(col("system").get("feedbackHook")) || null; }
// ---------------------------------------------------------------- the gala game: the same functions as lead-fb.js
const galaLead = () => { const w = live(); if (!isLead(w)) throw err("only coordinators, executives and the owner can change the guest list"); return w; };
const galaNum = v => Math.max(0, Math.round(Number(v) || 0));
export async function getGalaInfo() { live(); return clone(col("gala").get("info")) || null; }
export async function setGalaInfo(d) { const w = galaLead(); col("gala").set("info", { ...(col("gala").get("info") || {}), ...clone(d), by: w.email, at: Date.now() }); changed("gala"); }
export async function getGalaRoster() { live(); return clone(col("gala").get("roster")) || null; }
export async function setGalaRoster(d) { const w = galaLead(); col("gala").set("roster", { json: String(d.json), rev: String(d.rev || ""), count: Number(d.count) || 0, by: w.email, at: Date.now() }); changed("gala"); }
export async function getGalaSave() { signedIn(); return clone(col("galaSaves").get(user.email)) || null; }
export async function setGalaSave(d) {
  const w = live(), save = String(d.save);
  if (save.length >= 200000) throw err("a saved game is under 200,000 characters", "invalid-argument");
  col("galaSaves").set(w.email, { email: w.email, save, updated: Number(d.updated) || 0, at: Date.now() }); changed("galaSaves");
}
export async function setGalaScore(d) {
  const w = live();
  col("galaScores").set(w.email, { email: w.email, name: String(d.name || "").slice(0, 40), points: galaNum(d.points), faces: galaNum(d.faces), roles: galaNum(d.roles),
    tables: galaNum(d.tables), of: galaNum(d.of), stars: galaNum(d.stars), games: galaNum(d.games), date: String(d.date || "").slice(0, 10), at: Date.now() });
  changed("galaScores");
}
export const watchGalaBoard = (cb, onErr) => watchCol("galaScores", () => true, cb, onErr, live);
// Demo codes (door 0000, Wi-Fi demo-wifi, laptop demo-laptop, cart demo-cart), scrambled with the team password.
const MOCK_CODES = {"v": 1, "center": "east-hartford", "salt": "BFQZke1Av9RcsZo/cPALhg==", "iv": "+GKM0Y0td+pIVvEz", "ct": "MTFYP9P5TgmOjZ1T6eunxyr03picss7AMJJQxxY7JLm5EPKBSdR8MUD1U3auooTvLsvdgeOjnMWSuW2HKrOs1YiTwRnODMW5dYNAmLEAiyGqSOq81Q9flpuu42om+iHz", "it": 600000, "fields": ["door", "wifi", "mac", "cart"], "at": "2026-11-09"};

// ---------------------------------------------------------------- gala check-in: the same functions as lead-fb.js
const guestLead = () => { const w = live(); if (!isLead(w)) throw err("only coordinators, executives and the owner can change the guest list"); return w; };
export async function getGuestInfo() { live(); return clone(col("guestList").get("info")) || null; }
export async function setGuestInfo(d) { const w = guestLead(); col("guestList").set("info", { ...(col("guestList").get("info") || {}), ...clone(d), by: w.email, at: Date.now() }); changed("guestList"); }
export function watchGuestList(cb, onErr) {
  const l = { col: "guestList", run: () => { try { live(); } catch (e) { listeners.delete(l); if (onErr) onErr(e); return; } cb(clone(col("guestList").get("list")) || null); } };
  listeners.add(l); later(l.run); return () => listeners.delete(l);
}
export async function setGuestList(d) { const w = guestLead(); col("guestList").set("list", { json: String(d.json), cols: clone(d.cols || []), count: Number(d.count) || 0, rev: String(d.rev || ""), by: w.email, at: Date.now() }); changed("guestList"); }
export const watchArrivals = (cb, onErr) => watchCol("arrivals", () => true, r => cb(r, false, false), onErr, live);
export async function setArrival(id, d) {
  const w = live(), ok = ["in", "byName", "walkin", "name", "table"];
  if (Object.keys(d).some(k => !ok.includes(k)) || typeof d.in !== "boolean" || String(d.byName || "").length > 80 || String(id).length > 100) throw err("that check-in record isn't allowed", "invalid-argument");
  // Adding at the door (walkin, name, table) is for coordinators: staff can't start a record with them or change them.
  if (!isLead(w)) {
    const cur = col("arrivals").get(String(id)), door = ["walkin", "name", "table"], dflt = { walkin: false, name: "", table: "" };
    if (!cur && door.some(k => k in d)) throw err("only coordinators, executives and the owner can add a guest at the door");
    if (cur && door.some(k => (k in d ? d[k] : dflt[k]) !== (k in cur ? cur[k] : dflt[k]))) throw err("only coordinators, executives and the owner can change a walk-in's name or table");
  }
  col("arrivals").set(String(id), { ...clone(d), by: w.email, at: Date.now() }); changed("arrivals");
}
export async function claimArrival(id, d) {
  live();
  const cur = col("arrivals").get(String(id));
  if (cur && cur.in) return { ok: false, rec: { id: String(id), ...clone(cur) } };
  await setArrival(id, d); return { ok: true };
}
export async function clearArrivals(ids) { guestLead(); ids.forEach(id => col("arrivals").delete(id)); changed("arrivals"); }

// Seating: the same functions as lead-fb.js. Seat changes, tables and the list are coordinators' only,
// as in firestore.rules.
const mjson = d => { try { return d && d.json ? JSON.parse(d.json) : null; } catch (e) { return null; } };
function watchDoc(c, id, map, cb, onErr) {
  const l = { col: c, run: () => { try { live(); } catch (e) { listeners.delete(l); if (onErr) onErr(e); return; } cb(map(clone(col(c).get(id)) || null)); } };
  listeners.add(l); later(l.run); return () => listeners.delete(l);
}
export const watchSeats = (cb, onErr) => watchDoc("guestList", "seats", d => d, cb, onErr);
export const watchTables = (cb, onErr) => watchDoc("guestList", "tables", mjson, cb, onErr);
export async function seatTxn(fn, byName) {
  const w = guestLead(), sd = clone(col("guestList").get("seats")) || {};
  const res = fn({ moves: sd.moves || {}, tables: (mjson(col("guestList").get("tables")) || {}).tables || {}, list: mjson(col("guestList").get("list")) || [] });
  if (res && res.moves) {
    if (Object.keys(res.moves).length > 3000) throw err("too many seat changes", "invalid-argument");
    col("guestList").set("seats", { moves: clone(res.moves), rev: (Number(sd.rev) || 0) + 1, by: w.email, byName: String(byName || "").slice(0, 80), at: Date.now() }); changed("guestList");
  }
  return res;
}
export async function tablesTxn(fn) {
  const w = guestLead(), res = fn(mjson(col("guestList").get("tables")) || { tables: {}, marks: [] });
  if (res && res.tables) { col("guestList").set("tables", { json: JSON.stringify(res.tables), rev: String(Date.now()), by: w.email, at: Date.now() }); changed("guestList"); }
  return res;
}
export async function importTxn(fn) {
  const w = guestLead();
  const res = fn({ list: clone(col("guestList").get("list")) || null, tables: mjson(col("guestList").get("tables")) || { tables: {}, marks: [] } });
  if (res && res.list) col("guestList").set("list", { json: String(res.list.json), cols: clone(res.list.cols || []), count: Number(res.list.count) || 0, rev: String(res.list.rev || ""), by: w.email, at: Date.now() });
  if (res && res.tables) col("guestList").set("tables", { json: JSON.stringify(res.tables), rev: String(Date.now()), by: w.email, at: Date.now() });
  if (res && (res.list || res.tables)) changed("guestList");
  return res;
}
