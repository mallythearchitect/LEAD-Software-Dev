#!/usr/bin/env python3
"""Fold the phone look and the menu into the built hub.

    python3 -I tools/fold_phone.py <this repo folder>

The phone look has its own source files (tools/phone-ui.js, tools/phone.css). This puts them into
the built hub the same way Bill Watch gets there:
    js/app.js    the code goes in just before the hub starts, between two marker comments
    index.html   the styles go in as one <style> block, and the page gets a new build stamp so
                 browsers fetch the new code
It also writes the short addresses, one small page per app (events.html, programs.html, meetings.html,
canvass.html, bills.html; programs.html opens the center calendar now that programs sit on a calendar), which send the browser to the hub with that app open.
Run it again after changing either source file: it replaces what it put in last time, so it never
needs the private hub file. tools/split_hub.py runs it at the end of a full rebuild, after
tools/fold_bills.py and before tools/fold_tune.py (the tune-up, which must come last; run by hand,
this tool runs it for you).
"""
import os
import re
import sys
import time

repo = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def die(msg):
    sys.exit("fold_phone: " + msg)


def rd(*p):
    with open(os.path.join(repo, *p), encoding="utf-8") as f:
        return f.read()


def wr(text, *p):
    with open(os.path.join(repo, *p), "w", encoding="utf-8") as f:
        f.write(text)


JS_OPEN = "/* >>> Phone look and menu (tools/phone-ui.js). Added by tools/fold_phone.py: change the source file and run the tool again. */"
JS_CLOSE = "/* <<< Phone look and menu */"
START = "/* ============ start ============ */"
CSS_OPEN, CSS_CLOSE = '<style id="ph-css">', "</style>"

ui = rd("tools", "phone-ui.js").strip()
css = rd("tools", "phone.css").strip()
if JS_CLOSE in ui or "</script" in ui.lower() or "</style" in css.lower():
    die("the source files can't contain the closing markers")

# ---------------------------------------------------------------- js/app.js
app = rd("js", "app.js")
if JS_OPEN in app:
    a, b = app.index(JS_OPEN), app.index(JS_CLOSE)
    if b < a:
        die("the phone markers in js/app.js are out of order")
    app = app[:a] + app[b + len(JS_CLOSE):].lstrip("\n")
if app.count(START) != 1:
    die("the hub's start marker wasn't found exactly once in js/app.js")
for need in ("function tmCampaign(", "function shellChrome(", "function go(", "function openHit("):
    if need not in app:
        die("js/app.js has no " + need + "...): the phone look hooks onto it")
app = app.replace(START, JS_OPEN + "\n" + ui + "\n" + JS_CLOSE + "\n\n" + START)
wr(app, "js", "app.js")

# ---------------------------------------------------------------- index.html
page = rd("index.html")
block = CSS_OPEN + css + CSS_CLOSE + "\n"
if CSS_OPEN in page:
    a = page.index(CSS_OPEN)
    b = page.index(CSS_CLOSE, a) + len(CSS_CLOSE)
    page = page[:a] + page[b:].lstrip("\n")
if page.count("</head>") != 1:
    die("index.html has no single </head>")
page = page.replace("</head>", block + "</head>")
stamp = time.strftime("%Y%m%d%H%M", time.gmtime())
page, n = re.subn(r'(src="js/gate\.js\?v=)\d+(")', lambda m: m.group(1) + stamp + m.group(2), page)
if n != 1:
    die("the build stamp on js/gate.js wasn't found exactly once in index.html")
wr(page, "index.html")

# ---------------------------------------------------------------- the short addresses
# Each app has its own address (bills.html, canvass.html ...). The page only sends the browser to the
# hub with that app's name on the end, and the hub opens it after sign-in (PH_START in tools/phone-ui.js).
SHORT = [("events", "events", "Events"), ("programs", "center", "Calendar"), ("meetings", "meetings", "Meetings"),
         ("canvass", "team", "Canvassing"), ("bills", "bills", "Bill Watch")]
for name, tab, title in SHORT:
    wr(f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>LEAD · {title}</title>
<!-- Written by tools/fold_phone.py, don't edit by hand. Opens the hub straight into {title}. -->
<script>(function(){{var q=new URLSearchParams(location.search);q.set("hub","");location.replace("./?"+q.toString().replace(/=(?=&|$)/g,"")+"#{tab}");}})();</script>
</head>
<body><p style="font:16px system-ui,sans-serif;padding:24px">Opening {title}… <a href="./?hub#{tab}">Open it</a></p></body>
</html>
""", name + ".html")

print(f"Phone look folded in: js/app.js ({len(ui):,} characters of code), index.html ({len(css):,} of styles), build {stamp}")

# The tune-up (tools/fold_tune.py) has to be the last fold, and its bigger-text rules are worked out from
# the styles above it. So when this tool is run by hand, it runs the next fold too. tools/split_hub.py
# sets LEAD_FOLD_CHAIN and runs every fold itself, in order.
if not os.environ.get("LEAD_FOLD_CHAIN"):
    nxt = os.path.join(repo, "tools", "fold_tune.py")
    if os.path.exists(nxt):
        import subprocess
        subprocess.run([sys.executable, "-I", nxt, repo], check=True)
