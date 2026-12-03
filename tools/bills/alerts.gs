/** Bill Watch alerts (Google Apps Script).
 *  Emails people when the state sets a hearing on education bills, then reminds them before
 *  sign-up closes. It reads the same public file the Bill Watch page reads. Nothing of LEAD's
 *  is in that file, and this script never touches the team database.
 *
 *  The sequence for each hearing:
 *    1. Hearing set          the hour it shows up in the state's files
 *    2. More bills added     if the state adds education bills to it later
 *    3. In 2 days            a morning reminder
 *    4. Last call            the morning before, because sign-up to speak usually closes that day
 *    5. The day after        a nudge to log what LEAD did (only to the person who set this up)
 *  Plus one note when a charter or school choice bill moves (passes a committee, a chamber, becomes law).
 *
 *  Set-up, once (about five minutes):
 *   1. Go to script.google.com, signed in to the account the emails should come from.
 *      New project. Name it "Bill Watch alerts".
 *   2. Replace everything in the editor with this file. Save.
 *   3. In the function list at the top pick "sendTest", then Run. Allow access when asked
 *      (Advanced, then "Go to Bill Watch alerts", then Allow). You get one sample email. Only you.
 *   4. Pick "turnOn", then Run. From now on it checks every hour.
 *   5. To add people, put their emails in SEND_TO below and save. Until then it only emails you.
 *      You always get a copy.
 *  To stop it: pick "turnOff", then Run.
 *  It asks for two permissions: send email as you, and read one web address (the public file).
 */
var SEND_TO = "";        // who gets the alerts: emails with commas between them. Empty means only you.
var WHICH = "core";      // "core": Education Committee hearings, plus any hearing with a charter or school choice bill.
                         // "all": every hearing with an education bill on it.
var MORNING = 8;         // reminders go out at or after this hour, Hartford time
var ZONE = "America/New_York";
var PAGE = "https://lead.thebiggercanvas.com/";
var FEEDS = ["https://lead.thebiggercanvas.com/data/bill-feed.json",
             "https://raw.githubusercontent.com/mallythearchitect/LEAD-Software-Dev/main/data/bill-feed.json"];
var FROM_NAME = "LEAD Bill Watch";

var DOW_ = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var MON_ = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
var STAGE_ = { committee: "is in committee", hearing: "has a hearing", reported: "passed its committee",
               one: "passed one chamber", both: "passed both chambers", law: "became law", vetoed: "was vetoed" };
var STAGE_RANK_ = ["committee", "hearing", "reported", "one", "both", "law", "vetoed"];

/* ------------------------------------------------------------------ the buttons you run */
function turnOn() {
  turnOff();
  ScriptApp.newTrigger("run").timeBased().everyHours(1).create();
  run();
  console.log("Bill Watch alerts are on. Checking every hour. Sending to: " + recipients_().join(", "));
}

function turnOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "run") ScriptApp.deleteTrigger(t); });
  console.log("Bill Watch alerts are off.");
}

/** One sample email, only to you, built from the most recent real hearing in the state's files. */
function sendTest() {
  var feed = readFeed_();
  var hearings = hearings_(feed).filter(function (h) { return h.bills.length; });
  if (!hearings.length) hearings = hearings_(feed);
  if (!hearings.length) { console.log("No hearing in the state's files to show yet. Nothing sent."); return; }
  var today = now_().day, future = hearings.filter(function (h) { return h.day >= today; });
  var h = future.length ? future[0] : hearings.slice().sort(function (a, b) { return a.core.length - b.core.length || (a.day < b.day ? -1 : 1); })[hearings.length - 1];
  // With no hearing coming up, show a past one the way it would have looked five days ahead.
  var m = message_("posted", h, feed, future.length ? today : addDays_(h.day, -5));
  if (!future.length) m.lines.unshift("Sample only. This hearing already happened.");
  m.subject = "TEST · " + m.subject;
  send_(m, [me_()]);
  console.log("Sample sent to " + me_() + ". Real alerts would go to: " + recipients_().join(", "));
}

/** The hourly check. */
function run() {
  var state = loadState_(), feed;
  try { feed = readFeed_(); state.fails = 0; }
  catch (e) {
    state.fails = (state.fails || 0) + 1;
    if (state.fails === 24) send_({ subject: "Bill Watch alerts can't read the state file", lines: ["It has failed for about a day.", "Open " + PAGE + " and check Bill Watch still shows “State data checked”.", String(e)], links: [] }, [me_()]);
    saveState_(state);
    console.error("Couldn't read the feed: " + e);
    return;
  }
  var out = plan_(feed, state, now_());
  var everyone = recipients_(), mine = [me_()], sent = 0;
  out.messages.forEach(function (m) {
    var to = m.onlyMe ? mine : everyone;
    if (MailApp.getRemainingDailyQuota() < to.length) { console.error("Out of today's email allowance. Skipped: " + m.subject); return; }
    send_(m, to);
    state.sent[m.key] = 1;
    sent++;
  });
  out.remember.forEach(function (fn) { fn(state); });
  saveState_(state);
  console.log("Checked. " + sent + " email" + (sent === 1 ? "" : "s") + " sent.");
}

/* ------------------------------------------------------------------ deciding what to send (no email, no web: easy to test) */
/** feed: the Bill Watch feed. state: what was already sent. now: {day: "2027-03-06", hour: 9}.
 *  Returns {messages: [...], remember: [functions that update state once the emails are out]}. */
function plan_(feed, state, now) {
  state.sent = state.sent || {};
  state.counts = state.counts || {};
  var messages = [], remember = [];
  var year = feed.session && feed.session.year;
  if (state.year !== year) {                                    // a new session: forget last year's bills
    remember.push(function (s) { s.year = year; s.stages = null; });
    state.stages = null;
  }
  hearings_(feed).forEach(function (h) {
    var left = daysBetween_(now.day, h.day), id = String(h.id), known = state.counts[id];
    var add = function (kind, onlyMe) {
      var key = id + ":" + kind;
      if (state.sent[key]) return;
      var m = message_(kind, h, feed, now.day);
      m.key = key; m.onlyMe = !!onlyMe;
      messages.push(m);
    };
    if (left >= 0) {
      if (known === undefined) add("posted");
      else if (h.bills.length > known && !state.sent[id + ":more:" + h.bills.length]) {
        var m = message_("more", h, feed, now.day, known);
        m.key = id + ":more:" + h.bills.length;
        messages.push(m);
      }
      remember.push(function (s) { s.counts[id] = h.bills.length; });
      if (now.hour >= MORNING) {
        if (left === 2 && state.sent[id + ":posted"] !== undefined && !sentToday_(state, id, now.day)) add("soon");
        if (left === 1) add("last");
      }
    } else if (left === -1 && now.hour >= MORNING && state.counts[id] !== undefined) add("after", true);
  });
  // a charter or school choice bill moved forward
  var core = (feed.bills || []).filter(function (b) { return b.tier === 1; });
  if (!state.stages) {
    remember.push(function (s) { s.stages = {}; core.forEach(function (b) { s.stages[b.n] = b.stage; }); });   // first look: just take note
  } else {
    var moved = core.filter(function (b) { return state.stages[b.n] !== undefined && state.stages[b.n] !== b.stage && rank_(b.stage) > rank_(state.stages[b.n]) && b.stage !== "hearing"; });
    var fresh = core.filter(function (b) { return state.stages[b.n] === undefined; });
    if (moved.length || fresh.length) {
      var key = "moved:" + now.day + ":" + moved.concat(fresh).map(function (b) { return b.n + b.stage; }).join(",");
      if (!state.sent[key]) messages.push(movedMessage_(moved, fresh, feed, key));
    }
    remember.push(function (s) { core.forEach(function (b) { s.stages[b.n] = b.stage; }); });
  }
  // one email per hearing per check: the newest step wins
  var seen = {};
  messages = messages.filter(function (m) { var k = m.key.split(":")[0]; if (k !== "moved" && seen[k]) return false; seen[k] = 1; return true; });
  remember.push(function (s) { messages.forEach(function (m) { s.days = s.days || {}; s.days[m.key.split(":")[0]] = now.day; }); });
  return { messages: messages, remember: remember };
}
function sentToday_(state, id, day) { return !!(state.days && state.days[id] === day); }
function rank_(s) { var i = STAGE_RANK_.indexOf(s); return i < 0 ? 0 : i; }

/** The hearings worth an email, oldest first, each with its education bills (charter and choice first). */
function hearings_(feed) {
  var byNum = {};
  (feed.bills || []).forEach(function (b) { byNum[b.n] = b; });
  return (feed.events || []).filter(function (e) { return e.k === "hearing"; }).map(function (e) {
    var bills = (e.bills || []).map(function (n) { return byNum[n]; }).filter(Boolean)
      .sort(function (a, b) { return a.tier - b.tier || (a.n < b.n ? -1 : 1); });
    return { id: e.id, c: e.c, day: String(e.start).slice(0, 10), time: String(e.start).slice(11, 16), end: String(e.end || "").slice(11, 16),
             title: e.title, where: e.where, url: e.url, bills: bills, core: bills.filter(function (b) { return b.tier === 1; }) };
  }).filter(function (h) { return WHICH === "all" ? h.bills.length > 0 : (h.c === "ED" || h.core.length > 0); })
    .sort(function (a, b) { return a.day + a.time < b.day + b.time ? -1 : 1; });
}

/* ------------------------------------------------------------------ the words */
function message_(kind, h, feed, today, known) {
  var left = daysBetween_(today, h.day), when = niceDay_(h.day) + (h.time ? ", " + clock_(h.time) : "");
  var comm = ((feed.commNames || {})[h.c] || h.title || "Committee").replace(/ Committee$/, "");
  var cut = niceDay_(addDays_(h.day, -1));
  var testify = feed.committees && feed.committees[h.c] && feed.committees[h.c].testify;
  var m = { lines: [], bills: h.bills, coreCount: h.core.length, links: [] };
  var away = left === 0 ? "today" : left === 1 ? "tomorrow" : left > 1 ? "in " + left + " days" : Math.abs(left) + " day" + (left === -1 ? "" : "s") + " ago";
  if (kind === "posted") {
    m.subject = "Hearing set: " + comm + ", " + niceDay_(h.day);
    m.head = comm + " public hearing";
    m.lines.push(when + " (" + away + ")", h.where || "");
    m.lines.push("Sign up to speak by " + cut + ", 3 PM. That was last year's cutoff. The agenda has the real one.");
  } else if (kind === "more") {
    var n = h.bills.length - (known || 0);
    m.subject = n + " more education bill" + (n === 1 ? "" : "s") + " on the " + niceDay_(h.day) + " hearing";
    m.head = "The state added to the " + comm + " hearing";
    m.lines.push(when + " (" + away + ")", "It now has " + h.bills.length + " education bill" + (h.bills.length === 1 ? "" : "s") + ".");
  } else if (kind === "soon") {
    m.subject = "In 2 days: " + comm + " hearing, " + niceDay_(h.day);
    m.head = comm + " public hearing in 2 days";
    m.lines.push(when, h.where || "", "Sign-up to speak usually closes tomorrow at 3 PM. Check the agenda.");
  } else if (kind === "last") {
    m.subject = "Last call: sign up today for tomorrow's " + comm + " hearing (" + niceDay_(h.day) + ")";
    m.head = "Last call to sign up";
    m.lines.push("The " + comm + " hearing is tomorrow, " + when + ".", "Sign-up to speak usually closes at 3 PM today. Written testimony can still go in.");
  } else {
    m.subject = "Yesterday's " + comm + " hearing (" + niceDay_(h.day) + "): log what LEAD did";
    m.head = "Log what LEAD did";
    m.lines.push("The " + comm + " hearing was " + niceDay_(h.day) + ".", "Open each bill in Bill Watch and mark the testimony: sent in writing, or spoke at the hearing.");
    m.bills = h.bills.filter(function (b) { return b.tier === 1; });
  }
  m.lines = m.lines.filter(Boolean);
  if (kind !== "after") {
    if (h.url) m.links.push(["Agenda", h.url]);
    if (testify) m.links.push(["Send testimony", testify]);
  }
  m.links.push(["Open Bill Watch", PAGE]);
  m.foot = "State data checked " + stamp_(feed.checked) + ".";
  return m;
}

function movedMessage_(moved, fresh, feed, key) {
  var all = moved.concat(fresh), one = all[0];
  var m = { key: key, lines: [], bills: [], links: [["Open Bill Watch", PAGE]], foot: "State data checked " + stamp_(feed.checked) + "." };
  m.subject = all.length === 1 ? (moved.length ? "Bill moved: " : "New bill: ") + num_(one.n) + " " + (moved.length ? STAGE_[one.stage] : "on charter schools or school choice")
                               : all.length + " charter and choice bills moved";
  m.head = "Charter and school choice bills";
  moved.forEach(function (b) { m.lines.push(num_(b.n) + " " + (STAGE_[b.stage] || "moved") + ": " + b.t); });
  fresh.forEach(function (b) { m.lines.push("New: " + num_(b.n) + ": " + b.t); });
  return m;
}

/* ------------------------------------------------------------------ sending */
function send_(m, to) {
  var esc = function (s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var bills = m.bills || [], core = bills.filter(function (b) { return b.tier === 1; }), rest = bills.filter(function (b) { return b.tier !== 1; });
  var line = function (b) { return num_(b.n) + " · " + b.t; };
  var text = [m.head || m.subject, ""].concat(m.lines);
  if (core.length) text = text.concat(["", "Charter and school choice bills on it:"], core.map(function (b) { return "  " + line(b); }));
  if (rest.length) text = text.concat(["", (core.length ? "Other education bills" : "Education bills on it") + " (" + rest.length + "):"], rest.slice(0, 15).map(function (b) { return "  " + line(b); }), rest.length > 15 ? ["  and " + (rest.length - 15) + " more"] : []);
  text = text.concat([""], m.links.map(function (l) { return l[0] + ": " + l[1]; }), ["", m.foot || "", "Sent by Bill Watch alerts."]);
  var li = function (b) { return '<li style="margin:0 0 4px">' + esc(line(b)) + "</li>"; };
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;color:#15213a;max-width:560px">'
    + '<div style="border-left:5px solid #13827b;padding:2px 0 2px 14px;margin:0 0 14px"><div style="font-size:20px;font-weight:bold;margin:0 0 6px">' + esc(m.head || m.subject) + "</div>"
    + m.lines.map(function (l) { return '<div style="font-size:15px;line-height:1.5">' + esc(l) + "</div>"; }).join("") + "</div>"
    + (core.length ? '<div style="font-size:13px;font-weight:bold;color:#5d6b85;text-transform:uppercase;letter-spacing:.06em;margin:14px 0 6px">Charter and school choice bills on it</div><ul style="margin:0;padding-left:20px;font-size:15px">' + core.map(li).join("") + "</ul>" : "")
    + (rest.length ? '<div style="font-size:13px;font-weight:bold;color:#5d6b85;text-transform:uppercase;letter-spacing:.06em;margin:14px 0 6px">' + (core.length ? "Other education bills" : "Education bills on it") + " (" + rest.length + ')</div><ul style="margin:0;padding-left:20px;font-size:14px;color:#3a4763">' + rest.slice(0, 15).map(li).join("") + (rest.length > 15 ? "<li>and " + (rest.length - 15) + " more</li>" : "") + "</ul>" : "")
    + '<div style="margin:18px 0 10px">' + m.links.map(function (l, i) { return '<a href="' + esc(l[1]) + '" style="display:inline-block;margin:0 8px 8px 0;padding:9px 14px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:bold;' + (i === m.links.length - 1 ? "background:#13827b;color:#ffffff" : "border:1px solid #dfe4ee;color:#15213a") + '">' + esc(l[0]) + "</a>"; }).join("") + "</div>"
    + '<div style="font-size:12px;color:#5d6b85">' + esc(m.foot || "") + " Sent by Bill Watch alerts.</div></div>";
  MailApp.sendEmail({ to: to.join(","), subject: m.subject, body: text.join("\n"), htmlBody: html, name: FROM_NAME });
}

function recipients_() {
  var list = String(SEND_TO || "").split(/[,;\s]+/).filter(function (x) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); });
  var me = me_(), lower = list.map(function (x) { return x.toLowerCase(); });
  if (lower.indexOf(String(me).toLowerCase()) < 0) list.unshift(me);                    // you always get a copy
  return list;
}
function me_() { return Session.getEffectiveUser().getEmail(); }

/* ------------------------------------------------------------------ reading the state file, and remembering */
function readFeed_() {
  var best = null, err = "";
  FEEDS.forEach(function (url) {
    try {
      var r = UrlFetchApp.fetch(url + "?t=" + Date.now(), { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) { err = url + " answered " + r.getResponseCode(); return; }
      var f = JSON.parse(r.getContentText());
      if (f && Array.isArray(f.bills) && (!best || String(f.checked) > String(best.checked))) best = f;
    } catch (e) { err = String(e); }
  });
  if (!best) throw new Error(err || "no answer");
  return best;
}
function loadState_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty("state") || "{}"); } catch (e) { return {}; }
}
function saveState_(state) {
  var keys = Object.keys(state.sent || {});
  if (keys.length > 220) keys.slice(0, keys.length - 220).forEach(function (k) { delete state.sent[k]; });   // keep it small
  PropertiesService.getScriptProperties().setProperty("state", JSON.stringify(state));
}

/* ------------------------------------------------------------------ dates */
function now_() { var d = new Date(); return { day: Utilities.formatDate(d, ZONE, "yyyy-MM-dd"), hour: Number(Utilities.formatDate(d, ZONE, "H")) }; }
function utc_(iso) { var p = String(iso).slice(0, 10).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
function daysBetween_(a, b) { return Math.round((utc_(b) - utc_(a)) / 86400000); }
function addDays_(iso, n) { var d = new Date(utc_(iso) + n * 86400000); return d.toISOString().slice(0, 10); }
function niceDay_(iso) { var d = new Date(utc_(iso)); return DOW_[d.getUTCDay()] + " " + MON_[d.getUTCMonth()] + " " + d.getUTCDate(); }
function clock_(t) { var p = String(t).split(":"), h = +p[0], m = +p[1] || 0; return (h % 12 || 12) + (m ? ":" + ("0" + m).slice(-2) : "") + (h < 12 ? " AM" : " PM"); }
function stamp_(iso) { var d = new Date(iso); if (isNaN(d)) return ""; return Utilities.formatDate(d, ZONE, "MMM d, h:mm a"); }
function num_(n) { return String(n).replace(/^([HS]B)0*(\d+)$/, "$1 $2"); }
