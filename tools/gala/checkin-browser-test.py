"""Clicks through checkin.html offline (the test database in js/dev/mock-fb.js, made-up guests only).
Run from the repo:  node tools/gala/make-test-plan.mjs /tmp/test-floor-plan.xlsx 21
                    node tools/gala/make-test-plan.mjs /tmp/test-floor-plan-v2.xlsx 22
                    python3 tools/gala/checkin-browser-test.py [screenshot folder]
Needs Python Playwright and Chrome. Prints each check and exits 1 if one fails."""
import os, subprocess, sys, time
from playwright.sync_api import sync_playwright
import openpyxl

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else "/tmp/checkin-shots"
BASE = "http://localhost:8766/checkin.html"
os.makedirs(SHOTS, exist_ok=True)
fails = 0
def ok(cond, what):
    global fails
    print(("  ok   " if cond else "  FAIL ") + what)
    if not cond: fails += 1

srv = subprocess.Popen([sys.executable, "-m", "http.server", "8766", "--bind", "127.0.0.1"], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = b.new_context(viewport={"width": 1280, "height": 900}, accept_downloads=True)
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        shot = lambda name, full=False: page.screenshot(path=f"{SHOTS}/{name}.png", full_page=full)
        def toast_text():
            page.wait_for_selector("#toast:not([hidden])", timeout=4000)
            return page.inner_text("#toast")
        def check_in(name):
            page.fill("#q", name); page.keyboard.press("Enter")
            page.wait_for_selector("#sheet .btn.go"); page.keyboard.press("Enter")
            page.wait_for_selector("#yay:not([hidden])"); page.keyboard.press("Escape")
            page.wait_for_selector("#yay", state="hidden")

        print("Owner loads the floor plan (.xlsx)")
        page.goto(BASE + "?offline&as=owner&reset")
        page.wait_for_selector("#app:not([hidden])")
        page.click("#btnList")
        page.set_input_files("#lFile", "/tmp/test-floor-plan.xlsx")
        page.wait_for_selector("#impGo")
        ok("21 tables" in page.inner_text("#lMap"), "the Editable Floor Plan tab is picked and read: 21 tables")
        shot("01-import-preview")
        page.click("#impGo")
        ok("Saved" in toast_text(), "list saved")
        n_total = page.inner_text("#nOf")
        ok("guests" in n_total, f"count shown: {n_total}")
        names = page.evaluate("[...document.querySelectorAll('#list .row:not(.sub) .who b')].map(b => b.firstChild.textContent).slice(0, 3)")
        for nm in names:
            try: check_in(nm)
            except Exception as e: ok(False, f"check in {nm}: {e}")
        here0 = page.inner_text("#nHere").strip()
        ok(int(here0) >= 3, f"{here0} checked in (3 guests and their +1s)")
        shot("02-names")

        print("Tables tab")
        page.click('[data-v="tables"]')
        page.wait_for_selector(".fmap .tbn")
        ok(page.locator(".fmap .tbn").count() == 21, "21 tables on the floor map")
        ok(page.locator(".fmap .mk", has_text="STAGE").count() == 1 and page.locator(".fmap .mk.strip", has_text="BLUE CARPET").count() == 1, "stage and blue carpet drawn")
        shot("03-tables-map")
        page.click('[data-tf="open"]'); ok(page.locator(".fmap .tbn:not(.dim)").count() >= 1, "Open seats filter highlights tables with room")
        page.click('[data-tf="all"]')
        page.click('[data-tv="list"]'); shot("04-tables-list"); page.click('[data-tv="map"]')
        page.click('[data-tsheet="5"]'); page.wait_for_selector("#tTitle")
        txt = page.inner_text("#sheet")
        ok("Seats" in txt and "Expected" in txt, "table card shows seats, seated, here, expected, open")
        shot("05-table-card")

        print("Seating: an open seat, then the full-table warning")
        # Table 5 has 8 seated of 10. Seat two people with no table: release two from table 1 first.
        page.click('[data-close]')
        for _ in range(2):
            page.click('[data-tsheet="1"]')
            page.locator("#sheet .pm", has=page.locator(".st", has_text="Expected")).last.click()
            page.click("#sheet [data-release]"); page.click("#rGo"); page.wait_for_selector("#sheet", state="hidden")
        ok(page.inner_text('[data-unseated] b').strip() == "2", "Release seat twice: 2 guests with no table, table 1 has 2 open")
        page.click("[data-unseated]"); shot("06-no-table")
        page.locator("#sheet [data-seat]").first.click()
        if page.locator("#spParty").count(): page.uncheck("#spParty")
        page.fill("#spQ", "5"); page.locator('[data-pick="5"]').click()
        ok("Seated at table 5" in toast_text(), "seated into an open seat at table 5")
        page.click("[data-unseated]"); page.locator("#sheet [data-seat]").first.click()
        page.fill("#spQ", "2"); page.locator('[data-pick="2"]').click()
        page.wait_for_selector("#spForce")
        ok("full" in page.inner_text("#spMsg"), "table 2 is full: warned before seating")
        shot("07-full-warning")
        page.click("#spOther"); page.fill("#spQ", "1"); page.locator('[data-pick="1"]').click()
        ok("Seated at table 1" in toast_text(), "picked another table instead")

        print("Moving a checked-in guest keeps their check-in")
        mover = names[0]
        page.click('[data-v="names"]'); page.fill("#q", mover); page.keyboard.press("Enter")
        page.wait_for_selector("#sheet [data-seat]"); page.click("#sheet [data-seat]")
        if page.locator("#spParty").count(): page.uncheck("#spParty")
        page.fill("#spQ", "12"); page.locator('[data-pick="12"]').click()
        if page.locator("#spForce").count(): page.click("#spForce")
        toast_text(); page.wait_for_selector("#sheet", state="hidden")
        page.fill("#q", mover)
        row = page.locator("#list .row").first.inner_text()
        ok("12" in row and "Here" in row, f"{mover} now at table 12 and still checked in")
        ok(page.inner_text("#nHere").strip() == here0, "check-in count unchanged by the move")

        print("Import a newer copy while people are checked in")
        page.fill("#q", ""); page.click("#btnList")
        page.set_input_files("#lFile", "/tmp/test-floor-plan-v2.xlsx")
        page.wait_for_selector("#impGo")
        prev = page.inner_text("#lMap")
        shot("08-reimport-preview")
        ok("Need a look" in prev, "preview shows the counts before anything is saved")
        page.click("#impGo"); toast_text()
        ok(page.inner_text("#nHere").strip() == here0, "check-ins unchanged after the import")
        page.fill("#q", mover); ok("12" in page.locator("#list .row").first.inner_text(), f"staff move kept ({mover} still at 12)")
        page.fill("#q", "")
        page.click("#btnList"); page.set_input_files("#lFile", "/tmp/test-floor-plan-v2.xlsx"); page.wait_for_selector("#impGo")
        ok(page.locator("#impGo").is_disabled(), "same file again: nothing to change (no duplicates)")
        page.click("#sheet [data-close]")

        print("Export and check the totals")
        page.click("#btnList")
        with page.expect_download() as dl: page.click('[data-xport="xlsx"]')
        path = f"{SHOTS}/export.xlsx"; dl.value.save_as(path)
        wb = openpyxl.load_workbook(path)
        summ = {r[0].value: r[1].value for r in wb["Event summary"].iter_rows(min_row=2)}
        ok(wb.sheetnames == ["Guests", "Event summary", "Tables"], "Excel has Guests, Event summary, Tables")
        ok(str(summ["Checked in"]) == page.inner_text("#nHere").strip(), f"export 'Checked in' {summ['Checked in']} = page count")
        ok(wb["Guests"].max_row - 1 == summ["Total guests"], "one guest row per guest")
        ok(sum(r[3].value or 0 for r in wb["Tables"].iter_rows(min_row=2)) == summ["Total guests"], "table summary adds up")
        page.select_option("#xScope", "in")
        with page.expect_download() as dl: page.click('[data-xport="guests"]')
        rows = open(dl.value.path(), encoding="utf-8-sig").read().strip().splitlines()
        ok(len(rows) - 1 == int(here0), "'Guests who came' CSV has only the guests who came")
        page.click("#sheet [data-close]")

        print("Offline")
        page.click('[data-v="tables"]')
        ctx.set_offline(True); page.evaluate("dispatchEvent(new Event('offline'))"); page.click('[data-tf="all"]')
        ok("Offline" in page.inner_text("#list"), "tracker warns that counts may be out of date")
        shot("09-offline")
        page.click('[data-tsheet="3"]'); page.click("[data-seathere]")
        ok("offline" in page.inner_text("#sheet").lower(), "seating is blocked with a clear message")
        page.click("#sheet [data-close]")
        page.click('[data-v="names"]'); page.fill("#q", ""); other = page.evaluate("[...document.querySelectorAll('#list .row:not(.sub):not(.in) .who b')].map(b => b.firstChild.textContent)[0]")
        check_in(other)
        ok(int(page.inner_text("#nHere").strip()) > int(here0), "check-in still works offline")
        ctx.set_offline(False); page.evaluate("dispatchEvent(new Event('online'))")

        print("Phone size")
        page.set_viewport_size({"width": 390, "height": 844}); page.click('[data-v="tables"]'); shot("10-phone-tables")
        page.set_viewport_size({"width": 1280, "height": 900})

        print("Check-in staff (not a coordinator)")
        page.goto(BASE + "?offline&as=canv"); page.wait_for_selector("#app:not([hidden])")
        ok(page.locator("#btnList").is_hidden(), "no Guest list button: can't import or export")
        page.click('[data-v="tables"]'); ok(page.locator("[data-addtable]").count() == 0, "can't add tables")
        page.click('[data-tsheet="2"]'); ok(page.locator("[data-capstep]").count() == 0, "can't change a table's seats")
        page.locator("#sheet .pm").first.click(); ok(page.locator("#sheet [data-seat]").count() == 0 and page.locator("#sheet [data-release]").count() == 0, "can't move or release a seated guest")
        page.click("#sheet [data-close]")
        page.click('[data-v="names"]')
        ok(page.locator("[data-walkin]:visible").count() == 0, "can't add a guest (no + Add a guest)")
        page.fill("#q", "Zzqx Nobody"); page.wait_for_timeout(300)
        ok(page.locator("#empty [data-walkin]").count() == 0 and "Ask a coordinator" in page.inner_text("#empty"), "no match: told to ask a coordinator, no add button")
        page.press("#q", "Enter"); page.wait_for_timeout(300); ok(page.locator("#wForm").count() == 0, "Enter on no match doesn't open the add form")
        page.fill("#q", ""); page.wait_for_timeout(200)
        page.locator("#list .row:not(.in)").first.click(); page.wait_for_selector("#sheet .card")
        ok(page.locator("#sheet [data-addplus]").count() == 0, "can't add a +1 at the door")
        ok(page.locator("#sheet [data-seat]").count() == 0, "can't change a table")
        ok(page.locator("#sheet .btn.go").count() == 1, "can still check a guest in")
        page.click("#sheet [data-close]")
        page.click('[data-v="tables"]'); page.click('[data-tsheet="4"]')
        ok(page.locator("#sheet [data-seathere]").count() == 0, "can't seat someone at a table")
        shot("11-staff-table")
        page.goto(BASE + "?offline&as=pending"); page.wait_for_timeout(1500)
        ok("checkin.html" not in page.url, "someone not let in is sent to the front page")
        ok(not [e for e in errors if "favicon" not in e], f"no page errors ({errors[:3]})")
        b.close()
finally:
    srv.terminate()
print(f"\n{fails} check(s) FAILED" if fails else "\nAll checks passed")
sys.exit(1 if fails else 0)
