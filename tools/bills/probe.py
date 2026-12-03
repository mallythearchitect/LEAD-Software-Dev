#!/usr/bin/env python3
"""Temporary: look at what the Connecticut General Assembly publishes, from a GitHub runner."""
import ftplib, io, re, socket, ssl, subprocess, sys, urllib.request

UA = {"User-Agent": "Mozilla/5.0 (LEAD Bill Watch; +https://ctlead.org)"}
HOST = "www.cga.ct.gov"

def to_pem(raw):
    if b"-----BEGIN" in raw:
        return raw.decode("ascii", "replace")
    r = subprocess.run(["openssl", "x509", "-inform", "DER", "-outform", "PEM"], input=raw, capture_output=True)
    if r.returncode == 0:
        return r.stdout.decode()
    r = subprocess.run(["openssl", "pkcs7", "-inform", "DER", "-print_certs"], input=raw, capture_output=True)
    return r.stdout.decode()

def describe(pem):
    r = subprocess.run(["openssl", "x509", "-noout", "-subject", "-issuer", "-enddate", "-ext", "authorityInfoAccess"],
                       input=pem, capture_output=True, text=True)
    return r.stdout + r.stderr

def chain_context(host):
    """The site leaves out its middle certificate. Fetch it from the address the site's own certificate
    names (what browsers do), and still require the chain to end at a root this machine trusts."""
    leaf = ssl.get_server_certificate((host, 443))
    extra, pem = [], leaf
    for _ in range(4):
        d = describe(pem)
        print(d.strip())
        m = re.search(r"CA Issuers - URI:(\S+)", d)
        if not m:
            break
        print("  fetching issuer:", m.group(1))
        raw = urllib.request.urlopen(urllib.request.Request(m.group(1), headers=UA), timeout=30).read()
        pem = to_pem(raw)
        if not pem.strip():
            break
        extra.append(pem)
    ctx = ssl.create_default_context()
    if hasattr(ssl, "VERIFY_X509_PARTIAL_CHAIN"):
        ctx.verify_flags &= ~ssl.VERIFY_X509_PARTIAL_CHAIN
    if extra:
        ctx.load_verify_locations(cadata="\n".join(extra))
    return ctx

print("python", sys.version)
try:
    CTX = chain_context(HOST)
except Exception as e:
    print("chain_context FAILED:", repr(e)[:400])
    CTX = ssl.create_default_context()

def get(url, n=1500, binary=False):
    print("\n=====", url)
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=60, context=CTX) as r:
            body = r.read()
            print("status", r.status, "| type", r.headers.get("Content-Type"), "| bytes", len(body),
                  "| modified", r.headers.get("Last-Modified"), "| url", r.geturl())
            return body
    except Exception as e:
        print("FAILED:", repr(e)[:300])
        return None

def show(body, n=1500):
    if body is None:
        return
    t = body.decode("utf-8", "replace")
    print(t[:n])

def links(body, pat=None, limit=120):
    if body is None:
        return
    t = body.decode("utf-8", "replace")
    out = []
    for m in re.finditer(r'href\s*=\s*["\']([^"\']+)["\'][^>]*>(.*?)</a>', t, flags=re.S | re.I):
        href, txt = m.group(1), re.sub(r"<[^>]+>|\s+", " ", m.group(2)).strip()
        if pat and not re.search(pat, href + " " + txt, flags=re.I):
            continue
        out.append(f"{href} | {txt[:80]}")
    for x in out[:limit]:
        print("  ", x)
    print("  (", len(out), "links )")

def text(body, n=3000):
    if body is None:
        return
    t = body.decode("utf-8", "replace")
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", t, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = re.sub(r"\s+", " ", t)
    print(t[:n])


import csv, collections, json
BASE = "https://www.cga.ct.gov/ftp/pub/data/"
def table(name):
    b = get(BASE + name)
    t = b.decode("utf-8-sig", "replace")
    return list(csv.DictReader(io.StringIO(t)))

hist = table("bill_history.csv")
info = table("bill_info.csv")
subj = table("subject.csv")
cref = table("comm_ref.csv")
comm = table("committee.csv")
acts = table("actions.csv")
desc = table("bill_description.csv")

print("\n##### committees")
for c in comm:
    print("  ", c["comm_code"], "|", c["comm_name"], "| active", c["active_flag"], "| type", c["comm_type"])

print("\n##### sess_year counts in bill_info:", collections.Counter(r["sess_year"] for r in info))
print("##### type_code counts:", collections.Counter(r["type_code"] for r in info))
print("##### pasa_type counts:", collections.Counter(r["pasa_type"] for r in info))

print("\n##### act_desc frequency (with example qual1/qual2)")
cnt = collections.Counter(r["act_desc"] for r in hist)
ex = {}
for r in hist:
    ex.setdefault(r["act_desc"], (r["qual1"], r["qual2"], r["sort_order"], r["act_date"]))
track = {a["act_desc"]: (a["act_code"], a["cbr_column"], a["track_column"]) for a in acts}
for d, n in cnt.most_common(140):
    print(f"   {n:5d} | {d} | ex {ex[d]} | action {track.get(d)}")

for bn in ["HB05468", "HB05002", "SB00001", "HB05344"]:
    print("\n##### history", bn)
    for r in info:
        if r["bill_num"] == bn:
            print("   INFO", json.dumps(r)[:900])
    for r in sorted((r for r in hist if r["bill_num"] == bn), key=lambda r: (r["act_date"], int(r["sort_order"] or 0))):
        print("   ", r["act_date"][:10], "|", r["act_desc"], "|", r["qual1"], "|", r["qual2"], "|", r["sort_order"])
    print("    comm_ref:", [(r["comm_code"], r["comm_ref_dt"][:10]) for r in cref if r["bill_num"] == bn])
    print("    subjects:", [r["subj_desc"] for r in subj if r["bill_num"] == bn])
    print("    desc:", [(r["revision"], r["description"]) for r in desc if r["bill_num"] == bn])

print("\n##### subjects that look like education")
sc = collections.Counter(r["subj_desc"] for r in subj if re.search(r"educ|school|charter|teacher|student|magnet|curricul|literacy|kindergarten|special ed", r["subj_desc"], flags=re.I))
for d, n in sc.most_common(120):
    print(f"   {n:4d} | {d}")

print("\n##### bills referred to ED / HED / KID:", collections.Counter(r["comm_code"] for r in cref if r["comm_code"] in ("ED", "HED", "KID", "SED")))
hit = [r for r in info if re.search(r"charter", r["bill_title"] + " " + r["stmt_purp"], flags=re.I)]
print("##### bills mentioning charter:", len(hit))
for r in hit[:40]:
    print("   ", r["bill_num"], "|", r["bill_title"][:140])

for code in ["ed", "hed", "kid", "app", "sed"]:
    b = get("https://www.cga.ct.gov/basin/fullcalendar/commevents.php?comm_code=" + code)
    try:
        ev = json.loads(b.decode("utf-8", "replace"))
    except Exception as e:
        print("  not json:", repr(e)[:100]); continue
    print("  events:", len(ev), "| types:", collections.Counter(e.get("mtg_type") for e in ev), "| range", min(e["start"] for e in ev) if ev else "", max(e["start"] for e in ev) if ev else "")
    for e in [e for e in ev if e["start"] >= "2026-01-01"][:14]:
        print("    ", json.dumps(e)[:420])

for u in ["https://www.cga.ct.gov/basin/fullcalendar/commevents.php?comm_code=ed&start=2026-02-01&end=2026-04-01",
          "https://www.cga.ct.gov/webapps/cgaevents.asp",
          "https://www.cga.ct.gov/asp/menu/CGACommCal.asp?comm_code=ed"]:
    b = get(u)
    t = (b or b"").decode("utf-8", "replace")
    print("  php/json refs:", sorted(set(re.findall(r'["\']([^"\']*\.(?:php|json|ashx|asmx)[^"\']*)["\']', t)))[:30])
    show(b, 300)

leg = table("LegislatorDatabase.csv")
print("\n##### legislators:", len(leg), "| ED members:", sum(1 for r in leg if ";ED;" in r["committee codes"]))
print("   keys:", list(leg[0].keys()))
for r in [r for r in leg if ";ED;" in r["committee codes"]][:4]:
    print("   ", {k: r[k] for k in ("dist", "office code", "first name", "last name", "home city", "party", "title", "committees chaired", "committees vice chaired", "ranking member", "committee codes", "URL", "email", "capitol phone")})
