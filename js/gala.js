/* LEAD — the gala game page (gala.html): check sign-in, then start the game with the team database behind it.

   The game's code (js/gala-game.js) holds no names. The guest list (names, roles, tables, photos) is read
   from the team database after sign-in, each person's saved game follows their account, and the score
   lines feed a live team board. firestore.rules decides who can read and change each of those.

   Signing in happens on the LEAD front page: someone who isn't signed in, or hasn't been let in yet, is
   sent there with ?next=gala and comes back here once they're in.

   Trying it on this computer without Firebase: http://localhost:8766/gala.html?offline&as=owner
   (see js/dev/mock-fb.js for the other ?as= people). */
const VERSION = new URL(import.meta.url).searchParams.get("v") || "";
const stamped = p => p + (VERSION ? "?v=" + encodeURIComponent(VERSION) : "");
const HOSTNAME = location.hostname;
const LOCAL_HOST = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(HOSTNAME) || HOSTNAME.endsWith(".localhost");
const QS = new URLSearchParams(location.search);
const OFFLINE = LOCAL_HOST && QS.has("offline");
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* The front page's address, keeping the offline test settings and adding one more setting. */
function front(extra) {
  const q = new URLSearchParams(OFFLINE ? location.search : "");
  q.delete("next"); q.delete("hub");
  if (extra) q.set(extra, extra === "next" ? "gala" : "");
  const s = q.toString().replace(/=(?=&|$)/g, "");
  return "./" + (s ? "?" + s : "");
}
function gate(title, text, btn) {
  $("#galaGate").hidden = false;
  $("#galaGateBody").innerHTML = `<h2>${esc(title)}</h2>${text ? `<p class="muted">${esc(text)}</p>` : ""}${btn || ""}`;
}
const retry = '<button class="btn pri" type="button" onclick="location.reload()">Try again</button>';
const toFront = `<a class="btn" href="${esc(front())}" style="display:block;text-align:center;text-decoration:none;margin-top:8px">Back to LEAD</a>`;

let FBX = null, current, started = false;

function startGame(u, acc, isOwner, ROLES) {
  if (started) return; started = true;
  const me = u.email, lead = isOwner || !!(ROLES[acc.role] || {}).lead;
  // Saves go up at most every 20 seconds while someone plays, and straight away when a game ends or the page is put away.
  let pending = null, timer = 0, last = 0;
  const flush = async () => {
    clearTimeout(timer); timer = 0;
    if (!pending) return;
    const p = pending; pending = null; last = Date.now();
    try { await Promise.all([FBX.setGalaSave({ save: JSON.stringify(p.state), updated: p.state.updated || Date.now() }), FBX.setGalaScore(p.card)]); }
    catch (e) { console.warn("[gala] couldn't save to the team database", (e && e.code) || e); }
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);

  window.WTR_HOST = {
    user: { name: acc.name || u.name || "", email: me },
    canManage: lead,
    hubUrl: front("hub"),
    signOut: async () => { await flush(); try { await FBX.signOut(); } catch (e) { /* signed out already */ } location.replace(front()); },
    roster: async () => { const d = await FBX.getGalaRoster(); return d && d.json ? JSON.parse(d.json) : null; },
    saveRoster: async data => {
      await FBX.setGalaRoster({ json: JSON.stringify(data), rev: data.rev || "", count: data.people.length });
      await FBX.setGalaInfo({ on: true, gala: data.gala || "", rev: data.rev || "", count: data.people.length });
    },
    info: () => FBX.getGalaInfo(),
    setOn: on => FBX.setGalaInfo({ on: !!on }),
    loadSave: async () => { const d = await FBX.getGalaSave(); return d && d.save ? JSON.parse(d.save) : null; },
    pushSave: (state, card, now) => { pending = { state, card }; clearTimeout(timer); timer = setTimeout(flush, now ? 0 : Math.max(1500, 20000 - (Date.now() - last))); },
    watchBoard: cb => FBX.watchGalaBoard(
      rows => cb(rows.map(r => ({ name: r.name || "Someone", points: +r.points || 0, faces: +r.faces || 0, roles: +r.roles || 0, tables: +r.tables || 0, of: +r.of || 0, stars: +r.stars || 0, you: r.id === me }))),
      e => console.warn("[gala] team board", (e && e.code) || e)),
  };
  const s = document.createElement("script");
  s.src = stamped("js/gala-game.js");
  s.onload = () => { $("#galaGate").hidden = true; mountApps(acc, isOwner); };
  s.onerror = () => gate("Couldn't load the game", "Check your connection and try again.", retry + toFront);
  document.body.appendChild(s);
}

/* The Apps button, beside the game's own buttons: the way to the hub's apps, and back here. */
async function mountApps(acc, isOwner) {
  try {
    const { switchButton } = await import(stamped("./switch.js"));
    const q = new URLSearchParams(OFFLINE ? location.search : ""); q.delete("next"); q.delete("hub");
    const keepQ = q.toString().replace(/=(?=&|$)/g, "");
    const lead = isOwner || ["exec", "coord"].includes(acc.role);
    let ci = lead;
    if (!ci && FBX.getGuestInfo) try { const i = await FBX.getGuestInfo(); ci = !!(i && i.on); } catch (e) { /* check-in's note can't be read */ }
    const btn = switchButton({ here: "gala", hub: front("hub"), game: "", checkin: ci ? "checkin.html" + (keepQ ? "?" + keepQ : "") : "", admin: isOwner ? "admin.html" + (keepQ ? "?" + keepQ : "") : "",
      staff: isOwner || ["exec", "coord", "asst"].includes(acc.role), canvass: acc.role === "canv" });
    const box = document.querySelector(".top-btns");
    if (box) box.insertBefore(btn, box.firstChild);
  } catch (e) { console.warn("[gala] the Apps button didn't load", e); }
}

async function enter(u) {
  const [{ ROLES }, owner, acc] = await Promise.all([import(stamped("./lead-core.js")), FBX.getOwner(), FBX.getAccess(u.email)]);
  const isOwner = !!(owner && owner.email === u.email);
  const until = acc && acc.until && FBX.toDate(acc.until);
  const live = !!(acc && ROLES[acc.role] && !(until && until.getTime() < Date.now()));
  // Waiting to be let in, a finished trial, or a hub nobody owns yet: the front page explains each one.
  if (!live || !u.verified) { location.replace(front("next")); return; }
  // Gala mode (js/gala-mode.js) with the game turned off: go to check-in instead. The owner can still play with ?play.
  const { GALA_MODE } = await import(stamped("./gala-mode.js"));
  if (GALA_MODE.on && !GALA_MODE.game && !(isOwner && QS.has("play"))) {
    const q = new URLSearchParams(OFFLINE ? location.search : ""); q.delete("next"); q.delete("hub"); q.delete("play");
    const s = q.toString().replace(/=(?=&|$)/g, "");
    location.replace("checkin.html" + (s ? "?" + s : "")); return;
  }
  startGame(u, acc, isOwner, ROLES);
}

async function main() {
  try { FBX = await import(stamped(OFFLINE ? "./dev/mock-fb.js" : "./lead-fb.js")); }
  catch (e) { return gate("Couldn't load this page", "Check your connection and try again.", retry); }
  if (!FBX.configured()) return gate("Almost ready", "The team site is still being set up. Check back soon.", toFront);
  try { await FBX.init(); } catch (e) { return gate("Couldn't reach the team database", "Check your connection and try again.", retry); }
  FBX.onUser(u => {
    const email = u ? u.email : null;
    if (email === current) return;
    if (current) { location.reload(); return; }                    // signed out or switched account in another tab
    current = email;
    if (!u) { location.replace(front("next")); return; }            // the front page signs them in, then sends them back
    enter(u).catch(e => { console.error("[gala]", e); gate("Something went wrong", (e && e.message) || "", retry + toFront); });
  });
}
main();
