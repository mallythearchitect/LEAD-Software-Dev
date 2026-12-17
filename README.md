# LEAD-Software-Dev · LEAD (the team hub)

> **Paused (Dec 16, 2026).** The hub is not in use, so every page now shows a short "paused" note and Bill Watch's timed runs are off. Nothing in the Firestore database was changed or deleted, and `firestore.rules` is untouched. The full working site is kept in the branch `lead-live-backup-2026-12-16`. To switch the hub back on, restore the files from that branch (`git checkout lead-live-backup-2026-12-16 -- . && git commit && git push`), or ask Claude to "unpause LEAD".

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
| `checkin.html`, `js/checkin.js` | Gala check-in: find a guest by name, see their table, check them in, live on every laptop at the door. The guest list and the check-ins live in the database (`guestList`, `arrivals`), never in the code. |
| `gala.html`, `js/gala.js` | Work the Room, the game for learning the gala guest list. `gala.js` checks sign-in, then gives the game its guest list, saved games and team board from the database. `gala.html` is built by `tools/gala/build_gala.py`, don't edit by hand. |
| `js/gala-game.js` | The game itself. Built by the same tool. It holds no names. |
| `tools/gala/` | The game's source (`src/`) and its build tool. |
| `firestore.rules` | The lock. Paste into Firebase console → Firestore → Rules → Publish after every change. |
| `js/dev/mock-fb.js` | A pretend database for testing on your own computer. Only works on `localhost`. |
| `tools/team-ui.js`, `tools/team.css` | The team home (Campaign, My role, Tools & resources, How LEAD runs), the project board, Calendar with the center switcher and keyholder codes, Settings and Who's who for everyone, the Ask LEAD assistant, and the tutorial (a guided tour that lights up each part and says what feeds it; Tutorial and Give feedback sit in the top bar). Added to `js/app.js` and `index.html` by the build. |
| `tools/bills-ui.js`, `tools/bills.css` | Bill Watch, the hub's page for education bills, hearings, city items and who we know. Added to `js/app.js` and `index.html` by `tools/fold_bills.py`. |
| `tools/fold_bills.py` | Puts Bill Watch into the built hub. Run it after changing either file above. It doesn't need the private hub file. |
| `tools/phone-ui.js`, `tools/phone.css` | Each function as its own app, on a phone and a laptop: the "Where to?" card with a row per app (the sign-in card's look), Meetings and Programming folded into one app, My profile under the person's name, the app's own pages inside an app (bottom buttons on a phone, a row under the top bar on a laptop), and the phone's short hub with quick links. Added to `js/app.js` and `index.html` by `tools/fold_phone.py`. |
| `tools/fold_phone.py` | Puts the phone look into the built hub and writes the short addresses (`events.html`, `programs.html`, `meetings.html`, `canvass.html`, `bills.html`). Run it after changing either file above; it then runs `tools/fold_tune.py`, which has to come last. It doesn't need the private hub file. |
| `tools/tune-ui.js`, `tools/tune.css` | The tune-up (Dec 3, 2026): the Central hub name, one calendar (Day, Week, Month) for meetings, programs and approved events, calendar files (.ics) in and out, the Relatability score page, readiness steps that can be added or removed, and where a submitted thing goes. Added to `js/app.js` and `index.html` by `tools/fold_tune.py`. |
| `tools/fold_tune.py` | Puts the tune-up into the built hub, last, and writes the bigger-text rules from the sizes in the page's own styles. Run it after changing either file above. `tools/fold_bills.py` and `tools/fold_phone.py` run it for you. It doesn't need the private hub file. |
| `js/vendor/pdf.min.mjs`, `js/vendor/pdf.worker.min.mjs` | PDF.js 4.10.38 (Mozilla, Apache 2.0 licence in `js/vendor/pdfjs-LICENSE.txt`), the legacy build. Loaded only when someone uploads a PDF on the Relatability score page, to read its words on their own device. |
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

## Gala check-in (checkin.html)

The door at the gala: each check-in laptop opens `checkin.html` (or picks **Gala check-in** on "Where to?"), signed in with its own LEAD account.

- **Finding a guest.** Type part of a name ("mar lop" finds Maria López; accents and apostrophes don't matter; a table number finds that table). Enter opens the top match; Enter again checks them in. The welcome shows their table big, then the search clears for the next guest. Typing a letter during the welcome starts the next search.
- **Live, no refresh.** Every laptop listens to `arrivals/` in the database. A check-in on one shows on all of them in about a second: the count, the "Just arrived" strip, the guest's row, and their card if it is open ("Already checked in at 6:42 by Marcela"). Each guest has one record (`arrivals/{guest id}`), so a guest is never counted twice. With Wi-Fi, a check-in is a look-then-save in one step on the database (`claimArrival`): if two laptops tap the same guest at the same moment, the second is told "Marcela just checked them in on another laptop" instead of showing the welcome. If the Wi-Fi drops (or the database takes over 4 seconds), the light turns red and check-ins are saved on that laptop and sent when it is back (the page must stay open until then); in that state the double-tap check can't run.
- **The guest list.** The owner, a coordinator or an executive taps **Guest list**, then picks the Google Sheet downloaded as a .csv (File → Download → Comma-separated values), or pastes the copied cells. It finds the name and table columns (First + Last works too) and up to four more columns to show on the card; they can be changed before loading. The sheet itself is never touched. Loading again replaces the list on every laptop live; check-ins stay with each guest because a guest's id comes from their name, so fix spellings before gala night, not during.
- **+1s.** A +1 is a guest of their own, at the same table, marked "+1 with" the guest they came with, so they are counted once and can arrive on their own. On the list a +1 sits right under their guest, indented, as one party; searching either name shows the whole party. A +1 added at the door is stored as "Name (+1 with Guest)" and linked to that guest the same way. The guest's card shows their +1s: **Check in (name) + 1** checks in everyone in the party not here yet; **Only (name) for now** leaves the +1 for later. Searching the guest's name also finds their +1. **+ Add a +1 at the door** adds an unlisted +1 as a walk-in at the guest's table. **+ Add a guest** (next to Names and Tables, always there) adds an unexpected visitor with their table and, if they brought one, their +1, and checks them in. In the sheet, a +1 column can hold a name (or names split by ; or ,), "yes", or a number of unnamed +1s ("Guest of …"); pick it under "+1s" when loading. The stored list keeps a fifth field on each +1: the id of the guest they came with.
- **Who can do what.** Anyone let in can check a guest in or undo a check-in, once check-in is open (loading a list opens it; **Close check-in** shuts it). Levels that only get Work the Room on the hub get Gala check-in too. Only the owner, coordinators and executives add a guest or a +1 at the door, change a table, load the list, open or close it, and **Clear every check-in** (do this after the training). **Download who came** saves a .csv of everyone with the time and who checked them in.
- **Turning it on (owner, once).** Publish the new `firestore.rules` (the `guestList` and `arrivals` blocks) in the Firebase console. Until then the page says the database doesn't allow it yet.
- **Trying it offline.** `http://localhost:8766/checkin.html?offline&as=owner`, then Guest list → paste a few rows. `as=canv` shows a non-coordinator's view in the same tab.

### The database enforces who can do what at the door (Dec 12, 2026)

The page hides adding guests, +1s and table changes from staff (Dec 10). The database now refuses them too, so an old copy of the page or a request sent around the page can't do them.

- **`guestList/seats`** (seat changes): owner, coordinators and executives only. The rule that let any signed-in team member write it is gone.
- **`arrivals/`** (check-ins): anyone let in can still check a guest in or undo it. Only the owner, coordinators and executives can start a record with the walk-in fields (`walkin`, `name`, `table`) or change them. A walk-in's record keeps the table they were added at; a later move lives in `guestList/seats`.
- **To make it live:** publish `firestore.rules` in the Firebase console (Firestore → Rules → paste → Publish). Merging alone doesn't change the database.

### Tables tab, safe list updates and downloads (round 5, Dec 10, 2026)

- **Table tracker.** The **Tables** tab has a floor map laid out like the sheet's *Editable Floor Plan* tab (stage, blue carpet, entry), and a list view. Each table shows seats, seated, here, expected and open, and whether it has room, is full or is overcrowded. A guest who hasn't arrived still holds their seat. Filters: open seats, full, overcrowded, few here, holds. Tap a table to see who's there and seat someone.
- **Seating.** Only the owner, coordinators and executives seat a walk-in, an added +1 or a guest with no table, move a seated guest (with their party), release a seat, change a table's seats and add a table (since Dec 10; the database enforces it since Dec 12). Seating at a full table asks first. A seat change is one database transaction that counts the table again, so two laptops can't both take the last seat. Seat changes live in `guestList/seats`, apart from the list, so loading the sheet again never undoes them. Offline, the page says counts may be out of date and seats can't be changed (check-ins still work).
- **Loading the sheet (merge, not replace).** Guest list → pick the planning sheet downloaded as **.xlsx** (the *Editable Floor Plan* tab is read table by table, wherever the tables sit on it), a .csv, or pasted cells. Before anything is saved you see: new, updated, no change, need a look, not in this file (kept). Names keep a fixed id (new guests get a random one; ids already loaded stay), so a corrected spelling, a reordered sheet or two people with one name can't move a check-in to someone else. Close matches and names listed twice are never merged on their own: each waits for "same person", "add as new" or "leave it out". Nobody is deleted. Check-ins, walk-ins and +1 links aren't touched. The save checks the list again and stops if another laptop changed it (you see the summary again); a failed save changes nothing. Replacing the whole list is owner-only and needs typing REPLACE.
- **Downloads.** Guest list → Download who came: Excel (Guests, Event summary, Tables) or .csv, for everyone, guests who came, guests who haven't arrived, or one table. It warns when this laptop has check-ins still sending. Only the owner, coordinators and executives see it. The files hold guest names: keep them on LEAD's drives, never in this repo.
- **Database.** New documents `guestList/tables` (seats, names and floor-plan places of the tables) and `guestList/seats` (seat changes at the gala). Guest rows gain a sixth item with flags (hold, nominee, unnamed +1); older pages ignore it. `guestList/seats` is written by the owner, coordinators and executives only.
- **Tests.** `node tools/gala/seating-test.mjs` (the seating engine with made-up guests). `node tools/gala/make-test-plan.mjs /tmp/test-floor-plan.xlsx 21`, `node tools/gala/make-test-plan.mjs /tmp/test-floor-plan-v2.xlsx 22`, then `python3 tools/gala/checkin-browser-test.py` (clicks through the page offline). Code: `js/seating.js` (reading the sheet, merging, counting, Excel files), `js/checkin.js`, `js/lead-fb.js`, `js/dev/mock-fb.js`.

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

- **"Where to?"** After sign-in the hub shows the same card the sign-in screen uses: LEAD's logo, the person's name, then one big row with a picture for the **Central hub**, each app this person can open, and the apps on their own pages (Work the Room while the game is on, the Owner page for the owner). It shows once per browser tab, and it is up before the hub can flash by. A first visit gets the tutorial first and "Where to?" right after it. `js/gate.js` no longer has its own two-choice card: this one card replaced it and kept its look.
- **Meetings and Programming are one app,** "Meetings & programs": one section on Home, one row on "Where to?", one set of pages (Meetings, Tasks, Calendar, Board of Champions). `phFold` in `tools/phone-ui.js` does it. Programs is no longer a page of its own: programs sit on the calendar (see "The tune-up" below), and `programs.html` opens the center calendar.
- **My profile.** A person's own pages (Hours & invoices, notes) are not an app. Their name on "Where to?" opens them, and on a phone they are the first card under **Me**.
- **Today** is part of the Central hub row, not a row of its own. It still opens from Home.
- **Swapping apps.** The same card opens from **Apps**: the first button at the bottom of a phone, the button at the top left of a laptop, and **Swap app** inside an app. It marks where you are.
- **Inside an app.** Only that app shows, in its own color. On a phone the bottom buttons become **Apps**, that app's own pages, and **Me** (an app with more than three pages shows two and **More**). On a tablet or laptop a row under the top bar names the app and lists its pages. The back button at the top left returns to the Central hub.
- **The Central hub keeps its quick links.** On a laptop Home is today's numbers, the calendar, then a section per app. On a phone it is shorter: today's numbers, the calendar, then a **Quick links** card per app with a chip per page. The phone's bottom buttons there are **Apps**, **Home**, **Find**, **Me**. The tutorial, the dark look, check-in, the profile menu and sign-out are under **Me**. Feedback is in the Ask LEAD button.
- **How it tells a phone from a laptop.** By the width of the screen and nothing else: 700 px or narrower gets the phone look (`PH_MQ` in `tools/phone-ui.js`). It checks again when the width changes, such as when a phone is turned sideways. Nothing is tracked or saved for this.
- **Each app has its own address.** `events.html`, `programs.html`, `meetings.html`, `canvass.html` and `bills.html` open the hub straight into that page after sign-in, with no "Where to?" first. So does any hub address that ends in a page's name, such as `./#bills`. `js/gate.js` notes the name before sign-in tidies the address, and the hub opens it only if that person may see it. An address with `?hub` goes straight to the Central hub.
- **Outside the hub.** `js/switch.js` puts the same list of apps on the gala game and the owner page, so there is always a way back.
- **What is remembered.** Only "this tab has already picked", in the browser's own session storage (`lead_dest`). It is gone when the tab closes or the person signs out. Nothing is written to the team database for any of this.
- **Changing it.** Edit `tools/phone-ui.js` or `tools/phone.css`, then run `python3 -I tools/fold_phone.py .` and commit the changed `js/app.js`, `index.html` and short-address pages with them. A full rebuild (`tools/split_hub.py`) runs it for you, after `tools/fold_bills.py` and before `tools/fold_tune.py`. The pictures on the rows are `PH_ART` in `tools/phone-ui.js`.
- **Trying it offline.** `http://localhost:8766/?offline&as=asst` in a normal window for the laptop look, and in a narrow window (or the browser's phone preview) for the phone look. Open it in a new tab to see "Where to?" again.
- **Not built.** It is still a website: people can add it to their phone's home screen, but it is not in an app store and it does not send phone notifications.

## The tune-up: Central hub, one calendar, relatability score (Dec 3, 2026)

Changes asked for after the team used the apps. All of it is in `tools/tune-ui.js` and `tools/tune.css`, except the profile menu, which is in `js/gate.js`.

- **Names.** The hub's own row is **Central hub**. Events is **Find events near me** (a magnifying glass), then **See approved events**, then **Relatability score** (it was Proposals). Change them at the top of `tools/tune-ui.js` (`TITLES`), and the short phone labels in `PH_SHORT` in `tools/phone-ui.js`.
- **Two pages stopped being pages.** Event readiness opens only from an approved or upcoming event (**Start readiness**); its back button returns to See approved events. Programs sit on the calendar. `PH_HIDE` in `tools/phone-ui.js` keeps both out of the page lists; `go()` sends an old link to the right place.
- **The calendar.** One calendar with **Day**, **Week** and **Month** views shows the team's meetings, programs (the center's own, plus any added), approved events, and items only the person sees. It is on the Central hub above the apps, on the Meetings page, and on My role. Tap a day to open it. **+ Add** makes a meeting or a "Program or class" (saved with the meetings, marked `kind: "program"`).
- **Today's numbers count from the calendar.** "Meetings today" and "Programs today" are what the calendar holds for today (`tuItemsOn`). The center's own program list (`CTR.months` in the hub file) only goes as far as the months loaded into it, so a month that isn't loaded shows no center programs until they are added or the hub file is updated.
- **Calendar files (.ics).** **Calendar file** on the calendar reads a file saved from Google, Outlook or Apple Calendar (repeats, time zones, all-day items, cancelled and moved ones). The person picks who sees the items: **Only me** (kept in that browser, `lead_cal_me:<email>`, never sent anywhere), **My team, as meetings**, or **My team, as programs** (saved to the team's meetings; a warning says everyone at the center will see them). It reads from a week back to 180 days ahead, 300 items at most. "Remove" takes back what that person added from a file. **Download LEAD's calendar** hands back a file for a person's own calendar app. A calendar *link* cannot be read from a web page (the other site blocks it), so it is always a file.
- **No "Do now".** My role is one section after another: my day, the calendar, tasks, mine. The Today page keeps "Call next".
- **Video tracking is off.** The Programs page with its video counts is gone. The old records are still in the database; nothing was deleted.
- **Relatability score.** One **Upload** button (PDF, Word .docx, text), or paste a link or the words. The hub reads the file on the person's own device and scores it out of 16 by LEAD's rubric (the same eight parts and bands the proposal meter used: `PROP_Q`, `propScore`), with one plain reason per line that quotes the words it found (`tuScoreText`). A person can change any line's 0, 1 or 2. It is a first read by rules, not a judgment: it flags political or selling words for a person to check. Nothing is sent to an outside AI service. A link is tried first; most sites block it, and the page then asks for the words and keeps the link.
- **Submit goes to the coordinators.** A submitted readiness checklist or relatability score is sent as a message to the people in `TU_ROUTE` at the top of `tools/tune-ui.js` (`{ready:["coord"],score:["coord"]}`, by level), and logged in Activity. To route differently, change the levels there, or set `routes` in the team settings document (for example `{"score":["coord","exec"]}`).
- **Readiness steps.** The standard steps are Kelly's checklist. For one event a step can be removed (**Remove**, and **Put back**) and a step can be added under any of the six parts (**+ Add a step**, saved on that event's checklist as `extra`). Added steps count toward the percent and appear in "Copy full checklist".
- **A lighter top bar.** The View switch, **Centers to show** (now one drop-down with a tick per center) and the green **Saved for the team** light moved into the profile menu (tap your name). The Give feedback button left the bar; feedback is in the **Ask LEAD** button at the bottom right. The top search shows only on the two pages where it filters a list (Find events near me, People & orgs); Home keeps its own big search.
- **Bigger text.** `tools/fold_tune.py` reads every text size in the page's styles and restates it bigger (about 14% for text up to 16 px, less above that, nothing under 13 px). The hub's own styles are not edited. Change `SCALE` in that tool and run it again to make text bigger or smaller.
- **Changing it.** Edit `tools/tune-ui.js` or `tools/tune.css`, then run `python3 -I tools/fold_tune.py .` and commit the changed `js/app.js` and `index.html` with them.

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
