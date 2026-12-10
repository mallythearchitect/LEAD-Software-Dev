/* LEAD — the Apps list on the pages outside the hub (the gala game, the owner page).

   One small button that opens the same list the hub shows under Apps: the LEAD hub, each of the hub's apps
   this person can open, Work the Room and the Owner page. A link such as ./#bills opens the hub straight
   into that app (tools/phone-ui.js reads it). Keep the names and notes here the same as the hub's. */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ICON = {
  hub: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><path d="M4 10h16M9 10v9"/>',
  events: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  programs: '<rect x="3.5" y="6" width="12" height="12" rx="2.5"/><path d="M15.5 10.5l5-3v9l-5-3"/>',
  meetings: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4A1.5 1.5 0 0 1 4 14.5z"/><path d="M8.5 8.5h7M8.5 11.5h4.5"/>',
  team: '<circle cx="13" cy="5" r="2"/><path d="M9.5 21l2-5.5-2.5-2.5 1.5-5 3 1.5 2 2.5 3 .5"/><path d="M10.5 8L7 9.5 6 13"/><path d="M12.5 15.5l3 2 .5 3.5"/>',
  bills: '<path d="M3.5 9.5 12 4.5l8.5 5"/><path d="M5.5 10v7M9.8 10v7M14.2 10v7M18.5 10v7"/><path d="M4 19.5h16"/>',
  gala: '<path d="M8 4.5h8v4a4 4 0 0 1-8 0z"/><path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 3M16 6h2.5a2.5 2.5 0 0 1-2.6 3"/><path d="M12 12.5v4M8.5 19.5h7M10 16.5h4"/>',
  checkin: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4h6M8.5 12.5l2.5 2.5 4.5-4.5"/>',
  owner: '<path d="M12 4l7 2.5v5c0 4.2-2.9 7.2-7 8.5-4.1-1.3-7-4.3-7-8.5v-5z"/><path d="M9.2 12.2l2 2 3.6-3.8"/>',
  apps: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
/* The hub's apps: the page each one opens on, its name, its note and its color. */
const HUB_APPS = [
  ["events", "Events", "Find events, see approved ones, and score what groups send", "#e09a06"],
  ["meetings", "Meetings & programs", "Meetings, classes and who does what", "#ea5a0b"],
  ["team", "Canvassing", "Signatures, signers, shifts and supporters", "#2f6fe0"],
  ["bills", "Bill Watch", "Bills, hearings and who speaks for LEAD", "#13827b"],
];
const CSS = `
.sw-btn{display:inline-grid;place-items:center;width:40px;height:40px;padding:0;border-radius:12px;border:1px solid rgba(127,140,170,.45);background:rgba(255,255,255,.92);color:#15213a;cursor:pointer;flex:none}
.sw-btn svg,.sw-row svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;display:block}
.sw-veil{position:fixed;inset:0;z-index:9000;background:rgba(10,16,30,.5);display:flex;align-items:flex-end;justify-content:center;font:15px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:left}
.sw-veil[hidden]{display:none}
.sw-sheet{background:#fff;color:#15213a;width:100%;max-width:440px;max-height:88vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px 12px calc(14px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(5,10,25,.35)}
.sw-sheet h2{font:800 20px/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;margin:2px 8px 8px;color:inherit}
.sw-row{display:flex;align-items:center;gap:12px;min-height:56px;padding:8px;border-radius:12px;color:inherit;text-decoration:none}
a.sw-row:hover{background:#eef1f7}
.sw-row[aria-current]{background:#eef1f7}
.sw-ic{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;color:#fff;background:#193069}
.sw-t{display:flex;flex-direction:column;flex:1;min-width:0}
.sw-t b{font-weight:650}.sw-t small{color:#5d6b85;font-size:12.5px}
.sw-here{font-size:12px;font-weight:600;color:#5d6b85;white-space:nowrap}
.sw-close{display:block;width:100%;margin-top:8px;padding:11px;border-radius:12px;border:1px solid #dfe4ee;background:#fff;color:#15213a;font:600 15px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer}
@media (min-width:700px){.sw-veil{align-items:center;padding:20px}.sw-sheet{border-radius:18px}}
@media (prefers-color-scheme:dark){.sw-sheet{background:#161f36;color:#e6ebf7}a.sw-row:hover,.sw-row[aria-current]{background:#202b4a}.sw-t small,.sw-here{color:#93a1bf}.sw-close{background:#161f36;color:#e6ebf7;border-color:#2a365a}}
`;

/* o.here     which app this page is: "gala", "checkin" or "owner"
   o.hub      the hub's address from this page (it may carry the offline test settings)
   o.game     the gala game's address, or "" when this person can't open it
   o.admin    the owner page's address, or "" when this person isn't the owner
   o.staff    true for the owner, executives, coordinators and assistant coordinators: every hub app
   o.canvass  true for a canvasser: the Canvassing app
   o.checkin  gala check-in's address, or "" when this person can't open it
   Returns the button, ready to be placed on the page. */
export function switchButton(o) {
  if (!document.getElementById("sw-css")) { const st = document.createElement("style"); st.id = "sw-css"; st.textContent = CSS; document.head.appendChild(st); }
  const list = [{ k: "hub", n: "Central hub", d: "Today, the calendar, and quick links to everything", href: o.hub, c: "#193069" }];
  HUB_APPS.filter(a => o.staff || (o.canvass && a[0] === "team")).forEach(a => list.push({ k: a[0], n: a[1], d: a[2], href: o.hub + "#" + a[0], c: a[3] }));
  if (o.game || o.here === "gala") list.push({ k: "gala", n: "Work the Room", d: "The gala game", href: o.game, c: "#e09a06" });
  if (o.checkin || o.here === "checkin") list.push({ k: "checkin", n: "Gala check-in", d: "Find a guest, see their table, check them in", href: o.checkin, c: "#2f9e44" });
  if (o.admin || o.here === "owner") list.push({ k: "owner", n: "Owner page", d: "Let people in", href: o.admin, c: "#4b5a7a" });
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "sw-btn"; btn.title = "Apps"; btn.setAttribute("aria-label", "Apps"); btn.setAttribute("aria-haspopup", "dialog");
  btn.innerHTML = svg("apps");
  const veil = document.createElement("div");
  veil.className = "sw-veil"; veil.hidden = true;
  veil.innerHTML = `<div class="sw-sheet" role="dialog" aria-modal="true" aria-label="Apps"><h2>Apps</h2>${list.map(x => {
    const here = x.k === o.here;
    const inner = `<span class="sw-ic" style="background:${x.c}">${svg(x.k)}</span><span class="sw-t"><b>${esc(x.n)}</b><small>${esc(x.d)}</small></span>${here ? '<span class="sw-here">You are here</span>' : ""}`;
    return here ? `<div class="sw-row" aria-current="page">${inner}</div>` : `<a class="sw-row" href="${esc(x.href)}">${inner}</a>`;
  }).join("")}<button type="button" class="sw-close">Close</button></div>`;
  document.body.appendChild(veil);
  const open = on => { veil.hidden = !on; if (on) veil.querySelector(".sw-close").focus(); else btn.focus(); };
  btn.addEventListener("click", () => open(veil.hidden));
  veil.addEventListener("click", e => { if (e.target === veil || e.target.closest(".sw-close")) open(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !veil.hidden) { e.stopPropagation(); open(false); } }, true);
  return btn;
}
