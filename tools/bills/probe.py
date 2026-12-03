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

b = get("https://www.cga.ct.gov/asp/menu/legdownload.asp")
links(b, r"ftp|csv|data|download|txt|zip|xml|json")
i = (b or b"").decode("utf-8", "replace").lower().find("legislative information download")
text((b or b"")[max(0, i - 200):] if b else None, 3500)

b = get("https://www.cga.ct.gov/ftp/pub/data/")
links(b)
show(b, 600)

print("\n===== ftp://ftp.cga.ct.gov/pub/data/")
names = []
try:
    print("  resolves to", socket.gethostbyname("ftp.cga.ct.gov"))
    f = ftplib.FTP()
    print("  connect:", f.connect("ftp.cga.ct.gov", 21, timeout=25))
    print("  login:", f.login())
    f.cwd("/pub/data")
    print("  cwd ok")
    lines = []
    f.retrlines("LIST", lines.append)
    for ln in lines:
        print("  ", ln)
    names = [ln.split()[-1] for ln in lines]
    for nm in names:
        if not re.search(r"\.(csv|txt)$", nm, flags=re.I):
            continue
        buf = io.BytesIO()
        try:
            f.retrbinary("RETR " + nm, buf.write)
        except Exception as e:
            print("  RETR failed", nm, repr(e)[:200])
            continue
        data = buf.getvalue()
        t = data.decode("utf-8", "replace")
        rows = t.splitlines()
        print(f"\n--- {nm}: {len(data)} bytes, {len(rows)} lines")
        for r in rows[:4]:
            print("   ", r[:700])
        if len(rows) > 6:
            print("    ...")
            for r in rows[-2:]:
                print("   ", r[:700])
    f.quit()
except Exception as e:
    print("FTP FAILED:", repr(e)[:300])

for nm in ["bill_info.csv", "bill_history.csv", "committee.csv", "subject.csv"]:
    b = get("https://www.cga.ct.gov/ftp/pub/data/" + nm)
    show(b, 500)

for u in ["https://www.cga.ct.gov/ed/", "https://www.cga.ct.gov/ed/default.asp"]:
    b = get(u)
    links(b, r"calend|hearing|agenda|testimon|bulletin|bill|ics|rss|json|php")

for u in ["https://www.cga.ct.gov/basin/fullcalendar/commevents.php?comm_code=ed",
          "https://www.cga.ct.gov/basin/fullcalendar/commevents.php?comm_code=ED",
          "https://www.cga.ct.gov/basin/fullcalendar/commevents.php",
          "https://www.cga.ct.gov/calendarofevents.asp",
          "https://www.cga.ct.gov/asp/menu/CommDocList.asp?comm_code=ed&doc_type=pha",
          "https://www.cga.ct.gov/asp/menu/CommDocList.asp?comm_code=ed&doc_type=ca",
          "https://www.cga.ct.gov/asp/cgabillstatus/cgabillstatus.asp?selBillType=Bill&which_year=2026&bill_num=5468"]:
    b = get(u)
    show(b, 900)
    if b and b"<a" in b:
        links(b, r"calend|hearing|agenda|pha|ics|json|php|TS|testimon", 40)
