/* Tests for js/seating.js with made-up guests only (no real names: this repo is public).
   Run: node tools/gala/seating-test.mjs   (prints each check; exits 1 if any fails)
   Covers the parts of the 12 gala scenarios that live in the seating engine: reading the floor plan,
   merging a new copy safely, the last-seat lock, a failed import, and the export totals. */
import * as S from "../../js/seating.js";
import { writeFileSync } from "node:fs";

let fails = 0;
const ok = (cond, what) => { console.log((cond ? "  ok   " : "  FAIL ") + what); if (!cond) fails++; };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}${JSON.stringify(a) === JSON.stringify(b) ? "" : `  (got ${JSON.stringify(a)}, want ${JSON.stringify(b)})`}`);
let n = 0; const mkId = () => "id" + (++n);

// A made-up floor plan laid out like the real tab: a number cell above a guest cell, a carpet column, landmarks.
const grid = [
  ["TEST GALA · EDITABLE FLOOR PLAN"],
  ["", "STAGE"],
  ["1\nSpeakers\n8 confirmed · 2 open", "2\nPartners /\n10 confirmed · 0 open", "BLUE CARPET", "3\nSchool A\n10 confirmed", "56"],
  ["1-Ava Stone AF\n2-Ben Ortiz\n3-Companion of Ben Ortiz — Cara Ortiz\n4-Dev Patel [Nominee]\n5-Eli Moss changed 12 to 10\n6-Companion of Eli Moss\n7Fay Lin (Accelerate)\n8- OPEN SEAT\n9-Gus Hale [hold]\n10-",
   "1-Hana Park\n2-Companion of Hana Park (Ian Park)\n3-Jo Kim declined paperless\n4-Kai Diaz CANCELED OPEN SEAT\n5-Companion of Lee Ray\n6-Lee Ray\n7-Companion of Mo Ali\n8-Companion of Mo Ali\n9-Mo Ali\n10-Hana’s plus one, Oli Cole",
   "",
   "1-Pat Wu\n2-Pat Wu\n3-Companion of Pat Wu — Quinn Wu\n4-Rae Fox\n5-Rae Fox ( Hartford)\n6-Sam Yu\n7-Tess Bay — Companion of Sam Yu\n8-Uma Roe companion\n9-Uma Roe\n10-Vic Hill",
   "1-Wes Long - Companion Pastor Zed\n2 Xia Moon moved from table 2\n3-Yara Leigh\n4-Companion of Yara Zack Leigh\n5--Zed Moon Means— Companion of Zed Moon"],
  ["", "", "", "", "", "", "", "", "9-Stray Person"],
  ["BALLROOM ENTRY"],
];

console.log("Reading the floor plan");
const plan = S.readFloorPlan(grid);
ok(plan && plan.tables.length === 4, "finds 4 tables (1, 2, 3 and 56)");
eq(plan.tables.map(t => t.label), ["Speakers", "Partners", "School A", ""], "table labels without the counts");
eq(plan.marks.map(m => m.text), ["STAGE", "BLUE CARPET", "BALLROOM ENTRY"], "landmarks kept for the picture (not the title)");
eq(plan.outside.map(o => o.at), ["I5"], "a guest line outside every table is reported, not loaded");
eq(S.planOpenSeats(plan), 3, "open seats marked in the sheet: OPEN SEAT, a blank 10-, a canceled seat");
const inc = S.planEntries(plan);
const nm = t => inc.filter(g => g.t === t).map(g => g.name);
eq(nm("1"), ["Ava Stone AF", "Ben Ortiz", "Cara Ortiz", "Dev Patel", "Eli Moss", "Companion of Eli Moss", "Fay Lin", "Gus Hale"], "table 1 names cleaned");
eq(nm("2"), ["Hana Park", "Ian Park", "Jo Kim", "Companion of Lee Ray", "Lee Ray", "Companion of Mo Ali", "Companion of Mo Ali", "Mo Ali", "Oli Cole"], "table 2 names cleaned");
eq(nm("56"), ["Wes Long", "Xia Moon", "Yara Leigh", "Zack Leigh", "Zed Moon Means"], "table 56 names cleaned");
const g = name => inc.find(x => x.name === name);
const hostName = x => x.host >= 0 ? inc[x.host].name : "";
eq([hostName(g("Cara Ortiz")), hostName(g("Ian Park")), hostName(g("Oli Cole")), hostName(g("Tess Bay")), hostName(g("Companion of Uma Roe")), hostName(g("Zack Leigh")), hostName(g("Companion of Lee Ray"))],
  ["Ben Ortiz", "Hana Park", "Hana Park", "Sam Yu", "Uma Roe", "Yara Leigh", "Lee Ray"], "+1s linked to the guest they came with (even listed before them)");
eq([g("Dev Patel").m.nom, g("Gus Hale").m.hold, g("Companion of Eli Moss").m.ph], [1, 1, 1], "nominee, hold and unnamed +1 flags");
eq([g("Eli Moss").x.Note, g("Fay Lin").x.Note, g("Jo Kim").x.Note, g("Xia Moon").x.Note, g("Wes Long").x.Note], ["changed 12 to 10", "Accelerate", "declined paperless", "moved from table 2", "+1 of Pastor Zed"], "notes moved off the name");
eq(inc.filter(x => x.name === "Companion of Mo Ali").map(x => x.key), ["companion of mo ali #1", "companion of mo ali #2"], "two unnamed +1s of one guest stay two guests");

console.log("First import into an empty list");
const p1 = S.merge([], inc);
const c1 = S.mergeCounts(p1);
eq([c1.new, c1.review, c1.dupe], [inc.length - 2, 2, 2], "everyone new except the second Pat Wu and second Rae Fox (flagged as listed twice)");
let list = S.applyMerge([], inc, p1, () => "skip", false, mkId);
eq(list.length, inc.length - 2, "skipped duplicates are not added");
ok(list.every(x => x.id.startsWith("id")), "every guest gets a fixed id that isn't made from their name");

// Check-ins happen at the door: a separate record per guest id, never touched by an import.
const arrivals = new Map();
const idOf = name => list.find(x => x.n === name).id;
["Ben Ortiz", "Cara Ortiz", "Jo Kim", "Mo Ali"].forEach(nm => arrivals.set(idOf(nm), { in: true, at: Date.UTC(2026, 11, 12, 23, 5), byName: "Test Staff" }));
const walkin = { id: "walkin-1", n: "Zoe Park", t: "2", walkin: true, h: "", x: {}, m: {} };
const before = JSON.stringify([...arrivals]);

console.log("Scenario 2: the same file twice");
const p2 = S.merge(list, inc);
const c2 = S.mergeCounts(p2);
eq([c2.new, c2.update], [0, 0], "no new guests, nothing changed");
const list2 = S.applyMerge(list, inc, p2, () => "skip", false, mkId);
eq(list2.length, list.length, "no duplicates created");
eq(list2.map(x => x.id), list.map(x => x.id), "every id unchanged");

console.log("Scenario 1 + 8: an updated list after people checked in (and while check-ins go on)");
const inc3 = S.planEntries(S.readFloorPlan(grid.map(r => r.map(c => c
  .replace("10-Vic Hill", "10-Vic Hill\n11-Nell Ash")           // a new guest
  .replace("9-Uma Roe", "9-Uma Roe [hold]")                     // a hold added
  .replace("5-Companion of Lee Ray", "5-Companion of Lee Ray — Lu Ray")  // the unnamed +1 gets a name
))));
const ctx = { isIn: id => !!(arrivals.get(id) || {}).in, moves: {} };
const p3 = S.merge([...list, walkin], inc3, ctx);
const c3 = S.mergeCounts(p3);
eq([c3.new, c3.update], [1, 2], "1 new (Nell Ash), 2 updated (Uma's hold, Lu Ray named)");
const luRow = p3.rows.find(r => r.entry.name === "Lu Ray");
ok(luRow.kind === "update" && luRow.id === idOf("Companion of Lee Ray"), "the named +1 keeps the placeholder's id");
const list3 = S.applyMerge([...list, walkin], inc3, p3, () => "skip", false, mkId);
eq(JSON.stringify([...arrivals]), before, "check-in records untouched by the import");
ok(["Ben Ortiz", "Cara Ortiz", "Jo Kim", "Mo Ali"].every(nm => list3.some(x => x.n === nm && x.id === idOf(nm))), "checked-in guests keep their ids, so they stay checked in");
ok(!list3.some(x => x.id === "walkin-1"), "walk-in stays a walk-in (not copied onto the list)");

console.log("Scenario 3: a checked-in guest's name corrected in the sheet");
const inc4 = S.planEntries(S.readFloorPlan(grid.map(r => r.map(c => c.replace("3-Jo Kim declined", "3-Joanne Kim declined")))));
const p4 = S.merge(list, inc4, ctx);
const r4 = p4.rows.find(r => r.entry.name === "Joanne Kim");
ok(r4.kind === "review" && r4.cands.includes(idOf("Jo Kim")), "flagged for review, not merged on its own");
ok(p4.missing.includes(idOf("Jo Kim")), "until someone decides, Jo Kim is kept (not deleted)");
const skip4 = S.applyMerge(list, inc4, p4, () => "skip", false, mkId);
ok(skip4.some(x => x.id === idOf("Jo Kim") && x.n === "Jo Kim") && !skip4.some(x => x.n === "Joanne Kim"), "skip: nothing changes");
const same4 = S.applyMerge(list, inc4, p4, i => (p4.rows[i] === r4 ? idOf("Jo Kim") : "skip"), false, mkId);
ok(same4.some(x => x.id === idOf("Jo Kim") && x.n === "Joanne Kim"), "'same person': the name changes, the id (and the check-in) stays");

console.log("Scenario 4: two guests with the same name, rows reordered");
const twin = [["1\nA", "2\nB", "3\nC"], ["1-Maria Lopez\n2-Al Bo", "1-Maria Lopez\n2-Cy Do", "1-Ed Fu"]];
const t1 = S.planEntries(S.readFloorPlan(twin));
const pt = S.merge([], t1);
const tl = S.applyMerge([], t1, pt, i => (pt.rows[i].dupe ? "new" : "skip"), false, mkId);
const atT = t => tl.find(x => x.n === "Maria Lopez" && x.t === t).id;
const [m1, m2] = [atT("1"), atT("2")];
const swapped = [["1\nA", "2\nB", "3\nC"], ["1-Al Bo\n2-Maria Lopez", "1-Cy Do\n2-Maria Lopez", "1-Ed Fu"]];
const t2 = S.planEntries(S.readFloorPlan([swapped[0], [swapped[1][1], swapped[1][0], swapped[1][2]]]));
const pt2 = S.merge(tl, t2);
const tl2 = S.applyMerge(tl, t2, pt2, () => "skip", false, mkId);
ok(tl2.find(x => x.id === m1).t === "1" && tl2.find(x => x.id === m2).t === "2", "each Maria Lopez keeps her own id and table (no silent swap)");
const moved = [["1\nA", "2\nB", "8\nY", "9\nZ"], ["1-Al Bo", "1-Cy Do", "1-Maria Lopez", "1-Maria Lopez"]];
const pt3 = S.merge(tl, S.planEntries(S.readFloorPlan(moved)));
ok(pt3.rows.filter(r => r.kind === "review").length === 2, "both Marias moved to new tables: flagged, not guessed (which one went where is unknown)");
const one = [["1\nA", "2\nB", "9\nZ"], ["1-Maria Lopez", "1-Cy Do", "1-Maria Lopez"]];
const pt4 = S.merge(tl, S.planEntries(S.readFloorPlan(one)));
ok(pt4.rows.find(r => r.entry.t === "9").id === m2, "only one Maria moved: the one left over is matched (table 2 → 9)");

console.log("Titles, Jr. and middle initials");
const ex = [{ id: "e1", n: "Joseph P. Ganim", t: "13", x: {}, h: "", m: {} }, { id: "e2", n: "Geraldo Reyes Jr.", t: "3", x: {}, h: "", m: {} }];
const tt = S.keyEntries([{ name: "Mayor Bridgeport Joseph Ganim", t: "6", x: {}, m: {}, host: -1 }, { name: "State Rep. Geraldo Reyes", t: "3", x: {}, m: {}, host: -1 }]);
const pt9 = S.merge(ex, tt);
ok(pt9.rows.every(r => r.kind === "review") && pt9.rows[0].cands[0] === "e1" && pt9.rows[1].cands[0] === "e2", "a title, a Jr. or a middle initial still flags the match for review (no second copy)");

console.log("Scenario 5: walk-ins not in the new sheet");
const p5 = S.merge([...list, walkin], inc, ctx);
ok(!p5.missing.includes("walkin-1"), "a walk-in is never counted as missing from the sheet");
const p5b = S.merge([...list, walkin], S.planEntries(S.readFloorPlan(grid.map(r => r.map(c => c.replace("10-Hana’s plus one, Oli Cole", "10-Zoe Park"))))), ctx);
ok(p5b.rows.find(r => r.entry.name === "Zoe Park").id === "walkin-1", "if the planner adds the walk-in to the sheet, the row is matched to the walk-in (no second person)");

console.log("Scenario 6 + 7: seats, moves and the last open seat");
const cur = () => ({ guests: list3.map(x => ({ id: x.id, t: x.t })), moves: db.moves, tables: db.tables });
const db = { moves: {}, tables: { "3": { cap: 10 } }, rev: 0 };
const s0 = S.tableStats(list3.map(x => ({ ...x, t: db.moves[x.id] ? db.moves[x.id].t : x.t })), db.tables, ctx.isIn);
const t3 = s0.tables.find(t => t.t === "3");
eq([t3.cap, t3.assigned, t3.open, t3.status], [10, 9, 1, "open"], "table 3: 10 seats, 9 assigned (a listed-twice name was skipped, Nell Ash added), 1 open");
const t2s = s0.tables.find(t => t.t === "2");
eq([t2s.assigned, t2s.here, t2s.expected, t2s.open], [9, 2, 7, 1], "a guest who hasn't arrived still holds a seat (2 here, 7 expected, 1 open)");
// Two laptops read the same state, both try to seat someone in table 3's last seat. Like Firestore, a
// commit fails if what it read changed, and the loser runs again against the new state.
function txn(fn) {
  for (let tries = 0; tries < 5; tries++) {
    const rev = db.rev, res = fn(cur());
    if (laptopB) { const b = laptopB; laptopB = null; b(); }       // the other laptop commits in between
    if (db.rev !== rev) continue;                                  // what we read changed: run again
    if (res.moves) { db.moves = res.moves; db.rev++; }
    return res;
  }
  throw new Error("too many retries");
}
let laptopB = () => { const r = S.planSeat(cur(), [idOf("Ava Stone AF")], "3", false); if (r.moves) { db.moves = r.moves; db.rev++; } };
const a = txn(c => S.planSeat(c, [idOf("Dev Patel")], "3", false));
ok(!!a.full && !db.moves[idOf("Dev Patel")] && db.moves[idOf("Ava Stone AF")].t === "3", "laptop B took the last seat; laptop A is told the table just filled up");
const forced = txn(c => S.planSeat(c, [idOf("Dev Patel")], "3", true));
ok(!!forced.moves && db.moves[idOf("Dev Patel")].t === "3", "staff can still seat them after the warning (on purpose: over capacity)");
const moveIn = idOf("Ben Ortiz");
txn(c => S.planSeat(c, [moveIn], "56", false));
ok(db.moves[moveIn].t === "56" && ctx.isIn(moveIn), "scenario 6: a checked-in guest moved to table 56 is still checked in");
txn(c => S.planSeat(c, [idOf("Gus Hale")], "", false));
const after = S.tableStats(list3.map(x => ({ ...x, t: db.moves[x.id] ? db.moves[x.id].t : x.t })), db.tables, ctx.isIn);
ok(after.unseated.some(x => x.n === "Gus Hale") && after.tables.find(t => t.t === "1").assigned === 4 && after.tables.find(t => t.t === "1").open === 6, "releasing a seat frees it and lists the guest under 'no table' (table 1: 4 left after 3 moves and 1 release)");
const merged = S.merge(list3, S.planEntries(S.readFloorPlan(grid)), { ...ctx, moves: db.moves });
ok(merged.rows.find(r => r.id === moveIn) && S.applyMerge(list3, inc, merged, () => "skip", false, mkId).find(x => x.id === moveIn).t === "1" && db.moves[moveIn].t === "56", "an import never undoes a staff move (it's kept apart from the sheet)");

console.log("Scenario 12: a failed import leaves everything as it was");
const store = { list: JSON.stringify(list3), rev: "r1" };
function commitImport(baseRev, newList, failWrite) {
  if (store.rev !== baseRev) return { changed: true };            // someone changed the list since the preview
  if (failWrite) throw Object.assign(new Error("denied"), { code: "permission-denied" });
  store.list = JSON.stringify(newList); store.rev = "r" + (+store.rev.slice(1) + 1); return { ok: true };
}
const snap = store.list;
try { commitImport("r1", [], true); } catch (e) { /* the write failed */ }
ok(store.list === snap && store.rev === "r1", "write refused: the list and its version are unchanged");
store.rev = "r2";
eq(commitImport("r1", []), { changed: true }, "the list changed during the preview: nothing written, preview rebuilt");
ok(store.list === snap, "still unchanged");

console.log("Scenario 10: export totals match the counts");
const G = [...list3.map(x => ({ ...x, t: db.moves[x.id] ? db.moves[x.id].t : x.t })), walkin, { id: "walkin-2", n: "Guest (+1 with Zoe Park)", t: "2", walkin: true, h: "walkin-1", x: {}, m: {} }];
arrivals.set("walkin-1", { in: true, at: Date.now(), byName: "Test Staff" });
const book = S.exportBook({ G, arr: id => arrivals.get(id) || null, tables: db.tables, title: "Test Gala" });
const val = k => book.summary.find(r => r[0] === k)[1];
const here = G.filter(x => (arrivals.get(x.id) || {}).in).length;
eq([val("Total guests"), val("Checked in"), val("Not checked in"), val("Walk-ins (added at the door)"), val("Additional +1s (added at the door)")], [G.length, here, G.length - here, 1, 1], "summary totals");
eq(book.guests.length - 1, G.length, "one row per guest");
eq(book.guests.filter(r => r[2] === "Checked in").length, here, "checked-in rows = checked-in count");
const sumT = (i) => book.tables.slice(1).reduce((n, r) => n + (+r[i] || 0), 0);
eq([sumT(3), sumT(4)], [G.length, here], "table summary adds up to the same totals (no table row included)");
const onlyIn = S.exportBook({ G, arr: id => arrivals.get(id) || null, tables: db.tables, scope: { kind: "in" } });
eq(onlyIn.guests.length - 1, here, "'Guests who came' export has only them");
const t2only = S.exportBook({ G, arr: id => arrivals.get(id) || null, tables: db.tables, scope: { kind: "table", t: "2" } });
ok(t2only.guests.slice(1).every(r => r[1] === "2") && t2only.tables.length === 2, "one-table export");

console.log("Excel files");
const bytes = S.writeXlsx([{ name: "Guests", rows: book.guests, widths: [28, 8] }, { name: "Event summary", rows: book.summary }, { name: "Tables", rows: book.tables }]);
writeFileSync("/tmp/seating-test.xlsx", bytes);
const back = await S.readXlsx(bytes.buffer);
eq(back.map(s => s.name), ["Guests", "Event summary", "Tables"], "the .xlsx we write reads back: three tabs");
eq(back[0].grid[1][0], book.guests[1][0], "first guest's name round-trips");
const fp = await S.readXlsx(S.writeXlsx([{ name: "Editable Floor Plan", rows: grid }]).buffer);
eq(S.planEntries(S.readFloorPlan(fp[0].grid)).map(x => x.name), inc.map(x => x.name), "a floor plan saved as .xlsx reads the same as the grid (line breaks kept)");
const csvGrid = S.readCells(S.toCsv(grid));
eq(S.planEntries(S.readFloorPlan(csvGrid)).length, inc.length, "the same floor plan as .csv reads the same");

console.log(fails ? `\n${fails} check(s) FAILED` : "\nAll checks passed");
process.exit(fails ? 1 : 0);
