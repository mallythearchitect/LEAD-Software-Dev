#!/usr/bin/env python3
"""Bill Watch: build the state feed the LEAD site reads (data/bill-feed.json).

    python3 -I tools/bills/fetch_bills.py data/bill-feed.json
    python3 -I tools/bills/fetch_bills.py out.json --from-dir <folder of saved files>   (for testing)

.github/workflows/bill-watch.yml runs this on a schedule. It reads the Connecticut General
Assembly's own public data files (cga.ct.gov -> Session Items -> Legislative Info Download) and
the committee calendars, keeps the education bills, and writes one small file:

    session    which session the bills belong to, and when the next one opens
    bills      each education bill: title, purpose, where it stands, hearings, every step
    events     committee hearings and meetings (Education, Higher Education, Children)
    people     legislators: name, district, party, town, office phone and email, committees

Everything in the file is public record. Home addresses and home phone numbers in the state's
legislator file are never copied. The team's own notes (who owns a bill, where LEAD stands, who
knows whom) are NOT in this file: they live in the team database, behind sign-in.

Standard library only, plus the `openssl` command for one step (see chain_context).
"""
import csv
import datetime as dt
import io
import json
import os
import re
import ssl
import subprocess
import sys
import time
import urllib.request

HOST = "www.cga.ct.gov"
SITE = "https://" + HOST
DATA = SITE + "/ftp/pub/data/"
EVENTS = SITE + "/basin/fullcalendar/commevents.php?comm_code="
UA = {"User-Agent": "LEAD-Bill-Watch/1 (+https://ctlead.org; reads the public data files a few times a day)"}

# Committees whose calendars are followed, and what each one means for a bill.
WATCH_COMMS = ["ED", "HED", "KID"]
TIER_BY_COMM = {"ED": 2, "HED": 3, "KID": 3}

# Subject index terms worth showing on a bill even when they aren't "education" words.
CORE_SUBJECTS = {"charter schools", "school choice", "magnet schools", "interdistrict magnet schools",
                 "open choice program", "sheff v. o'neill", "education equalization (education cost sharing)"}
EDU_SUBJECT = re.compile(r"\beducat|\bschool|\bstudent|\bteacher|\bkindergarten|\bliteracy|\bcurricul|\bparaeducator|\bparaprofessional", re.I)
EDU_SUBJECT_SKIP = re.compile(r"higher education|college|driver education|continuing education|student loan|income tax", re.I)
EDU_TITLE = re.compile(r"\bschool|\beducation|\bstudent|\bteacher|\bkindergarten|\bliteracy|\bcurricul|\bspecial education|\bparaeducator", re.I)


def log(*a):
    print(*a, file=sys.stderr, flush=True)


# ---------------------------------------------------------------- getting the files
def _pem(raw):
    if b"-----BEGIN" in raw:
        return raw.decode("ascii", "replace")
    r = subprocess.run(["openssl", "x509", "-inform", "DER", "-outform", "PEM"], input=raw, capture_output=True)
    if r.returncode == 0:
        return r.stdout.decode()
    r = subprocess.run(["openssl", "pkcs7", "-inform", "DER", "-print_certs"], input=raw, capture_output=True)
    return r.stdout.decode()


def chain_context(host):
    """The state's web server sends its own certificate but leaves out the middle one, so a plain
    request fails with "unable to get local issuer certificate". Browsers fix that by fetching the
    missing certificate from the address named inside the site's certificate; this does the same.
    The chain must still end at a root this machine already trusts, so nothing is weakened."""
    ctx = ssl.create_default_context()
    if hasattr(ssl, "VERIFY_X509_PARTIAL_CHAIN"):
        ctx.verify_flags &= ~ssl.VERIFY_X509_PARTIAL_CHAIN      # a fetched middle certificate is never trusted on its own
    try:
        pem, extra = ssl.get_server_certificate((host, 443), timeout=30), []
        for _ in range(4):
            out = subprocess.run(["openssl", "x509", "-noout", "-ext", "authorityInfoAccess"],
                                 input=pem, capture_output=True, text=True).stdout
            m = re.search(r"CA Issuers - URI:(\S+)", out)
            if not m:
                break
            raw = urllib.request.urlopen(urllib.request.Request(m.group(1), headers=UA), timeout=30).read()
            pem = _pem(raw)
            if not pem.strip():
                break
            extra.append(pem)
        if extra:
            ctx.load_verify_locations(cadata="\n".join(extra))
    except Exception as e:                                       # fall back to the plain check
        log("note: couldn't fetch the middle certificate:", repr(e)[:200])
    return ctx


class Source:
    """Reads from the live site, or from a folder of saved copies (--from-dir) for testing."""

    def __init__(self, folder=None):
        self.folder = folder
        self.ctx = None if folder else chain_context(HOST)
        self.modified = {}

    def _get(self, url, tries=3):
        last = None
        for i in range(tries):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90, context=self.ctx) as r:
                    return r.read(), r.headers.get("Last-Modified")
            except Exception as e:
                last = e
                time.sleep(4 * (i + 1))
        raise RuntimeError(f"couldn't read {url}: {last!r}")

    def table(self, name):
        if self.folder:
            raw = open(os.path.join(self.folder, name), "rb").read()
            meta = os.path.join(self.folder, "meta.txt")
            lm = json.load(open(meta)).get(name) if os.path.exists(meta) else None
        else:
            raw, lm = self._get(DATA + name)
        self.modified[name] = lm
        text = raw.decode("utf-8-sig", "replace")
        return [{(k or "").strip(): (v or "").strip() for k, v in row.items()} for row in csv.DictReader(io.StringIO(text))]

    def events(self, code):
        if self.folder:
            p = os.path.join(self.folder, f"commevents_{code.lower()}.txt")
            raw = open(p, "rb").read() if os.path.exists(p) else b"[]"
        else:
            raw, _ = self._get(EVENTS + code.lower())
        try:
            v = json.loads(raw.decode("utf-8", "replace"))
            return v if isinstance(v, list) else []
        except ValueError:
            return []


def http_date(s):
    try:
        return dt.datetime.strptime(s, "%a, %d %b %Y %H:%M:%S %Z").replace(tzinfo=dt.timezone.utc)
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- the calendar of a session
def _wed_after_first_monday(year, month):
    d = dt.date(year, month, 1)
    d += dt.timedelta(days=(7 - d.weekday()) % 7)          # first Monday
    return d + dt.timedelta(days=2)


def session_dates(year):
    """Set by the state constitution: odd years run January to June, even years February to May."""
    if year % 2:
        return _wed_after_first_monday(year, 1), _wed_after_first_monday(year, 6)
    return _wed_after_first_monday(year, 2), _wed_after_first_monday(year, 5)


# ---------------------------------------------------------------- words
KEEP_CAPS = ["Connecticut", "Hartford", "East Hartford", "West Hartford", "New Haven", "New Britain", "Bridgeport",
             "Waterbury", "Danbury", "Norwich", "Stamford", "New London", "Windsor", "South Windsor", "Bloomfield",
             "Manchester", "Meriden", "Middletown", "Norwalk", "Hamden", "Windham", "State Board of Education",
             "Department of Education", "Office of Early Childhood", "Early Start CT", "Care 4 Kids", "Sheff",
             "Open Choice", "University of Connecticut", "Board of Regents", "Technical Education and Career System",
             "Governor", "General Assembly", "Commissioner of Education", "English", "Spanish", "American", "African",
             "Latino", "Puerto Rican", "Native American", "Holocaust", "Black", "Asian", "Pacific Islander",
             "Medicaid", "HUSKY", "Smart Start", "Birth-to-Three", "Birth to Three", "Roberta B. Willis",
             "January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
             "November", "December", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
KEEP_UPPER = ["CT", "ECS", "STEM", "FAFSA", "IEP", "SAT", "PSAT", "AP", "UCONN", "CSCU", "RESC", "RESCs", "ESOL",
              "DCF", "OEC", "SDE", "CSDE", "AI", "US", "U.S.", "II", "III", "IV", "PK", "K-12", "PILOT", "CTECS", "ROTC", "JROTC"]


def sentence_case(s):
    s = re.sub(r"\s+", " ", s or "").strip()
    if not s:
        return ""
    if s.upper() != s:                 # already mixed case
        return s
    out = s.lower()
    out = out[:1].upper() + out[1:]
    for w in sorted(KEEP_CAPS, key=len, reverse=True):
        out = re.sub(r"(?<![A-Za-z])" + re.escape(w.lower()) + r"(?![A-Za-z])", w, out, flags=re.I)
    for w in KEEP_UPPER:
        out = re.sub(r"(?<![A-Za-z.])" + re.escape(w.lower()) + r"(?![A-Za-z])", w, out, flags=re.I)
    out = re.sub(r"(\. )([a-z])", lambda m: m.group(1) + m.group(2).upper(), out)
    return out


SMALL_WORDS = {"a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "into", "nor", "of", "on", "or", "per",
               "the", "to", "via", "with", "within", "without"}
UPPER_WORDS = {w.upper(): w for w in KEEP_UPPER}


def _cap_word(w):
    """One word of an ALL-CAPS title, capitalised the way a name would be (never lower-cases a proper noun)."""
    m = re.match(r"^([^A-Za-z0-9]*)(.*?)([^A-Za-z0-9]*)$", w)
    lead, core, tail = m.group(1), m.group(2), m.group(3)
    if not core:
        return w
    if core.upper() in UPPER_WORDS:
        return lead + UPPER_WORDS[core.upper()] + tail
    def part(x):
        if not x:
            return x
        if "'" in x:
            head, rest = x.split("'", 1)
            if len(head) == 1:                                   # O'Neill, D'Amico
                return head.upper() + "'" + rest[:1].upper() + rest[1:].lower()
            return head[:1].upper() + head[1:].lower() + "'" + rest.lower()      # Children's
        return x[:1].upper() + x[1:].lower()
    def hyph(seg):
        bits = seg.split("-")
        return "-".join(b.lower() if i and b.lower() in SMALL_WORDS else part(b) for i, b in enumerate(bits))
    return lead + "/".join(hyph(seg) for seg in core.split("/")) + tail


def title_case(s):
    s = re.sub(r"\s+", " ", s or "").strip()
    if not s or s.upper() != s:                                  # already mixed case: leave it alone
        return s
    words = s.split(" ")
    out = []
    for i, w in enumerate(words):
        bare = re.sub(r"[^A-Za-z]", "", w).lower()
        after_stop = i > 0 and re.search(r"[.:;]$", words[i - 1])
        if i and not after_stop and bare in SMALL_WORDS and w.isalpha():
            out.append(w.lower())
        else:
            out.append(_cap_word(w))
    return " ".join(out)


def short_title(full):
    t = re.sub(r"\s+", " ", full or "").strip().rstrip(".")
    t = re.sub(r"^AN ACT (CONCERNING |REGARDING |RELATING TO )?", "", t, flags=re.I)
    t = title_case(t)
    return t[:1].upper() + t[1:]


def iso_day(s):
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})", s or "")
    return m.group(0) if m else ""


def fmt_day(iso):
    try:
        d = dt.date.fromisoformat(iso)
    except ValueError:
        return iso
    return d.strftime("%b ") + str(d.day)


# ---------------------------------------------------------------- where a bill stands
REF_ACTION = re.compile(r"\bREF\b|REF\.|REFERRED TO COMM|CHG\. REF|CHANGE OF REFERENCE|RECOMMITTED|NOMINATION REFERRED", re.I)
STAGES = ["committee", "hearing", "reported", "one", "both", "law", "vetoed"]


def plain_step(desc, q1, q2, year, comm_names, action_full):
    """One line of the bill's history in plain words."""
    d = desc.upper().strip()
    name = lambda c: comm_names.get(c, c)
    if d == "PUBLIC HEARING":
        day = hearing_day(q1, year)
        return "Public hearing set for " + (fmt_day(day) if day else q1)
    if d.startswith("REF. TO JOINT COMM"):
        return "Sent to the " + name(q1)
    if d.startswith("REF. BY HOUSE TO COMM"):
        return "House sent it to the " + name(q1)
    if d.startswith("REF. BY SEN. TO COMM"):
        return "Senate sent it to the " + name(q1)
    if "CHG. OF REF" in d or d.startswith("CHG. REF") or d.startswith("CHANGE OF REFERENCE"):
        return "Moved to the " + name(q1)
    if d.startswith("JOINT FAVORABLE"):
        extra = " (with changes)" if "SUBSTITUTE" in d else ""
        return "Committee voted yes" + extra + (", then sent to the " + name(q1) if q1 in comm_names else "")
    if d == "FILE NO.":
        return "Printed for the floor (File No. " + q1 + ")"
    if d == "HOUSE CALENDAR NUMBER":
        return "On the House calendar (No. " + q1 + ")"
    if d == "SENATE CALENDAR NUMBER":
        return "On the Senate calendar (No. " + q1 + ")"
    if d == "PUBLIC ACT":
        return "Became Public Act " + q1
    if d == "SPECIAL ACT":
        return "Became Special Act " + q1
    if d == "SIGNED BY GOVERNOR" or d == "SIGNED BY GOVERNOR IN ORIGINAL":
        return "Signed by the Governor"
    if d.startswith("VETOED"):
        return "Vetoed by the Governor"
    if d.startswith("HOUSE PASSED"):
        return "Passed the House" + (" (amendment " + q1 + ")" if q1 else "")
    if d.startswith("SENATE PASSED") or d.startswith("SEN. PASSED"):
        return "Passed the Senate" + (" (amendment " + q1 + ")" if q1 else "")
    if d == "IN CONCURRENCE":
        return "Both chambers agreed"
    if d.startswith("REFERRED TO OLR"):
        return "Sent for the research and cost write-ups" + (" (due " + " ".join(x for x in (q1, q2) if x) + ")" if q1 else "")
    if d == "FILED WITH LCO":
        return "Sent to the legislature's lawyers to check the wording"
    if d == "RPTD. OUT OF LCO":
        return "Wording checked and sent back"
    if d.startswith("FAV. RPT., TABLED FOR HOUSE CAL") or d == "TABLED FOR HOUSE CALENDAR":
        return "Waiting on the House calendar"
    if d.startswith("FAV. RPT., TAB. FOR CAL., SEN"):
        return "Waiting on the Senate calendar"
    if d.startswith("NO NEW FILE BY COMM") or d.startswith("NEW FILE BY COMM"):
        return ("New" if d.startswith("NEW") else "No new") + " print from the " + name(q1)
    full = action_full.get(desc) or desc
    full = full if full.upper() != full else sentence_case(full)
    tail = " ".join(x for x in (q1, q2) if x)
    return re.sub(r"\s+", " ", full + (" " + tail if tail else "")).strip()


def hearing_day(mmdd, year):
    m = re.fullmatch(r"(\d{2})(\d{2})", mmdd or "")
    if not m:
        return ""
    try:
        return dt.date(year, int(m.group(1)), int(m.group(2))).isoformat()
    except ValueError:
        return ""


def walk_history(rows, year, comm_names, action_full):
    """rows: this bill's history. Returns stage, hearings, committees it visited, steps, act number."""
    rows = sorted(rows, key=lambda r: (int(r["sort_order"] or 0), r["act_date"]))
    stage, cur, comms, hearings, steps, act = "committee", "", [], [], [], ""
    house = senate = False
    rank = STAGES.index
    up = lambda s: s if rank(s) > rank(stage) else stage
    for r in rows:
        d, q1, q2, day = r["act_desc"].upper().strip(), r["qual1"], r["qual2"], iso_day(r["act_date"])
        if q1 in comm_names and REF_ACTION.search(d):
            cur = q1
            if q1 not in comms:
                comms.append(q1)
        if d == "PUBLIC HEARING":
            hd = hearing_day(q1, year)
            if hd:
                hearings.append({"d": hd, "c": cur, "set": day})
            stage = up("hearing")
        elif d.startswith("JOINT FAVORABLE") or d in ("HOUSE FAVORABLE", "SENATE FAVORABLE") or d == "FILE NO." or "CALENDAR" in d:
            stage = up("reported")
        elif d.startswith("HOUSE PASSED") or d == "ADOPTED, HOUSE" or d.startswith("ADOPTED HO."):
            house = True
        elif d.startswith("SENATE PASSED") or d.startswith("SEN. PASSED") or d == "ADOPTED, SENATE" or d.startswith("ADOPTED SEN"):
            senate = True
        elif d == "IN CONCURRENCE" or d.startswith("TRANSMITTED TO SECRETARY") or d.startswith("TRANSMITTED BY SECRETARY"):
            stage = up("both")
        elif d in ("PUBLIC ACT", "SPECIAL ACT"):
            act = ("PA " if d == "PUBLIC ACT" else "SA ") + q1
            stage = up("law")
        elif d.startswith("SIGNED BY GOVERNOR"):
            stage = up("law")
        elif d.startswith("VETOED") and "LINE ITEM" not in d:
            stage = "vetoed"
        elif "VETO OVERRIDDEN" in d or "REPASSED" in d:
            stage = "law" if stage == "vetoed" and house and senate else stage
        if house and senate:
            stage = up("both")
        elif house or senate:
            stage = up("one")
        steps.append([day, plain_step(r["act_desc"], q1, q2, year, comm_names, action_full)])
    which = "House" if house and not senate else "Senate" if senate and not house else ""
    return {"stage": stage, "hearings": hearings, "comms": comms, "steps": steps, "act": act, "chamber": which}


# ---------------------------------------------------------------- which bills, and why
def classify(info, subjects, comms):
    """Returns (tier, reasons), or (0, []) when the bill isn't an education bill.
    1 = charter schools and school choice (LEAD's core), 2 = Education Committee, 3 = other education."""
    title, text = info["bill_title"], info["bill_title"] + " " + info["stmt_purp"]
    subj_l = {s.lower() for s in subjects}
    why, core = [], False
    if "charter schools" in subj_l or re.search(r"charter school", text, re.I):
        why.append("Charter schools")
        core = True
    if "school choice" in subj_l or re.search(r"school choice|open choice", text, re.I):
        why.append("School choice")
        core = True
    if any("magnet school" in s for s in subj_l):
        why.append("Magnet schools")
    if any(s.startswith("education equalization") for s in subj_l):
        why.append("School funding (ECS)")
    edu_hits = [s for s in subjects if EDU_SUBJECT.search(s) and not EDU_SUBJECT_SKIP.search(s)]
    k12 = bool(EDU_TITLE.search(title)) or len(edu_hits) >= 2
    tier = 1 if core else 0
    if "ED" in comms:
        why.append("Education Committee")
        tier = tier or 2
    if "HED" in comms:
        why.append("Higher Education Committee")
        tier = tier or 3
    if "KID" in comms and (k12 or tier):
        why.append("Children's Committee")
        tier = tier or 3
    if not tier and (why or (len(edu_hits) >= 2 and EDU_TITLE.search(title))):
        why = why or ["Education subject"]
        tier = 3
    return tier, why


def build(src, now=None):
    now = now or dt.datetime.now(dt.timezone.utc)
    info = src.table("bill_info.csv")
    hist = src.table("bill_history.csv")
    subj = src.table("subject.csv")
    cref = src.table("comm_ref.csv")
    comm = src.table("committee.csv")
    acts = src.table("actions.csv")
    legs = src.table("LegislatorDatabase.csv")

    years = sorted({int(r["sess_year"]) for r in info if r.get("sess_year", "").isdigit()})
    year = years[-1] if years else now.year
    info = [r for r in info if r.get("sess_year") == str(year)]

    comm_names = {c["comm_code"]: c["comm_name"] for c in comm if c.get("comm_code")}
    action_full = {a["act_desc"]: a["full_desc"] for a in acts if a.get("act_desc")}
    by_hist, by_subj, by_ref = {}, {}, {}
    for r in hist:
        if r.get("sess_year") == str(year):
            by_hist.setdefault(r["bill_num"], []).append(r)
    for r in subj:
        if r.get("sess_year") == str(year):
            by_subj.setdefault(r["bill_num"], []).append(r["subj_desc"])
    for r in cref:
        if r.get("sess_year") == str(year):
            by_ref.setdefault(r["bill_num"], []).append(r["comm_code"])

    opens, ends = session_dates(year)
    today = now.astimezone(dt.timezone(dt.timedelta(hours=-5))).date()      # close enough to Hartford time for a date
    over = today > ends
    nxt = year + 1 if over else year
    n_opens, n_ends = session_dates(nxt)

    bills, notice = [], []
    for r in info:
        num = r["bill_num"]
        if not re.fullmatch(r"[HS]B\d{5}", num):                 # bills only: no resolutions or nominations
            continue
        subjects = sorted(set(by_subj.get(num, [])))
        w = walk_history(by_hist.get(num, []), year, comm_names, action_full)
        comms = list(dict.fromkeys(w["comms"] + by_ref.get(num, [])))
        tier, why = classify(r, subjects, comms)
        if not tier:
            continue
        last = w["steps"][-1] if w["steps"] else [iso_day(r.get("filed_date", "")), "Filed"]
        b = {
            "n": num,
            "t": short_title(r["bill_title"]),
            "full": re.sub(r"\s+", " ", r["bill_title"]).strip(),
            "p": re.sub(r"\s+", " ", r["stmt_purp"]).strip(),
            "tier": tier,
            "why": why,
            "comm": comms,
            "stage": w["stage"],
            "last": last,
            "hear": [{"d": h["d"], "c": h["c"]} for h in w["hearings"]],
            "hist": w["steps"],
            "subj": [s for s in subjects if EDU_SUBJECT.search(s) or s.lower() in CORE_SUBJECTS][:14],
        }
        for h in w["hearings"]:
            try:
                notice.append((dt.date.fromisoformat(h["d"]) - dt.date.fromisoformat(h["set"])).days)
            except ValueError:
                pass
        if w["act"]:
            b["act"] = w["act"]
        if w["chamber"]:
            b["ch"] = w["chamber"]
        bills.append(b)
    bills.sort(key=lambda b: (b["tier"], b["n"]))
    tracked = {b["n"]: b for b in bills}
    notice = sorted(n for n in notice if 0 <= n <= 30)
    notice_days = notice[len(notice) // 2] if notice else None      # how far ahead hearings were announced (the middle value)

    # committee calendars
    events, seen = [], set()
    floor = f"{min(year, today.year)}-01-01"
    for code in WATCH_COMMS:
        for e in src.events(code):
            sid = e.get("id")
            start = str(e.get("str_date") or e.get("start") or "")[:16].replace(" ", "T")
            if sid in seen or len(start) < 16 or start < floor:
                continue
            seen.add(sid)
            kind = {"PHR": "hearing", "COM": "meeting"}.get(str(e.get("mtg_type", "")).strip(), "other")
            if kind == "other" and code != "ED":               # working groups and forums of the other committees are noise here
                continue
            raw_title = str(e.get("title", "")).strip()
            remote = bool(re.search(r"FULLY REMOTE|REMOTE ONLY", raw_title, re.I))
            title = re.sub(r"\s*\([^)]*ZOOM[^)]*\)\s*$", "", raw_title, flags=re.I)
            title = re.sub(r"\s+", " ", re.sub(r"FULLY REMOTE|REMOTE ONLY", "", title, flags=re.I)).strip()
            if len(title) > 140:
                title = title[:139].rstrip() + "…"
            url = str(e.get("url") or "").replace("\\", "/")
            if url.startswith("/"):
                url = SITE + url
            room = str(e.get("actualroom") or "").strip()
            online = bool(re.search(r"zoom|youtube", str(e.get("location") or "") + " " + raw_title, re.I))
            bldg = {"LOB": "Legislative Office Building", "CAP": "State Capitol"}.get(str(e.get("building") or "").strip().upper(), "")
            if remote or re.match(r"zoom", room, re.I):
                where = "Online only (Zoom)"
            else:
                where = " · ".join(x for x in [(("Room " + room + (", " + bldg if bldg else "")) if room else bldg), "also on Zoom" if online else ""] if x)
            end = str(e.get("end") or "")[:16]
            day = start[:10]
            on = sorted(n for n, b in tracked.items() if any(h["d"] == day and h["c"] == code for h in b["hear"])) if kind == "hearing" else []
            events.append({"id": sid, "c": code, "k": kind, "start": start, "end": end if end[:10] == day else "",
                           "title": title, "where": where, "remote": remote,
                           "url": url if url.startswith("https://") else "", "bills": on})
    events.sort(key=lambda e: e["start"])

    # legislators (public office details only)
    short_to_code = {}
    for c in comm:
        code = c.get("comm_code")
        for nm in (c.get("leg_building", ""), re.sub(r"^(Joint )?Committee on | Committee$", "", c.get("comm_name", ""))):
            if nm:
                short_to_code[nm.strip().lower()] = code
    def codes_of(text):
        out = []
        for part in re.split(r";", text or ""):
            nm = re.sub(r"\([^)]*\)", "", part).strip().lower()
            if nm in short_to_code:
                out.append(short_to_code[nm])
        return out
    people = []
    for r in legs:
        last = r.get("last name", "").strip()
        if not last:
            continue
        first = (r.get("commonly used name") or r.get("first name") or "").strip()
        ch = (r.get("office code") or "").strip().upper()[:1]
        dist = re.sub(r"\D", "", r.get("dist", "")) or "0"
        roles = {}
        for c in [x for x in (r.get("committee codes") or "").split(";") if x.strip()]:
            roles[c.strip()] = "member"
        for c in codes_of(r.get("committees vice chaired")):
            roles[c] = "vice chair"
        for c in codes_of(r.get("ranking member")):
            roles[c] = "ranking member"
        for c in codes_of(r.get("committees chaired")):
            roles[c] = "chair"
        suffix = (r.get("suffix") or "").strip()
        url = (r.get("URL") or "").strip()
        # Many members list the Legislative Office Building as their address; that isn't a home town.
        at_office = bool(re.search(r"legislative office|capitol", r.get("home street address") or "", re.I))
        town = "" if at_office else (r.get("home city") or "").strip()
        mail = (r.get("email") or "").strip()
        people.append({
            "id": ch + dist.zfill(3),
            "n": " ".join(x for x in [first, last, suffix] if x),
            "ch": ch, "d": int(dist),
            "party": (r.get("party") or "").strip()[:1].upper(),
            "title": (r.get("title") or "").strip(),
            "town": town,
            "phone": (r.get("capitol phone") or "").strip(),
            "email": mail if re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", mail) else "",
            "form": mail if re.match(r"https://", mail) else "",
            "url": url if re.match(r"https?://", url) else "",
            "cm": {c: roles[c] for c in sorted(roles) if c in comm_names},
        })
    people.sort(key=lambda p: (p["ch"], p["d"]))

    mods = [m for m in (http_date(src.modified.get(n)) for n in ("bill_info.csv", "bill_history.csv")) if m]
    leg_mod = http_date(src.modified.get("LegislatorDatabase.csv"))
    return {
        "v": 1,
        "checked": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "stateFiles": max(mods).strftime("%Y-%m-%dT%H:%M:%SZ") if mods else "",
        "source": "Connecticut General Assembly public data files and committee calendars (cga.ct.gov)",
        "session": {"year": year, "opens": opens.isoformat(), "ends": ends.isoformat(), "over": over, "noticeDays": notice_days},
        "next": {"year": nxt, "opens": n_opens.isoformat(), "ends": n_ends.isoformat()},
        "committees": {c: {"name": comm_names.get(c, c), "page": f"{SITE}/{c.lower()}/",
                           "testify": f"{SITE}/aspx/CGATestimonySub/CGAtestimonysubmission.aspx?comm_code={c.lower()}"}
                       for c in WATCH_COMMS},
        "commNames": {c: re.sub(r"^(Joint )?Committee on (.*)$", r"\2 Committee", n) for c, n in sorted(comm_names.items())},
        "counts": {"allBills": sum(1 for r in info if re.fullmatch(r"[HS]B\d{5}", r["bill_num"])), "education": len(bills)},
        "bills": bills,
        "events": events,
        "people": people,
        "peopleAsOf": leg_mod.strftime("%Y-%m-%d") if leg_mod else "",
    }


def same_content(a, b):
    # The state rewrites its files every hour even when nothing in them changed, so the two time stamps
    # don't count as a change. Otherwise this would save a new copy every hour, all year.
    strip = lambda d: {k: v for k, v in d.items() if k not in ("checked", "stateFiles")}
    return strip(a) == strip(b)


def main(argv):
    if len(argv) < 2:
        sys.exit(__doc__)
    out = argv[1]
    folder = argv[argv.index("--from-dir") + 1] if "--from-dir" in argv else None
    feed = build(Source(folder))
    old = None
    if os.path.exists(out):
        try:
            old = json.load(open(out, encoding="utf-8"))
        except ValueError:
            old = None
    if old and same_content(old, feed):
        try:
            age = dt.datetime.now(dt.timezone.utc) - dt.datetime.strptime(old["checked"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
        except (KeyError, ValueError):
            age = dt.timedelta(days=9)
        if age < dt.timedelta(hours=20):
            log(f"no change since {old.get('checked')}; file left as it is")
            return
        log("no change, but the last check is a day old: refreshing the 'checked' time")
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        json.dump(feed, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    s = feed["session"]
    log(f"wrote {out}: session {s['year']}, {len(feed['bills'])} education bills of {feed['counts']['allBills']}, "
        f"{len(feed['events'])} committee events, {len(feed['people'])} legislators")


if __name__ == "__main__":
    main(sys.argv)
