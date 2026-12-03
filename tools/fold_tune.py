#!/usr/bin/env python3
"""Fold the tune-up into the built hub, and make the hub's text bigger.

    python3 -I tools/fold_tune.py <this repo folder>

The tune-up has its own source files (tools/tune-ui.js, tools/tune.css). This puts them into the
built hub the same way Bill Watch and the phone look get there:
    js/app.js    the code goes in last, just before the hub starts, between two marker comments
    index.html   the styles go in as the last <style> block, and the page gets a new build stamp

Bigger text: the hub's own styles set most text at 12 to 14 px. This tool reads every text size in
the page's styles and writes a matching rule with a bigger size (see scale() below) at the end of
its own block. The hub's styles are not edited, so the private hub file can still be rebuilt, and
running this again gives the same result. Change SCALE to make the text bigger or smaller.

Run it again after changing either source file. It must be the last fold: tools/fold_bills.py and
tools/fold_phone.py run it for you when you run them by hand, and tools/split_hub.py runs all
three in order.
"""
import os
import re
import sys
import time

repo = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

SCALE = 1.14        # text up to 16 px grows by this much; 16 to 22 px by about half of it; bigger text stays
FLOOR = 13.0        # small text is lifted to this, but never by more than 2.5 px at once
# Parts whose text is sized to fit a fixed box (map pins, letter badges, the avatar), left alone.
SKIP = re.compile(r"leaflet|\.acct-av|\.lt\b|\.brand|\.gate-spin|kbd|\.tu-|\.cnt\b|\.ph-cnt|#askN|\.ask-btn i|\.ev-em|\.pg-ic|\.cc-ic|\.th-chip")


def die(msg):
    sys.exit("fold_tune: " + msg)


def rd(*p):
    with open(os.path.join(repo, *p), encoding="utf-8") as f:
        return f.read()


def wr(text, *p):
    with open(os.path.join(repo, *p), "w", encoding="utf-8") as f:
        f.write(text)


JS_OPEN = "/* >>> Tune-up (tools/tune-ui.js). Added by tools/fold_tune.py: change the source file and run the tool again. */"
JS_CLOSE = "/* <<< Tune-up */"
START = "/* ============ start ============ */"
CSS_OPEN, CSS_CLOSE = '<style id="tu-css">', "</style>"
BIG_NOTE = "/* Bigger text. Written by tools/fold_tune.py from the sizes in the styles above: do not edit by hand. */"

ui = rd("tools", "tune-ui.js").strip()
css = rd("tools", "tune.css").strip()
if JS_CLOSE in ui or "</script" in ui.lower() or "</style" in css.lower():
    die("the source files can't contain the closing markers")

# ---------------------------------------------------------------- js/app.js
app = rd("js", "app.js")
if JS_OPEN in app:
    a, b = app.index(JS_OPEN), app.index(JS_CLOSE)
    if b < a:
        die("the tune-up markers in js/app.js are out of order")
    app = app[:a] + app[b + len(JS_CLOSE):].lstrip("\n")
if app.count(START) != 1:
    die("the hub's start marker wasn't found exactly once in js/app.js")
for need in ("function phHomeLinks(", "function tmTodayPanel(", "function rdDetail(", "function propScore(", "function splitProposal(",
             "function ttSteps(", "function shellChrome(", "function tmMetric(", "function ctrOn("):
    if need not in app:
        die("js/app.js has no " + need + "...): the tune-up hooks onto it (run tools/fold_phone.py first)")
app = app.replace(START, JS_OPEN + "\n" + ui + "\n" + JS_CLOSE + "\n\n" + START)
wr(app, "js", "app.js")


# ---------------------------------------------------------------- bigger text
def scale(px):
    """The new size for a text size in px, or None to leave it alone."""
    if px < 9 or px > 22:
        return None
    new = px * SCALE if px <= 16 else px * (1 + (SCALE - 1) * 0.55)
    new = min(max(new, FLOOR), px + 2.5)
    new = round(new * 2) / 2
    return new if new > px else None


def fmt(n):
    return ("%g" % n) + "px"


def split_top(text, sep):
    """Split on sep, but not inside ( ) or quotes."""
    out, depth, q, cur = [], 0, "", []
    for ch in text:
        if q:
            cur.append(ch)
            if ch == q:
                q = ""
            continue
        if ch in "\"'":
            q = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth = max(0, depth - 1)
        if ch == sep and depth == 0:
            out.append("".join(cur))
            cur = []
        else:
            cur.append(ch)
    out.append("".join(cur))
    return out


SIZE_IN_FONT = re.compile(r"(?<![\w.#-])(\d+(?:\.\d+)?)px(?=\s*/|\s+\S)")


def size_rule(body):
    """From one rule's declarations, the font-size to restate (scaled when it can be), or ''."""
    last = ""
    for decl in split_top(body, ";"):
        if ":" not in decl:
            continue
        prop, val = decl.split(":", 1)
        prop, val = prop.strip().lower(), val.strip()
        imp = ""
        if val.lower().endswith("!important"):
            imp, val = "!important", val[: -len("!important")].strip()
        if prop == "font-size":
            m = re.fullmatch(r"(\d+(?:\.\d+)?)px", val)
            new = scale(float(m.group(1))) if m else None
            last = "font-size:" + (fmt(new) if new else val) + imp
        elif prop == "font":
            if val in ("inherit", "initial", "unset"):
                last = "font-size:" + val + imp
                continue
            m = SIZE_IN_FONT.search(val)
            if not m:
                continue
            px = float(m.group(1))
            new = scale(px)
            last = "font-size:" + fmt(new if new else px) + imp
    return last


def walk(text, ctx, out):
    """Collect (at-rule context, selector, declaration) for every rule that sets a text size, in order."""
    i, n = 0, len(text)
    while i < n:
        j = i
        while j < n and text[j] not in "{;}":
            j += 1
        if j >= n:
            break
        if text[j] in ";}":
            i = j + 1
            continue
        prelude = text[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if text[k] == "{":
                depth += 1
            elif text[k] == "}":
                depth -= 1
            k += 1
        body = text[j + 1:k - 1]
        if prelude.startswith("@"):
            name = prelude.split(None, 1)[0].lower().split("(")[0]
            if name in ("@media", "@supports", "@container", "@layer") and "print" not in prelude.lower():
                walk(body, ctx + (re.sub(r"\s+", " ", prelude),), out)
        elif prelude and not SKIP.search(prelude):
            d = size_rule(body)
            if d:
                out.append((ctx, re.sub(r"\s+", " ", prelude), d))
        i = k


page = rd("index.html")
if CSS_OPEN in page:
    a = page.index(CSS_OPEN)
    b = page.index(CSS_CLOSE, a) + len(CSS_CLOSE)
    page = page[:a] + page[b:].lstrip("\n")
if page.count("</head>") != 1:
    die("index.html has no single </head>")

rules = []
for m in re.finditer(r"<style[^>]*>(.*?)</style>", page, flags=re.S | re.I):
    walk(re.sub(r"/\*.*?\*/", "", m.group(1), flags=re.S), (), rules)
if len(rules) < 100:
    die("only %d text sizes were found in index.html: the styles are not where this tool expects them" % len(rules))

big, cur = [], ()
for ctx, sel, decl in rules:
    if ctx != cur:
        big.append("}" * len(cur))
        big.append("".join(c + "{" for c in ctx))
        cur = ctx
    big.append(sel + "{" + decl + "}")
big.append("}" * len(cur))
big_css = "".join(big)
grown = sum(1 for _, _, d in rules if "px" in d)

# ---------------------------------------------------------------- index.html
block = CSS_OPEN + css + "\n" + BIG_NOTE + "\n" + big_css + CSS_CLOSE + "\n"
page = page.replace("</head>", block + "</head>")
stamp = time.strftime("%Y%m%d%H%M", time.gmtime())
page, n = re.subn(r'(src="js/gate\.js\?v=)\d+(")', lambda m: m.group(1) + stamp + m.group(2), page)
if n != 1:
    die("the build stamp on js/gate.js wasn't found exactly once in index.html")
wr(page, "index.html")

print(f"Tune-up folded in: js/app.js ({len(ui):,} characters of code), index.html ({len(css):,} of styles, "
      f"{len(rules):,} text sizes restated, {grown:,} in px), build {stamp}")
