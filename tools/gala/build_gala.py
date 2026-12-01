"""Builds Work the Room, the gala game, from tools/gala/src.

   python3 -I tools/gala/build_gala.py <this repo folder> [private guest list .json] [private output folder]

   Always writes the team-site pieces, which hold no names:
     gala.html, js/gala-game.js, img/gala-icon.svg, gala.webmanifest
   The guest list (names, roles, tables, photos) is never written into this repo. On the site it is
   loaded from the team database after sign-in (see js/gala.js and firestore.rules).

   With a private guest list file and a private output folder it also writes the one-file version of
   the game with the guest list inside it. Keep that file out of this repo, like the unlocked hub file."""
import sys, json, base64, os, glob, time, math
repo = os.path.abspath(sys.argv[1])
roster = sys.argv[2] if len(sys.argv) > 2 else None
private = os.path.abspath(sys.argv[3]) if len(sys.argv) > 3 else None
src = os.path.join(repo, "tools", "gala", "src")
rd = lambda p: open(os.path.join(src, p), encoding="utf-8").read()
STAMP = time.strftime("%Y%m%d%H%M")   # lets browsers fetch the new code after an update

css = "\n".join(rd(f) for f in ["style-base.css", "style-v2.css", "style-v3.css"])
js = "\n".join(open(f, encoding="utf-8").read() for f in sorted(glob.glob(os.path.join(src, "js", "*.js"))))
assert js.count("/*__DATA__*/null") == 1 and js.count("/*__LOGO__*/''") == 1
logo = "data:image/png;base64," + base64.b64encode(open(os.path.join(repo, "img", "lead-wordmark.png"), "rb").read()).decode()
js = js.replace("/*__LOGO__*/''", json.dumps(logo))

LEAD4 = ["#FAAB0B", "#35AD2F", "#F65F0B", "#2F60DB"]
ICON = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#193069"/>'
        + "".join('<circle cx="%.1f" cy="%.1f" r="4.2" fill="%s"/>' % (32 + 22 * math.cos(i * math.pi / 4), 32 + 22 * math.sin(i * math.pi / 4), LEAD4[i % 4]) for i in range(8))
        + '<circle cx="32" cy="32" r="13.5" fill="#f3e8d2"/></svg>\n')
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Instrument+Sans:wght@400;500;600&display=swap">\n')
HEAD = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
        '<meta name="robots" content="noindex,nofollow">\n<meta name="theme-color" content="#15213a">\n')
GATE = ('<div id="galaGate" class="gala-gate"><div class="gala-card"><img src="img/lead-logo.png" alt="LEAD" class="gala-logo"><div id="galaGateBody" aria-live="polite"><p class="muted">Checking sign-in…</p></div></div></div>\n')
GATE_CSS = ('.gala-gate{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:24px 16px;background:#15213a}\n'
            '.gala-gate[hidden]{display:none!important}\n'
            '.gala-card{width:100%;max-width:430px;background:var(--surface);color:var(--ink);border-radius:18px;padding:24px 22px 20px;box-shadow:0 24px 70px rgba(5,10,25,.45)}\n'
            '.gala-logo{height:72px;width:auto;display:block;margin-bottom:14px}\n.gala-card h2{font-size:22px;font-weight:800;margin-bottom:6px}\n.gala-card p{margin:0 0 12px}\n.gala-card .btn{width:100%}\n')

def w(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(text)
    print("wrote", os.path.relpath(path, repo) if path.startswith(repo) else path, len(text))

w(os.path.join(repo, "gala.html"), HEAD + '<title>LEAD · Work the Room</title>\n<link rel="icon" href="img/gala-icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="img/gala-touch-icon.png">\n<link rel="manifest" href="gala.webmanifest">\n'
  + FONTS + "<style>\n" + css + GATE_CSS + "</style>\n</head>\n<body>\n<!-- Built by tools/gala/build_gala.py, don't edit by hand. The guest list is not in this file or anywhere in the code: it loads from the team database after sign-in. -->\n"
  + GATE + rd("body.html") + '\n<noscript><p style="padding:24px;font:16px system-ui">This page needs JavaScript turned on.</p></noscript>\n'
  + '<script type="module" src="js/gala.js?v=' + STAMP + '"></script>\n</body>\n</html>\n')
w(os.path.join(repo, "js", "gala-game.js"), "/* Work the Room: the game. Built by tools/gala/build_gala.py from tools/gala/src, don't edit by hand. No guest list in here. */\n(function(){\n" + js + "\n})();\n")
w(os.path.join(repo, "img", "gala-icon.svg"), ICON)
w(os.path.join(repo, "gala.webmanifest"), json.dumps({"name": "Work the Room", "short_name": "Work the Room", "start_url": "gala.html", "scope": "./", "display": "standalone",
  "background_color": "#15213a", "theme_color": "#15213a",
  "icons": [{"src": "img/gala-touch-icon.png", "sizes": "180x180", "type": "image/png"}, {"src": "img/gala-icon.svg", "sizes": "any", "type": "image/svg+xml"}]}, indent=1) + "\n")

if roster:
    if not private or private.startswith(repo + os.sep) or private == repo:
        sys.exit("Give a private output folder outside this repo for the one-file version: it has the guest list inside.")
    data = json.load(open(roster, encoding="utf-8"))
    one = js.replace("/*__DATA__*/null", json.dumps(data, ensure_ascii=False))
    w(os.path.join(private, "Work-the-Room-Gala-Game.html"), HEAD + "<title>Work the Room: gala officials game</title>\n"
      + '<link rel="icon" href="data:image/svg+xml;base64,' + base64.b64encode(ICON.encode()).decode() + '">\n'
      + FONTS + "<style>\n" + css + "</style>\n</head>\n<body>\n" + rd("body.html") + "\n<script>\n(function(){\n" + one + "\n})();\n</script>\n</body>\n</html>\n")
