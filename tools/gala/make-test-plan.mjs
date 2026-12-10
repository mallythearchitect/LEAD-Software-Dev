/* Makes a made-up "Editable Floor Plan" workbook for trying the check-in page offline (no real guests).
   Run: node tools/gala/make-test-plan.mjs /tmp/test-floor-plan.xlsx   [tables, default 21]
   Then on http://localhost:8766/checkin.html?offline&as=owner → Guest list → pick that file. */
import { writeXlsx } from "../../js/seating.js";
import { writeFileSync } from "node:fs";
const out = process.argv[2] || "/tmp/test-floor-plan.xlsx", N = Number(process.argv[3]) || 21;
const first = ["Ava", "Ben", "Cara", "Dev", "Eli", "Fay", "Gus", "Hana", "Ian", "Jo", "Kai", "Lee", "Mo", "Nia", "Oli", "Pat", "Quinn", "Rae", "Sam", "Tess", "Uma", "Vic", "Wes", "Xia", "Yara", "Zed"];
const last = ["Stone", "Ortiz", "Patel", "Moss", "Lin", "Hale", "Park", "Kim", "Diaz", "Ray", "Ali", "Cole", "Wu", "Fox", "Yu", "Bay", "Roe", "Hill", "Long", "Moon", "Leigh", "Ash", "Vale", "North", "Reed"];
const labels = ["Speakers", "Partners", "Elected officials", "Sponsors", "Staff", "Community leaders", "Higher ed", "School A", "School B", "School C", "School D"];
let k = 0; const name = () => { k++; return `${first[k % first.length]} ${last[(k * 7) % last.length]}`; };
const grid = [["TEST GALA · EDITABLE FLOOR PLAN"], [], ["", "", "", "STAGE"], []];
const cols = [0, 1, 3, 4, 5, 6, 7];             // column C is the carpet, as on the real tab
for (let t = 1; t <= N; t++) {
  const row = 4 + Math.floor((t - 1) / 7) * 2, col = cols[(t - 1) % 7];
  while (grid.length <= row + 1) grid.push([]);
  const size = t % 5 === 0 ? 8 : 10, lines = [];
  for (let s = 1; s <= size; s++) {
    if (s % 4 === 2 && lines.length) lines.push(`${s}-Companion of ${lines[lines.length - 1].replace(/^\d+-/, "").replace(/ \[.*\]$/, "")}`);
    else lines.push(`${s}-${name()}${s === 1 && t % 3 === 0 ? " [Nominee]" : ""}${t === 9 && s === 10 ? " [hold]" : ""}`);
  }
  if (size < 10) lines.push(`${size + 1}- OPEN SEAT`);
  grid[row][col] = `${t}\n${labels[(t - 1) % labels.length]}\n${size} confirmed · ${10 - size} open`;
  grid[row + 1][col] = lines.join("\n");
}
grid[4][2] = "BLUE CARPET";
grid.push([], ["BALLROOM ENTRY"]);
writeFileSync(out, writeXlsx([{ name: "Notes", rows: [["Made-up guests for testing"]] }, { name: "Editable Floor Plan", rows: grid }]));
console.log("wrote", out, N, "tables,", k, "named guests");
