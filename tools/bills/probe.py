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


import csv, json, os
BASE = "https://www.cga.ct.gov/ftp/pub/data/"
os.makedirs("_probe", exist_ok=True)
meta = {}
for name in ["bill_info.csv", "bill_history.csv", "subject.csv", "comm_ref.csv", "committee.csv", "actions.csv", "bill_description.csv", "introducer.csv"]:
    req = urllib.request.Request(BASE + name, headers=UA)
    with urllib.request.urlopen(req, timeout=90, context=CTX) as r:
        body = r.read()
        meta[name] = r.headers.get("Last-Modified")
    open("_probe/" + name, "wb").write(body)
    print(name, len(body), meta[name])
# legislators: keep only the public office columns (no home address or home phone)
req = urllib.request.Request(BASE + "LegislatorDatabase.csv", headers=UA)
with urllib.request.urlopen(req, timeout=90, context=CTX) as r:
    body = r.read()
    meta["LegislatorDatabase.csv"] = r.headers.get("Last-Modified")
rows = list(csv.DictReader(io.StringIO(body.decode("utf-8-sig", "replace"))))
drop = {"home street address", "home zip code", "home phone", "business phone", "fax", "gender", "prison"}
keep = [k for k in rows[0].keys() if k not in drop]
with open("_probe/LegislatorDatabase.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=keep, quoting=csv.QUOTE_ALL)
    w.writeheader()
    for r_ in rows:
        w.writerow({k: r_[k] for k in keep})
print("legislators", len(rows), meta["LegislatorDatabase.csv"])
for code in ["ed", "hed", "kid", "app"]:
    req = urllib.request.Request("https://www.cga.ct.gov/basin/fullcalendar/commevents.php?comm_code=" + code, headers=UA)
    with urllib.request.urlopen(req, timeout=90, context=CTX) as r:
        body = r.read()
    open("_probe/commevents_" + code + ".txt", "wb").write(body)
    print("events", code, len(body))
open("_probe/meta.txt", "w").write(json.dumps(meta, indent=1))
