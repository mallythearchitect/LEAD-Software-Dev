# LEAD-Software-Dev · LEAD (the team hub)

LEAD's hub for the whole team: Today, Tasks, People & orgs, Events, Canvass, Letters of support, Bill Watch, Playbook and the rest, shared across LEAD's 7 Connecticut centers.

- **The website** is plain files on GitHub Pages (`lead.thebiggercanvas.com`, set by `CNAME`).
- **Getting in** is **sign-in** with Google, or a one-time link sent by email (Firebase Authentication), then the owner letting that person in. There is no password in front of sign-in (removed Dec 2026). The team password still guards the signers list and each center's door, Wi-Fi and computer codes inside the hub (`js/lock.js` holds only a salted check value; `tools/make_lock.py` makes a new one).
- **The team's data** lives in a Firestore database, not in this repo.
- **The lock** is `firestore.rules`. The site is public code. What each person can see or change is enforced on Google's servers by those rules, whatever the page does.

This repo holds no personal data: no names, phone numbers, addresses or signers. Keep it that way (see "Never commit" below).

## Levels

| Level | Sees | Can change |
|---|---|---|
| Executive | Every center (picks which ones to add up) | Everything in the centers, goals and settings |
| Coordinator | Every center (picks which ones to add up) | Everything in the centers, goals and settings |
| Assistant Coordinator | Their own center | Their center's work |
| Special Assignment | Only the pages the owner picks, for their center | Those pages |
| Canvasser | Canvass and events for their center | Their own shifts and signers |
| Trial (new hires) | Canvasser pages, for a set number of days (30 by default) | Their own shifts and signers |

The **owner** (the first person to claim the hub) sees and changes everything and runs the owner page (`admin.html`). Centers: Hartford (East Hartford), New Britain, Waterbury, Danbury, Bridgeport, New Haven, Norwich.

## How people get in

1. Someone opens the site and signs in with Google (or asks for an email link).
2. If the owner hasn't added them yet, they see "waiting", and their request shows on the owner page.
3. The owner page compares the name on their Google account with the name list and suggests a level and center. The owner lets them in with one tap ("Let in all" does every close match at once).
4. Assistant Coordinators pick their center the first time (once; the owner can change it later). Coordinators and Executives can pick several centers from the account menu.

## Files

| File | What it does |
|---|---|
| `index.html` | The hub page and the sign-in screen. **Built by `tools/split_hub.py`, don't edit by hand.** |
| `js/app.js`, `js/public-data.js` | The hub itself and public reference lists (culture guides, celebrations). Built by the tool. |
| `js/lock.js` | The team-password check for signers and center codes (and the old password screen, no longer shown). Only a salted check value lives here, never the password. |
| `js/gate.js` | Sign-in, waiting and center-picking screens; loads the data the person's level allows, then starts the hub; gives the hub its team pieces (check-ins, the team list, messages, feedback, center codes, the assistant's key). |
| `js/lead-core.js` | Levels, centers, name matching, and a copy of the permission rules used for testing. |
| `js/lead-fb.js` | Talks to Firebase. |
| `js/firebase-config.js` | Which Firebase project to use. These values are meant to be public. |
| `js/demo-data.js` | Made-up demo data for all 7 centers (invented names, 555-01xx phones, example.org emails). |
| `admin.html`, `js/admin.js` | The owner page: waiting list, people, name list, data. |
| `gala.html`, `js/gala.js` | Work the Room, the game for learning the gala guest list. `gala.js` checks sign-in, then gives the game its guest list, saved games and team board from the database. `gala.html` is built by `tools/gala/build_gala.py`, don't edit by hand. |
| `js/gala-game.js` | The game itself. Built by the same tool. It holds no names. |
| `tools/gala/` | The game's source (`src/`) and its build tool. |
| `firestore.rules` | The lock. Paste into Firebase console → Firestore → Rules → Publish after every change. |
| `js/dev/mock-fb.js` | A pretend database for testing on your own computer. Only works on `localhost`. |
| `tools/team-ui.js`, `tools/team.css` | The team home (Campaign, My role, Tools & resources, How LEAD runs), the project board, Calendar with the center switcher and keyholder codes, Settings and Who's who for everyone, the Ask LEAD assistant, and the tutorial (a guided tour that lights up each part and says what feeds it; Tutorial and Give feedback sit in the top bar). Added to `js/app.js` and `index.html` by the build. |
| `tools/bills-ui.js`, `tools/bills.css` | Bill Watch, the hub's page for education bills, hearings, city items and who we know. Added to `js/app.js` and `index.html` by `tools/fold_bills.py`. |
| `tools/fold_bills.py` | Puts Bill Watch into the built hub. Run it after changing either file above. It doesn't need the private hub file. |
| `tools/phone-ui.js`, `tools/phone.css` | Each function as its own app, on a phone and a laptop: the "Where to?" card with a row per app (the sign-in card's look), Meetings and Programming folded into one app, My profile under the person's name, the app's own pages inside an app (bottom buttons on a phone, a row under the top bar on a laptop), and the phone's short hub with quick links. Added to `js/app.js` and `index.html` by `tools/fold_phone.py`. |
| `tools/fold_phone.py` | Puts the phone look into the built hub and writes the short addresses (`events.html`, `programs.html`, `meetings.html`, `canvass.html`, `bills.html`). Run it after changing either file above. It doesn't need the private hub file. |
| `js/switch.js` | The same Apps list as a small button on the pages outside the hub (the gala game, the owner page). |
| `tools/bills/fetch_bills.py`, `.github/workflows/bill-watch.yml` | The scheduled job that pulls the General Assembly's public data files and rewrites `data/bill-feed.json`. |
| `tools/bills/alerts.gs` | Bill Watch alerts: a Google Apps Script that emails people when a hearing is set and before sign-up closes. It runs in the owner's Google account, not on this site. |
| `data/bill-feed.json` | Bill Watch's state feed: education bills, hearings and legislators. Public record only. Written by the job, don't edit by hand. |
| `tools/make_lock.py`, `tools/make_codes.py` | Make a new team-password check value, or scramble a center's door/Wi-Fi/computer codes with the team password (pasted on the owner page). |
| `tools/split_hub.py`, `tools/gate.*` | The build tool and the sign-in screen's markup and styles. |
| `img/` | LEAD's logo, wordmark and icons. |

## The gala game (Work the Room)

A game for learning who is coming to the gala: faces, names, roles and tables. Four games, a career score and a live team board.

- **Where the guest list lives.** In the team database (`gala/roster`), never in this repo. The code in `js/gala-game.js` has no names in it. Photos travel inside the guest list.
- **Turning it on.** The owner, a coordinator or an executive opens `gala.html`, taps **Load the guest list file** and picks the private guest list file (`gala-roster.private.json`). From then on everyone who has been let in can play.
- **The choice at sign-in.** While the game is on, Work the Room is one of the rows on the hub's "Where to?" card, next to a row for every app (see "Each function is its own app" below). `./?hub` goes straight to the hub. A coordinator can take the button away on the game page (? → Guest list → Offer the game at sign-in); the game page keeps working, and the owner always has the button.
- **Changing a table.** A coordinator opens a face on the game page → Seating changed? → Save for everyone.
- **Saved games and the team board.** Each person's saved game follows their account (`galaSaves`, only they can read it). One score line per person (`galaScores`) feeds the team board.
- **Rules.** The three collections above have their own blocks in `firestore.rules`. Publish the rules before the team uses the game. Until then only the owner can use it.
- **Rebuilding.** `python3 -I tools/gala/build_gala.py <this repo folder>` rewrites `gala.html`, `js/gala-game.js`, the icon and the manifest. Add a private guest list file and a private folder outside this repo to also get the one-file version of the game, which has the guest list inside and must stay out of this repo.
- **Trying it offline.** `http://localhost:8766/gala.html?offline&as=owner`, then load a guest list file.

## Bill Watch

The hub's page for the legislative session (Home → Advocacy → Bill Watch). Staff levels only: the owner, executives, coordinators and assistant coordinators.

- **The state side fills itself.** `.github/workflows/bill-watch.yml` runs `tools/bills/fetch_bills.py` every hour on weekdays (twice a day on weekends). It reads the Connecticut General Assembly's public data files (cga.ct.gov → Session Items → Legislative Info Download) and the Education, Higher Education and Children's committee calendars, keeps the education bills, and rewrites `data/bill-feed.json` when something changed. The page reads that file when it opens and every ten minutes after.
- **What counts as an education bill.** Anything the state indexes under charter schools or school choice ("Charter & choice"), anything sent to the Education Committee, and Higher Education or Children's Committee bills that touch schools. The rules are in `classify()` in the fetcher.
- **LEAD's side is the team's.** Which bills are on our list, who owns each, where LEAD stands, testimony, city items (boards of education, councils) and who at LEAD knows which official live in the team database, in the `bills` collection. Nothing of LEAD's is in the feed file or in this repo.
- **Rules.** `bills` has its own line in `firestore.rules` (`staffOnly()`) and in `js/lead-core.js` (`STAFF_ONLY`). Publish the rules before the team uses the page. Until then the bills, hearings and legislators show for everyone on staff, and only the owner can save notes.
- **Legislators.** They come from the state's own list. Home addresses and home phone numbers in that file are never copied; office phone, office email, town and committees are.
- **City items are typed in.** Boards of education and councils have no shared feed.
- **The gala guest list.** Who we know → Local officials → "Bring in the gala guest list" copies names, roles and towns from Work the Room (no photos, no tables). Coordinators and up.
- **Changing it.** Edit `tools/bills-ui.js` or `tools/bills.css`, then run `python3 -I tools/fold_bills.py .` and commit the changed `js/app.js` and `index.html` with them. A full rebuild (`tools/split_hub.py`) runs the same step at the end.
- **Running the job by hand.** GitHub → Actions → Bill Watch refresh → Run workflow. If the state's site is down the job fails and the last good file stays in place.
- **The state's certificate.** cga.ct.gov leaves out its middle certificate, which browsers fetch on their own and scripts don't. The fetcher fetches it the same way browsers do and still checks the chain against the machine's trusted roots (`chain_context()`).
- **Trying it offline.** `http://localhost:8766/?offline&as=coord`, then Home → Advocacy → Bill Watch.

### Bill Watch alerts (email)

`tools/bills/alerts.gs` is a Google Apps Script. It reads the same public feed file once an hour and sends email from the Google account it is installed in. It never touches the team database, so it knows about every education hearing but not which bills LEAD starred.

For each hearing (Education Committee hearings, plus any hearing with a charter or school choice bill) it sends, once each: **Hearing set** (the hour it shows up), **More bills added**, **In 2 days**, **Last call** (the morning before, when sign-up to speak usually closes), and **The day after** (only to the person who installed it, to log what LEAD did). It also sends one note when a charter or school choice bill moves forward.

Set-up is in the comment at the top of the file: paste it into a new project at script.google.com, run `sendTest` (one sample, only to you), then run `turnOn`. It emails only the person who installed it until addresses are put in `SEND_TO`. Those addresses live in that person's copy of the script, never in this repo. `turnOff` stops it. Sending is free; Google caps scripts at 100 recipients a day on a personal account.

## Each function is its own app (phone and laptop)

Each function of the hub is one app: Events, Meetings & programs, Canvassing, Bill Watch, and Tools & resources. An app is a group of the hub's pages (the same groups Home has). Nothing about the data changes: every app reads and saves to the one team database, and `firestore.rules` still decides who sees what.

- **"Where to?"** After sign-in the hub shows the same card the sign-in screen uses: LEAD's logo, the person's name, then one big row with a picture for LEAD (the hub), each app this person can open, and the apps on their own pages (Work the Room while the game is on, the Owner page for the owner). It shows once per browser tab, and it is up before the hub can flash by. A first visit gets the tutorial first and "Where to?" right after it. `js/gate.js` no longer has its own two-choice card: this one card replaced it and kept its look.
- **Meetings and Programming are one app,** "Meetings & programs": one section on Home, one row on "Where to?", one set of pages (Meetings, Programs & videos, Tasks, Calendar, Board of Champions). `phFold` in `tools/phone-ui.js` does it; the pages themselves are untouched.
- **My profile.** A person's own pages (Hours & invoices, notes) are not an app. Their name on "Where to?" opens them, and on a phone they are the first card under **Me**.
- **Today** is part of the LEAD row, not a row of its own. It still opens from Home.
- **Swapping apps.** The same card opens from **Apps**: the first button at the bottom of a phone, the button at the top left of a laptop, and **Swap app** inside an app. It marks where you are.
- **Inside an app.** Only that app shows, in its own color. On a phone the bottom buttons become **Apps**, that app's own pages, and **Me** (an app with more than three pages shows two and **More**). On a tablet or laptop a row under the top bar names the app and lists its pages. The back button at the top left returns to the LEAD hub.
- **The LEAD hub keeps its quick links.** On a laptop Home is as it was, with Meetings and Programming as one section. On a phone it is shorter: today's numbers, a **Quick links** card per app with a chip per page, then this week. The phone's bottom buttons there are **Apps**, **Home**, **Find**, **Me**. The tutorial, feedback, the dark look, check-in, the account menu and sign-out are under **Me**.
- **How it tells a phone from a laptop.** By the width of the screen and nothing else: 700 px or narrower gets the phone look (`PH_MQ` in `tools/phone-ui.js`). It checks again when the width changes, such as when a phone is turned sideways. Nothing is tracked or saved for this.
- **Each app has its own address.** `events.html`, `programs.html`, `meetings.html`, `canvass.html` and `bills.html` open the hub straight into that page after sign-in, with no "Where to?" first. So does any hub address that ends in a page's name, such as `./#bills`. `js/gate.js` notes the name before sign-in tidies the address, and the hub opens it only if that person may see it. An address with `?hub` goes straight to the LEAD hub.
- **Outside the hub.** `js/switch.js` puts the same list of apps on the gala game and the owner page, so there is always a way back.
- **What is remembered.** Only "this tab has already picked", in the browser's own session storage (`lead_dest`). It is gone when the tab closes or the person signs out. Nothing is written to the team database for any of this.
- **Changing it.** Edit `tools/phone-ui.js` or `tools/phone.css`, then run `python3 -I tools/fold_phone.py .` and commit the changed `js/app.js`, `index.html` and short-address pages with them. A full rebuild (`tools/split_hub.py`) runs it for you, after `tools/fold_bills.py`. The pictures on the rows are `PH_ART` in `tools/phone-ui.js`.
- **Trying it offline.** `http://localhost:8766/?offline&as=asst` in a normal window for the laptop look, and in a narrow window (or the browser's phone preview) for the phone look. Open it in a new tab to see "Where to?" again.
- **Not built.** It is still a website: people can add it to their phone's home screen, but it is not in an app store and it does not send phone notifications.

## Testing on your own computer (no Firebase needed)

Serve a copy of the folder and open it with `?offline`:

```bash
python3 -m http.server 8766 --bind 127.0.0.1
```

Then open `http://localhost:8766/?offline&as=owner`. Swap `owner` for `exec`, `coord`, `asst` (add `&center=danbury`), `special` (add `&pages=today,events`), `canv`, `trial`, `expired`, `nocenter`, `pending` or `noowner` to see each level and screen. The owner page is `http://localhost:8766/admin.html?offline&as=owner`. Add `&reset` to start the pretend database over. Nothing is saved anywhere but that browser tab.

On a Mac, if the server hangs when serving from the Desktop, serve a copy from another folder (macOS asks permission before a program can read the Desktop).

## Rebuilding from the single-file hub

```bash
python3 -I tools/split_hub.py "<unlocked hub>.html" <this repo folder> <private folder>
```

It writes `index.html`, `js/app.js` and `js/public-data.js` here, and the hub's own data (research, contacts, signers) as an import file in the private folder, never here. It needs a private file named `personal-patches.json` next to the hub file: the old wording of lines that named one person, which the tool swaps for whoever is signed in. Every patch must match exactly, so a changed hub file stops the tool instead of half-working.

## The assistant (Ask LEAD)

The corner assistant searches the hub, answers quick questions, takes check-ins, messages between teammates, `/feedback` forms and, once the owner pastes an Anthropic API key on the owner page (Data → Assistant), `/inquiry` questions answered by Claude Sonnet from the hub's own data. The key is stored in the team database (`system/ai`), readable only by people the owner let in; set a spending limit on it in the Anthropic console. It is never in this repo.

## Changing permissions

Change `firestore.rules` and the matching functions in `js/lead-core.js` together (the offline test uses the second). Then publish the rules in the Firebase console.

## Never commit

- The unlocked hub file (`LEAD Ops Hub ….html`), any `.json` data or backup, the name list (`.csv`), `personal-patches.json`. The one `.json` that belongs here is `data/bill-feed.json`: public record, written by the Bill Watch job.
- The gala guest list (`gala-roster….json`) and the one-file game with the guest list inside (`Work-the-Room….html`).
- Passwords, the team password, center codes, API keys, phone numbers, or anyone's personal details, including in issues and commit messages.

`.gitignore` blocks the usual ones, but check `git status` before every commit.
