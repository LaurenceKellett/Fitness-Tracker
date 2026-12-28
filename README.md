# Fitness Tracker

A personal fitness dashboard connected to Strava. Built on Cloudflare (Worker + Pages), with a single-file frontend and an AI-generated monthly summary powered by Workers AI.

---

## Architecture

```
Strava API
   │
   ▼
Cloudflare Worker  (activities-api.lk-ff7.workers.dev)
   OAuth · activity fetch · gear lookup · GPS privacy · KV cache · AI summary
   │
   ▼
Cloudflare Pages   (activities-5z4.pages.dev)
   index.html — all UI, charts, map, filtering
   │
   ▼
Browser
```

The Worker holds all secrets and does all the heavy work. The Pages frontend is a static file that calls one endpoint and renders everything client-side.

---

## Files

| File | Purpose |
|------|---------|
| `worker.js` | Cloudflare Worker — OAuth, Strava fetch, GPS privacy trimming, KV caching, AI summary, Zwift Routes proxy, and the scheduled Strava → Notion Training Log sync |
| `index.html` | Dashboard frontend — all CSS, HTML, and the app's own JS |
| `garmin.js` | Reads the owner's Garmin health numbers (sleep, HRV, resting HR, steps) and activities, back to 2013, for the admin-only `/health` (see **Recovery (Garmin)**) |
| `weekly.js`, `jmap.js` | The Tuesday email: what it says, and sending it through Fastmail (see **Weekly email**) |
| `yearly.js` | The 31 December email: the Look back is ready to post (see **Look back email**) |
| `calendar.js` | Planned Zwift rides ↔ Google Calendar, both ways (see **Google Calendar sync**). Imported by `worker.js`; imports `calc.js` for the route estimates |
| `calc.js` | The pure derivations and formatters, split out of `index.html` so they can be unit-tested. Loaded as a classic script before the inline one, so its top-level declarations share the same global scope and every existing call site works unchanged |
| `review.js` | The Look back tab: the cards, the story player and the pictures. Fetched the first time it is wanted (see **Look back**) |
| `sw.js` | Service worker — caches the app shell and the two CDN libraries so the dashboard opens offline |
| `manifest.webmanifest`, `icons/` | Web app manifest and icons, so it installs to a phone home screen |
| `test/calc.test.js` | Vitest unit tests for `calc.js` |
| `test/calendar.test.js` | Unit tests for the calendar sync's decisions, and the 15-minute cron end to end against a stubbed Google and Notion |
| `test/together.test.js`, `test/notes.test.js` | Everything Garmin and Strava say together (load, shoes, recovery, builds, targets, dips, the backup), and the notes record and diary lookup through the Worker |
| `test/garmin.test.js`, `test/weekly.test.js`, `test/yearly.test.js` | The Garmin reads against a stubbed Garmin, and the weekly email: what it says, when it goes (against a stubbed Fastmail), and that it needs the key |
| `test/smoke.mjs` | Playwright smoke test — boots the real page against a stubbed Worker and drives every tab |
| `.github/workflows/test.yml` | Runs both suites on every push |
| `wrangler.toml` | Wrangler config for the Worker |
| `.github/workflows/deploy-worker.yml` | Auto-deploys the Worker to Cloudflare on every push that touches `worker.js`, `calendar.js`, `garmin.js`, `weekly.js`, `yearly.js`, `jmap.js`, `calc.js` or `wrangler.toml` |
| `activities.csv` | **Not committed** (in `.gitignore`) — personal Strava export, never goes to GitHub |

---

## Running the tests

```bash
npm install
npm test          # Vitest — the pure functions in calc.js
npm run smoke     # Playwright — boots index.html in Chromium against a stubbed Worker
```

`npm test` is fast and needs nothing but Node. `npm run smoke` drives a real browser: it
serves the repo over HTTP, stubs the Worker's `/activities` response, opens every tab, and
fails on any script error. Chart.js and Leaflet are served as small stubs rather than
fetched from their CDNs — what is under test is this repo's own lifecycle (that the
libraries load on demand, that a filter change updates charts rather than rebuilding them,
that the map mounts when its tab opens), not the libraries themselves. Set `CHROMIUM_PATH`
to use a Chromium already on the machine instead of Playwright's own download.

The browser suite is in parts (`main`, `errors`, `keys`, `garmin`, `zwift`, `offline`,
`touch`, `motion`, `days`), each with its own browser context. `npm run smoke -- touch` runs one, and several
can run side by side in separate processes. With no names it runs them all, as CI does.

---

## Scope controls

The period control takes **All time**, a **calendar year**, or one of three **rolling
windows** — last 30 days, last 90 days, last 12 months. They occupy the same slot and the
same URL parameter (`?year=30d`), because only one of them can be true at a time. The
calendar year is usually the wrong window for training — nothing about your form resets on
January 1st — so the rolling windows are there for the question you actually have.

Tabs that ignore the period (Records, Map) say so in the scope line beneath the header,
exactly as before.

---

## Offline and installability

Two independent layers:

- **Activity data** is mirrored into `localStorage` on every successful load, so a failed
  fetch still renders the last-known numbers with an inline "showing the last data saved on
  this device" strip rather than an empty page.
- **The app shell** (`index.html`, `calc.js`, `review.js`, icons, and the two CDN libraries) is cached by
  `sw.js`, so the page itself opens without a network. The shell is network-first — a stale
  copy never wins while the network is up — and the libraries are stale-while-revalidate, as
  are the gear pictures, which can change under the same filename.

The Worker API is deliberately **not** cached by the service worker. Activity data already
has its own cache with its own freshness rules, and a second invisible copy at the network
layer would make "why am I seeing yesterday's numbers" unanswerable.

A load failure is always visible: the dashboard reports the status it got back and offers a
retry, rather than sitting on "Syncing…" forever.

### The on-device copy

Every successful pull is written to `localStorage` under `fitness_dashboard_v1`, so the
data the page falls back to offline is always the newest that has ever reached the device.

That write used to be a single attempt in a try/catch. `localStorage` is a few MB per
origin and a long history with a route polyline on every activity goes past it, so the
attempt would throw `QuotaExceededError`, get logged to a console nobody has open, and
leave a months-old entry sitting there as "your offline data" — a fallback that is
out of date precisely on the histories big enough to care about.

It degrades rather than failing now. Polylines are by far the largest field and only the
Map tab reads them, so they go first and the numbers every other tab is built from
survive. Each step is tried in turn until one fits: the whole envelope, then routes for
the last 300 activities only, then no routes, then the newest 2,000, then the newest 500.
Whatever it settles on is recorded on the entry as `partial`, and if the network is then
dead the inline offline message says which — "Showing the last data saved on this device
(routes not cached)". If nothing fits at all the stale entry is **deleted**: an offline
page that says it has nothing is more use than one showing last spring's totals as though
they were current.

---

## Settings

Units, theme, refresh and the Strava profile link all sit behind **one button** in the
header. They were five separate controls in a 30px strip that was already colliding with
the tab row on a phone, and none of them is navigation — they are preferences and
utilities, so they belong behind a single affordance. It opens as a popover anchored to the
button on a desktop and as the same bottom sheet the scope control uses below 640px.

### Refreshing from Strava

A full pull is a couple of dozen requests and can take a minute, and a minute of
"Refreshing…" with nothing moving reads as hung. The Worker now narrates the pull: as it
works it writes its stage to KV — signing in, fetching activities (page *n* of about *m*,
so many so far), looking up gear, reading heart-rate zones, saving — and how long the last
pull took, which is the only honest basis for an estimate. While a load is in flight the
page asks `GET /refresh-status` every second and a half, grows a two-pixel ink line along
the top of the window (fetching takes the bulk of the time, so it takes the bulk of the
line, paced by page), and says in words where the pull has got to and roughly how long is
left, in the header and beside the Refresh row in the menu. The same applies to the first
load of a session when the Worker's cache has expired and it has to pull before it can
answer. If the status cannot be fetched the load carries on exactly as before, with a plain
"Syncing…"; a record left by a run that died more than ten minutes ago is ignored.

### Rearranging a tab

**Settings → Rearrange this tab** turns editing on for the tab you are already looking at.
It is not a separate list screen: you move the real panels, in the real layout, so the
arrangement you are looking at while you drag is the one you get when you press Done. What
changes is that every panel collapses to a title row for the duration.

It works on **Summary, Charts, Records, Social, Gear, Map and Mex**. The rest are one thing
each — Heatmap is a calendar, Log and Zwift are a table with its own controls — and there is
no arrangement of one box, so the menu row is disabled on those and says why rather than
letting a press be how you find out. A few things stay pinned deliberately: the Records year
bar and the Map itself are navigation, and the Gear staleness warning is a notice you should
not be able to bury.

That collapse is the whole feature. A chart card is 300–400px tall and the tab is five
screens long, so dragging the last chart to the top at full height is a four-screen drag on a
phone and a scroll-chase on a desktop. Collapsed, all sixteen charts fit in one or two
screens and every move is a short one.

Three ways to move a card, because a drag is the obvious one and the worst one to be stuck
with: drag it, press the ▲/▼ buttons on it, or focus it and use the arrow keys. Each move is
announced to a screen reader with its new position. The buttons at the ends of the list are
disabled rather than silently inert.

**Two concepts, and only two.** A *zone* is a container that holds movable things and
carries `data-zone`; a *panel* is a movable thing inside one and carries `data-panel`. A tab
may have one zone (the tab element itself) or several — Charts has three, one per section,
so a chart can be moved between Volume and Intensity and still be found again. The same
engine dresses a chart, a stats grid, a table and a list identically, because the CSS keys
off `[data-panel]` rather than off any one component's class.

The compact title on each tile is **injected**, not revealed from inside the panel: a chart
card has a `.chart-title`, a summary panel has a section heading, a hero card has neither.
One injected label is the only version that reads the same everywhere.

Several tabs rebuild their panels on every render and **Mex replaces its whole tab**, so the
saved order is re-applied at the end of `renderAll()` rather than once at boot — applied only
once it would survive until the first filter change and no longer.

There is exactly **one order** per zone, not one per breakpoint. The desktop grid is two columns and
the phone grid is one, but both read the same sequence — the grid decides the shape, the
saved list decides the sequence, and the hit test asks the grid how many columns it has
rather than keeping a second code path in step. Sections (Volume, Intensity, Habits) stay
put and keep their meaning; a card walked off the end of one lands at the start of the next,
so cross-section moves work without the headings becoming lies.

To make any of that possible the Charts tab is **one grid per section**, not one grid per
row. Rows used to be fixed — "Rolling 12 Months and Activity Mix, in that order, on a line of
their own" — and a fixed row cannot be reordered without first deciding what happens to the
card sharing it. Now each card declares `span-full` or half and the section flows. The
rendered layout is unchanged; only who owns the rows is.

The order **follows you between devices.** Every save is stamped and pushed to the Worker
(`PUT /prefs`, one KV record — see *Worker API routes*); at boot the page pulls it and the
newer stamp wins outright. There is nothing to merge: what is synced is a single ordering per
zone, so two devices disagreeing means the more recent arrangement is the one that was meant.
`localStorage` is still what renders — the page never waits on the network to draw itself in
order, and a dead Worker leaves you with your local order rather than an error. A layout saved
before syncing existed seeds an empty server on its first load, so nothing has to be moved
again just to get it onto the phone.

Order is saved to `localStorage` under `fitness_layout_v1` as the panel keys of each zone —
by key rather than index, so adding a panel in a later release does not renumber a saved
order; a panel the saved order has never seen is slotted in at its default position. Saving
one tab **merges** rather than replaces, so rearranging Summary cannot wipe what you set on
Charts. An order saved under the old charts-only key is migrated on first read rather than
being quietly reset. **Reset** clears the current tab only — it sits on the bar you are
editing with, so it means "put this tab back", not "put everything back". A chart the current sport filter hides (Activity Mix on a single sport,
Pace against distance on anything but runs) is shown greyed and dashed while reordering, so
it can still be placed.

### Theme

Three explicit choices rather than a button that cycles: a cycling control never tells you
what the other states are, and "follow the system" is not a state anyone guesses is hiding
behind a sun icon. The choice is stamped on `<html>` by a tiny inline script in `<head>`,
before any stylesheet resolves, so an explicit dark choice never flashes light first.
Everything below that is token overrides — no rule in the sheet knows which theme it is in.

The same goes for JS. Sport colours, their soft backgrounds, the standing chips and the
chart grid and tick colours are all read back out of the cascade (`palette()`, `cssVar()`)
rather than kept as a second copy in script. There is one definition of each colour and it
is the one the theme swaps; the cache is dropped whenever the theme changes.

---

## Dashboard tabs

| Tab | What it shows |
|-----|---------------|
| Summary | Leads with the present tense — this calendar week's hours (Monday to today) against the same point in your last four weeks, with the rolling 7-day/28-day load chart beside it; then the same week in distance with its own rolling chart and a per-sport split of the week so far; a one-line read across load/year/sport; cumulative distance — or time, or activity count, switchable on the card — against the same day last year; consistency over the last 12 weeks; and a per-sport row. Career totals sit on one line at the bottom. Then activity breakdown, year-by-year table, location pills, top gear and recent activities (see below) |
| Look back | Whatever the header is on (a year, every year, or the last 30 days, 90 days or 12 months), as a set of cards: played as a story, or saved as Instagram pictures one by one or all together (see **Look back**) |
| Map | Route heatmap — all GPS routes rendered as semi-transparent polylines on a dark basemap, coloured by sport type — plus **route replay** and **Ground covered** (see below) |
| Charts | Three sections. **Volume** — training load, cumulative against last year, monthly distance, rolling twelve months, activity mix, elevation. **Intensity** — heart-rate zones, effort, pace against distance, pace at the same heart rate, whether riding helps your running, power, cadence. **Habits** — regular routes, time of day, moving vs stopped, race day. Training load can count hours or effort. **Volume** ends with *What was going on* and, with the key, **Recovery**, **Performance** and **Running** follow; **Intensity** has the marathon-build comparison |
| Heatmap | GitHub-style activity calendar, coloured by the sport you spent most time on each day, with every prior year listed beneath |
| Records | A hero row of records that stand clear, then per-sport tables with a Standing column, then all-time totals (see below) |
| Mex | Mex score — the ladder of whole-unit distance buckets, the first gap, which gaps are worth most, and the distance distribution the ladder reduces to a yes/no (see below) |
| Eddington | Eddington number — the curve the figure comes from, what each of the next five steps actually costs in qualifying days, each year counted on its own, and a per-sport breakdown. Switchable between counting by day and by activity (see below) |
| Social | One count of who you train with, the named partners as a table, and the solo-vs-company chart (see below). Anyone you have not been out with in the last six weeks — Occasional and Lapsed alike — is folded into one collapsed group at the foot of the table, so the people you actually train with are not pushed off the screen by a long tail. The group opens by itself when nobody is current, and remembers its state across re-renders |
| Gear | Bike and shoe mileage, shelved by kind, with each pair's life drawn out and a wear bar held to the pairs you have already retired (see below) |
| Data check | Readings, names and copies that look wrong. There only with the admin key, and only while there is something on it (see **Garmin and Strava together**) |
| Activity Log | Searchable, sortable full activity table, with a Filter button for type, dates, distance, time taken, climbing, speed, heart rate, time of day, gear, day of the week, races and more (see **Filtering the log**) — including max heart rate, sortable, with readings above 200 bpm flagged so a bad strap reading can be found |
| Zwift Routes | Live two-way view of the "Zwift Routes" Notion database, grouped by map. Route catalog (name, map, distance, elevation, links) is read-only, managed in Notion; Status/Date completed/Time can be edited from the app and are written straight back to Notion |

---

## GPS privacy

Handled server-side in the Worker, around any configured home location. **Two radii, because they protect different things:**

| | radius | what it does |
|---|---|---|
| **draw** | `HOME_EXCLUSION_M`, default **100 m** | Every GPS point inside it is dropped from the polyline — start, end, or a mid-route pass-through — and the route splits into separate segments where needed. This is the gap you actually see at each end of a drawn line. |
| **snap** | fixed **¼ mile** | The start coordinate is reported from the home zone centre at 3 decimal places (~100 m) rather than your exact door, and `near_home: true` is set so the frontend keeps that activity out of the location pills. |

They were one radius of ¼ mile until October 2026, which is **402 m off each end of every route**. That is invisible on a long run and ruinous on a short walk: a dog walk that loops a few hundred metres from the door had every one of its points inside the zone, so the whole thing was dropped and the day drew no line at all. The draw radius came down to 100 m; the snap radius stayed where it was, because it hides one coarse coordinate and costs nothing to keep generous.

`HOME_EXCLUSION_M` is clamped to 50–5000 m and anything unreadable falls back to 100. A typo parsing as 0 would put the line back on the doorstep; a huge one would quietly delete every route.

**Changing it only takes effect on the next full sync.** `fetchAllActivities` re-reads every activity from Strava and rewrites the whole KV envelope, so a refresh reprocesses the back catalogue with the new radius — old walks are redrawn too, not just new ones.

**Strava's own privacy zones are upstream of all of this.** If a zone is set in Strava, Strava truncates `summary_polyline` before this Worker ever sees it, and no setting here can recover those points. If walks still look over-trimmed after a resync, that is where to look.

Home coordinates are stored as **Cloudflare Worker secrets** and never committed to GitHub. `tests/home-privacy.test.js` covers both radii, the clamping, and which radius each call site asks for.

---

## Cloudflare setup

### Worker secrets

Set these in the Cloudflare dashboard under **Workers & Pages → activities-api → Settings → Variables and Secrets** (use the Secret type):

| Secret name | Description |
|-------------|-------------|
| `STRAVA_CLIENT_ID` | Strava app client ID |
| `STRAVA_CLIENT_SECRET` | Strava app client secret |
| `STRAVA_REFRESH_TOKEN` | Obtained via the `/auth` → `/callback` OAuth flow (see below) |
| `HOME_LAT_1` | Latitude of home location 1 |
| `HOME_LNG_1` | Longitude of home location 1 |
| `HOME_LAT_2` | Latitude of home location 2 (optional) |
| `HOME_LNG_2` | Longitude of home location 2 (optional) |
| `HOME_LAT_3` … `HOME_LAT_5` | Additional home locations (optional) |
| `HOME_EXCLUSION_M` | How much of a route to cut away near home, in metres. A plain variable, not a secret. Optional; 100 by default, clamped to 50–5000 |
| `HOME_LNG_3` … `HOME_LNG_5` | Corresponding longitudes |
| `ADMIN_KEY_<DEVICE>` | One key each, e.g. `ADMIN_KEY_PHONE`. The preferred way: see **Who may do what** |
| `ADMIN_KEY` | Alternatively one or more keys, comma-separated and optionally labelled (`phone:abc…,laptop:def…`; make each with `openssl rand -hex 24`). The Worker is public and so is this repository, so every route that writes, spends Strava's rate limit or shows raw Strava data wants one of these in an `X-Admin-Key` header; see **Who may do what**. Unset, those routes answer 503 rather than open |
| `ALLOWED_ORIGINS` | Optional plain variable: comma-separated web addresses allowed to read from the Worker in a browser. Defaults to `https://activities.laurencekellett.co.uk`, which is where the dashboard lives |
| `NOTION_API_KEY` | Internal integration secret from a Notion integration (`notion.so/my-integrations`). Needs **Read**, **Update** *and* **Insert** content capabilities — Insert is what lets the Training Log sync create rows, and without it every sync fails with a permission error. Share it with **both** the "Zwift Routes" **and** the "Training Log" databases via each one's `•••` → Connections menu |

### Worker bindings

Also in Worker → Settings → Bindings:

| Binding | Type | Variable name |
|---------|------|---------------|
| KV namespace | KV | `CACHE` |
| Workers AI | AI | `AI` |

### KV namespace

The Worker caches all activity data under the key `activities_v3` with a 24-hour TTL. Force a fresh pull at any time with `?refresh=true`.

**`?refresh=recent` is for "I have just uploaded a run".** A full pull pages the whole history, looks up gear and can take a minute, which is a lot to do to learn about one activity and a good way to meet Strava's rate limit. `?refresh=recent` asks for the last week (`after=` a cut-off, usually one request) and **merges** it into the cached history: everything before the window stays exactly as it was, everything inside it is dropped and put back from Strava, so an activity edited there is replaced and one deleted there disappears. It never replaces the history — with nothing cached to merge into it runs the full pull instead, because a week written over the top of everything is the worst thing this Worker could do.

- **The window is cut in local dates with a day of margin**, because an activity's `date` is its local date and Strava filters on UTC start. The `after=` goes back a further 14 hours (UTC+14 is as far ahead as a clock gets), so a local date at the edge cannot be missed. In practice that is 8½ to 9½ days of Strava for `days=7` — still one request.
- **Heart-rate zones are recomputed for the whole merged history**, not just the new activities: the athlete's max heart rate is the 99th percentile of every peak, so a few hard efforts this week move every older activity's zones too.
- **An error is an error.** The full pull treats any non-list reply from Strava as the end of the activities and carries on with what it has, so a rate limit mid-pull writes a truncated history as the "last good" copy. The week-only pull throws instead and the Worker serves the last good copy, marked `X-Cache: STALE`.
- **It does not touch the refresh-progress record** (`refresh_last_v1`). That records a full pull's duration and count so the dashboard can say "about 40 seconds left" for the next one; a one-second pull of three activities written there would make that estimate nonsense.
- `test/recent-refresh.test.js` drives the real handler against a stubbed Strava and a fake KV, because the property that matters is a property of the whole path: what is read, what is asked and what is written back.

**The cron keeps it warm.** The cron fires every three hours (`0 */3 * * *`) and each run
refreshes that cache after the Notion sync, so the dashboard — and the CV repo's daily
snapshot, which reads `/activities` — is never more than three hours behind Strava. Only
the **09:00, 15:00 and 21:00 UTC** runs pay for a full pull (whole history, gear lookups,
a slice of segment PBs); the other five use the week-only merge above, usually one Strava
request. The hours are `FULL_PULL_HOURS_UTC` in `worker.js`, and `test/cron.test.js`
checks which pull each hour makes. With nothing cached to merge into, a light run falls
back to a full pull. Against a 24-hour TTL the entry never actually expires; the TTL is
the safety net, not the refresh mechanism.

**And a second copy that never expires.** Every successful refresh writes the same
envelope twice: to `activities_v3`, which is meant to go stale because that is what makes
a refresh happen, and to `activities_last_good_v3`, which has no TTL at all. The serving
copy was previously the only copy, so once it expired the last known good data went with
it — and if the token had died or Strava was down, `/activities` had nothing to answer
with and returned an error to a dashboard perfectly capable of showing yesterday's
numbers. Both copies are written together, so a pull has to be sure of what it has: only a
list from Strava counts as an answer. A rate-limit message used to be read as the end of the
history, which could save an empty one over both. The fallback copy is read only when a refresh fails, and the response then
carries `X-Cache: STALE` rather than `HIT` or `MISS`. Only a Worker that has never
completed a single refresh can now fail the request.

**An open page keeps itself current** (`recheckData`): it asks `/activities` again when it
comes back into view, and every fifteen minutes while it is being looked at. That reads the
cache and costs Strava nothing. It redraws only if something changed, and waits if a window,
the story, an edit or the map is open. ↻ is still the only thing that makes the Worker pull.

The scheduled refresh does **not** regenerate the AI summary. The dashboard no longer
renders it, so regenerating it on every scheduled run would be paying Workers AI for output nobody
reads; the existing summary is carried forward rather than overwritten with the
placeholder, so a `?refresh=true` from the ↻ button is still the thing that renews it.

Zwift route data is cached under `zwift_routes_v1` with a 10-minute TTL (Notion is the source of truth, so this cache only absorbs repeated tab opens — it's deleted immediately on every successful edit, and the tab's Refresh button bypasses it). Every refill is a KV write, and the free plan allows 1,000 a day, so the TTL is kept long. All cache writes on a request path are best-effort (`kvBestEffort`): once the day's writes are spent, KV throws, and that used to turn a good Notion read into an error and leave the page on a stale copy.

Dashboard settings — the panel order set by **Rearrange this tab** — live under `prefs_v1` with **no TTL**. They are not a cache of anything, and a preference that quietly expired would be worse than one that never synced.

---

## Worker API routes

### Who may do what

This repository is public, so the Worker's address is public. **Reading is open**: the cached, home-trimmed activity feed, the Zwift routes (shown on the dashboard as a plain read-only table), the dashboard's layout and the refresh progress. **Everything that changes something or spends something needs an admin key**, sent as an `X-Admin-Key` header: a refresh (`/activities?refresh=…`, `/zwift-routes?refresh=true`), the Notion and PB syncs, `/debug`, `PATCH /zwift-routes/{id}` and `PUT /prefs`. The routes that need one are marked in the table below.

- **A key per device, as a secret per device.** Name each secret `ADMIN_KEY_` plus the device: `ADMIN_KEY_PHONE`, `ADMIN_KEY_LAPTOP`, `ADMIN_KEY_TOOLS`. Each holds one key; whatever follows the underscore is the device's label. **A lost phone is revoked by deleting its one secret**; nothing else changes. (Cloudflare never shows a saved secret again, so a single comma-separated list would mean retyping every other key to remove one. The list form, `ADMIN_KEY` = `phone:3f9c…,laptop:b27a…`, still works and the two can be mixed.) Make every key with `openssl rand -hex 24`. Only these exact names are read, so a secret called anything else grants nothing. The label of the device that made a write goes to the Worker's log (`admin PHONE PUT /prefs`), never the key.
- **The diary and the Training Log are never served.** The Notion integration can reach
  them (the Training Log sync links each activity to its day's diary page), but only the
  cron and the admin-only `/sync-training-log` touch them, and that answers with counts.
  No open route reads either. The route save, `PATCH /zwift-routes/{id}`, accepts only a
  Notion page id and asks Notion for the page's parent before writing: a page that is not
  a row of Zwift Routes, a diary page included, is answered as **404 Route not found**,
  with nothing written and nothing of the page sent back, even with a good key.
- **A secret that is not set is a locked door, not an open one.** With no admin key configured, the routes that need one answer **503**.
- **Unlocking the dashboard.** Open it once on each device with that device's key on the end of the address: `https://activities.laurencekellett.co.uk/#admin=<key>`. The page keeps the key in that browser and removes it from the address bar (a fragment is never sent to a server or logged). Do not bookmark the unlock address.
- **What a device without a key sees.** The Zwift tab as a plain table: opening a route shows its status, planned ride, date completed and time as results, with **Empty** where a field has nothing, and no dropdowns, boxes or Save button. Refresh just reads again.
- **Entering a key from Settings.** Open Settings (the cog) and use the **Admin key** section: paste the device's key and tap **Verify**. The page asks the Worker (`GET /whoami`) whether it is a good key and only then keeps it, so a mistyped key is never stored and trusted; the message says "Verified. This device is authorised as PHONE" (the label of the secret it matched) or "Not allowed. That key is not authorised, so it was not kept." A **Forget the key on this device** button appears once one is kept. This is the way in for the **home-screen app**: on a phone the browser and the home-screen app keep separate storage, so a key entered in Safari never reaches the app, and an app has no address bar to type `#admin=<key>` into. Copy the key from your password manager, open Settings in the app, paste, Verify.
- **Without a key the controls say no.** **Rearrange this tab** and **Refresh from Strava** are blocked on a device with no key, and Settings opens to say so: *"Not allowed. You need an authorised admin key to make changes, refresh, rearrange or edit."* The Worker's own refusals use the same words, and so do the Zwift edit errors. Forgetting the key ends a rearrange that was in progress. **Try again** after a failed load just reads again; only a key holder asks Strava.
- The planned-routes calendar starts its week on Monday.
- **What a device with a key sees.** The same list with the editing form. The Worker says which kind of caller it saw in an `X-Key-Level` header (`admin` or `none`) on every `/zwift-routes` answer, and the page goes by that, not by whether it holds a key: **a revoked or mistyped key falls back to the read-only table by itself** rather than offering edits that would be refused.
- **What this does and does not protect.** The Zwift routes are readable by anyone who finds the Worker's address; what is protected is changing them, and the refreshes and syncs that spend Strava's rate limit and KV writes. It does not make a device trustworthy: the key sits in that browser's storage, so whoever holds an unlocked phone, or can run script on this origin, can use it. That is why each device has its own key. It cannot see which physical device a request came from, only which key; a key copied to another device works there too.
- **A read that finds the cache empty** serves the last good copy instead of starting a whole-history Strava pull for whoever asked. Only an admin key, or a Worker that has never had a copy, pulls.
- **Browsers.** Only the dashboard's own address (or `ALLOWED_ORIGINS`) may read the Worker from a web page, and `Access-Control-Allow-Origin` is never `*`. That keeps another site's page from driving it; it is the key, not this, that keeps a command-line caller out.
- Callers: the Tools site sends an admin key as `FITNESS_API_KEY` (the same string as `ADMIN_KEY_TOOLS`) for its Fetch from Strava button. The CV repository's daily snapshot only reads `/activities`, which needs none. `test/lockdown.test.js` holds every route above to this, including that nothing is fetched or written before a refusal and that taking one device's key out stops only that device.

| Route | What it does |
|-------|-------------|
| `GET /activities` | Returns the cached activity envelope `{ data, aiSummary, updatedAt }` |
| `GET /activities?refresh=true` | **Needs the admin key.** Bypasses cache, re-fetches from Strava, regenerates AI summary |
| `GET /activities?refresh=recent[&days=7]` | **Needs the admin key.** Bypasses cache and asks Strava for **only the last few days**, merged into the cached history. A handful of requests instead of a couple of dozen. `days` is 1–14 and anything else means 7. Carries the AI summary forward. Answers `X-Refresh: recent`, or `full` if there was no cached history to merge into |
| `GET /auth` | Redirects to Strava OAuth — run once to get a refresh token |
| `GET /callback` | Exchanges the OAuth code, stores the refresh token in KV, and shows it for the secret. Refuses a sign-in that did not start at `/auth` in the same browser (a `state` kept in an HttpOnly cookie), so nobody can finish OAuth with their own Strava account and swap their token in for yours |
| `GET /debug` | **Needs the admin key.** Strava connection diagnostic — reports whether the token refresh worked and lists five activities by id, name, type, date and distance. It does not return where they started or their routes, and never echoes the token response |
| `GET /sync-training-log` | **Needs the admin key.** Runs the Strava → Notion Training Log sync now, and returns `{ checked, created, skipped, relinked, failed, errors }`. Also runs automatically on the cron |
| `GET /backfill-prs` | **Needs the admin key.** Collects one slice (40) of segment PBs from Strava's best-efforts and refreshes the cache. Returns `{ checked, found, remaining }`. Also runs automatically on the cron — see **Segment PBs** below. The envelope it republishes carries `hrZones`; without that, running this route stripped the zone chart's provenance and dropped it silently to a derived max |
| `GET /zwift-routes` | Open to read; the answer carries `X-Key-Level` (`admin` or `none`). Returns the cached Zwift routes envelope `{ data, updatedAt }`, proxied live from Notion |
| `GET /zwift-routes?refresh=true` | **Needs the admin key.** Bypasses cache, re-fetches all routes from Notion |
| `PATCH /zwift-routes/{pageId}` | **Needs the admin key.** Updates `status`/`planned_ride`/`date_completed`/`time` on one route, writes straight to Notion. `planned_ride` is a day or a day and start time (`2026-10-28T18:30`); the route's Google Calendar event follows |
| `GET /health` | **Needs the admin key.** The owner's daily Garmin numbers, never cached; `?refresh=1` reads Garmin first. See **Recovery (Garmin)** |
| `GET /notes`, `PUT /notes` | **Need the admin key.** What you have said about your training: `{ events, goals, seen, updatedAt }`. A write is `{ notes, base }`, where `base` is the `updatedAt` it was made from; if the record is newer, the answer is 409 with the newer copy. See **Notes** |
| `POST /calendar-around` | **Needs the admin key.** `{ ranges: [{ from, to }] }`, twelve at most: names and dates of what your main Google calendar has around those days. Read only, never stored |
| `GET /weekly/preview`, `GET /weekly/status`, `POST /weekly/send` | **Need the admin key.** The Tuesday email: see **Weekly email** |
| `GET /yearly/preview`, `GET /yearly/status`, `POST /yearly/send` | **Need the admin key.** The 31 December email: see **Look back email** |
| `GET /calendar-sync` | **Needs the admin key.** Reconciles planned rides with Google Calendar now and answers with what it did (it also runs every 15 minutes). See **Google Calendar sync** |
| `GET /whoami` | Open. Is the key in `X-Admin-Key` a good admin key? `{ level: 'admin', label: 'PHONE' }` or `{ level: 'none' }`. Names only the key it was just given, never another, and is never cached |
| `GET /refresh-status` | What the current or last pull from Strava is doing: `{ state, stage, page, fetched, expectedPages, expectedTotal, lastDurationMs, startedAt, updatedAt }`, `state` one of `idle`, `running`, `done`, `failed`. Written by the refresh as it goes, one KV write every 1.2 s at most; `Cache-Control: no-store` |
| `GET /prefs` | The dashboard's own settings — today the panel order per zone — as `{ prefs, updatedAt }`. `updatedAt` is 0 when nothing has ever been saved |
| `PUT /prefs` | **Needs the admin key.** Stores `{ prefs, updatedAt }`. The newer stamp wins: a record older than the one held is not written, and the held one comes back with `X-Prefs: stale`. No auth, like the rest of the Worker — it holds nothing that would matter if a stranger read or shuffled it, and Reset undoes a shuffle |

---

## Training Log sync

Strava activities are written into the **Training Log** Notion database every
three hours (`[triggers] crons` in `wrangler.toml`, plus `GET /sync-training-log`
to run it on demand). This replaced a Zapier automation that stopped firing.

The same cron then warms the activities cache (see **KV namespace** above). The two run
**in sequence, not in parallel** — both talk to Strava, whose rate limit is per-15-minutes,
so firing them together is the one reliable way to trip it. Each is wrapped separately, so
a failure in the sync still leaves the refresh to run, and vice versa.

Each run looks back three days — a generous margin so a late GPS-watch upload,
or a missed cron, is picked up on the next pass rather than lost. Rows are
matched on the **URL** property, which holds the Strava activity link on every
row Zapier ever created, so re-running is safe: anything already there is
skipped and **never patched**. Edits you make in Notion are never overwritten.

`Gear` and `Events` are relations that need real judgement, so the sync leaves
them empty for you to link by hand, exactly as before.

### The Diary relation

Each row's `Diary` relation is pointed at the diary page for the day the
activity actually happened, matched on the Diary database's `Date` property
against Strava's `start_date_local`. It is also **re-checked on every pass**,
and corrected if it disagrees — the one place the sync writes to a row it did
not just create.

That exception is load-bearing, for two reasons that both defeat setting it
once at creation:

- The diary page for a day usually doesn't exist yet when the activity syncs.
  You run at 07:00 and write the day up at 22:00, so a link set at creation
  would be empty far more often than not.
- A Notion automation on this database attaches **today's** diary page to every
  newly created row, whatever day the activity is from. A backfill run
  therefore lands three days of activities all pointing at today.

A row is only written when its current link disagrees with its own date, so a
link you set by hand is never touched, and a day with no diary page yet is left
alone rather than cleared — the next run inside the lookback window picks it up
once you've written the day. The run summary reports these as `relinked`.

### Two things that will silently stop it

- **Notion capabilities.** Creating a row needs the integration's **Insert
  content** capability, and the integration has to be shared with the Training
  Log database itself. Neither is implied by the Zwift Routes setup. Symptom: a
  sync where `created` is 0 and `failed` equals `checked`.
- **Property names are the plain ones.** Notion's MCP server displays the URL
  property as `userDefined:URL`, because it namespaces any user property whose
  name collides with one of its own system columns. That prefix is an MCP
  display detail; `api.notion.com` knows the property only as `URL`, and
  sending the prefixed form is an unknown-property validation error. If you
  ever regenerate this mapping from an MCP schema dump, strip the prefix.

### Start times

`Start time` is written from Strava's `start_date`, the true UTC instant — not
`start_date_local`. Strava returns `start_date_local` as local time carrying a
fake `Z` suffix (`2026-08-31T07:56:41Z` for an 07:56 BST run), so passing it
straight to Notion stores 07:56 UTC and renders **08:56** in a UK workspace: an
hour late for the whole of BST, and correct only in winter. Every Zapier-era row
holds true UTC, which is what makes Notion display the right local time.

The local date is still what decides which diary day a row belongs to, and that
is read off `start_date_local` in the sync loop — the one place the local field
is the right one.

### Activity fields

`transformActivity` in `worker.js` maps Strava's summary object to the compact
shape the dashboard caches. Six fields were being fetched and then dropped on
the floor, and three more have been added since; they are kept now:

| Field | Source | Used by |
|-------|--------|---------|
| `time` | `start_date_local.slice(11,16)` — local clock, "HH:MM" | Charts → When you train; the Log's date cell |
| `et` | `elapsed_time` | The Log's "+Nm stopped" line (`et − mt`) |
| `cad` | `average_cadence` | The Log's cadence line. Strava reports **one leg's** rpm for foot sports, so `cadenceLabel()` doubles it to spm for runs and walks |
| `athletes` | `athlete_count` | Social group-size cards and the solo/with-others chart |
| `commute` | `commute` | The Log's commute marker |
| `wtype` | `workout_type` — 1 = race (run), 11 = race (ride) | The Log's RACE marker |
| `np` | `weighted_average_watts` | Charts → Power trend |
| `pwr_real` | `device_watts` — true only for a real power meter, false for Strava's estimate | Lets the power chart say whether its numbers were measured or modelled |
| `temp` | `average_temp` — degrees C, from the recording device's own thermometer | The activity modal, and the year in review's coldest and hottest. **Empty wherever the device has no sensor**, which is most phone-recorded activities. It had a chart of its own until December 2026, which showed only that summer is warmer than winter. `0 °C` is a real reading, which is why this uses an explicit null check instead of the usual `\|\| null` idiom |

These only appear on activities cached **after** the change. Anything relying on
them checks for the field's presence and says so on screen rather than reporting
a zero — `renderExtraCharts` shows "Start times arrive with the next Strava
refresh", `renderSocialStats` renders nothing rather than claiming everything
was solo. `wasSocial()` falls back to the old title regex for older entries.

### Segment PBs (best-efforts)

The Records tab has six distance PB slots — 1 km, 1 mile, 5 km, 10 km, half,
marathon — that sat empty since it was written, because Strava's **list**
endpoint omits `best_efforts` entirely. They come back only from
`GET /activities/{id}`, one request per activity, against a limit of 100
requests per 15 minutes and 1,000 a day.

So they are collected gradually:

- `best_efforts_v1` in KV maps activity id → `{pr_1km, pr_1mi, …}`, or `null`
  meaning *asked, this activity has none*. It has **no TTL** — re-deriving an
  entry costs a Strava request.
- Each cron run takes the `BEST_EFFORTS_BUDGET` (40) newest runs not yet in the
  store, four at a time. Only the three full-pull runs a day (09:00, 15:00,
  21:00 UTC) do this, so it is ~120 requests a day — well inside the limit. A few hundred runs are covered within a week.
- Only `Run`, `TrailRun` and `VirtualRun` are asked about. A ride has no best
  efforts, so asking would waste a request.
- A 404 (deleted or no longer readable) is recorded as `null` so it is never
  asked about again. A 429 or a 5xx is **left out of the store entirely**, so
  the next run retries it.
- `applyBestEfforts` writes whatever has been collected onto every cache
  refresh, which costs one KV read. Only the cron spends Strava requests, so a
  page load never waits on this.

`GET /backfill-prs` runs a slice on demand and returns
`{checked, found, remaining}` — call it again in fifteen minutes for the next
slice. The Records tab says how many runs have been checked so far rather than
silently showing fewer cards than it has slots for.

### Sport types

The Training Log's `Type` property has eight options: Swim, Run, TrailRun,
Ride, VirtualRide, Walk, Workout, Rowing. Strava's `sport_type` vocabulary is
much larger, and Notion **creates** a select option for any name it doesn't
recognise rather than rejecting it — so a Hike or a WeightTraining session adds
a new option to the property and shows up in the Diary app with the generic
icon (it maps types by name). Nothing breaks; the list just grows. Fold new
sports onto an existing option in `buildTrainingLogProperties` if you'd rather
it didn't.

---

## The heatmap's days

A day opens under what you tapped: under its week on a phone and on the Charts tab's own
calendar, under its year on a wider screen. Tap it again to close it. The year filter does not decide what can open, because the
tab lists every year whatever that is set to.

Dates come from `localISO()`, never `toISOString()` on a local midnight, which in British
Summer Time is the day before: both calendars once showed every summer day in the wrong row.
`--hm-empty` is the colour of a day with nothing in it, and `cellMix()` fades a quiet day
towards it, so more is always further from the background in both themes.

## Gear

Cards are shelved by **what a thing is** — Bikes, Shoes, Other kit — rather than run
together in one grid sorted by distance. Strava's own gear id is the authority: `b1234567`
is a bike and `g1234567` a pair of shoes, so the Worker reads the kind off the id and sends
it with the rest of the gear metadata. Anything resolved before that (an old cache entry)
falls back to what you actually did in it: Ride or Virtual is a bike, Run or Walk a shoe,
everything else other kit.

Within a shelf the order is **what you used last**, so whatever is in rotation leads.

**"Retired" is Strava's own flag, not a guess.** `GET /gear/{id}` returns `retired: true`
once you retire a thing in Strava, and the Worker copies it verbatim (`retired: !!data.retired`)
into the cached gear record and out again in the envelope's `gearMeta`. Nothing here infers it
from dates, mileage or how long something has sat unused. `fetchGearNames` re-checks
every gear id that is **not already flagged retired** on each sync, and skips the ones that
are. It used to skip any id it had ever seen (`gearIds.filter(id => !known[id])`), which meant
the flag was frozen at whatever it had been the first time that item was looked up — retire a
pair in Strava and the dashboard would never notice. Retirement is one-way in practice, so a
retired record is settled and costs nothing to skip; everything else is one extra Strava call
per sync, which against a few dozen items is nothing.

**Retired gear is off the shelves by default.** Dimming a retired pair and sinking it to the
end of its shelf still leaves it on the shelf, and a collection only accumulates: eventually
the kit you actually reach for is outnumbered by the kit you have finished with. So the
shelves show what is in rotation, the badge says how many items are held back, and one button
on the section header — *Show 3 retired* — brings them back, dimmed and below everything
current in their own shelf. The choice is remembered on the device.

The two charts underneath are deliberately **not** filtered by that button. "Top gear by
distance" would be lying if it dropped the pair with the most miles on it, and "Gear over
time" exists precisely to show things arriving and going quiet.

Each card is coloured and labelled by **what the thing is for**, not by what it was used for:
a pair of Pegasus is a running shoe through a winter of dog walks, so it reads as Run and
wears Run's red. Running brands are recognised by name (`FOOTWEAR_RUNNING`); wellies, work
shoes and hiking boots are named explicitly and win over the brand (`FOOTWEAR_WALKING`);
anything else falls back to whatever it was actually used for. Where the two disagree the
count below is labelled "Uses" rather than "Runs", so neither figure has to lie.

**Photos** are found by the gear's name, then by its brand and model, so a bike renamed in
Strava keeps its picture.

**The span at the foot of the card** names its two dates — *From* and *To* — rather than
leaving you to know that the left one was the first outing, and then names the gap between
them instead of leaving it as a subtraction: *In service · 3y 6m*. It is measured in calendar
years and months (`fmtServiceSpan`), not averaged ones, so it agrees with the two dates printed
directly above it; under a month it is given in days. Note it measures **first logged use to
last logged use**, which is the only span the data supports — Strava's gear record carries
neither a purchase date nor a retirement date — so for something still in rotation it is the
period you have used it over, not a count up to today. It sits on its own line, label left and
value right like the wear row, because two `dd/mm/yyyy` dates and the words "In service" do not
fit across a 200px card.

**The wear bar** tracks running shoes over the pair's whole life, whatever year or sport the
header is on, and keeps counting past 100%. What it holds them to is **the median distance of
the pairs you have already retired** (`shoeLimit`, to the nearest ten miles), once there are
three that passed 150 miles; before that it is 750, and the bar says which it is using. A pair
given up on early is not a life, which is what the 150 is for. Retiring a pair on Strava is
therefore what teaches it. **Shoe life**, at the top of the gear charts, draws every pair
against that line: the spread is wide (588 to 1,511 miles when this was written), so the limit
is a middle and not a deadline. It follows the *shoe*, not the sport: walking miles wear
a midsole too, so a pair mostly walked in still gets a bar. Boots, wellies and work shoes
(`isRunningShoe`), bikes and everything else get a usage rate instead — a made-up chain interval dressed up as a forecast is worse than no
forecast. The bar is green, amber then red by how far through the life it is, deliberately
*not* the sport colour: `groupColor('Run')` is red, so a brand-new pair would have come out
the same red as a worn-out one.

## Eddington number

**E is the largest number for which you have E days of at least E units.** An E of 37 means
37 separate days of 37 miles or more. It is governed by the *middle* of a history rather than
its top: one enormous ride does nothing for it, and neither does a thousand short ones. Every
step costs at least one more qualifying day than the last — going from 80 to 81 means another
day at 81+, and you already needed 80 of them — which is why it flattens off and why it is
worth chasing.

**It is the opposite metric to Mex, which is why it has its own tab rather than being a figure
on that one.** Mex is governed by the low end (one missing short bucket caps it however far
you ride) and rewards *variety*. Eddington is governed by the middle and rewards *repeating
long days*. A history can be strong in one and weak in the other.

### By day or by activity

The tab switches between the two and remembers the choice (`fitness_edd_basis_v1`). The switch
rides on the title's own line rather than a row beneath it — `.section-header.has-ctl` turns the
header into a grid, title and subtitle in the left column and the control spanning both rows on
the right, which is about 35px of height back for free on every visit.

- **By day** sums everything you did that day. This is Eddington's own definition — he counted
  days, not rides — and it is the default.
- **By activity** counts each outing separately, which is how most people describe it out loud.

**Neither basis is always the higher, which is not obvious.** Splitting a day across two rides
lowers each distance but raises the *count* of qualifying entries, and E is capped by both. Two
30s and a 50 give days of `[60, 50]` and an E of 2, but activities of `[50, 30, 30]` and an E of
3. The tab shows whichever basis you asked for, not whichever flatters. `calc.test.js` pins this
case so nobody "fixes" it back into a monotonic assumption later.

### The curve

The chart is the whole definition in one picture: a falling line (how many days clear each
distance) and a rising straight one (what Eddington asks for at that distance). **Your E is the
last point before they cross.** `eddingtonCurve` walks a single pointer down the sorted list
rather than re-counting per threshold.

**The crossing is marked, because it was the one thing on the chart you could not see.** On an
axis that runs to thousands of days, an E in the seventies puts both lines a pixel off the floor
and they meet somewhere the eye has no reason to look. A rule the full height of the plot now
stands at your distance, labelled with the number at the top because the key is a long way from
it, and a ring sits on the curve at the point itself. Both are drawn in ink rather than colour:
this marks a place on the chart, not a third series, and the two colours here are spoken for.
The ring is a dataset (so it earns a line in the key, a readout, and the key's own show/hide);
the rule is a small chart-local plugin that reads that dataset back. It reads it rather than
capturing E, because `upsertChart` reuses a live chart and assigns fresh datasets onto it — a
captured E would go stale on the first basis or filter switch and point at the wrong distance.

**What the next steps cost** is the actionable panel, and it exists because "one more ride" is
almost always wrong: reaching E+1 means having E+1 days of E+1 or more, so from an E of 37 the
next rung can easily be five more qualifying days rather than one. The panel also lists the days
that already clear the next rung (closest to the line first, since the biggest days say nothing
about reachability) and the near misses, by how far they fell short.

### Unit, filters and scope

Like Mex, Eddington **follows the mi/km switch** and is a different number in each — the km
figure is the larger, and cyclists usually quote the mile one. The year and sport filters narrow
it, and **Eddington by year** counts each year in isolation, which a career figure cannot do: a
career E only ever goes up, so it says nothing about current form.

One implementation note: the Summary's Eddington figure and this tab both call
`eddingtonOf(eddDistances(...))`, so the two cannot disagree. Before this tab existed the Summary
carried its own inline loop that summed `dist_mi` directly, which meant that with the header
switched to km it quietly reported a *miles* Eddington next to a Mex that had followed the
switch. A smoke check now asserts the two surfaces agree in both units.

---

## Gear photos

Strava's API does not expose gear pictures, so `GEAR_IMAGES` in `index.html` maps each
item's Strava nickname to a file in `gear-images/` by hand.

### One kind of picture

Every picture is the same shot, so moving from one item to the next changes the item and
nothing else: side-on, facing right, on plain white, no shadow, 1000 by 625, JPEG.

| | Size | Stands on | Placed |
|---|---|---|---|
| Bikes | 884px from tyre to tyre | y = 592 | centred; on every road bike the wheels are 179px in radius, centred at x = 237 and x = 763 |
| Shoes and boots | 790px from heel to toe, one shoe only | y = 560 | centred |
| Anything else | 790px wide | | centred both ways |

They come from shops and reviews rather than from the shelf at home, matched on model and
colour. Each bike was warped slightly so both wheels are true circles in those places. The
two Wallis bikes were never sold anywhere to be photographed, so they are cut out of the
owner's own photos with the spokes redrawn. Three are close rather than exact: the Storck is
the right model and colour but the disc-brake version, the goggles and the work shoe are
plain stand-ins.

The card, the gear window and the Summary's top gear list show the picture whole on white in
both themes, with nothing laid over it, and a retired item fades its words but not its
picture. In the gear window the arrows, the arrow keys and a swipe across the picture step
through the shelves in page order.

A new picture can be any shape and will still be shown whole, but it only lines up if it
follows the table. When a file is replaced under its old name, raise `GEAR_PHOTO_SET` in
`index.html` by one, or browsers may keep showing the copy they hold.

### Matching the name

Matching is **normalised** — lowercased with punctuation and spaces stripped — so
`Salomon S-LAB 2` and `Salomon S/Lab 2` resolve to the same entry and a rename in Strava
no longer silently drops the photo. It is not fuzzy, though: `Karrimor Skiddaw` and
`Karrimor Skiddaw Hiking Boots` are still different keys. The key must match the nickname
Strava actually returns.

Where one item is known by two names, add both keys pointing at the same file rather than
picking a winner — `Eddy Merckx` and `Merckx EMX-3` are one bike and share
`merckx-emx-3.jpg`. Strava renamed a run of gear in 2026 (`Nike React Pegasus Trail 3`
became `Nike Pegasus Trail 3`, the S-LAB gained a slash and a "Speed", the work shoe
swapped its punctuation, the wellies doubled their name) and every rename silently blanked a
photo the repo already had; each new spelling now has its own key. Unit tests check that
every path in the map is a local file that exists and is 1000 by 625.

An item with no entry, or whose picture fails to load, falls back to a tile carrying its
sport icon — derived from the activities logged against it, not from its name. The tile is
the same block as a photo, so cards stay level either way.

---

## Mex score

A Mex is one activity at **every whole-unit distance in ascending order**. Your Mex is the
highest unbroken rung before the first gap: if you have something at 1, 2, 3 … 17 but
nothing between 18.0 and 18.9, your Mex is 17.

Three rules decide the number:

- **Rounded down, never to nearest.** A 14.7 mi run fills bucket 14, not 15.
- **One activity fills one bucket.** A second 12 mi ride adds nothing.
- **The low end governs everything.** A single missing bucket caps you however far you
  have ridden. This is the point of the challenge, and it is why the tab leads with the
  gap list rather than the number — the number alone is not something you can act on.

The **Fill these in order** panel is the useful part. Filling one gap raises your Mex to
*(the next gap above it) − 1*, so gaps are worth wildly different amounts: clearing 18
might be worth +7 while clearing 37 is worth +1. Each row assumes every gap above it is
already filled.

### Unit, filters and scope

Mex **follows the mi/km switch in the header**, so it is a different number in each — only
the km figure is comparable with other riders, and the tab says so. The year and sport
filters narrow it; all time, all sports is the headline figure.

**Mex by sport** uses strict groups — Virtual is kept out of Ride, unlike the header
filter, which folds them together. Expect low numbers there: a sport reads 0 until it has
an activity in every bucket from 1 up, and hardly anyone rides 1 mile.

Everything is computed in the browser from the existing `dist_mi` / `dist_km` fields. No
Worker change was needed. One caveat: `dist_km` is stored to two decimals, so an activity
of 6.996 km is saved as `7.00` and fills bucket 7 rather than 6 — roughly one activity in
a thousand, only ever at a boundary.

---

## Auto-deployment

### Frontend (index.html)

Cloudflare Pages watches the GitHub repo and deploys automatically on every push to `main`. No action needed.

### The calc.js and review.js stamps

`index.html` asks for `calc.js?v=<stamp>`, where the stamp is the first eight hex digits
of a SHA-1 of `calc.js` (line endings normalised, so a CRLF checkout on Windows and the LF
copy Pages serves agree). One deploy served a new page against a cached older `calc.js` and
the dashboard died on "daysInYear is not defined" — a function the old file did not have.
With the stamp, a page can only ever load the script it was written against: a new stamp is
a URL no cache has seen.

`review.js` is loaded on demand and carries the same kind of stamp in `REVIEW_SRC`.

After editing either, run `npm run stamp` to rewrite them. `npm test` includes a check
that the stamp is current, so forgetting fails the suite rather than the deploy. The service
worker matches shell scripts ignoring the query when offline, and drops the copies under old
stamps as a new one lands.

### Worker (worker.js)

`.github/workflows/deploy-worker.yml` runs `wrangler deploy` automatically whenever `worker.js` or `wrangler.toml` changes on `main`.

**One-time setup:**

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → My Profile → API Tokens → **Create Token**
2. Use the **Edit Cloudflare Workers** template → Create Token → copy the token
3. In GitHub: repo → **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `CLOUDFLARE_API_TOKEN`
   - Value: paste the token

After that, every push that touches the Worker deploys automatically.

---

## One-time OAuth setup

Only needed once (or if your token is revoked):

1. Set `STRAVA_CLIENT_ID` and `STRAVA_CLIENT_SECRET` as Worker secrets.
2. In your Strava app settings, set **Authorization Callback Domain** to `activities-api.lk-ff7.workers.dev` (bare domain, no `https://`, no path).
3. Visit `https://activities-api.lk-ff7.workers.dev/auth` and authorise.
4. Copy the refresh token from the confirmation page.
5. Save it as the `STRAVA_REFRESH_TOKEN` secret.
6. Test: `https://activities-api.lk-ff7.workers.dev/activities` should return a JSON envelope with a `data` array.

---

## Location pills

The Summary tab shows a **Locations found in activities** section. This is generated dynamically:

- Activities flagged `near_home: true` are excluded (they're home, not interesting).
- Remaining activities with GPS coordinates are grouped by lat/lng rounded to 2 decimal places (~1 km grid).
- Each unique location group is reverse-geocoded via the [Nominatim](https://nominatim.openstreetmap.org/) API at zoom level 8 (county/region level).
- Results are cached in `localStorage` under the key `nominatim_v1` so geocoding only runs once per new location.
- Pills are sorted by activity count and labelled with the geocoded region name.

Geocoding runs in the browser with a 1.1-second delay between requests to respect Nominatim's rate limit. Each name is kept as it arrives (`namePlaces`), so closing the page part way loses nothing, and the Look back tab asks for the few it needs ahead of the rest.

---

## AI monthly summary

The Worker aggregates the last 30 days of activity data and sends it to `@cf/meta/llama-3.2-3b-instruct` via Workers AI. The model returns a short coaching summary displayed in the Summary tab. It is regenerated on every forced refresh and cached alongside activity data.

---

## Design

- **Font:** Plus Jakarta Sans (Google Fonts)
- **Icons:** Material Symbols Rounded (Google Fonts)
- **Map:** Leaflet 1.9.4 with CARTO Dark Matter tiles
- **Charts:** Chart.js 4.4.1
- **Accent colour:** `#ff385c`
- **The hero line:** the two cards that lead the Summary — this week/month in hours and in distance — draw in green (`--success-fg`, `#16a34a` light / `#4ade80` dark) rather than the accent, which belongs to the calendar and the year chart. `heroColor()` decides it in one place, so the line, its chip and its key agree; a sport filter still wins, because a card showing only rides should draw in Ride's blue.
- **Sport colours (light):** Ride `#0a46b9` · Virtual `#b180fc` · Run `#d33a3c` · Walk `#d7a10c` · Swim `#1790a3` · Other `#94a3b8`
- **Sport colours (dark):** Ride `#2e62c9` · Virtual `#a47de3` · Run `#cf4040` · Walk `#bd8c00` · Swim `#1790a3` · Other `#94a3b8`. Dark is its own set of steps, not the light one lifted — the lifted set put Ride and Virtual at ΔE 0.3 for deutan readers. Both sets pass the chart-colour checks all-pairs (light: colour-blind ΔE 13.3, normal 21.8; dark: 9.5 and 15.4); the reasoning is in the tokens' comment in `index.html`
- **The mark — "Signal":** a tile and one square of accent, the way the dashboard itself uses colour: nothing but the signal. It is the app's own mark, not Strava's chevron — this reads Strava, it is not Strava, and the chevron now appears only on the one row that actually links there. One mark in three places: the favicon (an inline data URI in `<head>`), the logo in the top left (`.logo-icon` + `.logo-square`), and the app icons. All three are built from `icons/icon.svg`'s own geometry — a 143 square at 287 of 512 — so the square lands in the same spot at every size, and a smoke check measures both the tab's and the header's to make sure they have not drifted apart.
- **The tile inverts against its ground; it does not match it.** Ink on a light theme, paper on a dark one (`--logo-tile`), with the accent square constant at `#ff385c` in both. Drawn the other way round — a tile the colour of the page, with a hairline to delineate it — the mark dissolves into a white browser tab or the app's own white header and leaves a pink dot floating in nothing, which at 16px is no mark at all. That is why the hairline frame is gone from the favicon and the header: it only ever existed to rescue a tile that matched its ground.
- **App icon:** the same mark, always inked — a home-screen icon sits on wallpaper, not on a page, so it has no theme to invert against. `icons/icon.svg` is the source and `node icons/render.mjs` cuts the PNGs from the same geometry, the maskable one with the square pulled in toward the centre to survive a circular mask.
- **Panels:** every tile is a box — the surface colour, a hairline border and the slight shadow in `--shadow`. Colour is kept for data (chart lines, the squares beside sport names, calendar cells, the colour field) and never decorates the box; active controls are marked with an ink underline rather than a tinted fill.
- **Layout:** one chart per line on desktop. Phones stack everything as they always did.
- **Type:** sentence case throughout and no block capitals; Sora, light, only on figures of 24px and up.
- **Keys:** chart legends are HTML, not canvas — square pills right-aligned above the plot; click a series to hide it, click again to bring it back. Single-series charts have no key; the title already says what is plotted.
- **Corners:** square everywhere. `--radius` and `--radius-sm` are both `0`; nothing in the app rounds, including pills, dots and the favicon. Keep new work sharp.
- **Shadows:** `--shadow` is the standard card lift. `--shadow-callout` is heavier and reserved for call-out boxes — the AI summary and the sync warning — so they lift off the page without needing a colour fill.
- **Labels:** sentence case. No `text-transform: uppercase` and no letter-spacing on labels, per the house rule across the tools.
- **Card colour:** one rule — a 3px `border-top` in the relevant colour. Not a left border, not a `::before` bar. An uncoloured card uses `var(--border)` so it keeps the same height.
- **Chart marks:** bars promise a zero baseline, so anything compared across a narrow range uses points on a line instead — a band-average chart drawn as bars from zero turns a real 8% difference into five identical rectangles. Reversed pace axes read quicker-is-higher everywhere, and any copy describing a pace chart has to describe the picture rather than the falling number.
- **Sport colour as data:** it now carries meaning on both calendars, not just decoration. See the CVD caveat under **Calendar colour** before changing a sport colour or adding one.
- **Motion:** things move between two states and hold still while they are being read. A tab makes one entrance a visit: the figures in view roll up digit by digit, bars grow, the heatmap fills a week at a time, and each chart is drawn left to right when it is first scrolled to (Chart.js would play its opening off screen). After that only a *change* moves, and it moves from the old value to the new: a figure rolls to its next number, a colour-field tile grows from the size it was, the underline slides to the control you chose. Windows open upward and leave faster than they came, an activity's route is drawn from its start behind the logo's square, the same square laps its tile while the page is talking to Strava, and a theme opens out of the button that asked for it. Two things predate all this and stay: the Mex ladder builds left to right on arrival, and its first-gap cell keeps a slow pulse because it is the one cell that is a to-do.
  - The rules live in the **MOTION** section of the script. Every function starts from the finished markup and ends on it, so one cut short leaves the right figures behind, and `textContent` is correct at every frame.
  - `beforeRender` and `afterRender` bracket `renderAll`, so a renderer never has to know. `whenSeen` runs something when it first comes into view, and everything at once before printing.
  - Under `prefers-reduced-motion`, or in a background tab, none of it runs (`motionOff`).

---

## The Map page

The map and its controls are **one object**: a single toolbar sharing the map's
border, then the map itself with its overlays.

It used to be three strips stacked above the map in three different treatments —
a bare legend-and-fade row, a row of eight jump pills, and a bordered, shadowed
replay bar. Measured in a browser, that was **116px of controls above the map**,
and 148px below about 1150px where the pills wrapped to a second row. It is 50px
now. But the height was the smaller half of the problem: nothing grouped by
function. Fade is a display control that sat with the legend, which is
information; navigation had its own strip; replay a third.

- **Go to** — Home keeps a button because it is the one you press. The other
  seven jump locations collapse into one select, which resets to its prompt after
  a jump so picking the same place twice still fires.
- **Replay** — picker and button together, the button beside the thing it acts on.
- **Fade** — the tile-opacity slider, now grouped as the display control it is.
- **Legend** — moved onto the map, bottom-left, where legends belong and where it
  costs no layout height. Being free of the layout, it also carries a count per
  sport.
- **Readout** — only while something is playing, bottom-right on the map. An empty
  status line under the toolbar was one more thing taking space and saying nothing.

On a phone it wraps to exactly **two** rows: Home, Elsewhere and Fade on the
first (Home drops to its icon, the slider to 64px), the replay picker and its
button on the second. Three rows would have been 155px — no better than the
strips it replaced.

### What the replay picker offers

Both notable and recent routes, in one list, Notable first. Every line is
computed from data already in the payload — nothing to configure, nothing extra
to fetch. It replaces the old rule, which was the 60 longest routes, so the
picker always opened on the same monster ride and there was no way to reach last
Tuesday.

| Category | From |
|----------|------|
| Race | `workout_type` 1 or 11, most recent first |
| Most new ground | the cell-counting walk `renderExplored` already does |
| Furthest out | great-circle distance from home, 25-mile floor |
| Biggest climb | `elv` |
| Longest | `dist_mi` |
| Fastest | `speed_mph`, 10-mile floor so it isn't a downhill sprint |

**Order is load-bearing.** The first category to claim a ride keeps it, and one
ride is often the winner of several — your biggest climb may also be the furthest
from home. Rarest fact first: a race is a thing that happened, "fastest" is a
superlative any ride can hold, so Fastest yields last rather than swallowing the
race. When a category's winner is already taken it falls to the **runner-up**
rather than the row silently disappearing, which is what an earlier version did.

"Most new ground" gets its ranking from `renderExplored` rather than repeating
the walk — `_exploreBestNew` holds the top five by proportion, and the picker is
rebuilt once that deferred pass finishes.

Routes split into segments by a privacy zone are excluded: the marker would jump
the gap. Fixed 9-second trace, not real time. Under `prefers-reduced-motion` the
whole route draws at once rather than not at all. `setTab` calls `stopReplay()`
when you leave the Map, so the `requestAnimationFrame` loop never runs behind a
tab you cannot see.

---

## Ground covered

On the Map tab, under the map itself. Every route point is dropped into a fixed
grid and the distinct cells counted. A cell is `CELL_DEG` = 0.003° of latitude —
about 330 m — coarse enough that the same road ridden twice is one cell, fine
enough that the next valley is a new one. Longitude is divided by
`cos(latitude)` so cells stay roughly square rather than stretching east-west.

Activities are walked in date order, so "new" always means new relative to
everything before it. Per-activity cell sets are memoised in a `WeakMap`, so a
filter change re-counts without re-decoding every polyline.

"Furthest from home" is a great-circle distance from `HOME_CENTER` (the
Longridge town centre constant, not an address) and skips `near_home`
activities, whose coordinates are deliberately snapped.

The area figure is cells × (0.003 × 69)² square miles. It measures ground
*touched*, not ground *seen* — a road through a cell claims the whole cell.

---

## Heart-rate zones

The zone chart on the Charts tab is **estimated, not measured**, and the
subtitle says so on screen — including which of the two sources below it used.
Strava's bulk activity endpoint returns one average heart rate per activity, not
the stream, so `estimateZones()` models the distribution as a normal curve around
that average and integrates it across the zone boundaries.

Two different numbers do two different jobs, and getting them the wrong way round
is what made the first version wrong:

| Number | Job |
|--------|-----|
| **Athlete max HR** | Sets *where the zone boundaries sit* — 60/70/80/90% of it |
| **That activity's peak HR** | Sets *how wide that activity's heart rate ranged* |

The original code passed each activity's own peak as the ceiling, so every
boundary became a percentage of that day's high. An average always sits close to
its own day's peak, so it landed near the top of its own private scale: a
recovery spin at 118 bpm scored **90% in zones 4 and 5**, and the all-time chart
read 31% Z5.

The spread was backwards too. `σ = (ceiling − average)/1.5` gave an *easy* ride a
*wider* spread than a hard one, smearing its time across every zone. It is now
`(activity peak − average) / 2.5` — the peak of a longish sample sits roughly 2.5
standard deviations above its mean, so the two numbers Strava gives us estimate
the spread directly. A steady ride peaking 15 bpm over its average comes out
tight; a session with real intervals peaking 60 over comes out wide.

**Where the ceiling comes from.** `/athlete/zones` needs the `profile:read_all`
scope. The app asked only for `activity:read_all`, so `fetchAthleteZones` always
returned null and the real-zones branch was dead code — which is why the bug went
unnoticed. `deriveAthleteMaxHr()` now takes the **99th percentile** of
`max_heartrate` across your whole history (not the outright maximum: across
thousands of activities a few strap dropouts read 220+, and one bad contact
shouldn't set the scale for a decade).

`profile:read_all` has been added to the OAuth scope, so re-running `GET /auth`
will pick up your real configured zones and the chart will say so. Until then it
says it is using a derived max and prints the figure. The envelope carries
`hrZones: {athleteMaxHr, source}` so the page can state its own provenance rather
than asserting "your Strava zones" either way.

The five buckets are rescaled to sum to moving time, since the curve's tails fall
outside the zone range.

---

## The Summary page

The page opened on eleven equal cards of all-time totals. Nothing on it was about the
present, and a lifetime distance moves by roughly a twentieth of a percent per session
— which is to say it cannot tell you anything about this week. Everything had the same
visual weight, so nothing was read.

What leads now is the week:

- **This week's hours — the calendar week, Monday to today — against the same point in
  your last four weeks**, one figure at 52px, with the rolling load chart beside it and an
  acute-to-chronic chip. The figure and the chart measure different windows on purpose:
  see *Why the figure is a calendar week* below.
- **One quiet line under it**, reading across all three signals at once: how the week
  sits against the base, how the year sits against the same date last year, and which
  sport has fallen furthest below *its own* base. It is deliberately small. Speaking to
  load, year and sport together is the only thing it says that nothing else on the page
  does — without that it would just be the load chart's own verdict reprinted smaller.
- **Cumulative distance against the same day last year**, beside a **consistency** card:
  days trained out of the last 84 — twelve weeks, so the 14-wide grid stays six clean rows
  and, 14 being two weeks, every column stays one weekday — plus the current streak and
  the longest.
- **A row per sport** — this week's distance so far, its hours beside it, what that sport usually amounts to by
  this point in a week, the year so far, and the year-on-year figure, each computed within
  its own sport.

On desktop each hero is a grid: the figure top-left with its chips stacked beneath it, in
the column the big number leaves empty, and the chart to the right, stretched to the height
of that column; the sport split and the verdict run the full width beneath. A phone stacks
figure, chart, split, chips, verdict, as before.

Both heroes can be read **by week, month or year** — a Week / Month / Year control beside
the chart, remembered across visits and shared by the two cards; they open by month. The figure, its base, the
sport split, the chart and the chips all follow the unit, so "this month" is one idea across
the card rather than a chart with a week's figure beside it. The chart keeps one form whatever the unit — a month is still a series over time, and
swapping bars in under the same title made the two views read as two different charts. By
month it is the last 24 calendar months, with the average of the twelve months before each
point as the filled grey line; by year, every year on record. The period still running is
the one point drawn, hollow, because it is the only figure on the line that is not final. The base is the calendar week's arithmetic one size up — this month from the 1st to
today against the same slice of the three months before it, this year from 1 January against
the same day-count of the three years before (`calendarPeriod()` and `periodTotals()` in
`calc.js`, both tested). The Charts tab's copy of the load chart stays weekly.

### Why the figure is a calendar week

"This week" means the week you are standing in — Monday to today — and not the last seven
days. The two only agree on a Sunday night, and the difference is most of the point: a
Monday morning with nothing logged reads **0.0**, because that is what has happened this
week. A rolling window answers a different question — "what have I just done" — which is
what the hero *chart* is for, so its 7-day and 28-day lines stay rolling and its chips stay
labelled "last 7 days".

A part-week cannot be held against a whole-week average: on a Tuesday you would be "80%
below your base" every week of the year, which is noise dressed as a warning. So the base is
the **same slice of the preceding four weeks** — Monday-to-Tuesday of each, averaged. That is
like for like and needs no pro-rating; pro-rating a weekly average by days elapsed would
assume training is spread evenly across the week, and almost nobody's is. Empty weeks count
towards that average, because they are real weeks and dropping them would compare you
against your good weeks only. While the week is still empty no ratio is shown at all —
"0.00× backing off" is arithmetically true and says nothing the big zero has not already
said. The per-sport cards use the same window and the same kind of base.

### Nothing here averages across sports

`Avg Speed` and `Avg Heart Rate` were deleted rather than demoted. Both were means taken
across swims, dog walks and centuries: numbers that described no activity anyone had ever
done. The per-sport row is what replaces them, and it is the reason the row exists.

Longest Ride, Longest Run and Eddington are not repeated either — they are the Records
tab's headline. The career totals that remain sit on one line at the bottom, linking to
Records and Mex rather than restating their figures.

### One computation, two surfaces

The load and cumulative charts are the same functions the Charts tab calls, given a
target to draw into (`LOAD_TARGET` / `SUM_LOAD_TARGET` and the cumulative pair). Two
implementations of one figure drift apart; one implementation with two targets cannot.

---

### Routes as ink

Every row in Recent activities carries a thumbnail of its route: the track, thinned to a
couple of hundred points and drawn as a line in the sport's colour on nothing at all — no
tiles, no labels, the way Strava lays a track over a darkened map. A session with no track
(a pool swim, a turbo session) keeps its colour square in the same 64×40 space, so the names
still line up.

The colour field does the same for a whole month: behind each sport's figure, that sport's
routes from the last 28 days are fitted together into the tile and drawn faintly in the tile's
ink. Fitted together rather than one by one, so a long ride and a short run keep their
proportion, and only the routes near where most of them are — a holiday in the month would
otherwise shrink every local loop to a dot to make room for one far-away line. The smallest
tiles are left alone; a line under a number that size is noise.

The drawing is `routePaths()`, `routesToSvgPaths()` and `homeCluster()` in `index.html`, on
top of `decodePolylinePts()`. Routes may be missing from the on-device copy for older
activities (see "The on-device copy"); a row without one simply shows the square.

## Training load

Every other trend on the Charts tab buckets by `date.slice(0,7)` — a month, which
averages four or five sessions into one bar and hides a build, a taper or a rest week
entirely. This is the only chart at the scale a training decision is actually made on.

Rolling **7-day total** against the **28-day average**, both on one hours-per-week axis
so the gap between them is readable directly. The 28-day line is what you are
conditioned for; the 7-day is what you just did, and the ratio between them is the thing
worth watching rather than either total.

### Why the 28-day line is weighted

The 28-day figure is a *weighted* average of the last 28 days, heaviest in the middle of
the window and tapering to almost nothing at both ends (a raised cosine, in
`CHRONIC_WEIGHTS`). It used to be a flat average — the plain sum of 28 days ÷ 4 — and a
flat average is the worst-behaved smoother there is. Every day enters the window at full
weight and leaves it at full weight 28 days later, so one long ride steps the line up the
day you ride it, holds it flat for four weeks, then steps it down again on a day you may
not have trained at all. That second step is created by the filter, not by anything that
happened, and it is most of what made the line look almost as busy as the raw data.

The two obvious fixes are both **worse than the flat average**, which is not what you
would guess. Measured over a year of realistic training (roughness = mean day-to-day
change, turns = direction changes, step = worst single-day move; lower is smoother):

| 28-day filter | roughness | turns | worst step |
|---|---|---|---|
| flat average (what this replaced) | 0.358 | 138 | 1.98 |
| exponential decay, 28-day constant | 0.514 | 174 | — |
| triangular, newest day heaviest | 0.511 | 174 | 3.21 |
| **raised cosine, 28 days** | **0.182** | **25** | **0.76** |

Exponential decay is the textbook answer for chronic training load and it *decays*
beautifully — but it reacts to each new day with a fixed share of that day's total, so a
five-hour ride jolts it harder than the flat average does. The same goes for any
weighting that puts the most weight on the newest day. **Smoothness comes from tapering
at both ends, not one.**

The raised cosine costs nothing to get it: its centre of mass is 13.5 days back, exactly
where a flat 28-day average sits, so the line is no slower — and across the same year the
two differ in mean by 0.02 h/wk, which is why the figures under the chart did not move.

The **7-day line is deliberately left alone.** It is the "what have I just done" line and
it is supposed to react; smoothing both would leave nothing to read the smooth one
against.

It counts **moving time** unless you ask it for **effort**. The Hours / Effort control on the
Summary's first card (and on Charts → Training load; they are one setting,
`fitness_hero_measure_v1`) changes the figure, the sentence and both charts together. Hours is
the default because every activity has them: effort needs a heart rate, which most walks do
not have. When the two disagree by fifteen points or more against your usual, the sentence
says so whichever is showing, since that is the case neither tells you alone.

**Effort** (`effortOf`) is Banister's training impulse: minutes × heart-rate reserve ×
0.64e^(1.92 × reserve), so an hour hard counts for several easy ones. The resting rate is a
constant 50, not Garmin's: Garmin's is admin-only, and a figure on a public page cannot move
with it. It made no difference worth having in any case (between 45 and 60 it correlates with
Strava's old scores at 0.90 throughout). Strava's own `score` is no longer shown anywhere: on
26 May 2026 its scale fell to about a third for the same effort, which made every comparison
across that date wrong.

Days before the visible window still count towards a 28-day average that reaches back
over its edge, so the first plotted point is a real average rather than a ramp up from
zero.

`rollingWeekly()` is one function serving both hero charts — `pick` decides what is being
totalled and returns it in its final unit, hours for load and miles or kilometres for
distance, which is what lets the same code draw both without knowing about either.

---

## Training monotony

The load chart can tell you a week was ten hours. It cannot tell you whether that was ten
hours spread evenly or ten hours in two sessions, because a total is all it has — and those
are different training carrying the same number.

Foster's pair fills that in. **Monotony** is a week's mean daily load divided by the standard
deviation of those same seven days; **strain** is the week's total multiplied by its
monotony. High monotony means every day looked like every other one, which is the pattern
associated with staleness rather than adaptation. The commonly cited caution level of 2.0 is
drawn on the chart rather than described, because a line you have to hold a number against in
your head is a number, not a chart.

Two decisions worth stating:

- **Rest days count as zeros.** They are most of what creates the variation in the first
  place, and a week averaged over "the days you trained" would score a hard-easy week and a
  relentless one identically.
- **Population SD, not the sample estimate.** Those seven days are the whole week, not a
  sample drawn from a larger one.

A week still in progress is left out — its later days are zeros that have not happened yet,
which would read as the most varied week of the year. A week with nothing in it is skipped
rather than divided by zero, and seven identical non-zero days (SD of zero) are capped rather
than returning infinity.

Strain is deliberately **not** a chip. It is a raw index — hours times monotony — and a bare
"27" means nothing without the weeks either side to compare against, so it gets a sentence in
the verdict where there is room to say what it is. The chips stay on scales the chart itself
shows.

---

## How hard you actually go

The zone chart is built from average heart rates, which is a fair picture of a session as a
whole and says nothing about its hardest minute. `max_hr` has been stored on every activity
all along and appeared in exactly one place: the detail modal of a single activity. Monthly
peaks against monthly averages is the shape that answers "am I still going hard, or just
going often".

The fill runs **between the two lines**, not down to the axis. Filling to the axis shades the
whole 0–190 bpm block, which reads as an accumulating quantity — and a heart rate does not
accumulate. The band between peak and average is what the chart is about.

---

## How the mix has shifted

The Activity mix donut is a snapshot: it says what the split is now and nothing about how it
got there. This is the same question asked of every year at once, as 100% stacked bars.

**Three measures, switchable on the card: distance, moving time, or sessions.** They are not
three views of the same answer — they genuinely disagree, and the disagreement is the
interesting part. On a real history a walk can be 44% of sessions, 27% of hours and 7% of
distance. Which of those you call "the mix" is a choice rather than a fact, so the chart
makes you pick one and names it in the subtitle, the tooltip and the verdict. Distance is the
default, because it is the number the rest of the dashboard leads with. The choice is
remembered in `localStorage` under `fitness_mix_measure_v1`.

Two details worth knowing:

- **Distance uses `dist_mi` directly, not `distIn()`.** This is a share, and a share of miles
  and a share of kilometres are the same number — reading the raw field keeps it that way
  instead of letting the mi/km toggle move a percentage by a rounding step.
- **Measured by distance, a gym session contributes nothing** and drops out of the chart
  entirely. That is arithmetically correct and silently misleading, so the verdict counts
  them and says so: *"129 activities with no distance recorded — gym work and the like — sit
  outside this view; Time or Sessions counts them."*

It ignores both header filters on purpose — a chart of one year's share against itself is a
single bar, and filtering to one sport would read 100% every year.

---

## What gets a reaction

`kudos` is stored on every activity and was shown in exactly one place, the activity modal.
It is charted as an **average per activity per month**, not a monthly total: a total rewards a
busy month and says nothing about whether any given outing landed.

It lives on Social rather than Charts because it is the only number in the dataset that is
about other people rather than about you — and the verdict says so plainly. It tracks when
your followers are online at least as much as what you did, and a chart that did not admit
that would be flattering rather than useful.

---

## Against the same point last year

The chart the Year-over-Year bars could not be.

The delta under Total Distance used to hold the selected year's running total against
the **finished** total of the year before, so from January to December the current year
was behind by however much of it had not happened yet. On 13 September it read *down
31%* on a year that was in fact 10% behind. Where the year in view is still running, the
comparison is now made at the same day of year on both sides; a finished year is still
compared whole, because there that is already fair, and the label says which of the two
it did.

On "All time" it no longer claims "No prior year data" — there is prior year data; the
question simply does not apply to an all-time total. It says what the total spans instead.

The chart itself plots cumulative distance by day of year, the focus year in the accent
and up to four earlier years in greys stepping lighter with age. The first version tinted
the accent towards grey instead, which sounds like the same idea and is not: five steps
between green and grey are five greens, and the years were indistinguishable.

### Which sports the filter offers

The sport row is built from the period on screen, not from a fixed list. A sport with
nothing in the period is a button whose only effect is to empty the page — 2026 has no
swims in it, so 2026 does not offer Swim. `sportsInScope()` answers this, scoped by period
only and never by the sport filter, since it is the list the filter is built from and
filtering it by the current selection would leave a row with one button in it.

The one exception is the sport already selected, which stays on the row even when the
period has none of it, dimmed and marked. A control that deletes itself while it is active
leaves the page filtered to nothing with no visible way back — and stepping year by year
through one sport is exactly when you meet an empty year, so dropping the selection there
would also lose your place.

The same rule applies where a sport would otherwise take up space saying nothing: the
monthly distance chart drops series with no data in the period rather than listing them in
the legend at zero height, and the year-by-year table drops a sport's column rather than
ruling a line of em dashes down the page.

### Closing a readout on a touchscreen

Chart.js shows its tooltip on hover and takes it away on mouseout, and a touchscreen has no
mouseout. (Calendar days have a hover readout too, but only for a mouse: a tap opens the day
itself.) Tapping a chart
pinned that dark box over the plot and nothing short of tapping a different chart cleared
it, so the detail you asked for sat permanently on top of the data you wanted to read it
against.

A second tap in the same place closes it now, and a tap anywhere off the plot closes
whatever is open. Tapping a **different** point still moves the readout there rather than
closing it — "tap again to dismiss" must not turn into "one point per visit". Mouse
pointers are deliberately untouched: there the tooltip follows the cursor, so closing it
while the cursor is still over the plot would last exactly until the next pixel of
movement.

Two things make this less trivial than it sounds:

- **The emulated mouse burst.** A lifted finger is followed by synthesised `mouseover`,
  `mousemove`, `mousedown`, `mouseup` and `click`. Chart.js listens for `mousemove` and
  `click`, so a tooltip closed on `pointerup` reopens milliseconds later at the same
  point. Stopping the click on its own is not enough — the first attempt at this did
  exactly that and failed. The burst is muffled for that one chart for 500ms instead, via
  capture-phase listeners on the document so the events never reach the canvas.
- **A `mouseout` nobody made.** After the tap the browser re-checks what is under its idea
  of the mouse and reports that the pointer has left, which shut the readout as it opened,
  some of the time. Leaving counts for a mouse only; a finger closes a readout by tapping.

"Was it already open?" is read in a capture-phase `pointerdown` on the document, which
runs before the canvas's own listener — by the time the gesture ends the library has
already changed the answer.

### Which activities count as which sport

`typeGroup()` is the single answer, and `Swim` means swimming. Kayaking used to be folded
in there on the grounds that it happens in water, and the Records tab duly reported paddled
distances as swimming bests — 5 km "swims" nobody swam. Being *on* the water and being *in*
it are different sports at different speeds, and nothing downstream can tell them apart
once they share a group. Strava has one `Swim` type covering pool, indoor and open water;
the craft you sit on rather than swim in — Kayaking, Canoeing, Rowing, StandUpPaddling,
Surfing, Kitesurf, Windsurf, Sail — go to `Other` with everything else.

### Where the year lands: the dotted line and its dial

The dotted line runs from today to 31 December alongside the years that actually finished,
which is the only way to see whether being ahead in September means finishing ahead. It is
dotted because it is the one series on the chart that has not happened: a rate carried
forward, and the dial under the plot is *which* rate.

- **This year so far** (left): every day since 1 January, averaged. The steadiest guess and
  the slowest to notice anything — ask it in September after two months off and it still
  remembers May.
- **Just the last week** (right): the last seven days at their own rate. It notices
  everything, including a rest week, and will happily promise fifty-two of whatever you did
  this week.

In between, the window shrinks from the one to the other — geometrically, so halfway on day
257 reads about six weeks rather than four months, because "the last few weeks" is the
question people actually have in the middle of the dial. A line under the slider says in
words what it is reading, and a chip gives the range between the two ends, because that gap
is the uncertainty and belongs on screen rather than in a caveat. The path is straight: a
rate carried forward is a straight line, and drawing anything else would claim knowledge the
dial has not got. No other year is consulted — the years behind the line are on the chart to
be read against, not to shape the guess.

The arithmetic is `yearEndProjection()` and `projectionWindow()` in `calc.js`; the setting is
kept in `localStorage` (`fitness_proj_mix_v1`) and both cumulative cards, Summary and
Charts, read the same one.

`dayOfYear()` is what makes the cumulative chart possible, and `typeMatches()` — one
predicate for the header's sport filter, which had been written out by hand in three
places — is what makes it agree with every other tab. Note that `mapFilterMatches()` deliberately has no
`All` case, because the Map branches on that before calling it; using it as a general
predicate is why this chart first rendered empty.

---

## Pace against distance

`Run Pace Trend` was a monthly mean of every run in the month, so it moved with the
**mix of sessions** — one long run among four parkruns dragged the month down — and was
read as fitness. Chips and a verdict were later added to it, both computed off the same
mean, which made a session-mix artefact more authoritative rather than less.

It is now a point per run: distance on one axis, pace on the other, split into the last
twelve months and everything earlier. That split is the same comparison the verdict
makes, so the chart shows its own claim rather than asserting it.

The verdict is restricted to a **comparable distance band** (3–8 mi / 5–13 km) — far
enough into your usual range for a median to mean something, short enough that one
marathon cannot move it. Quicker is higher, matching every other pace axis in the app.

---

## Pace at the same heart rate

Pace alone cannot separate getting fitter from trying harder on the day. This card
(`sameHeartRate`, panel `eff`) fits speed against heart rate, distance and climbing per mile,
with a step for every half-year, and reports each half-year's pace **at 145 bpm over a usual
distance on usual hills**. Under eighteen months it goes by quarters. Runs only, unless the
header is on a cycling sport with a power meter, when it is watts at 135 bpm. The bar is the
95% interval from the scatter of that half-year's runs; the faint line is the plain middle pace, and the gap between them is the point of the chart.

It replaced *speed per heartbeat*, which divided one by the other and so counted a hilly route
or a longer run as a loss of fitness.

### Does riding help your running?

`rideRunLink` asks whether runs that follow six heavy weeks of riding are faster at the same
heart rate than runs that follow six light ones, with running volume, season, year, distance
and hills all held equal. Its interval is clustered by month, because runs in one month share
their six weeks. It also does the same sum with the riding of the six weeks
**after** each run. Riding you have not done yet cannot have helped, so whatever that finds
is not training, it is that fit months have more of everything in them. Both figures are on
the card, and the second is there to be subtracted from the first.

Needs 150 runs with a heart rate. Always all time and always runs, whatever the header says.

### Regular routes

`regularRoutes` puts together outings that covered the same ground: every track becomes the
set of 120-metre squares it passed through, and two are one route when their squares overlap
by 60% and their distances agree within 8%. So direction does not matter, nor does which
gate you left by. Five outings make a route. Each tile shows its shape without a map and
every outing as a dot, by date and pace; a dot opens that activity.

---

## The distance distribution

On the Mex tab, under the ladder, because Mex is already a statement about exactly this
distribution and the ladder reduces it to a yes/no per bucket. This is the count the
ladder throws away.

Everything else in the app is a sum or a maximum, and neither says anything about shape.
Two athletes with the same annual distance and the same longest ride can have completely
different years: one rides the same loop ninety times, the other rides everything from a
commute to a double century.

Bucket 0 — everything under one whole unit — is included even though Mex ignores it by
construction. It is real training, and often a large share of the count, so leaving it
off would misdescribe the very distribution the chart exists to show.

---

## Calendar colour

Both calendars — the Heatmap tab and the per-year grid on Charts — used to interpolate
one accent by distance, so the only thing a cell could say was *how far*. That is the
fact the rest of the page says loudest, and it left the calendars unable to show the
thing only they can: what the shape of a year is made of.

Hue is now the sport you spent the most **time** on that day; intensity is still
distance. Time rather than activity count decides it, because a day with a three-hour
ride and a ten-minute dog walk is a riding day, and counting activities calls it a draw.

`dayCellBg()` is shared by both calendars so they cannot diverge. A day with no distance
at all — a gym session, a swim logged without one — takes the intensity floor rather than
disappearing. With the sport filter on a single sport every day resolves to that sport
and the calendar looks exactly as it did before, which is correct rather than a
regression. The intensity legend is drawn in neutral greys now that hue carries the
sport; keeping it in the accent would have set up the confusion the recolour removes.

### A caveat worth acting on

Sport colour is now the calendars' primary encoding, which makes one weakness in the
palette matter more than it used to. Run through a CVD checker, **Virtual `#60a5fa` and
Swim `#0ea5e9` are ΔE 5.3 apart in normal vision** — below the 15 threshold, so they are
hard to tell apart even with full colour vision, and 2.6 under protanopia. Moving Virtual
to `#8b5cf6` takes the worst pair to 11.8. Not changed here, because it is a house-style
decision, but it is the one palette change worth making.

---

## Records

Three substantive changes, not just a layout pass.

**The year filter reaches this page.** `renderRecords` read `ALL_DATA` and ignored both
header filters, so "my best of 2026" was not askable — the question a records page most
invites. A `recYear` bar now scopes it. The *sport* filter is still deliberately not
applied, because the sections are already per-sport, and the note under the tables says
so rather than leaving you to wonder.

**Every record says how long it has stood.** The date was always rendered and never used.
`recStanding()` turns it into "5 years" or a green chip for anything set in the last 90
days. Where one activity holds several of a section's records, a line under the table
says so — the old page had the dates and could not notice they were the same day.

**Records that were only the maximum of a trivial set are gone.** `REC_SPECS` names which
records each sport deserves: Most Calories on a dog walk, 138ft of climbing and a swim
pace quoted per mile were arithmetic dressed as achievement. Walks and swims keep longest
distance and longest duration.

The hero row takes the records with the biggest **margin over their runner-up**, with a
floor of 8%. Ranking by margin alone put a climb 1% above its runner-up under a heading
claiming it stood out, so the row carries fewer cards when fewer qualify, and the heading
changes to "Your headline numbers" when nothing does. A record with no runner-up at all
(a single marathon) is unrepeated, not outstanding, and is excluded.

Totals moved out of the bests' card vocabulary entirely — they are a different kind of
fact. Rows open the activity panel, so the 42 repeated Find-in-log and Strava buttons are
gone.

---

## Social

The page used to hold **two incompatible definitions of "social" twenty pixels apart**: a
stat row counted from `athlete_count`, and partner cards counted by regex over activity
titles. With 1,400 activities the first said 300 had company; the second said three
people. Both were computed correctly — presenting them adjacent with no stated
relationship was the defect.

One definition leads now: the participant count, which exists on every activity, as a
three-way split (alone / with one other / group of three or more). Underneath it, in
plain words, is the thing that reconciles the two: *the count knows somebody was there,
it does not know who* — names come only from `w/ Name` in the title, so the table below
is the company you have written down, never more.

The two bar charts became **one table**. Activities and distance ranked the same people in
the same order, so the second said nothing the first had not. The table adds what neither
chart had: **first out**, **last out**, a sport-mix bar, and a Regular / Occasional /
Lapsed chip from recency. It is sorted by *how recently*, not how much — whether someone
is still in your week beats a lifetime total.

A row opens a partner panel on the same shell as gear and activities, listing your
outings together; an outing inside it opens that activity. The delegated click handler
checks `data-act` before `data-partner`; the two never nest, so whichever matches is the
one meant.

The solo-vs-company chart keeps its place and gains the chip-and-verdict treatment. The
verdict is computed, not asserted: it compares the share of *activities* with company
against the share of *distance* and says which way it falls, including the case where
they match and company therefore does not make the day longer.

---

## Activity detail modal

Clicking a Recent activities row on the Summary, or any row in the Activity Log,
opens the activity. It reuses the gear modal's shell — same backdrop, head, stats
grid and section titles — so the two read as one idea rather than two designs.

The header is a **map of the route**, drawn with Leaflet from the stored polyline,
with a green start dot and a red finish dot so a loop can be told from a
point-to-point at a glance. Two cases fall back to the sport tile instead of an
empty grey box, and each says which it is:

- **Starts near home** — the route is deliberately trimmed (see GPS privacy), so
  there is nothing to draw. The modal also carries a "Starts near home · route
  trimmed" marker, rather than implying the activity had no GPS.
- **No GPS at all** — a turbo session, a pool swim, a treadmill run.

The map is **rebuilt on every open, not reused**: setting `innerHTML` destroys the
container it was mounted in, and Leaflet leaks listeners if the container vanishes
without `remove()` being called. `destroyActMap()` runs on open and on close, and
the map is created inside a `requestAnimationFrame` after the backdrop is shown so
Leaflet measures a laid-out container instead of coming up zero-sized.

Below it: every field the activity has, and only those it has — a row is omitted
rather than printed as an em dash. Stopped time appears only when it is at least a
minute; pace for foot sports, speed for everything else. Then the heart-rate zone
split as a single stacked bar in the same colours the Charts tab uses, carrying the
same "estimated, not measured" caveat; any segment bests recorded on that activity;
and three actions — Strava, jump to that item's gear, find it in the log.

One delegated click handler on `document` covers both surfaces and survives every
re-render. It returns early on `closest('a,button')`, so the Strava link and the
buttons inside a row keep their own behaviour instead of opening the modal.

---

## Figure chips and verdicts

The heart-rate zone card set a pattern worth reusing: tinted figure chips under
the plot, then one plain-English line saying what the shape *means*.
`chartSummary(id, chips, verdict)` renders both; `.chart-chips` and
`.chart-verdict` collapse when empty, so a filter that leaves a chart with
nothing to say leaves no gap.

Applied to Monthly distance, Elevation, Activity mix (chips only — the donut is
its own verdict), Effort and When you train. **Deliberately not** applied
to Calories or Year-over-Year: a chip reading "total calories" under a chart of
monthly calories is the axis restated, and the verdict would have to be invented.
A chart earns these only when there is something true and non-obvious to say.

Scope discipline matters here — the first version of the elevation chips divided
all-time climbing by 24-month distance and reported nearly double the real
ft-per-mile. Every figure in a chip is now summed over the same `monthKeys` the
chart itself draws, and the distance chip says "last 24 months" rather than
calling a two-year figure a total.

---

## Filtering the log

A button beside the search opens a panel (`renderLogPanel`); everything in it applies as it is
typed. While anything is on, the button turns pink and says *Filtered · 3*, and each filter is a
tag under the search that takes itself off, so it cannot be forgotten with the panel shut. The
totals above the table are for what is left. Filters last until the page is reloaded.

- **Dates and types picked here win over the header's**, and the line at the top says so. Leave
  them alone and the header still applies.
- Limits are kept in miles, feet and seconds and shown in whichever units are on, and compared as
  the table prints them: up to 10 km keeps a run the table calls 10.0.
- An activity with no reading is not under any limit on it. No climbing at all is a reading.
- *Started between* 22:00 and 05:00 goes round midnight.
- *Find in log*, from anywhere else in the app, clears the filters first.

The rules are `logMatches()` and `logChips()` in `calc.js`.

## Look back

One tab, `review.js`, second in the row, over whatever the header is on. `yearReview()` in `calc.js` works out
every figure once, and the cards, the story and the pictures are the same canvas drawing at
different moments, so they cannot disagree.

- **Which stretch.** The header's, and its sport. All time is every year at once (below). An
  unfinished year says so on every card and is compared with last year *to the same day*.
- **The last 30 days, 90 days or 12 months** (`reviewSpan`) are held against the same days of
  every other year. The bars become days, weeks or months (`reviewBars`), and "your biggest 30
  days yet" is only said when no 30 days in a row, ending on any date, ever held more
  (`reviewHeadlineRoll`). The effort card is left out: it is a figure for a year.
- **Today is not a day missed** until it is over.
- **A card exists only if there is something behind it.** No records, no records card. "Your
  10th biggest year of 10" is not said: only the top three places are.
- **A record has to have beaten something.** The first ever time over 10 km is a start.
- **A run of days counts from where it began** (`streakUpTo`), not from 1 January. One that
  was already going when the year started takes the Days card, because a year's own longest
  streak can never be more than the year.
- **A day has one colour** (`daySport`): the sport with the most moving time. A walk gives way to anything
  else of ten minutes or more, and the key says *Only a walk*. Outdoor and indoor rides count separately.
- **A first is not a record.** `reviewFirsts` lists the first time for anything: a sport, a
  distance (100 km, 100 miles, 5 km up to the marathon) or a climb. One outing takes the
  longest it earned, and is not then also listed as the longest ride. A year with a handful
  of firsts and records between them has one card for both.
- **Your usual** (`reviewLoop`) is the way round gone most, from five times up, every outing
  laid over the last. It uses the same matching as Regular routes.
  Under it goes how many outings went through any one spot (`reviewSpot`, a hundred metres square) at
  least a mile from home. A count is all that function gives back: it is never said where.
- **For the same effort** is `sameHeartRate` a year at a time. "About level" means the
  difference is inside what the scatter of the runs allows.
- **A thin year fills its space.** Twelve rides are drawn large rather than in a corner, two
  records have their routes drawn under them, a sport that was 97% of the year is not given a
  card about the mix.
- **Hours against miles** (`rvRatesCard`) lays each sport's share of the hours beside its share
  of the distance, with what an hour of each was worth. It needs the two to differ by eight
  points for something, or there is nothing to see.
- **In a day** (`reviewInADay`) squeezes the stretch into twenty-four hours, with every sport's share
  drawn from midnight on one clock. It wants 28 days and five minutes a day. All time has a clock
  for every year.
- **You against you** (`reviewVersus`) puts every year's best 5 km on one start line, and every
  year's best 10 km on another beside it, and stops both as the quickest finishes. Each runs at its own even
  pace. Both tracks show the same share of their race, so dots level with each other are equally far behind.
  A year without both has one race instead: whichever distance it does best over, the half
  and the marathon only if it won them. Three years at least, and not for a rolling stretch, which overlaps the years.
- **Distance** is this year's line run against every other year's (`reviewRace`), stopped at
  today, with the last round number of lifetime miles to go by (`reviewPassed`).
- **The UK, square by square** is below.
- **The big one** is the longest day out by moving time, with a walk counting for half: a
  day's sightseeing with the watch left running should not beat a hundred-mile ride.
- **Away from home** is a trip at a time (`reviewTrips`): everything more than 60 miles from home
  until there is an outing at home again, whole even when only one sport is picked. Every year
  at once uses places instead (`reviewAway`). Names come from the lookup the page already does for its location pills;
  a place without one yet goes by its date. Zwift's coordinates are left out.
- **Day and night** (`reviewDaylight`) draws each outing against sunrise and sunset at home,
  worked out from the date (`sunTimes`) with Britain's clocks, whatever the phone's are set to.
  Only outings near home count as begun in the dark, and Zwift never does. A sunrise is seen by
  being out when it happens, one a day.
- **Small hours belong to the night before**, so a 1 am finish is neither early nor late.
- **Temperature comes from rides alone** (`reviewTemps`), five miles or more. A watch reads the
  wrist it is on: walks come out at 25° in January. A bike computer sits in the wind.
- **The highest you stood** ignores a barometer that made it up (`highPoint`): nobody stands
  further above the lowest point of a ride than the ride climbed. The Records tab uses it too.
- **Race days** (`reviewRaces`) are the ones Strava has marked and the ones whose title says so,
  less any the Data check tab was told are not. A triathlon saved as three activities is one
  race, timed from the first start to the last finish.
- **In your own emoji** (`reviewEmoji`) counts the ones in the titles, once an outing. Six
  different ones, or one used twenty times, earns the card.
- **Nothing here suggests doing more.** The targets are minimums, so there is no card of what is
  still in reach. `reviewReach` is left for the Summary's December prompt.
- **The headline** is the first of a short list that is true: a sport's best year by a
  quarter or more, then the biggest year, a first hundred miles or marathon, a marathon best,
  records, days, then how it compared with the year before (`reviewHeadline`).
- **One sport picked in the header** is named on every card, because a picture leaves the
  page and takes no filter with it.
- **Pictures** are Instagram's Story (1080 × 1920) and Post (1080 × 1350). Everything is laid
  out in the post, and the story centres it, leaving 285px clear top and bottom where
  Instagram puts its own buttons.
- **Saving them all.** One button saves every card of the selection, and on All time a second
  saves every year as well, a folder each. A computer gets one zip (`zipParts`, stored and not
  compressed, since a PNG already is). A phone gets the share sheet, which is the only way into
  its photos, or the zip. Phones only open that sheet just after a tap, so when the pictures
  took longer than that the button says *Ready: tap to save*; Android takes ten at a time.
  Pressing the button while it works stops it (`rvJob`).
- **Garmin's card is not a picture.** It needs the admin key, has no save button, `rvBlob`
  refuses it whatever asks, and it is left out of every zip. The effort card uses Strava's own
  heart rates only, never one filled in from Garmin.

**Between the lines** (`rvBetweenCards`) is the second part of the page, with its own *Play from
here*: what the routes say by accident. The page is in two parts because Instagram takes twenty
pictures in a post and a year now has more. `RV_BETWEEN` is the list and the order, and the finale
always comes last. Everything is read from the outline of a route once (`routeGist`: its length, area, furthest
point and thirty-two points along the way) and Zwift is left out of all of it, since its roads are not a choice.
Each has a floor below which there is no card.

- **Out of the door** (`reviewDoor`): the bearing of the furthest point of everything begun at
  home, forty or more. The one in a hundred that goes much further runs off the rim.
- **Which way round** (`reviewTurns`): back within a tenth of its length of the start, and round enough not to
  be there-and-back. The sign of the area says clockwise or not.
- **Land circled** (`reviewLand`): half-kilometre squares whose middle is inside a loop, each
  counted once, against the size of somewhere (`LAND`).
- **Going nowhere** (`reviewStill`): start to finish less moving time, and the middle ride's share
  of it alone and with each person, so that one long lunch does not decide it. With it, the
  distance over every hour there was.
- **Where runs stop** (`reviewTenths`): just past a whole mile against just short of one, in the units of
  the page. Only when there are 1.6 times as many, or it is chance.
- **Déjà vu** (`reviewTwins`): the same way round a fortnight or more apart, within three seconds.
  Anything stopped on a multiple of five minutes is left out: that is a watch being read.
- **Lookalikes** (`reviewLookalikes`): the country a loop looks like. Both are put on the same middle and
  brought to the same area, and nothing is turned, stretched or flipped, so north is up on both. It asks how much
  of the two overlaps, how far apart the lines run at their worst, and how unlike an egg the country is,
  since any loop can be a country with no shape of its own. Fifty or so outlines (`RV_LANDS`)
  come from [Natural Earth](https://www.naturalearthdata.com), in the public domain, and ones nobody would know by
  sight were left out. The first has to be plain to anyone (.71), or there is no card.
- **Signed** (`reviewDigits`): the year written in routes, turned but never bent, stretched or
  flipped, out of everything up to then. Every digit has to be legible and to look less like the other nine, or
  there is no card, so some years have none. A digit that comes twice is the same route twice.

*Not built, on purpose*: the hour you are likeliest to be out. It is a good statistic and it tells
whoever sees the picture when the house is empty. Nor a card of what did not make the highlights, nor
the years as tree rings: both were mocked up and turned down. *Land circled* has no map under it, but the loops do all meet at home, so somebody
who knew the roads could place it: the same thought as the close-up below.

*Taken out*: the average position of all the miles, on a map. It needed explaining, and it was a place
nobody had been. A card here has to make sense at a glance. Also what was done each Christmas Day.

**The UK, square by square** (`rvSquaresCard`) fills in each one kilometre square of the Ordnance
Survey's grid that a route went through, so a square here is a square on a paper map.
`osGrid()` turns latitude and longitude into it, and the tests hold it to the Ordnance Survey's own
worked example; `osNear()` reads it off between the corners of a tenth of a degree, within three metres,
because a million points the long way is seconds on a phone. `kmSquares()` follows the line
between points, so a square clipped at a corner counts, but not across a gap of more than five
kilometres. Zwift's London is left out, and so is anything over the border. A square is under a
pixel wide with the whole country on the card, so the map draws them a little large and the
busiest 40 km is drawn again beside it at a size where a square is a square. Black is for the first time ever,
pink has been before, grey is from before and not this time. The outline (`RV_UK`) is
[Natural Earth](https://www.naturalearthdata.com)'s, which is in the public domain; Shetland is
in a box, as it usually is. *The close-up is centred on where you live, near enough*: worth a
thought before posting it.

**Every route** (`rvPileCard`) is every route of the stretch drawn on top of the others, in the
order they were done, and sits above the other cards because it is the one with a choice to make
and the only one that saves as a video. Each is turned to the same size (`rvRound`: the smallest
circle that holds it, north up), so a lap of the block counts the same as a day in the hills and
nothing in the picture says where any of it was. It needs ten routes. The switch is kept on the
device: *one colour*, or *by sport*, where each sport has a layer of its own, the few Zwift roads
underneath, and the figures become how many of each. The more there are the fainter each line is,
or four thousand would be a solid disc. Finished routes are kept on a sheet (`rvSheet`) so a frame
only draws the ones that are moving.

**The video** (`rvVideo`) is drawn a frame at a time through the browser's own H.264 encoder
(WebCodecs) and wrapped by `mp4Parts()` in `calc.js`; there is no library and nothing is uploaded.
Ten to thirteen seconds at the usual speed, 30 frames a second, in the same two Instagram sizes, about 1 MB a second. It is
an MP4 and not a GIF because Instagram does not take GIFs. A browser without the encoder is not
offered the button.

**Speed.** Half, usual and half as fast again, beside the routes and at the top of the story,
one setting for both and kept on the device (`rvSetSpeed`). A saved video follows it, and says so
in its name (`2026-routes-0.5x-story.mp4`): the drawing takes longer or shorter and the finished
picture is held for the same 2.6 seconds (`rvLong`). A video waiting to be saved is let go when
the speed, colour, size or year is changed, and one being made is stopped (`rvPicked`).

**Every year at once.** With the header on All time, or *All years* on the shelf, the cards
come from `careerReview()` and are mostly a row or a column a year, because what fourteen
years have to say that one does not is what changed: each year as a barcode, the streak as a
square a day, the big one of every year, how the sports and the hour of day shifted, where
each record started and stands, how long each round number of miles took (`reviewMilestones`),
every square of the UK, and everywhere away from home by true bearing and distance.
Below them is **one picture a year**, the closing card of each, oldest first: they save
together, and Instagram takes twenty in a post. A year with nothing in it keeps its place in
the columns and is not counted in "14 years".

**The card on the Summary.** From 15 December it says how much of the year is left, and
through January that the finished one is ready (`reviewPrompt`). Only on a device with the
admin key, and each is answered once: playing it or putting it away records the year in
`fitness_review_seen` on that device. It cannot reach anyone who does not open the app.

---

## Zwift routes ↔ virtual rides

Zwift writes the route name into the activity title, so `zwiftRiddenIndex()`
joins the Notion route catalogue to your VirtualRide activities on a normalised
name match (lowercase, non-alphanumerics collapsed, `includes`). Route names
shorter than six characters are skipped — "Hilly" would match half of Watopia.

Matched routes get a "Ridden N×" chip, and any route matched but not marked
Complete in Notion is listed in a callout above the groups. The join is
read-only: it never writes a status back.

### Estimated time for outstanding routes

Every completed route carries the time it actually took, so the outstanding ones do not
need a guess from first principles — they need this rider's own history fitted and
extrapolated. `zwiftFit` does ordinary least squares on

```
seconds = a x distance_mi + b x elevation_ft
```

**No intercept**, because a route of no length takes no time; letting the line float
produced a meaningless positive constant that made every short segment look slow. Both
coefficients are interpretable on purpose: `3600/a` is a flat speed you can sanity-check
and `b` is the seconds each foot of climbing adds. On the current catalogue that reads
**24.8 mph flat and 7.3 minutes per 1000 ft**, R² 0.984, typical miss under six minutes
against a mean route of 35.

**The times are hand-entered and some are impossible.** A 19.8-mile route logged at 60
seconds, a 6.5-mile one at 44, a 0.2-mile KOM at 7. Those three rows alone dragged the
fitted flat speed from 24.8 to 25.1 mph and the climbing cost with it. Anything implying
an average outside **4–40 mph** is refused a vote in the fit — it is not a real ride time.
Dropping them took RMSE from 6.7 to 5.9 minutes.

The fit is over the **whole catalogue**, never the filtered view: how fast you ride is a
fact about you, so narrowing to one map changes which rows are listed, not what a route is
predicted to take. It is cached per data load rather than recomputed on every keystroke.

Guards worth knowing: fewer than eight usable rows and it returns `null` and the app shows
nothing, rather than a confident number built on four rides. If the two columns are
collinear (every route climbing at the same rate) or the fit comes back saying climbing
makes you *faster*, it falls back to distance alone — worse, but never absurd.

**Where it shows.** A `~31:40` against any route that is not Complete and has no logged
time, lighter than the real stats beside it and always with its tilde, because an estimate
must not read like a fact. Open a route and the detail panel shows it next to the actual
time, with how far the model was over or under — the one place it can be caught being
wrong.

**The 27 outstanding routes have these estimates written into Notion's `Est. Duration`.**
That property was not the empty field it was taken for: it held published round-number
estimates (`05:00`, `02:30`, `00:20`) on 53 routes. The outstanding ones were overwritten on
2026-09-15 with the fitted values, to the nearest minute in `HH:MM` — the column's own format,
and seconds would be false precision against a ±6 minute typical error. **The 26 completed
routes kept their published values**, since a route with a logged time has no use for a
prediction.

Every pre-overwrite value is in `notion/est-duration-backup-2026-09-15.json`, so any of them
can be put back by hand.

Two things follow from storing it. A written estimate is a **snapshot**: the fit moves every
time a route is completed, and nothing rewrites Notion, so the stored numbers drift from the
app's live ones. And the app shows whatever `Est. Duration` holds verbatim, labelled *(in
Notion)* rather than *(published)*, because for most rows it is no longer a published figure.

### Staying in step with Notion

The tab shows this device's saved copy (`zwift_routes_v1` in localStorage) at once,
then asks the Worker. Two things used to let a device sit on a days-old copy without
saying so: it only asked when the tab was opened, and a failed request fell back to the
saved copy with nothing but a console error. A desktop left on the tab showed a route as
not started for five days after it was completed on the phone.

- **It asks again when you come back.** On `focus`, `visibilitychange` and a
  back-forward-cache `pageshow`, at most every 20 seconds, and never while a route is
  open for editing or counting down to its move, since redrawing would discard what you
  were typing.
- **A badge beside the search says where it stands**: green **Up to date**, amber
  **Not synced · 5d old** when the Worker could not be reached, or **Checking…**. The
  refresh button beside it calls `/zwift-routes?refresh=true`, which skips the Worker's
  cache. The badge's tooltip says when Notion was last checked and that the year and
  sport filters do not apply to this tab; that used to be a line of its own.
- The counts (`60 shown of 361 · 88% complete`) sit at the right of the same row. They
  were the search box's placeholder, which was small and grey and vanished as soon as you
  typed.

### Planning and completing a route

- **A dot on the Planned filter** while it has routes and is not the open filter, since
  Planned is usually what gets ridden next.
- **A planned date saves when its picker closes** (the tick on iOS, a click elsewhere on
  desktop), not on change: iOS fills an empty date field with today and fires change the
  moment it opens. Picking a day for a Not started route makes it Planned. Notion holds
  some planned rides with a start time; they are read as the local day they fall on, and
  Save only sends a planned day that changed so the time is not wiped.
- **Calendar dots say how a planned day went**: green once the route is Complete, red
  once its day has gone by without it, and the ride colour for today on. A note above the
  calendar counts the missed ones with a button to show the first, the day list says
  "Missed · tap to move", and the route's row carries a "Missed 20 Oct" flag. The rule is
  `zwiftPlanState` in `calc.js`.
- **Completing without a time keeps the route where it is**, with its form open and a
  note asking for the time; it counts down out of the list once the time is saved, or
  straight away on "No time". A completed route with no time is flagged "No time".
- **The form keeps itself consistent before Save**: Complete fills today's date if none
  is set, moving off Complete clears the date, and picking a completion date makes the
  route Complete. A date in the future, or a Complete with no date, is refused. Times are
  read leniently (`parseZwiftTime`): `1:02:03`, `30:21`, or digits alone (`10203`), since
  the iOS number pad has no colon; impossible ones like `00:75:00` are refused.
- **The Planned filter shows a calendar** of planned days. Saving a new one moves it to
  that month, and the month arrows carry a dot when routes not yet complete are planned
  before or after the month in view.
- **The Complete filter shows routes completed by year**, by the date completed in
  Notion, with a Routes/Distance switch. Planned routes stack on top in the Planned blue,
  on the year they are planned for; one with no day yet, or a day already gone, counts
  towards this year, so a finished year never grows. This year's pace (from day 30) is a
  paler cap above done and planned together, drawn only where it adds to them. Completed routes with no date are counted in the total but not
  placed in a year, and the subtitle says how many. The arithmetic is `zwiftYearStats`
  and `zwiftYearVerdict` in `calc.js`.
- **Saving a time on a route that is not Complete offers "Mark complete"**, which saves
  it as Complete with today's date (or the one already entered) and leaves the time alone.
- **A route just marked complete stays put for five seconds**, counting down with a
  **Move now** button, instead of vanishing from the Planned or Not started list the
  instant its status stops matching. On the All and Complete filters, where it would not
  leave, there is no countdown. `test/smoke.mjs` drives save → suggest → countdown → gone.
- On a phone each route's name takes its own line and wraps. The stats, estimate and
  badges never shrink, so the name used to be the only thing that could, and it was cut to
  a few letters (or to nothing beside a Rebel badge).

---

## Google Calendar sync

Every route that is not yet Complete and has a planned ride gets an event in the main
Google Calendar: **🚴 Route name**, marked **private**, with the route's facts and links in
its description. Drag the event and the plan moves; change the plan in the dashboard or in
Notion and the event moves. A Complete route is left alone, event and all, so the calendar
keeps where each ride actually happened.

- **Length.** The route's estimate, plus a fifth of it and never less than ten minutes,
  rounded up to five: Notion's *Est. Duration* where it has one, otherwise the dashboard's
  own fit from your completed times (the `~30:21` on each row), otherwise an hour.
- **No start time** makes an all-day event on the planned day. Give it a time in the
  dashboard (the **Start time** box beside *Planned ride*) and it becomes a timed event.
  Notion stores the time with its zone (`ZWIFT_TZ`, default `Europe/London`), so it reads
  back as the same hour.
- **How fast.** A save in the dashboard moves the event at once. A drag in Google, or an
  edit made directly in Notion, is picked up by a reconcile that runs every 15 minutes
  (its own cron, `*/15 * * * *`, which does nothing else) and on demand at
  `GET /calendar-sync` (admin key).
- **Which side wins.** The one changed last. Notion keeps edit times to the minute, so the
  calendar wins only when its event changed more than a minute after the page did.
- **Deleting the event** clears the plan (the route stays Planned, with no day), unless the
  page was edited again afterwards, in which case the event is put back.
- **Which events are its own.** Each carries private extended properties `zwiftSync=1` and
  `zwiftRouteId=<Notion page id>`. That tag is the only thing the sync reads or writes in
  the calendar; your other events are never touched, and no mapping is stored anywhere.

### Setting it up (once)

The Worker needs three secrets. None of them goes in this repository or in a chat: they go
straight into Cloudflare.

1. **A Google Cloud project.** At [console.cloud.google.com](https://console.cloud.google.com)
   create a project (any name, e.g. *Fitness dashboard*). In **APIs & Services → Library**,
   enable the **Google Calendar API**.
2. **The consent screen.** In **Google Auth Platform** (or *OAuth consent screen*): user
   type **External**, an app name and your email. Under **Data access** add the scope
   `https://www.googleapis.com/auth/calendar.events`. Under **Audience** add your Google
   address as a test user, then press **Publish app**. *This matters:* an app left in
   *Testing* has its refresh tokens expire after seven days and the sync stops. Publishing
   a personal app needs no review; Google just shows an "unverified app" warning when you
   sign in, which is expected.
3. **An OAuth client.** **Clients → Create client**, type **Web application**, with the
   authorised redirect URI `https://developers.google.com/oauthplayground`. Keep the
   **Client ID** and **Client secret** it shows.
4. **A refresh token.** Open the
   [OAuth 2.0 Playground](https://developers.google.com/oauthplayground). Click the gear
   icon, tick **Use your own OAuth credentials**, and paste the client ID and secret. In
   *Step 1* type the scope `https://www.googleapis.com/auth/calendar.events` into the box
   and press **Authorize APIs**; sign in with the calendar's account and allow it (through
   **Advanced → Go to … (unsafe)** on the unverified warning). In *Step 2* press **Exchange
   authorization code for tokens** and copy the **Refresh token**.
5. **The secrets.** In the Cloudflare dashboard, **Workers & Pages → activities-api →
   Settings → Variables and Secrets**, add three of type *Secret*: `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`.

Within 15 minutes every planned route still to ride is in the calendar. Until all three
secrets are set the sync does nothing at all. If it stops later, the Worker log says
`Google token refresh failed (400 invalid_grant)`: the token was revoked or the app went
back to Testing; repeat step 4 and replace `GOOGLE_REFRESH_TOKEN`.

## Recovery (Garmin)

The owner's daily health numbers, from Garmin's **Personal API** (Garmin Connect →
*Personal API key*; launched October 2026). They are **health data**, so:

- **Never public.** They are not part of `/activities`, so not of the CV's snapshot either.
  They are served only by `GET /health`, which needs the admin key, with
  `Cache-Control: no-store, private`.
- **Never stored on a device.** The dashboard asks for them only when it holds a key, keeps
  them in memory, and drops them the moment the key is forgotten. The service worker never
  caches `/health`. A device without a key (or whose key the Worker refuses) never asks and
  shows nothing of them: no section, no empty card.

**What is kept.** Per day, in KV under `garmin_v1`: steps and step goal, resting heart
rate, average stress, Body Battery high and low; sleep duration, score and quality, deep /
light / REM / awake time, when sleep started and ended (local clock), Garmin's sleep need
and overnight breathing rate; overnight HRV with its 7-day average, balanced range and
status. Per Garmin activity, under `garmin_acts_v1`: start (local and GMT), type, moving
time, distance, average HR, seconds in each of the five Garmin HR zones (and power zones
when recorded), aerobic and anaerobic Training Effect with its label, training load and
Body Battery used; best average power over 15 durations from 1 second to 5 hours (the
power curve), normalised power, TSS and IF; the VO2 max, FTP and lactate threshold Garmin
held after it; breathing rate; and for a run, cadence, stride, ground contact time and
balance, vertical oscillation and ratio, grade-adjusted speed and fastest 1 km / mile /
5 km / 10 km / half / marathon splits. Per day, as well: time at each stress level, Body
Battery charged and drained, intensity minutes, and what sleep need was built from
(baseline and Garmin's reason codes for training, sleep history, HRV and naps) with its
recommended bedtime. Nothing of nutrition, weight or cycle tracking.

**What you told Garmin** about an activity is not in the activity list, only in each
activity's own record (`/activity-service/activity/{id}`, one request each): your RPE
(stored 10 to 100, shown out of 10), how you felt (very weak to very strong), how closely it
followed a planned workout (`directWorkoutComplianceScore`) and, when there was one, that
workout's name (`…/{id}/workouts`), and recovery heart rate. Each run reads these for the
last week's activities, then works back through the rest to `DETAIL_FLOOR` (2021, before
which watches did not ask), eight a run while the activity history is still arriving and
whatever budget is left once it is in. An activity read this way is marked `det` and kept
when the list is reread (`mergeActs`). Garmin files sleep and HRV under the morning you woke up, so the night before an
activity is that activity's own date.

**How far back.** Everything Garmin holds, back to 1 January 2013 (`GARMIN_FLOOR`). The free
Workers plan allows 50 subrequests a run, so each run spends at most 40 (`GARMIN_BUDGET`):
first the token, the last four days and the last week of activities (or back to wherever
the last good read got to, see below), then the daily
backfill a year at a time (about 27 requests a year, newest first), and only once that
reaches 2013 the activity backfill, a month at a time. Progress is kept in KV, so a run
picks up where the last stopped. At eight runs a day the whole history lands in about two
to three days; each `GET /health?refresh=1` (admin) runs an extra pass.

**After an outage.** `backfill.through` is the last day a recent read reached, and the next
one starts from there, so a run that fails for a week costs nothing but the wait. It takes up
to eight weeks in one go (`CATCH_UP_DAYS`) and carries on next run past that, always reading
the last four days as well. A store from before this was kept is searched once for a hole of
two days or more in the last eight weeks (`firstHole`). Until December 2026 it read four days
whatever had gone before, so anything longer than that was missing for good.

**A rating typed in late.** Each activity's own record is read once, usually within hours. One
from the last week that still has no RPE is asked for again once a day.

**When Garmin refuses part of it.** Some accounts answer 400 to a request reaching back
before they existed. A refusal like that (a 4xx other than 401 and 429) is about the
request, not the moment, so it is noted in `backfill.skipped` and passed over, never
retried for ever: a refused year of summaries is asked for again a month at a time, half
a year per step (`back.sumWin`), and a refused month or sleep, HRV or activity window is
skipped. The cursor is saved after every step and a run that fails part-way keeps what it
read, the last few days included; before this, one refused year stopped the history there
and threw each later run's new days away with it. The Recovery header says how far back
the days go, whether the cron is still reading further, and how many spans Garmin would
not send.

**Where it shows.** Charts → Recovery, which exists only for a device holding the key:
- **Resting heart rate and training**: the last 90 days, whatever the period control says,
  with resting HR as a line (red dots on nights HRV was outside its range) over training
  time as bars. The verdict leads with a resting HR rise of 5 bpm or more, then overnight
  breathing up a breath a minute or more on the month before (often the first sign of
  illness), then three or more of the last seven nights below the HRV range, then the
  all-clear (`recoveryVerdict` in `calc.js`).
- **Sleep**: score, or with the switch, deep / light / REM / awake stacked.
- **Bedtime and wake time**: floating bars from falling asleep to waking, with the spread of
  bedtimes as the steadiness figure.
- **HRV**: overnight HRV against its balanced range.
- **Steps**: a day's average against the goal, by day, week, month or year (auto from the
  period, overridable; a year that is only partly recorded says how many days in its tooltip). Today is left out, being half-counted.
- **What each workout costs you**: Body Battery used against hours moving, one dot per
  Garmin activity, coloured by sport, with Body Battery per hour as the chips.
- **What kind of training it was**: hours under each Training Effect label, stacked by week
  or month. Garmin's labels are its own judgement; the verdict says so.

- **Sleep against what you needed**: hours slept (pale where short) against Garmin's need
  and your baseline, with how often Garmin raised the need and for what
  (`needReasons`). Its recommended bedtime is the green band on the bedtime chart.
- **Stress through the day**: hours at rest, low, medium and high, stacked. It moves with
  HRV, since Garmin reads stress from it; the verdict says so.

Charts → Performance (only when Garmin holds power, VO2 max, FTP or recovery HR):
- **Best power for every duration**: the period's best at each duration, the same span a
  year earlier, and the all-time best (dashed), with the ride each came from in the
  tooltip. Rides recorded only on Zwift or Strava never reach Garmin, so their power is
  not here, and the empty state says so.
- **VO2 max and FTP over the years**: the last estimate each month, rides and runs apart,
  across all history whatever the period.
- **How fast your heart rate recovers**: each activity's recovery heart rate, and the
  average. Most watches record the fall over two minutes (higher is fitter), a few the
  heart rate at two minutes; `recHrMeaning` tells which from the values and the chart
  words itself to match.

Charts → Running (only when Garmin holds runs with running dynamics):
- **Running form**: cadence and stride, or ground contact and vertical ratio, run by run
  or by week or month.
- **Fastest splits**: the period's and the all-time fastest at each distance, inside any
  run. Garmin holds only what a Garmin recorded, so `bestSplits` is given the Strava
  activities too and the quicker of the two stands, marked when it is Strava's. Garmin's
  times carry thirteen decimals: `fmtPRTime` rounds before it splits, so 59.7 seconds is
  the next minute, not ":60".

**Readings that cannot be right.** A watch now and then writes a stride of a hundred metres
or a cadence of forty. `readingFaults` (`calc.js`) holds each running figure, split and best
power to what a body can do, and a stride to the run's own pace and cadence as well. Whatever
fails is left out of the chart, the averages, the bests and the weekly email, and **listed under
the card** (`showOdd`) with what that figure usually is and a way to the activity, where it is
marked too. Nothing is dropped in silence. The limits are deliberately wide: they catch a
fault, not a strange day. A nought is a figure the watch never took, so it is not averaged (a few
of those are enough to drag a month down) and not flagged, only counted in the words under the
chart. Heart rate over 200 has its own mark in the Activity Log.

Every chart here that groups days over time (sleep, bedtime, HRV, steps, sleep need,
stress, Training Effect, recovery HR and running form) has a Days / Weeks / Months / Years
switch (`pickUnit`); until one is pressed the period decides. These follow the period control (sleep, bedtime, HRV, steps, workout cost, Training
Effect, sleep need, stress, power, recovery HR and running), bucketing by day up to 45 days, by week up to 400, by month beyond
(`healthRange`, `healthAutoUnit`, `healthBuckets` in `calc.js`).

Elsewhere, still only with the key:
- **Summary → This morning**: last night's sleep and score, HRV and its status, resting HR
  and Body Battery, in one line.
- **Measured heart-rate zones.** Each Strava activity is matched to its Garmin twin (same
  day, starts within three minutes, moving times within a third of each other, nearest
  first, each Garmin activity used once: `garminMatch`). A matched activity's estimated
  zones are swapped for Garmin's measured ones, everywhere zones are used, and the zone
  chart's subtitle counts how many were measured. Forgetting the key restores the
  estimates.
- **Each activity**: *How it felt* (your RPE and feel, the workout it followed and how
  closely, recovery heart rate), then *From Garmin* (normalised power, TSS and IF, VO2 max,
  breathing; for a run, its form), then *The night before, and what it took*: sleep,
  HRV, resting HR, Body Battery peak, Body Battery used and Training Effect. The zone bar
  says when it is measured.

**A lesson in hiding.** The Recovery header, zone and morning line are hidden with the
`hidden` attribute, but `.charts-grid`, `.section-header` and `.sum-morning` set `display`,
which beats the attribute's user-agent style: the empty section showed without a key (no
data was ever sent). A `[hidden]{display:none!important}` rule for those (and the
Performance and Running sections since) fixes it, the
rearrange buttons skip panels in hidden zones, and the smoke test checks what is on screen
(not the attribute) with no key and with a refused key.

**How it is read** (`garmin.js`). The `GARMIN_API` secret is swapped for a 24-hour bearer
token at `POST https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token`
(`Authorization: ApiKey <key>`), then these are read: `/usersummary-service/v2/dailysummaries`
(a year a request), `/sleep-service/sleep/dailySleepSummariesByDate` (31 days),
`/hrv-service/hrv/daily/{start}/{end}` (28 days: its limit is undocumented) and
`/activitylist-service/activities/search/activities` (45 a page), and each activity's own
`/activity-service/activity/{id}` (and `…/workouts` where it followed one). A 204 or 404 is no data,
and a 401 mid-run renews the token once. Paths and fields are from Garmin's own client
(`garmin-connect-personal-api-python` 1.0.0) and the `gcpapi-sync` models generated from
Garmin's OpenAPI document. It has its own cron (`20 */3 * * *`), and KV is written only
when something changed.

**When the key expires.** A Personal API key lasts 30 days to a year. When Garmin refuses
it, the stored days are kept and the chart says *"Garmin refused the GARMIN_API key: it has
probably expired"*. Make a new key in Garmin Connect and replace the `GARMIN_API` secret.

**Not built yet**: sleep against riding efficiency (worth showing only past ~30 nights, and
saying so if there is no link), and RPE against Training Effect (worth it only once RPE has
been logged for a while).

## Garmin and Strava together

The sums are in `calc.js` under *What Garmin and Strava say together*, and need the admin key
unless it says otherwise. Every one is worked out in the browser; nothing new is asked of
either service.

**Data check.** A tab that appears, with a count, only while something looks wrong. Answer the
last one and it says so, takes you to the Summary and hides itself. `dataChecks()` lists:

| What | Rule |
|---|---|
| Readings no one could have done | The odd readings the Running cards already leave out |
| Too quick to be true | An average over 5.5 mph for a walk, 13 for a run, 35 for a ride |
| Saved twice | Two activities that started within two minutes and ran side by side |
| Races not marked | A name that says race on a run or ride not marked as one |
| Heart-rate zones | Garmin's lactate threshold falls outside zone 4 here, or has moved four beats in six months |

Nothing is changed for you: a fix is made on Strava and arrives with the next full pull (three
a day). An answer is kept in the notes as `seen[key]`: 1 is *leave it*, 2 is *this reading is
right*, which puts a running-form reading back into the charts, and a time in seconds is *I
have put it right on Strava*, offered once you have been to look. That is trusted for two days
(`FIXED_TRUST`), so the row goes at once instead of waiting for the pull, and comes back if the
change never arrives. On a phone the Strava links open the activity, or your profile for the
zones, rather than the website's edit and settings pages, which the Strava app takes but cannot show. The zones compared are this
app's own, from your highest heart rate, because Strava's need a permission the app lacks.

**Heart rate Strava does not have.** `applyGarminActivities()` fills an activity's average from
its Garmin twin and marks it `_hrFill`; the activity says *from Garmin*. Effort needs a heart
rate, so it reads higher on a device with the key than on one without. The fill is undone when
the key goes, and never reaches the stored copy or the backup.

**Load for what Garmin missed.** Garmin works load out on the watch, so a ride that never went
through one has none. `loadModel()` takes the ratio of Garmin's load to this app's effort (time
and heart rate) on every activity that has both, by sport, and `loadDays()` applies the middle
one to the rest. The card draws it paler, and says how far out the estimate typically is on
activities where the answer is known. No heart rate, no estimate.

**The other cards**: shoes at the same pace, and the day after a hard ride against a rested day
(regressions, so that pace and year are held level, with a 95% range); runs you rated 3 or less
that went over 89% of threshold; HRV and resting heart rate for a week after your biggest days;
steps outside runs and recorded walks (from cadence); and the last sixteen weeks against those
before a marathon. That last one is open to all, apart from its sleep and heart-rate rows. Add
your next marathon as a *Race* and it lines up with the start line.

### Notes

One KV record, `notes_v1`, no TTL, read and written only with the admin key and held in memory
by the page: life events, yearly targets, and what the data check has been told. `cleanNotes()`
decides what may be kept, on both sides. Changes show at once; taps in quick succession go in
one write, since KV takes about one a second to a record. `base` stops two devices writing over
each other, but KV can serve a copy up to a minute old, so changes made on two devices inside
the same minute can still lose one.

**Targets.** Strava has goals but no way to read them, so they are set on the Summary card:
5,000 miles of cycling (Zwift included), 1,000 of running and 750 of walking (`GOAL_START`)
until changed. A year without targets of its own takes the latest earlier one's. Next year's
can be set from 1 December. The cycling line says how much was outdoors and how much virtual.
They are minimums, so nothing suggests raising one.

**Events.** Shaded on the charts over time, with a mark to hover or tap for the name. Not on
yearly views, where everything touches something. *Did something happen here?* offers weeks
under 40% of usual (`trainingDips`), changes in the usual week (`trainingShifts`) and new bikes.
With the calendar set up it also offers what the diary has within three days of each, trips
first, repeating events and birthdays left out. Only the main calendar is read, only names and
dates, only when the card is on screen, and nothing is kept until you add it.

### Backup

Settings, *Backup*, with the key: everything as JSON (activities as Strava gave them, gear,
Zwift routes, Garmin days and activities, notes, layout) or the activities as a CSV. There is
no way to load one back in. The JSON holds health data.

## Weekly email

Every **Tuesday from 07:00 London**, the Worker emails last week, Monday to Sunday, to
`WEEKLY_TO`. Tuesday rather than Monday so the weekend's rides and the Sunday night's
sleep have synced first. `weekly.js` builds it (pure: stored data and a week in, `{ subject,
html, text }` out); `jmap.js` sends it through Fastmail's API, copied from the Tasks app's
morning digest.

**What it holds**, each part only when there is something to put in it: the week in one
line; training time, distance, climbing and count against the four weeks before (with the
load ratio's word: steady, building, easing off…) and the same week last year; a bar for
each day by sport; every activity with its Training Effect, your RPE and feel, the workout
it followed and how closely, Body Battery used, normalised power and recovery HR;
heart-rate zones as Garmin measured them, with the easy / tempo / hard split; Training
Effect labels and Garmin's load for the week; power bests at 5 s, 1, 5, 20 and 60 minutes
against the 90 days before and all time; sleep each night against need, with why the need
moved and Garmin's suggested bedtime; HRV each night, resting HR against the four weeks
before, steps, Body Battery charged, stress, and the readiness verdict as of Sunday; running
form and fastest splits; Zwift routes done, planned for this week and overdue; the year so
far against last year. It looks like the Japan planner's email: an ink header block, grey
section cards with small corners, each titled by an icon and label over a hairline, white
rows inside, links underlined in the accent, and the planner's dark palette for clients
that follow the system's dark mode. Charts are table cells, which every mail client draws;
the only images are the section icons. A *Send it now* of last week counts as that
Tuesday's send, so it does not arrive twice.

**When it goes.** It rides on the quarter-hour calendar cron rather than a cron of its own:
Cloudflare's free plan allows five cron triggers across the whole account, and the Tasks
app holds one. Each firing checks the owner's clock (`ZWIFT_TZ`, London by default) and
returns at once unless it is Tuesday, 07:00 or later, and last week has not gone yet. A
mark in KV (`weekly_email_v1`) is written before each try, and a week gets at most three,
so a send whose mark failed to save cannot repeat every quarter hour.

**Setting it up (once).** The only thing it needs is a Fastmail API token on this Worker:
1. Fastmail → Settings → Privacy & Security → **Connected apps & API tokens** → New API
   token, **Mail** scope with read and write, nothing else. (The Tasks app's token works
   too, if you would rather not make another.)
2. Cloudflare → Workers & Pages → **activities-api** → Settings → Variables and Secrets →
   Add, type **Secret**: `FASTMAIL_TOKEN`. Deploy if the page offers it. Or
   `npx wrangler secret put FASTMAIL_TOKEN`.

`WEEKLY_FROM` and `WEEKLY_TO` are in `wrangler.toml` (`hello@laurencekellett.co.uk`); the
first must be an address the token may send as, the second is comma-separated.

**Checking it**, all with the admin key, and from Settings → Emails on a device that
holds it (*Preview last week* opens it in a new tab; *Send it now* sends):

| Route | What |
|---|---|
| `GET /weekly/preview` | The email in the browser; sends nothing. `?week=2026-10-21` for the week holding that day, `&format=text` for the plain part |
| `GET /weekly/status` | What the cron would decide now: the owner's day and hour, the next week, who it goes to, whether the token is set, and the last try |
| `POST /weekly/send` | Sends now. `?week=` as above; `&reset=1` once after changing the token or address |

**Filtering it.** Every one carries the header `X-Fitness-Weekly: fitness-weekly-email`
(build a Fastmail rule on that) and ends with `FT-WEEKLY` for searching.

| What it says | What to do |
|---|---|
| `FASTMAIL_TOKEN is not set` | Step 2 has not run, or its version was not deployed |
| `Fastmail session 401` | The token is wrong, expired or lacks Mail scope |
| `Fastmail has no identity for …` | `WEEKLY_FROM` is not an address the account sends as; the error lists the ones it can |
| Nothing arrived | `/weekly/status`: not yet Tuesday 07:00 London, no token, or `last` holds the error |

## Look back email

Every **31 December from 10:00 London**, one email saying the year's Look back is ready to
post, with a button that opens it (`/?tab=review&year=2026&type=All`: the sport is in the link,
because without it the page opens on whichever was picked last). `yearly.js` builds and sends
it, on the weekly email's page, cron, addresses and token, so there is nothing to set up.

10:00 because the 09:00 sync has brought in the morning's outing by then. A 31st that failed
is caught up on New Year's Day, still about the year before. The mark is `yearly_email_v1` in KV, three tries a day at most.

It carries the link and not the pictures: they are drawn by the page, on the phone that saves
them, and a Worker has nothing to draw with. The 31st is the first day the page counts the year
as whole and the pictures stop saying "so far". There is still some of the day left at ten, so the
email says to save them after the last outing. The figures are
Strava's only, nothing from Garmin, since what it is about gets posted.

| Route, with the admin key | What |
|---|---|
| `GET /yearly/preview` | The email in the browser; sends nothing. `?year=2025`, `&format=text` |
| `GET /yearly/status` | When it goes next, who to, and the last try |
| `POST /yearly/send` | Sends now. On 31 December or 1 January it counts as that year's; on any other day it does not |

The same two buttons are in Settings, *Emails*. It carries `X-Fitness-Yearly:
fitness-look-back-email` and ends with `FT-LOOKBACK`.

## To do: Zwift Routes data in Notion

Gaps in the Notion **Zwift Routes** database, as of 24 October 2026. The dashboard copes
with every one of them (a missing distance means no time estimate, and a calendar event
for that route falls back to an hour), but each should be filled in. Tick and delete as
they are done.

**Wild Isles / Tour of Watopia 2026 routes**, added before launch:
- [ ] **One Ride to Rule Them All**: Zwift Insider link, Strava segment link.
- [ ] **Molten Momentum**: Zwift Insider link, Strava segment link.
- [ ] **Crit Cross**: Zwift Insider link, Strava segment link.
- [ ] **Caldera Cruiser** (renamed from "Caldera Coaster"): distance and climbing. Check
  that the Zwift Insider link (`/route/caldera-cruiser/`, guessed from the usual pattern)
  opens, and that Strava segment 42374295 is this route's.
- [ ] **Laps, Camera, Traction**: confirm the name's punctuation (taken from the Zwift
  Insider address).
- [ ] **Event Only** tags: once the expansion is live, check whether any of the Tour of
  Watopia routes (One Ride to Rule Them All, Molten Momentum, Crit Cross) are event only.
- [ ] **Distance and climbing** for California Dreamin', California Roll, Four Foalsmen,
  Pacific Pursuit, Seafoam Circuit and Watt Goes Up Must Come Down came from a summary of
  Zwift Insider's pre-launch teaser. Check them against the route pages after launch.
  (The Watopia 150!'s 0 ft is confirmed.)

**Older routes:**
- [ ] **Shared Strava segments**. Each group below points at one segment; give each route
  its own, or confirm the share is right:
  - The Über Pretzel / Three Little Sisters (certainly wrong)
  - Gran Fondo / Grand Central Circuit / Grand Central Circuit Reverse
  - Classique / London Classique (possibly one route under two names: keep one?)
  - Greater London Loop / Greater London Loop Reverse
  - The Highline / The Highline Reverse
  - LaGuardia Loop / LaGuardia Loop Reverse

**Bulk:**
- [ ] **ZwiftHacks links** missing on about 311 routes, in the existing form
  `https://zwifthacks.com/app/events/?route=<route name>`. Claude can fill these in.

## Ideas not built

Nothing in this section exists. It is a place to leave a design worked out far enough
that picking it up later does not mean starting again — everything above documents what
the app actually does, and mixing the two is how a README starts lying.

### Cost per use

**The figure.** What each thing has cost you per outing, and per mile — a bike at £2,000
over 210 rides is £9.52 a ride and £0.49 a mile. It pairs well with retirement: for kit in
rotation the number keeps falling every time you use it, and for a retired pair it is final,
which is the closest this dashboard could get to saying whether something was worth buying.

**Rough guides, not real prices.** £2,000 for a bike and £120 for a pair of shoes, unless a
specific item says otherwise. These are class defaults chosen to make the arithmetic
demonstrable; they are not what any particular item cost. Real per-item prices should not be
committed to this repo — the natural home is the gear record in KV alongside `brand`, `model`
and `retired`, which the Worker already keeps and which never appears in version control.

**A default must not be able to pass itself off as a fact.** A card reading "£9.52 / ride"
computed from a guessed £2,000 is asserting something untrue with the same confidence as the
distance above it, and the reader cannot tell which is which. Anything derived from a class
default has to be visibly approximate — a `≈`, a lighter weight, an "est." — and an item with
a real price entered should read differently from one without. This is the same rule the rest
of the card already follows: where two figures disagree the count is labelled "Uses" rather
than "Runs", so neither has to lie.

**Which denominator.** Per use is the more visceral figure; per mile is the fairer one across
items, because it does not punish a bike for being ridden in long sessions rather than short
ones. Probably both, the way the hero cards already switch measure — and probably not on the
two charts, which rank your whole history and have no business carrying an estimate.

**Where it goes.** The trio (Uses / Moving / Climbed) is full. The wear row and the service
row are both label-left, value-right one-liners, and a third of those fits underneath without
touching the card's hierarchy.

### Another chaseable score

**The risk here is not running out of ideas, it is metric inflation.** Mex and Eddington
work *together* because they contradict each other: Mex is governed by the low end and
rewards variety, Eddington by the middle and rewards repeating long days. A third score has
to measure an axis neither touches, or it dilutes both. Four tests an idea has to pass
before it earns a tab:

1. **Hard to move.** If it shifts every week it is a total, not a score.
2. **It says what to do next.** Mex's gap list is why that tab is worth opening.
3. **Not a running total in a costume.** "Everest multiples" is cumulative elevation in a
   hat.
4. **It can stall or fall.** The shared weakness of both current metrics is that they only
   ever go up, which is why Eddington-by-year exists.

#### Max Square — the one worth building

Score the largest *solid square* of map tiles ever ridden through: a 12×12 is 144 contiguous
tiles with no holes. The only idea here on a genuinely different axis — **space, not
distance** — and the infrastructure is already in place: `cellsOf()` on the Map tab drops
every route point into a fixed ~330 m grid and **Ground covered** already counts distinct
cells. What is missing is the square, a largest-all-ones-square scan over the occupied set.

It passes all four tests, and passes the fourth in the most interesting way: growing from 11
to 12 can require one specific lane on the far side of town, because a single missing tile
ruins the square. That is Mex's "one gap caps you" logic applied to geography.

**Two problems to solve first.** The GPS privacy trimming removes points within ¼ mile of
home, which punches holes in exactly the tiles ridden most — right where a square wants to be
centred. And at 330 m the tiles are finer than the ~1 km most tools use, so the number will
not be comparable with anyone else's unless a coarser grid is kept alongside.

#### The 366

How many distinct days of the calendar year have ever been trained on, out of 366. A lifetime
collection, and the 29th of February is the hardest tile in it. Cheapest of these to build:
dates alone, `dayOfYear` already exists, and the visual is a 366-cell grid in a styling
language the heatmap already speaks. The appeal is Mex's — once you are in the 300s the
remaining days are a short, very specific list.

**Weakness:** it saturates. At 360/366 it stalls permanently, and the last six are whatever
dates you are reliably away or ill.

#### Weekly Eddington

W weeks of at least W units. Same maths, different bucket, and it would reuse `eddingtonOf`
unchanged — but it inverts what daily Eddington rewards: unreachable with heroic days, only
with never taking a week off.

**Weakness:** derivative. The good kind, in that it contradicts the original rather than
echoing it, but it is still Eddington with the bucket changed — better as a second figure on
the Eddington tab than as a tab of its own.

#### The 24

Has an activity ever been started in every hour of the clock? `time` is on every activity and
nothing scores it.

**Score the longest unbroken run of hours, not the raw count.** The 1–5am cells are not an
achievement, they are a sleep-deprivation goal, and a metric that rewards them is a bad
metric. As a run it asks "how wide is your training day", which is a fair question.

#### Grit index

Share of distance done below 5 °C or above 25 °C. `temp` currently feeds the activity window
and the year in review, and nothing else.

**Weakness:** you cannot choose the weather, so it fails test 2 outright. Better as a badge on
a cold ride than a score on a tab.

#### Rejected, and why

- **Everest multiples** — cumulative elevation in a costume. Fails test 3.
- **Kudos score** — measures your followers, not your training.
- **Longest streak** — already exists, and it punishes sensible rest.
- **PB density** — needs the per-second streams the Worker does not fetch.

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Map shows nothing after sync | Worker may not have been deployed with the new code — check GitHub Actions ran successfully, then hit refresh in the app |
| Location pills show "Sync to load" | Data in KV cache pre-dates the `near_home` field — force a refresh with the ↻ button |
| OAuth redirect_uri error | Strava app Authorization Callback Domain must be exactly `activities-api.lk-ff7.workers.dev` (no `https://`, no `/callback`) |
| `/activities` returns empty array | Token refresh failing — visit `/debug` for raw Strava response |
| `X-Cache: MISS` every request | KV namespace not bound — check Worker → Settings → Bindings for a `CACHE` binding |
| GitHub Actions deploy fails | `CLOUDFLARE_API_TOKEN` secret missing or expired — regenerate and re-add in repo Settings → Secrets |
| AI summary stale | Force regeneration: `https://activities-api.lk-ff7.workers.dev/activities?refresh=true` |
| Zwift Routes tab shows "Could not load Zwift routes" | Check `NOTION_API_KEY` is set as a Worker secret, and that the Notion integration is connected to the "Zwift Routes" database (`•••` → Connections in Notion) — a valid key with no database access still 404s |
| Zwift route edit fails to save | Error message shows inline on the still-open edit row; check the Worker logs for the Notion error code (401 = bad/expired key, 404 = integration not connected, 429 = rate-limited, try again) |
