/* Browser smoke test.
 *
 * calc.test.js covers the arithmetic; nothing there can tell you the page boots.
 * This does: it serves the repo over HTTP, stubs the Worker, drives a real
 * Chromium, and fails on any console error or unhandled rejection.
 *
 * Run with `npm run smoke`. Chromium comes from Playwright.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};

// ── Fixture ───────────────────────────────────────────────────────────────────
// Enough shape to exercise every tab: several years, every sport group, a route,
// gear, a training partner, a race, and a near-home activity.
function fixture() {
  const out = [];
  const today = new Date();
  const sports = ['Ride', 'VirtualRide', 'Run', 'Walk', 'Swim', 'WeightTraining'];
  const thisYear = String(today.getFullYear());
  // 25 hours apart, so 420 of them always reach back past the last New Year: at 20 they
  // covered 350 days, and from mid-December every row fell in the current year.
  for (let i = 0; i < 420; i++) {
    const d = new Date(today.getTime() - i * 36e5 * 25);
    const iso = d.toISOString().slice(0, 10);
    // Swimming stopped at the end of last year. It is the case the sport filter has
    // to handle: present across all time, absent from the year you are looking at.
    // Kayaking takes its place — the sport that used to be filed under Swim and put
    // paddled distances into the Records tab as swimming bests.
    let type = sports[i % sports.length];
    if (type === 'Swim' && iso.slice(0, 4) === thisYear) type = 'Kayaking';
    out.push({
      id: 1000 + i,
      date: iso,
      time: '07:30',
      type,
      sport: type,
      // Dave and Sarah appear throughout, so they read as current. Nige only ever
      // appears in the oldest third, which is what puts him in the dormant group —
      // without someone on each side of the line the grouping cannot be tested.
      name: i % 11 === 0 ? `Morning ${type} w/ Dave & Sarah`
          : (i > 300 && i % 7 === 0) ? `Evening ${type} w/ Nige`
          : `${type} session ${i}`,
      dist_mi: +(2 + (i % 40) * 0.9).toFixed(2),
      dist_km: +((2 + (i % 40) * 0.9) * 1.60934).toFixed(2),
      mt: 1800 + (i % 20) * 600,
      et: 1900 + (i % 20) * 600,
      elv: (i % 30) * 40,
      hr: 120 + (i % 40),
      // The Worker sends both of these on every activity; without them the charts
      // built on them would be tested only in their empty state.
      max_hr: 150 + (i % 30),
      kudos: i % 17,
      cad: 80 + (i % 15),
      cal: 400 + i,
      speed_mph: +(8 + (i % 12)).toFixed(1),
      speed_kph: +((8 + (i % 12)) * 1.60934).toFixed(1),
      // The Brooks only ever appear in the oldest third, so the retired pair is also
      // the pair used least recently — the Gear tab has to hide it for being retired,
      // not for being old.
      gear: i % 2 ? 'Canyon Ultimate CF SL 8' : (i > 300 ? 'Brooks Ghost 14' : 'Nike Pegasus 40'),
      wtype: i % 37 === 0 ? 1 : 0,
      commute: i % 13 === 0,
      has_map: i % 3 !== 0,
      near_home: i % 5 === 0,
      lat: 53.8362 + (i % 9) * 0.01,
      lng: -2.5964 + (i % 7) * 0.01,
      polylines: i % 3 !== 0 ? ['_yjgI~xzNod@_q@g^fw@vj@vj@~W_q@'] : [],
      temp: 5 + (i % 20),
    });
  }
  return out;
}

const ENVELOPE = {
  data: fixture(),
  updatedAt: new Date().toISOString(),
  hrZones: { source: 'strava', zones: [110, 130, 150, 170] },
  // `kind` is what the Worker reads off Strava's gear id — b… a bike, g… a shoe — and
  // what the Gear tab shelves by. One of each, so the shelving can be tested at all.
  // One retired pair, so the shelves have something to hide and the toggle has
  // something to bring back.
  gearMeta: {
    'Nike Pegasus 40': { retired: false, kind: 'shoe' },
    'Canyon Ultimate CF SL 8': { retired: false, kind: 'bike' },
    'Brooks Ghost 14': { retired: true, kind: 'shoe' },
  },
};

// Zwift route catalogue. Completed routes follow an exact rule — 180 s a mile plus
// 1 s a foot climbed — so the fitted estimate has a known right answer. One row is
// the impossible kind the real database contains (a 19.8-mile route logged at 60
// seconds) and must be refused a vote in the fit.
const ZWIFT_FIXTURE = (() => {
  const rows = [];
  for (let i = 0; i < 14; i++) {
    const d = +(2 + i * 1.5).toFixed(1), e = 50 + i * 40;
    const t = Math.round(d * 180 + e);
    const hh = String(Math.floor(t / 3600)).padStart(2, '0');
    const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const ss = String(t % 60).padStart(2, '0');
    rows.push({
      id: `done-${i}`, route: `Done Route ${i}`, maps: ['Watopia'],
      distance_mi: d, elevation_ft: e, est_duration: null,
      date_completed: '2026-01-0' + ((i % 9) + 1), time: `${hh}:${mm}:${ss}`, time_sec: t,
      status: 'Complete', planned_ride: i === 0 ? '2026-01-31T17:05:00.000+00:00' : null,
      link_zi: null, link_strava: null,
      link_zh: null, in_route_list: true, directions: null, last_edited: null,
    });
  }
  rows.push({
    id: 'impossible', route: 'Impossible Row', maps: ['Watopia'],
    distance_mi: 19.8, elevation_ft: 810, est_duration: null,
    date_completed: '2026-02-01', time: '00:01:00', time_sec: 60,
    status: 'Complete', planned_ride: null, link_zi: null, link_strava: null,
    link_zh: null, in_route_list: true, directions: null, last_edited: null,
  });
  // Outstanding: the ones that need an estimate. 10 mi + 100 ft = 1900 s = 31:40.
  [['todo-a', 'Todo Route A', 10, 100, 'Not started'],
   ['todo-b', 'Todo Route B', 25, 2000, 'Planned'],
   ['todo-c', 'Todo Route C', 4, 0, 'Blocked']].forEach(([id, route, d, e, status]) => {
    rows.push({
      id, route, maps: ['Watopia'], distance_mi: d, elevation_ft: e,
      est_duration: id === 'todo-a' ? '00:30' : null,
      date_completed: null, time: null, time_sec: null, status,
      planned_ride: null, link_zi: null, link_strava: null, link_zh: null,
      in_route_list: true, directions: null, last_edited: null,
    });
  });
  return rows;
})();

// ── Library stubs ─────────────────────────────────────────────────────────────
// Only the surface the dashboard actually touches. `update()` and `destroy()` are
// counted so the test can tell an in-place update from a rebuild.
const CHART_STUB = `
window.__stubChartUpdates = 0;
window.Chart = class {
  constructor(ctx, config) {
    this.canvas = ctx && ctx.canvas ? ctx.canvas : ctx;
    this.ctx = ctx;
    this.config = config || {};
    this.data = (config && config.data) || { labels: [], datasets: [] };
    this.options = (config && config.options) || {};
    this._destroyed = false;
    // Just enough tooltip to exercise the page's own open/close handling. The real
    // library opens on touchstart and again on the mousemove and click a browser
    // synthesises after a tap — which is the whole reason that handling is subtle —
    // and the point it lands on follows the x coordinate.
    this._active = [];
    const self = this;
    this.tooltip = {
      getActiveElements: () => self._active,
      setActiveElements: (a) => { self._active = a || []; },
      get opacity() { return self._active.length ? 1 : 0; },
    };
    const cv = this.canvas;
    if (cv && cv.addEventListener) {
      const openAt = (clientX) => {
        const r = cv.getBoundingClientRect();
        self._active = [{ index: Math.max(0, Math.round((clientX - r.left) / 10)), datasetIndex: 0 }];
      };
      cv.addEventListener('touchstart', (e) => {
        const t = e.touches && e.touches[0]; if (t) openAt(t.clientX);
      });
      cv.addEventListener('mousemove', (e) => openAt(e.clientX));
      cv.addEventListener('click', (e) => openAt(e.clientX));
      cv.addEventListener('mouseout', () => { self._active = []; });
      (window.Chart._reg || (window.Chart._reg = new Map())).set(cv, this);
    }
  }
  setActiveElements(a) { this._active = a || []; }
  update() { window.__stubChartUpdates++; }
  destroy() { this._destroyed = true; }
  resize() {}
};
window.Chart.defaults = { color: '#000', borderColor: '#eee', font: { family: '' } };
window.Chart.register = function () {};
window.Chart._reg = new Map();
window.Chart.getChart = (c) => window.Chart._reg.get(c) || null;
`;

const LEAFLET_STUB = `
(function () {
  function chainable(extra) {
    const o = Object.assign({
      addTo() { return o; }, remove() { return o; }, setOpacity() { return o; },
      on() { return o; }, setLatLngs() { return o; }, setLatLng() { return o; }, setStyle() { return o; },
      bringToFront() { return o; }, getBounds() { return { isValid: () => true }; },
    }, extra || {});
    return o;
  }
  const map = () => chainable({
    setView() { return map; }, flyTo() {}, flyToBounds() {}, fitBounds() {},
    invalidateSize() {}, removeLayer() {}, addLayer() {}, getZoom: () => 13,
    getCenter: () => ({ lat: 53.8, lng: -2.6 }), remove() {}, on() {}, off() {},
  });
  window.L = {
    map: () => map(),
    tileLayer: () => chainable(),
    polyline: () => chainable(),
    circleMarker: () => chainable(),
    marker: () => chainable(),
    canvas: () => ({}),
    divIcon: (o) => o || {},
    latLngBounds: (pts) => ({ isValid: () => !!(pts && pts.length), pad: () => ({}) }),
    latLng: (a, b) => ({ lat: a, lng: b }),
    control: { layers: () => chainable() },
    DomUtil: { create: (t) => document.createElement(t) },
  };
})();
`;

// ── Static server ─────────────────────────────────────────────────────────────
function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404).end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

// ── Harness ───────────────────────────────────────────────────────────────────
const results = [];
let failed = 0;

// `npm run smoke -- main touch` runs only those parts. Each part opens its own browser
// context, so they can also be run side by side in separate processes; with no names
// everything runs, which is what CI does.
const PARTS = ['main', 'errors', 'keys', 'garmin', 'zwift', 'offline', 'touch', 'motion', 'days', 'reads'];
const ONLY = process.argv.slice(2);
const unknown = ONLY.filter((p) => !PARTS.includes(p));
if (unknown.length) { console.error(`No such part: ${unknown.join(', ')}. There is ${PARTS.join(', ')}.`); process.exit(2); }
const runs = (part) => !ONLY.length || ONLY.includes(part);

async function check(name, fn) {
  try {
    await fn();
    results.push(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    results.push(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

// The Worker's host is activities-api.lk-ff7.workers.dev, so a '**/activities**'
// glob also matches https://activities-api.../zwift-routes — the '//' in the scheme
// supplies the leading slash. Playwright prefers the most recently registered
// handler, so every page.route('**/activities**') added after the Zwift stub
// silently took the Zwift fetch as well and handed it the activities envelope.
// Anchor on the path: /activities must be followed by a query string or nothing.
const ACTIVITIES_ROUTE = /\/activities(\?|$)/;

const TABS = ['summary', 'review', 'map', 'charts', 'heatmap', 'records', 'mex', 'eddington', 'social', 'gear', 'log', 'zwift'];

async function main() {
  const { server, port } = await serve();
  const base = `http://127.0.0.1:${port}`;
  // Prefer a Chromium already on the machine (CI images and this sandbox ship one)
  // over whatever build this Playwright version would download.
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  );
  // Every device with a key asks for its notes and, with some to name, looks round the diary.
  // Stood in for on every context, so no scenario reaches the live Worker; a route a page
  // sets for itself still wins.
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await newContext(o);
    await ctx.route(/workers\.dev\/notes$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ events: [], goals: {}, seen: {}, updatedAt: 0 }) }));
    await ctx.route(/workers\.dev\/calendar-around$/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ configured: false, found: [] }) }));
    return ctx;
  };

  // One page per scenario, each with its own console-error collector.
  async function open({ apiStatus = 200, apiBody = ENVELOPE, offline = false, skipLibs = false,
                        serviceWorkers = 'block', viewport = { width: 1400, height: 900 },
                        hasTouch = false, timezoneId, colorScheme } = {}) {
    // Service workers are blocked by default here. Once one is active it serves the
    // CDN requests itself, and a service worker's own fetches do not pass through
    // page.route() — so the library stubs below would be bypassed and the test
    // would be measuring the network, not this page. The worker gets its own
    // scenario at the end, where it is the subject rather than an interference.
    const ctx = await browser.newContext({ viewport, serviceWorkers, hasTouch, isMobile: hasTouch,
      ...(timezoneId ? { timezoneId } : {}), ...(colorScheme ? { colorScheme } : {}) });
    // The Zwift routes are private: a device shows them only once it holds a key, so the
    // scenarios that are about the Zwift tab run on a device that has been given one.
    await ctx.addInitScript(() => { try { localStorage.setItem('fitness_admin_key', 'test-key'); } catch (e) {} });
    const page = await ctx.newPage();
    const errors = [];
    // Deliberately blocked third-party assets (fonts, tiles, geocoding) and missing
    // gear photos — which the page already handles with a fallback tile — are the
    // harness's noise, not the page's failures.
    const IGNORE = /net::ERR_FAILED|Failed to load resource|gear-images|favicon/;
    page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

    // Tiles and fonts are third-party and not what this is testing.
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
    await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());

    // Chart.js and Leaflet are served as stubs rather than fetched from their CDNs.
    // What is under test here is the dashboard's own lifecycle — that the libraries
    // are fetched on demand rather than up front, that a filter change updates the
    // existing charts instead of rebuilding them, that the map mounts when its tab
    // opens. None of that is a test of Chart.js or Leaflet, and pulling 350 KB over
    // the network would only make the suite slower and able to fail for reasons
    // that have nothing to do with this repo.
    if (!skipLibs) {
      await page.route(/chart\.umd\.min\.js/, (r) =>
        r.fulfill({ status: 200, contentType: 'text/javascript', body: CHART_STUB }));
      await page.route(/leaflet\.js(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'text/javascript', body: LEAFLET_STUB }));
      await page.route(/leaflet\.css(\?|$)/, (r) =>
        r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    }

    await page.route(ACTIVITIES_ROUTE, (r) => {
      if (offline) return r.abort('failed');
      return r.fulfill({ status: apiStatus, contentType: 'application/json', body: JSON.stringify(apiBody) });
    });
    await page.route('**/zwift-routes**', (r) =>
      // The Worker says what kind of caller it saw; these scenarios are about the Zwift tab
      // as the owner uses it, so the stub answers as it does for an admin key.
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-Key-Level': 'admin', 'Access-Control-Expose-Headers': 'X-Key-Level' }, body: JSON.stringify({ data: ZWIFT_FIXTURE, updatedAt: new Date().toISOString() }) })
    );
    // The panel order syncs through the Worker. Left unstubbed this is a real
    // request to a real Worker from every test in the file: slow, and it would make
    // the suite's results depend on somebody's saved layout.
    await page.route('**/prefs**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ prefs: {}, updatedAt: 0 }) })
    );

    // The refresh's own account of itself. Idle unless a check says otherwise.
    await page.route('**/refresh-status**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ state: 'idle' }) })
    );

    // A test that sets a key would otherwise ask the live Worker for /health, whose
    // CORS rightly refuses this origin and logs an error. No Garmin here.
    await page.route('**/health**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: false }) })
    );

    await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
    return { ctx, page, errors };
  }

  // ── 1. Happy path ───────────────────────────────────────────────────────────
  if (runs('main')) {
    const { ctx, page, errors } = await open();
    await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });

    await check('boots and clears the loading skeleton', async () => {
      assert(!(await page.locator('body.is-loading').count()), 'skeleton still up');
    });

    await check('renders the hero figure from data, not a placeholder', async () => {
      const t = (await page.locator('#sumWeekHours').innerText()).trim();
      assert(t && t !== '—', `hero still reads "${t}"`);
    });

    await check('loads Chart.js on demand and draws the summary charts', async () => {
      assert(await page.evaluate(() => !!window.Chart), 'Chart.js never loaded');
      const drawn = await page.evaluate(() => Object.keys(typeof charts!=="undefined"?charts:{}).length);
      assert(drawn > 0, 'no chart instances registered');
    });

    await check('does not load Leaflet until the map is asked for', async () => {
      assert(!(await page.evaluate(() => !!window.L)), 'Leaflet loaded on the Summary tab');
    });

    await check('every tab renders without a console error', async () => {
      for (const tab of TABS) {
        errors.length = 0;
        await page.evaluate((t) => window.setTab(t), tab);
        await page.waitForTimeout(400);
        assert(errors.length === 0, `${tab}: ${errors[0]}`);
        const visible = await page.locator(`#tab-${tab}.active`).count();
        assert(visible === 1, `${tab}: panel did not become active`);
      }
    });

    await check('loads Leaflet once the Map tab is opened', async () => {
      await page.evaluate(() => window.setTab('map'));
      await page.waitForFunction(() => !!window.L, null, { timeout: 15000 });
      await page.waitForFunction(() => typeof _map!=="undefined"&&!!_map, null, { timeout: 15000 });
    });

    await check('switching units re-renders without tearing every chart down', async () => {
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(500);
      const before = await page.evaluate(() => typeof __chartStats!=="undefined"?{ ...__chartStats }:null);
      await page.evaluate(() => window.setUnit('km'));
      await page.waitForTimeout(600);
      const after = await page.evaluate(() => typeof __chartStats!=="undefined"?{ ...__chartStats }:null);
      assert(before && after, 'chart stats not instrumented');
      assert(after.updated > before.updated, `no charts updated in place (updated ${before.updated} → ${after.updated})`);
      const created = after.created - before.created;
      assert(created === 0, `${created} charts were rebuilt from scratch on a unit toggle`);
    });

    await check('a sport with nothing in the period is not offered for it', async () => {
      const sportsOffered = () => page.evaluate(() =>
        [...document.querySelectorAll('#headerTypeFilters .type-btn')].map((b) => b.dataset.type));

      await page.evaluate(() => window.setYear('All'));
      await page.waitForTimeout(300);
      assert((await sportsOffered()).includes('Swim'), 'all time should still offer Swim');

      // The fixture's swimming all happened last year.
      await page.evaluate(() => window.setYear(String(new Date().getFullYear())));
      await page.waitForTimeout(300);
      const now = await sportsOffered();
      assert(!now.includes('Swim'), `this year still offers Swim: ${now}`);
      assert(now.includes('All') && now.includes('Ride') && now.includes('Run'),
        `the sports that did happen went missing too: ${now}`);

      await page.evaluate(() => window.setYear('All'));
      await page.waitForTimeout(300);
      assert((await sportsOffered()).includes('Swim'), 'Swim did not come back on all time');
    });

    await check('the selected sport stays put when its year runs out, marked empty', async () => {
      // Otherwise the control removes itself while active and the page is filtered to
      // nothing with no visible way back.
      await page.evaluate(() => window.setType('Swim'));
      await page.evaluate(() => window.setYear(String(new Date().getFullYear())));
      await page.waitForTimeout(400);
      const btn = await page.evaluate(() => {
        const b = document.querySelector('#headerTypeFilters .type-btn[data-type="Swim"]');
        return b && { empty: b.classList.contains('type-btn-empty'), active: b.classList.contains('active') };
      });
      assert(btn, 'the selected sport vanished from the row');
      assert(btn.active && btn.empty, `Swim button state: ${JSON.stringify(btn)}`);
      assert((await page.evaluate(() => activeType)) === 'Swim', 'the selection was changed behind my back');
      await page.evaluate(() => { window.setType('All'); window.setYear('All'); });
      await page.waitForTimeout(300);
    });

    await check('kayaking is not filed as a swim', async () => {
      // It happens in water; it is not swimming, and a paddled distance showing up as
      // a swimming best is what made this worth fixing.
      assert((await page.evaluate(() => typeGroup('Kayaking'))) === 'Other', 'Kayaking still groups as Swim');
      const counts = await page.evaluate(() => {
        const out = { Swim: 0, Other: 0 };
        for (const a of ALL_DATA) {
          if (a.type === 'Swim') out.Swim++;
          if (a.type === 'Kayaking') out.Other++;
        }
        return out;
      });
      assert(counts.Other > 0, 'the fixture has no kayaking to check');
      // Every activity the app calls a Swim is a Strava Swim.
      const misfiled = await page.evaluate(() =>
        ALL_DATA.filter((a) => typeGroup(a.type) === 'Swim' && a.type !== 'Swim').length);
      assert(misfiled === 0, `${misfiled} non-swims are grouped as swimming`);
    });

    await check('the five newest charts draw rather than sitting empty', async () => {
      // "Every tab renders without a console error" catches a throw. It does not
      // catch a chart that quietly decided it had no data and put a sentence in
      // place of itself, which is the way a new chart usually fails.
      const drawn = async (tab, canvas) => {
        await page.evaluate((t) => window.setTab(t), tab);
        await page.waitForTimeout(500);
        return page.evaluate((c) => {
          const cv = document.getElementById(c);
          if (!cv) return 'no canvas';
          if (cv.style.display === 'none') {
            const n = cv.parentElement.querySelector('.chart-empty');
            return 'empty: ' + (n ? n.textContent : '?');
          }
          const card = cv.closest('.chart-card');
          const chips = card.querySelector('.chart-chips');
          const verdict = card.querySelector('.chart-verdict');
          return {
            chips: chips ? chips.children.length : 0,
            verdict: verdict ? verdict.textContent.trim().length : 0,
          };
        }, canvas);
      };
      for (const [tab, canvas, name] of [
        ['charts', 'chartMixYear', 'how the mix has shifted'],
        ['charts', 'chartMaxHr', 'how hard you actually go'],
        ['charts', 'chartMono', 'training monotony'],
        ['social', 'chartKudos', 'what gets a reaction'],
      ]) {
        const r = await drawn(tab, canvas);
        assert(typeof r === 'object', `${name}: ${r}`);
        assert(r.chips > 0, `${name} drew no chips`);
        assert(r.verdict > 20, `${name} drew no verdict`);
      }

    });

    await check('the mix chart can be measured three ways and remembers which', async () => {
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(400);
      const read = () => page.evaluate(() => {
        const c = window.Chart.getChart(document.getElementById('chartMixYear'));
        return {
          active: [...document.querySelectorAll('#mixMeasureCtl .chart-ctl-btn')]
            .filter((b) => b.classList.contains('active')).map((b) => b.dataset.measure),
          sub: document.getElementById('mixYearSub').textContent,
          last: (c ? c.data.datasets : []).map((d) => d.label + ':' + d.data[d.data.length - 1]).join(' '),
        };
      });

      // Distance out of the box — the measure the rest of the dashboard leads with.
      const dist = await read();
      assert(dist.active.join() === 'dist', `active buttons: ${dist.active}`);
      assert(/distance/i.test(dist.sub), `sub reads "${dist.sub}"`);

      const seen = { dist: dist.last };
      for (const m of ['time', 'count']) {
        await page.evaluate((x) => window.setMixMeasure(x), m);
        await page.waitForTimeout(300);
        const r = await read();
        assert(r.active.join() === m, `${m}: active buttons are ${r.active}`);
        assert(r.sub !== dist.sub, `${m} did not change the subtitle`);
        seen[m] = r.last;
      }
      // The three must actually disagree, or the toggle is decoration: a walk is a
      // big share of sessions and a small share of distance, and that gap is the
      // reason the control exists.
      assert(new Set(Object.values(seen)).size === 3,
        `the measures produced identical shares: ${JSON.stringify(seen)}`);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(500);
      assert((await read()).active.join() === 'count', 'the chosen measure did not survive a reload');
      await page.evaluate(() => window.setMixMeasure('dist'));
      await page.waitForTimeout(200);
    });

    await check('the year-end projection is drawn, not just chipped', async () => {
      // The projection is a dataset on an existing chart, so it is checked by name.
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(400);
      const proj = await page.evaluate(() => {
        const c = window.Chart.getChart(document.getElementById('chartCumulative'));
        const ds = c && c.data && c.data.datasets ? c.data.datasets : [];
        const p = ds.find((d) => /projected/.test(d.label || ''));
        if (!p) return { found: false, labels: ds.map((d) => d.label) };
        const pts = p.data.filter((v) => v != null);
        return { found: true, n: pts.length, rising: pts[pts.length - 1] > pts[0], dashed: !!p.borderDash };
      });
      assert(proj.found, `no projection dataset: ${JSON.stringify(proj.labels)}`);
      assert(proj.n > 1, 'the projection has nothing to draw');
      assert(proj.rising, 'the projection does not run forwards');
      assert(proj.dashed, 'the projection is not dashed, so it reads as something that happened');
    });

    await check('the dotted line has a dial, and the dial moves it', async () => {
      // The middle of the dial reads a window somewhere between the whole year and a
      // week; sliding right must shorten it to seven days.
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(400);
      const before = await page.evaluate(() => ({
        shown: !document.getElementById('cumMixer').hidden,
        says: document.getElementById('cumMixSays').textContent,
        chip: [...document.querySelectorAll('#cumChips .chart-chip')].map((c) => c.textContent).find((t) => /projected year end/.test(t)) || '',
      }));
      assert(before.shown, 'the dial is hidden while a projection is drawn');
      assert(/last \d+ days/.test(before.says) && !/last 7 days/.test(before.says), `the dial does not say what it reads: "${before.says}"`);
      assert(before.chip, 'no "projected year end" chip');
      await page.evaluate(() => window.setProjMix(100));
      await page.waitForTimeout(400);
      const after = await page.evaluate(() => ({
        says: document.getElementById('cumMixSays').textContent,
        value: +document.getElementById('cumMix').value,
        sumSays: document.getElementById('sumCumMixSays').textContent,
        sumValue: +document.getElementById('sumCumMix').value,
      }));
      assert(/last 7 days/.test(after.says), `sliding right did not shorten the window: "${after.says}"`);
      assert(after.value === 100, `the slider did not follow the setting: ${after.value}`);
      assert(after.sumSays === after.says && after.sumValue === 100, 'the Summary card reads a different dial');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(500);
      const kept = await page.evaluate(() => +document.getElementById('cumMix').value);
      assert(kept === 100, `the dial did not survive a reload: ${kept}`);
      await page.evaluate(() => window.setProjMix(50));
      await page.waitForTimeout(300);
    });

    await check('recent rows draw the route, and keep the colour square where there is none', async () => {
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => ({
        rows: document.querySelectorAll('#recentList .recent-item').length,
        thumbs: document.querySelectorAll('#recentList .recent-route').length,
        routes: document.querySelectorAll('#recentList .recent-route svg path').length,
        squares: document.querySelectorAll('#recentList .recent-route .recent-sw').length,
      }));
      assert(r.rows > 0, 'no recent rows');
      assert(r.thumbs === r.rows, `${r.thumbs} thumbnails for ${r.rows} rows`);
      assert(r.routes > 0, 'no route drawn on any recent row');
      assert(r.squares > 0, 'a row without a track lost its colour square');
    });

    await check('the colour field draws the month’s routes behind the figures', async () => {
      const r = await page.evaluate(() => {
        const svg = document.querySelector('#sumField .sum-field-tile svg.sum-field-routes');
        return {
          tiles: document.querySelectorAll('#sumField .sum-field-tile').length,
          withRoutes: document.querySelectorAll('#sumField .sum-field-tile svg.sum-field-routes').length,
          paths: document.querySelectorAll('#sumField svg.sum-field-routes path').length,
          z: svg ? getComputedStyle(svg).zIndex : null,
        };
      });
      assert(r.tiles > 0, 'no tiles in the field');
      assert(r.withRoutes > 0, 'no tile carries its routes');
      assert(r.paths > 0, 'the route layer is empty');
      assert(r.z === '-1', `the routes are not behind the figures (z-index ${r.z})`);
    });

    await check('a refresh says what the Worker is doing and how long is left', async () => {
      // The harness's defaults for these two routes are cleared and put back afterwards:
      // a slow answer from /activities, and a status that says page 3 of about 10 with
      // the last pull having taken forty seconds.
      await page.unroute('**/refresh-status**');
      await page.unroute(ACTIVITIES_ROUTE);
      const running = (r) => r.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ state: 'running', source: 'request', startedAt: new Date().toISOString(),
          stage: 'activities', page: 3, fetched: 600, expectedPages: 10, expectedTotal: 2000, lastDurationMs: 40000 }) });
      const slow = async (r) => {
        await new Promise((res) => setTimeout(res, 1600));
        await r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) });
      };
      // ACTIVITIES_ROUTE also matches every other route on this host (activities-api…)
      // and the last route registered wins, so the status route goes on after it.
      await page.route(ACTIVITIES_ROUTE, slow);
      await page.route('**/refresh-status**', running);
      const done = page.evaluate(() => window.refreshData());
      await page.waitForTimeout(900);
      const mid = await page.evaluate(() => {
        const bar = document.getElementById('syncBar');
        return { shown: bar.classList.contains('show'), width: parseFloat(bar.style.width), now: bar.getAttribute('aria-valuenow'),
          text: document.getElementById('lastUpdated').textContent, menu: document.getElementById('settingsUpdated').textContent };
      });
      assert(mid.shown && mid.width > 0, 'no progress line while the refresh runs');
      assert(mid.now && +mid.now > 0 && +mid.now < 100, `the line does not report its value (${mid.now})`);
      assert(/page 3 of about 10/.test(mid.text), `the header does not say where the pull has got to: "${mid.text}"`);
      assert(/left|nearly there/.test(mid.text), `no estimate of the time left: "${mid.text}"`);
      assert(/page 3 of ~10/.test(mid.menu) && /left|nearly there/.test(mid.menu), `the settings sheet does not carry the status: "${mid.menu}"`);
      await done;
      await page.waitForTimeout(700);
      const after = await page.evaluate(() => ({
        shown: document.getElementById('syncBar').classList.contains('show'),
        text: document.getElementById('lastUpdated').textContent,
      }));
      assert(!after.shown, 'the progress line stayed after the refresh finished');
      assert(/^Updated/.test(after.text), `the header did not go back to the updated time: "${after.text}"`);
      await page.unroute('**/refresh-status**', running);
      await page.unroute(ACTIVITIES_ROUTE, slow);
      await page.route(ACTIVITIES_ROUTE, (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) }));
      await page.route('**/refresh-status**', (r) =>
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ state: 'idle' }) }));
    });

    await check('rolling date scopes filter the data', async () => {
      const all = await page.evaluate(() => { window.setYear('All'); return window.getFiltered().length; });
      const d30 = await page.evaluate(() => { window.setYear('30d'); return window.getFiltered().length; });
      const d90 = await page.evaluate(() => { window.setYear('90d'); return window.getFiltered().length; });
      const m12 = await page.evaluate(() => { window.setYear('12m'); return window.getFiltered().length; });
      assert(d30 > 0, 'last 30 days is empty');
      assert(d30 < d90 && d90 < m12 && m12 <= all, `scopes do not nest: ${d30} / ${d90} / ${m12} / ${all}`);
      const label = await page.evaluate(() => { window.setYear('90d'); return document.getElementById('scopeChipText').textContent; });
      assert(/90 days/i.test(label), `scope chip reads "${label}"`);
      await page.evaluate(() => window.setYear('All'));
    });

    await check('a rolling scope survives a reload through the URL', async () => {
      await page.evaluate(() => window.setYear('90d'));
      await page.waitForTimeout(200);
      const url = page.url();
      assert(/year=90d/.test(url), `URL does not carry the scope: ${url}`);
      // Leave the scope where the rest of the suite expects it.
      await page.evaluate(() => window.setYear('All'));
      await page.waitForTimeout(300);
    });

    await check('tabs are exposed as a tablist with a selected tab', async () => {
      const info = await page.evaluate(() => {
        const strip = document.getElementById('tabRow');
        const btns = [...strip.querySelectorAll('.tab-btn')];
        return {
          role: strip.getAttribute('role'),
          btnRoles: btns.map((b) => b.getAttribute('role')),
          selected: btns.filter((b) => b.getAttribute('aria-selected') === 'true').length,
          tabbable: btns.filter((b) => b.getAttribute('tabindex') !== '-1').length,
          panels: [...document.querySelectorAll('.tab-content')].map((p) => p.getAttribute('role')),
          controls: btns.every((b) => !!b.getAttribute('aria-controls')),
        };
      });
      assert(info.role === 'tablist', `tab strip role is ${info.role}`);
      assert(info.btnRoles.every((r) => r === 'tab'), 'a tab button is missing role=tab');
      assert(info.selected === 1, `${info.selected} tabs marked selected`);
      assert(info.tabbable === 1, `${info.tabbable} tabs in the tab order; should be 1 (roving tabindex)`);
      assert(info.panels.every((r) => r === 'tabpanel'), 'a panel is missing role=tabpanel');
      assert(info.controls, 'a tab is missing aria-controls');
    });

    await check('arrow keys move between tabs', async () => {
      await page.evaluate(() => { window.setTab('summary'); document.querySelector('.tab-btn[aria-selected="true"]').focus(); });
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(300);
      const tab = await page.evaluate(() => activeTab);
      assert(tab === 'review', `ArrowRight landed on ${tab}`);
      await page.keyboard.press('End');
      await page.waitForTimeout(300);
      // The data check comes last, on the days it is there at all.
      const last = await page.evaluate(() => [activeTab, [...document.querySelectorAll('.tab-btn')].filter((b) => b.offsetParent).pop().id.replace('tabbtn-', '')]);
      assert(last[0] === last[1], `End reached ${last[0]}, and the last tab is ${last[1]}`);
      await page.evaluate(() => window.setTab('summary'));
    });

    await check('the look back makes its cards and plays them', async () => {
      const year = String(new Date().getFullYear() - 1);
      await page.evaluate((y) => { window.setTab('review'); window.setYear(y); }, year);
      await page.waitForFunction((y) => { const t = document.getElementById('tab-review'); return t._made && t._made.r.year === y && t.querySelector('.rv-grid'); }, year, { timeout: 8000 });
      const made = await page.evaluate(() => {
        const m = document.getElementById('tab-review')._made;
        return { keys: m.cards.map((c) => c.key), alts: m.cards.every((c) => !!c.alt), acts: m.r.n, real: ALL_DATA.filter((a) => a.date.startsWith(m.r.year)).length };
      });
      assert(['cover', 'distance', 'days', 'sports', 'squares', 'finale'].every((k) => made.keys.includes(k)), `cards are ${made.keys}`);
      // Hours against miles is there only when the two tell different stories.
      const rates = await page.evaluate(() => {
        const s = (g, h, mi) => ({ g, sec: h * 3600, mi }), was = document.getElementById('tab-review')._made.r.sports, far = { sports: [s('Walk', 50, 125), s('Ride', 50, 875)] };
        const say = (g) => { const t = was.reduce((a, o) => [a[0] + o.sec, a[1] + o.mi], [0, 0]), o = was.find((x) => x.g === g); return Math.abs(o.sec / t[0] - o.mi / t[1]); };
        return { far: rvRatesWorth(far), alt: rvRatesCard(far).alt, near: rvRatesWorth({ sports: [s('Ride', 76, 1368), s('Virtual', 24, 506)] }), one: rvRatesWorth({ sports: [s('Run', 9, 60)] }), gap: Math.max(...was.map((o) => say(o.g))) };
      });
      assert(rates.far && !rates.near && !rates.one, `hours against miles: ${JSON.stringify(rates)}`);
      assert(/^Walking was 50% of the hours and 13% of the /.test(rates.alt), `the card says: ${rates.alt}`);
      assert(made.keys.includes('rates') === rates.gap >= 0.08, `a gap of ${rates.gap} and the cards are ${made.keys}`);
      assert(made.alts, 'a card has no words for a screen reader');
      assert(made.acts === made.real, `the review counted ${made.acts} of ${made.real}`);
      assert(new Set(made.keys).size === made.keys.length, `a card is there twice: ${made.keys}`);
      // The numbers, then what is between the lines, then the finale. Too few of those and there is one part.
      const parts = await page.evaluate(() => {
        const t = document.getElementById('tab-review'), k = t._made.cards.map((c) => c.key), first = k.findIndex((x) => RV_BETWEEN.has(x)), some = (...l) => rvParts(l.map((key) => ({ key }))).map((P) => [P.name, P.from, P.cards.length]);
        return { heads: t.querySelectorAll('.rv-part').length, between: k.filter((x) => RV_BETWEEN.has(x)).length, tail: first < 0 || k.slice(first, -1).every((x) => RV_BETWEEN.has(x)), last: k[k.length - 1], two: some('cover', 'days', 'door', 'turn', 'land', 'finale'), one: some('cover', 'door', 'turn', 'finale') };
      });
      assert(parts.tail && parts.last === 'finale' && parts.heads === (parts.between < 3 ? 0 : 2), `the order is ${JSON.stringify(parts)}`);
      assert(JSON.stringify(parts.two) === '[["In numbers",0,2],["Between the lines",2,4]]' && parts.one.length === 1 && !parts.one[0][0], `the parts are ${JSON.stringify(parts)}`);
      await page.click('#tab-review .rv-main');
      await page.waitForSelector('#rvPlay');
      await page.keyboard.press('ArrowRight');
      assert((await page.evaluate(() => _rvPlay.i)) === 1, 'ArrowRight did not move the story on');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#rvPlay', { state: 'detached', timeout: 2000 });
      assert((await page.evaluate(() => document.body.style.overflow)) !== 'hidden', 'the page is still locked');
    });

    await check('the look back reads between the lines, from routes made up here', async () => {
      const r = await page.evaluate(async () => {
        const enc = (pts) => { let p = [0, 0], out = ''; pts.forEach((q) => { const c = q.map((v) => Math.round(v * 1e5)); c.forEach((v, i) => { let d = v - p[i]; d = d < 0 ? ~(d << 1) : d << 1; while (d >= 32) { out += String.fromCharCode((32 | (d & 31)) + 63); d >>= 5; } out += String.fromCharCode(d + 63); }); p = c; }); return out; };
        const made = document.getElementById('tab-review')._made, was = ALL_DATA, home = [53.8, -2.6], acts = [];
        // Ovals of three sizes out to the west, one way round twice as often as the other, ending just past a whole mile, which is a whole kilometre too.
        for (let i = 0; i < 90; i++) {
          const w = i % 3 ? 1 : -1, s = 0.01 * (1 + i % 3 * 3), pts = Array.from({ length: 41 }, (_, k) => { const a = k / 40 * 2 * Math.PI; return [home[0] + s * Math.sin(a) * 1.5 * w, home[1] - s * 1.6 * (1 - Math.cos(a))]; }), day = new Date(Date.UTC(+made.r.year, 0, 5 + i * 3)).toISOString().slice(0, 10);
          acts.push({ id: 9e6 + i, name: i % 2 ? 'Oval w/ Sam' : 'Oval', date: day, time: '07:30', type: i % 3 === 2 ? 'Ride' : 'Run', dist_mi: i % 3 === 2 ? 24.03 : 5.01, dist_km: i % 3 === 2 ? 38.67 : 8.06, mt: i % 3 === 2 ? 5000 + i * 7 : 2110, et: 5000 + i * 7 + 1500, elv: 10, lat: home[0], lng: home[1], near_home: true, polylines: [enc(pts)] });
        }
        const out = {}; ALL_DATA = acts;
        try {
          for (const all of [false, true]) {
            const rr = { ...made.r, all, first: acts[0], years: made.r.years }, b = await rvBetween(acts, acts, rr), cards = []; b.hand = reviewDigits(acts, '0000');
            rvBetweenCards((c) => cards.push(c), rr, b); const m = { r: rr, cards }, c = document.createElement('canvas');
            for (const f of ['post', 'story']) { c.width = 270; c.height = 270 * RV_FMT[f] / 1080; for (const t of [0, 1.2, RV_DONE]) cards.forEach((_, i) => rvPaint(c, m, i, t, f)); }
            out[all ? 'all' : 'year'] = cards.map((x) => [x.key, x.alt]);
          }
        } finally { ALL_DATA = was; }
        return out;
      });
      for (const k of ['year', 'all']) {
        assert(['door', 'turn', 'land', 'still', 'tenth', 'twins', 'hand'].every((x) => r[k].some(([y]) => y === x)), `${k}: ${r[k].map(([x]) => x)}`);
        assert(r[k].every(([, a]) => a && !/undefined|NaN|null/.test(a)), JSON.stringify(r[k]));
      }
      const say = Object.fromEntries(r.year);
      // Home is their easternmost point, so north first and then west is anticlockwise.
      assert(/^Mostly north-west\. 67% of 90 /.test(say.door) && /^Anticlockwise, mostly\. 60 of 90 loops went anticlockwise/.test(say.turn), JSON.stringify(say));
      assert(/^The same run, to the second/.test(say.twins) && /with Sam \d+%/.test(say.still), JSON.stringify(say));
    });

    await check('the look back finds a country, races the years, and keeps Christmas, from figures made up here', async () => {
      const r = await page.evaluate(async () => {
        const enc = (pts) => { let p = [0, 0], out = ''; pts.forEach((q) => { const c = q.map((v) => Math.round(v * 1e5)); c.forEach((v, i) => { let d = v - p[i]; d = d < 0 ? ~(d << 1) : d << 1; while (d >= 32) { out += String.fromCharCode((32 | (d & 31)) + 63); d >>= 5; } out += String.fromCharCode(d + 63); }); p = c; }); return out; };
        const made = document.getElementById('tab-review')._made, rr = made.r, y = +rr.year, lands = rvLands(), L = lands.find((l) => l.n === 'Italy'), out = { lands: lands.length, odd: lands.filter((l) => l.P.length < 20 || l.P.some(([a, b]) => !(a >= 0 && a <= 480 && b >= 0 && b < 480))).map((l) => l.n) };
        // A ride round Italy, twelve miles of it, near no Italy.
        const pts = [...L.P, L.P[0]].map(([a, b]) => [53.8 + b * 1e-4, -2.6 + a * 1e-4 / Math.cos(53.8 * Math.PI / 180)]), ride = { id: 7e6, name: 'Boot', date: y + '-06-01', time: '09:00', type: 'Ride', dist_mi: 12, mt: 2700, elv: 0, lat: pts[0][0], lng: pts[0][1], polylines: [enc(pts)] };
        const add = (list) => (c) => { if (c) list.push(c); }, year = [], all = []; rvLikeCard(add(year), { ...rr, all: false }, reviewLookalikes([ride], lands)); rvLikeCard(add(all), { ...rr, all: true }, reviewLookalikes([ride], lands));
        const run = (n, o) => ({ id: 8e6 + n, name: 'Run', date: (y - n) + '-12-25', time: '09:00', type: 'Run', dist_mi: 6.5, mt: 3000, elv: 0, lat: pts[0][0], lng: pts[0][1], polylines: ride.polylines, ...o }), runs = [0, 1, 2, 3, 4].map((n) => run(n, { pr_5km: 1200 + n * 60, pr_10km: 2700 - n * 50 }));
        year.push(rvVersusCard(rr, reviewVersus(runs, String(y)))); all.push(rvVersusCard({ ...rr, all: true }, reviewVersus(runs, null)));
        const one = runs.map((a) => ({ ...a, pr_10km: null })); year.push({ ...rvVersusCard(rr, reviewVersus(one, String(y - 1))), key: 'versus one' });
        rvXmasCard(add(all), { ...rr, all: true }, reviewChristmas(runs, y + '-12-31')); const bare = []; rvXmasCard(add(bare), { ...rr, all: true }, reviewChristmas(runs.map((a) => ({ ...a, polylines: [] })), y + '-12-31')); out.bare = bare.length; out.line = rvXmasLine(reviewChristmas(runs, y + '-12-31'));
        year.push(rvInADayCard(rr, { ...reviewInADay([{ g: 'Run', sec: 365 * 1800 }, { g: 'Walk', sec: 365 * 3600 }], 365), days: 365 }));
        const c = document.createElement('canvas');
        for (const cards of [year, all]) for (const f of ['post', 'story']) { c.width = 270; c.height = 270 * RV_FMT[f] / 1080; for (const s of [0, 1.2, RV_DONE]) cards.forEach((_, i) => rvPaint(c, { r: rr, cards }, i, s, f)); }
        out.year = year.map((x) => [x.key, x.alt]); out.all = all.map((x) => [x.key, x.alt]); out.y = y; return out;
      });
      assert(r.lands > 40 && !r.odd.length, `outlines: ${r.lands}, and wrong: ${r.odd}`);
      const year = Object.fromEntries(r.year), all = Object.fromEntries(r.all);
      assert(/^You rode the shape of Italy: /.test(year.like) && /^You rode the shape of Italy: /.test(all.like), JSON.stringify(r));
      // Quickest of all over 5 km and slowest of all over 10 km, on the one card.
      assert(year.versus.startsWith('The quickest you at 5 km. The best 5 km of each year') && / The best 10 km of each year/.test(year.versus), year.versus);
      assert(all.versus.startsWith(`${r.y} at 5 km, ${r.y - 4} at 10 km. `), all.versus);
      assert(year['versus one'].startsWith(`Only ${r.y} is quicker. The best 5 km`) && !/10 km/.test(year['versus one']), year['versus one']);
      assert(r.line === `A run every Christmas Day since ${r.y - 4}` && all.xmas.startsWith(r.line), JSON.stringify(r));
      assert(r.bare === 0, 'a Christmas card with nothing to draw on it');
      assert(/you’d have spent 1h\s30m of it moving: walking 60 minutes, running 30 minutes/.test(year.oneday), year.oneday);
      assert([...r.year, ...r.all].every(([, a]) => a && !/undefined|NaN|null/.test(a)), JSON.stringify(r));
    });

    await check('on All time it is every year at once, with a picture for each', async () => {
      await page.evaluate(() => { document.querySelector('#tab-review .rv-every').click(); });
      await page.waitForFunction(() => { const t = document.getElementById('tab-review'); return t._made && t._made.r.all && t.querySelector('.rv-grid-years'); }, null, { timeout: 9000 });
      const r = await page.evaluate(async () => {
        const t = document.getElementById('tab-review'), m = t._made, sum = m.r.years.reduce((s, y) => s + y.n, 0), out = [];
        for (let i = 0; i < m.cards.length; i++) out.push((await rvBlob(m, i, 'story')).size > 5000);
        const fin = await createImageBitmap(await rvBlob(rvFinale(t, m.r.to), 0, 'post')), files = await rvFile(m, 0, 'post');
        return { scope: activeYear, n: sum, all: ALL_DATA.length, keys: m.cards.map((c) => c.key), alts: m.cards.every((c) => c.alt && !/undefined|NaN|null/.test(c.alt)), drawn: out.every(Boolean), years: t.querySelectorAll('[data-rv-year]').length, want: new Set(ALL_DATA.map((a) => a.date.slice(0, 4))).size, fin: [fin.width, fin.height], name: files.name };
      });
      assert(r.scope === 'All' && r.n === r.all, JSON.stringify(r));
      assert(['cover', 'distance', 'hours', 'loop', 'finale'].every((k) => r.keys.includes(k)), `cards are ${r.keys}`);
      assert(r.alts && r.drawn && r.years === r.want && String(r.fin) === '1080,1350' && /^all-years-01-cover/.test(r.name), JSON.stringify(r));
      // Picking a year straight after must not be undone by the slower page behind it.
      const y = String(new Date().getFullYear() - 1);
      await page.evaluate((yr) => { _rvHeld.clear(); setYear('All'); setYear(yr); }, y);
      await page.waitForTimeout(2500);
      assert(await page.evaluate(() => document.getElementById('tab-review')._made.r.year) === y, 'the all-years page came back over the year picked after it');
    });

    await check('every route goes on top of the others, in one colour or by sport, and saves as a video', async () => {
      const r = await page.evaluate(async () => {
        const t = document.getElementById('tab-review'), m = t._made, i = rvPileAt(m), out = { i, n: m.r.pile.length, real: ALL_DATA.filter((a) => a.date.startsWith(m.r.year) && a.polylines.length).length };
        const cv = document.createElement('canvas'), ink = (at) => { cv.width = 540; cv.height = 675; rvPaint(cv, m, i, at, 'post'); const d = cv.getContext('2d').getImageData(60, 70, 420, 440).data; let k = 0; for (let q = 0; q < d.length; q += 4) if (Math.abs(d[q] - d[q + 2]) > 20) k++; return k; };
        out.ink = [ink(0), ink(2.5), ink(RV_DONE)]; out.grid = t.querySelectorAll('.rv-grid [data-rv-card="' + i + '"]').length; out.word = m.cards[i].alt;
        document.querySelector('[data-rv-by="1"]').click(); out.sport = m.cards[i].alt; out.bg = m.cards[i].bg;
        // The end of one frame by frame is the same picture as the end drawn outright.
        const last = () => { const c = document.createElement('canvas'); c.width = 432; c.height = 540; for (let s = 0; s < m.cards[i].run + 1; s += .5) rvPaint(c, m, i, s, 'post'); return c.toDataURL(); }, once = () => { const c = document.createElement('canvas'); c.width = 432; c.height = 540; rvPaint(c, m, i, RV_DONE, 'post'); return c.toDataURL(); };
        out.same = last() === once(); document.querySelector('[data-rv-by="0"]').click();
        out.can = rvFilms() && (await VideoEncoder.isConfigSupported({ codec: 'avc1.42e028', width: 1080, height: 1350, avc: { format: 'avc' } }).catch(() => ({}))).supported;
        if (out.can) {
          const says = [], f = await rvVideo(m, i, 'post', (s) => says.push(s), 6), v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(f);
          await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('it does not play: ' + v.error.message)); });
          Object.assign(out, { name: f.name, type: f.type, w: v.videoWidth, h: v.videoHeight, long: v.duration, want: m.cards[i].run + 2.6, says: says.length });
        }
        out.no = await rvVideo(m, 0, 'post', () => {}).then(() => false, () => true);
        return out;
      });
      assert(r.i === 1 && r.n === r.real && r.n > 10 && !r.grid && r.no, JSON.stringify(r));
      assert(r.ink[0] < r.ink[1] && r.ink[0] < r.ink[2] && r.same, `it does not build up: ${JSON.stringify(r)}`);
      assert(/miles|km|mi/.test(r.word) && /runs?/.test(r.sport) && r.bg === '#121214', JSON.stringify(r));
      if (r.can) assert(r.type === 'video/mp4' && /-routes-post\.mp4$/.test(r.name) && r.w === 1080 && r.h === 1350 && Math.abs(r.long - r.want) < .2 && r.says > 5, JSON.stringify(r));
      else console.log('      (no H.264 encoder in this browser, so the video itself was not made)');
    });

    await check('it plays at half, usual or one and a half speed, and remembers which', async () => {
      const went = (v) => page.evaluate(async (v) => { document.querySelector('#rvPlay [data-rv-speed="' + v + '"]').click(); _rvPlay.go(1); const s = _rvPlay, t0 = performance.now(); await new Promise((ok) => setTimeout(ok, 700)); return { at: s.t / ((performance.now() - t0) / 1000), i: s.i, on: [...document.querySelectorAll('#rvPlay [data-rv-speed][aria-pressed="true"]')].map((b) => b.textContent).join(), kept: localStorage.getItem('fitness_story_speed') }; }, v);
      await page.click('.rv-pile .rv-thumb'); await page.waitForSelector('#rvPlay');
      const slow = await went('0.5'), fast = await went('1.5');
      assert(slow.i === 1 && slow.on === '0.5×' && slow.kept === '0.5' && fast.on === '1.5×' && fast.kept === '1.5', JSON.stringify([slow, fast]));
      assert(slow.at <= .55 && fast.at > slow.at * 1.8 && fast.at <= 1.6, `it moved at ${slow.at} and ${fast.at}`);
      await page.keyboard.press('Escape'); await page.waitForSelector('#rvPlay', { state: 'detached', timeout: 2000 });
      const tab = await page.evaluate(async () => {
        const cv = document.querySelector('.rv-pile canvas'), on = () => [...document.querySelectorAll('.rv-pile [data-rv-speed][aria-pressed="true"]')].map((b) => b.textContent).join(), out = { same: on() };
        cv._run = null; document.querySelector('.rv-pile [data-rv-speed="1"]').click(); out.again = !!cv._run; out.now = on(); return out;
      });
      assert(tab.same === '1.5×' && tab.again && tab.now === '1×', JSON.stringify(tab));
      const film = await page.evaluate(async () => {
        const m = document.getElementById('tab-review')._made, i = rvPileAt(m), run = m.cards[i].run, out = [];
        if (!rvFilms() || !(await VideoEncoder.isConfigSupported({ codec: 'avc1.42e028', width: 1080, height: 1350, avc: { format: 'avc' } }).catch(() => ({}))).supported) return null;
        for (const v of [.5, 1.5]) {
          document.querySelector('.rv-pile [data-rv-speed="' + v + '"]').click();
          const f = await rvVideo(m, i, 'post', () => {}, 5), el = document.createElement('video'); el.src = URL.createObjectURL(f);
          await new Promise((ok, no) => { el.onloadedmetadata = ok; el.onerror = () => no(new Error('it does not play')); });
          out.push({ name: f.name, off: Math.abs(el.duration - (run / v + 2.6)), said: +document.querySelector('[data-rv-long]').textContent - Math.round(run / v + 2.6) });
        }
        document.querySelector('.rv-pile [data-rv-speed="1"]').click(); return out;
      });
      // A phone leaves a finished file waiting for a second tap. Pick another speed, colour or
      // size first, and the old one must not be what that tap saves.
      const wait = await page.evaluate(async () => {
        const tick = () => new Promise((ok) => setTimeout(ok, 30)), press = (q) => document.querySelector('.rv-pile ' + q).click(), btn = () => document.querySelector('[data-rv-pile="video"] b').textContent, real = rvVideo, out = { made: [], waits: [], after: [] };
        const own = ['share', 'canShare'].map((k) => [k, Object.getOwnPropertyDescriptor(navigator, k)]), mm = window.matchMedia;
        window.matchMedia = (q) => q === '(pointer:coarse)' ? { matches: true } : mm.call(window, q); Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new DOMException('late', 'NotAllowedError')) });
        rvVideo = async () => { out.made.push(_rvSpeed); return new File(['x'], 'x.mp4', { type: 'video/mp4' }); };
        try {
          for (const q of ['[data-rv-speed="0.5"]', '[data-rv-by="1"]', '[data-rv-speed="1"]']) { press('[data-rv-pile="video"]'); await tick(); out.waits.push(btn()); press(q); await tick(); out.after.push(btn()); }
          rvVideo = async (m, i, f, tell) => { await tick(); press('[data-rv-speed="1.5"]'); tell('20%'); };
          press('[data-rv-pile="video"]'); await tick(); await tick(); out.stopped = btn();
        } finally { rvVideo = real; _rvJob = null; own.forEach(([k, d]) => { delete navigator[k]; if (d) Object.defineProperty(navigator, k, d); }); window.matchMedia = mm; press('[data-rv-by="0"]'); press('[data-rv-speed="1"]'); }
        return out;
      });
      assert(wait.waits.every((t) => /^Ready/.test(t)) && wait.after.every((t) => t === 'Save the video') && wait.made.join() === '1,0.5,0.5' && wait.stopped === 'Stopped: the speed changed', JSON.stringify(wait));
      if (film) assert(film.every((f) => f.off < .25 && f.said === 0) && /-0\.5x-post\.mp4$/.test(film[0].name) && /-1\.5x-post\.mp4$/.test(film[1].name), JSON.stringify(film));
    });

    await check('it follows whatever the header says, the last 90 days included', async () => {
      for (const s of ['30d', '90d', '12m']) {
        await page.evaluate((v) => window.setYear(v), s);
        await page.waitForFunction((v) => { const t = document.getElementById('tab-review'); return t._made && t._made.r.year === v && t.querySelector('.rv-grid'); }, s, { timeout: 8000 });
        const r = await page.evaluate(async (v) => {
          const t = document.getElementById('tab-review'), m = t._made, out = [];
          for (let i = 0; i < m.cards.length; i++) if (!m.cards[i].priv) out.push((await rvBlob(m, i, 'post')).size > 5000);
          return { n: m.r.n, real: ALL_DATA.filter((a) => scopeIncludes(a.date, v)).length, drawn: out.every(Boolean), alts: m.cards.every((c) => c.alt && !/undefined|NaN|null/.test(c.alt)), warn: document.getElementById('scopeLine').textContent.trim(), words: t.querySelector('.rv-main').textContent, said: t.querySelector('.rv-gets').textContent };
        }, s);
        assert(r.n === r.real && r.drawn && r.alts, JSON.stringify(r));
        assert(!r.warn && /the last (30 days|90 days|12 months)/.test(r.words) && /the last/.test(r.said), JSON.stringify(r));
      }
    });

    await check('all of a year comes down as one zip, without the private card', async () => {
      const y = String(new Date().getFullYear() - 1);
      await page.evaluate((v) => window.setYear(v), y);
      await page.waitForFunction((v) => { const t = document.getElementById('tab-review'); return t._made && t._made.r.year === v && t.querySelector('.rv-get'); }, y, { timeout: 8000 });
      const want = await page.evaluate(() => { const m = document.getElementById('tab-review')._made; m.cards.push({ ...m.cards[0], key: 'secret', priv: true }); return m.cards.filter((c) => !c.priv).length; });
      const [got] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click('[data-rv-get="zip"]')]);
      const b = fs.readFileSync(await got.path()), end = b.length - 22;
      assert(got.suggestedFilename() === `${y}-post.zip`, got.suggestedFilename());
      assert(b.readUInt32LE(end) === 0x06054b50 && b.readUInt16LE(end + 10) === want, `${b.readUInt16LE(end + 10)} of ${want} in it`);
      assert(!b.includes('secret'), 'the private card is in the zip');
      await page.waitForFunction(() => !_rvJob, null, { timeout: 5000 });
      assert(/Download all/.test(await page.textContent('[data-rv-get="zip"]')), 'the button did not go back to what it said');
      await page.evaluate(() => { document.getElementById('tab-review')._made.cards.pop(); });
    });

    await check('a phone that refuses is asked again, then ten at a time, until it has them all', async () => {
      const r = await page.evaluate(async () => {
        const until = (f) => new Promise((ok, no) => { const t0 = Date.now(), go = () => (f() ? ok() : Date.now() - t0 > 20000 ? no(new Error('waited too long: ' + (_rvJob && _rvJob.say))) : setTimeout(go, 20)); go(); });
        const mm = window.matchMedia, got = [], said = []; let calls = 0;
        window.matchMedia = (q) => (/pointer:coarse/.test(q) ? { matches: true } : mm.call(window, q));
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
        Object.defineProperty(navigator, 'share', { configurable: true, value: async (o) => { calls++; if (calls === 1 || o.files.length > 10) throw new DOMException('no', 'NotAllowedError'); got.push(...o.files.map((f) => f.name)); } });
        await rvRenderTab(); const press = () => document.querySelector('[data-rv-get="photos"]').click(), say = () => document.querySelector('[data-rv-get="photos"] b').textContent;
        const n = rvShared(document.getElementById('tab-review')._made).length;
        press(); await until(() => _rvJob && _rvJob.ready); said.push(say());
        for (let i = 0; i < 6 && _rvJob && !_rvJob.over; i++) { const c = calls; press(); await until(() => calls > c); await new Promise((ok) => setTimeout(ok, 60)); if (_rvJob && !_rvJob.over) said.push(say()); }
        const end = say(); await until(() => !_rvJob);
        window.matchMedia = mm; delete navigator.canShare; delete navigator.share; await rvRenderTab();
        return { n, got: got.length, unique: new Set(got).size, said, end };
      });
      assert(r.got === r.n && r.unique === r.n && r.end === 'Saved', JSON.stringify(r));
      assert(/tap to save all/.test(r.said[0]) && (r.n <= 10 || /1 to 10/.test(r.said.join())), JSON.stringify(r));
    });

    await check('a download can be stopped, and place names are kept one by one', async () => {
      const r = await page.evaluate(async () => {
        const real = window.fetch, out = {}, spot = (k) => `${k}.00,1.00`; let asked = 0;
        window.fetch = async (u, o) => { if (!/nominatim/.test(u)) return real(u, o); asked++; return new Response(JSON.stringify({ address: { county: 'Shire ' + asked } }), { status: 200 }); };
        _placeFailed.clear(); _placeQueue = [];
        const left = []; const all = namePlaces([spot(1), spot(2)], (n) => left.push(n));
        await new Promise((ok) => setTimeout(ok, 500));
        out.first = JSON.parse(localStorage.getItem('nominatim_v1') || '{}')[spot(1)]; out.second = placeNames()[spot(2)] || '';
        await all; out.left = left.join(); out.done = placeNames()[spot(2)]; window.fetch = real;
        document.querySelector('[data-rv-get="zip"]').click(); await new Promise((ok) => setTimeout(ok, 30));
        document.querySelector('[data-rv-get="zip"]').click(); out.said = document.querySelector('[data-rv-get="zip"] b').textContent;
        await new Promise((ok) => setTimeout(ok, 2200)); out.idle = !_rvJob;
        return out;
      });
      assert(/^Shire/.test(r.first) && r.second === '', `after one answer: ${JSON.stringify(r)}`);
      assert(/^Shire/.test(r.done) && r.left === '2,1', JSON.stringify(r));
      assert(r.said === 'Stopped' && r.idle, JSON.stringify(r));
    });

    await check('its pictures are the two sizes Instagram takes, and never hold Garmin data', async () => {
      const sizes = await page.evaluate(async () => {
        const m = document.getElementById('tab-review')._made, out = {};
        for (const f of ['story', 'post']) { const b = await rvBlob(m, 0, f), i = await createImageBitmap(b); out[f] = [i.width, i.height]; }
        const priv = { ...m, cards: [{ ...m.cards[0], priv: true }] };
        out.refused = await rvBlob(priv, 0, 'post').then(() => false, () => true);
        // The pace card is a picture too, and Garmin's heart rates stand in for missing ones on a device with the key.
        const real = window.sameHeartRate, one = ALL_DATA.find((a) => typeGroup(a.type) === 'Run'), was = one.hr;
        one._hrFill = true; one.hr = 151; _rvHeld.clear();
        window.sameHeartRate = (acts, ...o) => { out.asked = acts.length > 0; out.garmin = acts.filter((a) => a._hrFill).length; return real(acts, ...o); };
        await rvPrepare('All', 'All');
        window.sameHeartRate = real; delete one._hrFill; one.hr = was; _rvHeld.clear();
        return out;
      });
      assert(String(sizes.story) === '1080,1920' && String(sizes.post) === '1080,1350', JSON.stringify(sizes));
      assert(sizes.refused, 'a private card was turned into a picture');
      assert(sizes.asked && sizes.garmin === 0, `${sizes.garmin} of Garmin's heart rates went into the pace card`);
      await page.evaluate(() => { window.setYear('All'); window.setTab('summary'); });
    });

    await check('the December and January card is for the owner, and is answered once', async () => {
      const seen = await page.evaluate(async () => {
        const wait = (f) => new Promise((ok) => { const t0 = Date.now(), go = () => (f() || Date.now() - t0 > 4000 ? ok(f()) : setTimeout(go, 50)); go(); });
        const el = document.getElementById('rvNudge'), real = window.todayISO, key = localStorage.getItem('fitness_admin_key'), y = new Date().getFullYear();
        const out = {};
        window.todayISO = () => `${y}-01-05`;
        localStorage.removeItem('fitness_admin_key'); localStorage.removeItem('fitness_review_seen');
        reviewNudge(); await new Promise((r) => setTimeout(r, 200)); out.visitor = el.hidden;
        localStorage.setItem('fitness_admin_key', 'test-key');
        reviewNudge(); out.owner = await wait(() => !el.hidden); out.words = el.textContent;
        el.querySelector('[data-n="away"]').click(); out.gone = el.hidden;
        _reviewNudged = ''; reviewNudge(); await new Promise((r) => setTimeout(r, 200)); out.stays = el.hidden;
        window.todayISO = real; localStorage.removeItem('fitness_review_seen');
        if (key) localStorage.setItem('fitness_admin_key', key); else localStorage.removeItem('fitness_admin_key');
        // Answered for the rest of the suite, which may itself be running in December.
        localStorage.setItem('fitness_review_seen', JSON.stringify({ soon: 9999, ready: 9999 })); reviewNudge();
        return out;
      });
      assert(seen.visitor, 'a visitor was shown it');
      assert(seen.owner, 'the owner was not shown it');
      assert(new RegExp(String(new Date().getFullYear() - 1)).test(seen.words), `it says ${seen.words}`);
      assert(seen.gone && seen.stays, 'it came back after being put away');
    });

    await check('the log filters, says that it has, and lets go again', async () => {
      await page.evaluate(() => { setUnit('mi'); setYear('All'); setTab('log'); }); await page.waitForTimeout(200);
      const look = () => page.evaluate(() => ({ btn: document.getElementById('logFilterSay').textContent, pink: document.getElementById('logFilterBtn').classList.contains('on'), chips: [...document.querySelectorAll('[data-lf-drop]')].map((b) => b.firstChild.textContent), n: parseInt(document.getElementById('logCount').textContent.replace(/,/g, ''), 10), open: !document.getElementById('logPanel').hidden, done: (document.querySelector('[data-lf-done]') || {}).textContent, scope: document.getElementById('scopeLine').textContent }));
      const start = await look(); assert(start.btn === 'Filter' && !start.pink && !start.open && !start.chips.length, JSON.stringify(start));
      await page.click('#logFilterBtn'); assert((await look()).done === `Show ${start.n.toLocaleString('en-GB')} activities`, 'the panel opened without saying how many it shows');
      await page.click('[data-lf-pick="sports"][data-v="Run"]'); await page.fill('[data-lf="dist"][data-i="0"]', '3');
      const on = await look(), want = await page.evaluate(() => ALL_DATA.filter((a) => typeGroup(a.type) === 'Run' && +a.dist_mi.toFixed(1) >= 3).length);
      assert(on.btn === 'Filtered · 2' && on.pink && on.n === want && want < start.n && on.chips.join() === 'Runs,3 mi or more', JSON.stringify([on, want]));
      // A date picked here reaches outside the year in the header, and the page says so.
      const y = new Date().getFullYear();
      await page.evaluate((v) => setYear(String(v)), y); await page.fill('[data-lf="dates"][data-i="1"]', `${y - 1}-12-31`);
      const old = await look(); assert(old.n > 0 && /stand in for the year/.test(old.scope), JSON.stringify(old));
      await page.click('[data-lf-done]'); const shut = await look(); assert(!shut.open && shut.pink && shut.chips.length === 3, 'shutting the panel hid that it is filtered');
      await page.click('[data-lf-drop="dates"]'); assert((await look()).chips.length === 2, 'a tag did not take itself off');
      await page.evaluate(() => { setUnit('km'); }); assert(/^4\.8 km/.test((await look()).chips[1]), 'the limit did not follow the units'); await page.evaluate(() => { setUnit('mi'); });
      await page.evaluate(() => goToLogSearch('Morning')); assert(!(await look()).pink, 'Find in log looked through a filter');
      await page.evaluate(() => { document.getElementById('logSearch').value = ''; filterLog(); setYear('All'); });
      const end = await look(); assert(end.btn === 'Filter' && end.n === start.n, JSON.stringify(end));
    });

    await check('a modal traps focus and gives it back on close', async () => {
      await page.evaluate(() => window.setTab('log'));
      await page.waitForTimeout(400);
      const opened = await page.evaluate(() => {
        // Scoped to the log table: the same class is on the Summary tab's recent
        // list, whose rows are in the DOM but hidden, and a hidden element cannot
        // take focus.
        const row = document.querySelector('#logBody .act-row-click');
        if (!row) return false;
        row.focus();
        if (document.activeElement !== row) return false;
        window.openActivityModal(row.dataset.act);
        return true;
      });
      assert(opened, 'could not focus a log row');
      await page.waitForTimeout(500);
      const inside = await page.evaluate(() => {
        const modal = document.querySelector('.gear-modal-backdrop.open, #actModalBackdrop.open');
        return !!(modal && modal.contains(document.activeElement));
      });
      assert(inside, 'focus did not move into the modal');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const restored = await page.evaluate(() =>
        document.activeElement && document.activeElement.closest('#logBody .act-row-click') !== null);
      assert(restored, 'focus was not returned to the row that opened the modal');
    });

    await check('dormant training partners are grouped behind one toggle', async () => {
      // A narrow scope filters the dormant partners out of the data entirely, and
      // then there is nothing to group.
      await page.evaluate(() => { window.setYear('All'); window.setType('All'); window.setTab('social'); });
      await page.waitForTimeout(700);

      const before = await page.evaluate(() => {
        const d = document.querySelector('.soc-dormant');
        if (!d) return null;
        const rowsIn = d.querySelectorAll('.soc-row').length;
        const rowsOut = [...document.querySelectorAll('.soc-tbl > .soc-row')].length;
        return {
          open: d.open,
          rowsIn,
          rowsOut,
          countLabel: d.querySelector('.soc-dormant-n').textContent.trim(),
          sub: d.querySelector('.soc-dormant-sub').textContent.trim(),
          // A closed <details> genuinely hides its contents rather than merely
          // dimming them; measure that, not the attribute.
          visible: [...d.querySelectorAll('.soc-row')].filter((r) => r.offsetParent !== null).length,
        };
      });
      assert(before, 'no dormant group rendered');
      assert(before.rowsOut > 0, 'every partner ended up inside the toggle');
      assert(before.rowsIn > 0, 'the toggle holds no partners');
      assert(!before.open, 'the group starts expanded when there are current partners');
      assert(before.visible === 0, `${before.visible} dormant rows visible while collapsed`);
      assert(Number(before.countLabel) === before.rowsIn,
        `summary says ${before.countLabel} but holds ${before.rowsIn} rows`);
      assert(/occasional|lapsed/.test(before.sub), `summary subtitle reads "${before.sub}"`);

      // Only the dormant ones are hidden — the current partners stay on the page.
      const standings = await page.evaluate(() =>
        [...document.querySelectorAll('.soc-tbl > .soc-row .soc-warm')].map((e) => e.textContent.trim()));
      assert(standings.length && standings.every((t) => t === 'Regular'),
        `ungrouped rows show standings ${JSON.stringify(standings)}`);

      await page.click('.soc-dormant > summary');
      await page.waitForTimeout(350);
      const after = await page.evaluate(() => {
        const d = document.querySelector('.soc-dormant');
        return { open: d.open, visible: [...d.querySelectorAll('.soc-row')].filter((r) => r.offsetParent !== null).length };
      });
      assert(after.open && after.visible === before.rowsIn, 'opening the toggle did not reveal the rows');

      // A filter change re-renders the list; the group must not fold back up.
      await page.evaluate(() => window.setUnit('km'));
      await page.waitForTimeout(500);
      assert(await page.evaluate(() => document.querySelector('.soc-dormant').open),
        'the group closed itself on a re-render');
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(400);

      await page.click('.soc-dormant > summary');
      await page.waitForTimeout(300);
      assert(!(await page.evaluate(() => document.querySelector('.soc-dormant').open)), 'the toggle does not close');
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(400);
    });

    await check('the distance-per-week hero sits under the hours one and adds up', async () => {
      await page.evaluate(() => { window.setYear('All'); window.setType('All'); window.setUnit('mi'); window.setHeroUnit('week'); window.setTab('summary'); });
      await page.waitForTimeout(800);

      const r = await page.evaluate(() => {
        const heroes = [...document.querySelectorAll('.sum-hero')];
        const hours = document.getElementById('sumWeekHours');
        const dist = document.getElementById('sumWeekDist');
        if (!hours || !dist) return null;
        const keys = [...document.querySelectorAll('#sumDistSplit .split-key span')].map((e) => e.innerText);
        const widths = [...document.querySelectorAll('#sumDistSplit .split-bar span')]
          .map((e) => parseFloat(e.style.width));
        return {
          order: heroes.indexOf(hours.closest('.sum-hero')) < heroes.indexOf(dist.closest('.sum-hero')),
          hoursText: hours.innerText.replace(/\s+/g, ' '),
          distText: dist.innerText.replace(/\s+/g, ' '),
          unit: document.getElementById('sumWeekDistUnit').textContent,
          base: document.getElementById('sumDistBase').textContent,
          chips: [...document.querySelectorAll('#sumDistChips .chart-chip')].map((e) => e.innerText.replace(/\s+/g, ' ')),
          verdict: document.getElementById('sumDistVerdict').textContent,
          keys, widths,
          chart: !!(typeof charts !== 'undefined' && charts.sumdist),
        };
      });
      assert(r, 'the distance hero did not render');
      assert(r.order, 'the distance hero is not below the hours one');
      assert(/miles/.test(r.distText) && r.unit === 'miles', `figure reads "${r.distText}"`);
      assert(!/—/.test(r.distText), 'the figure is still a placeholder');
      // The base is the same slice of the preceding four weeks, not a whole-week
      // average — a part-week held against a whole one reads as a shortfall every
      // week of the year, which is noise dressed up as a warning.
      assert(/\bmi\b/.test(r.base) && /by this point in an average week|average week over the last four/.test(r.base),
        `base line reads "${r.base}"`);
      assert(r.chips.length === 4, `${r.chips.length} chips`);
      assert(r.verdict.length > 0, 'no verdict');
      assert(r.chart, 'no distance chart instance');

      // The split is the calendar week, by sport, as shares of one total. How many
      // sports that comes to depends on what day it is — a Monday can honestly be
      // one — so this checks the split against the week itself rather than against
      // a fixed count that would pass or fail by the day it was run.
      const week = await page.evaluate(() => {
        const today = _today(), start = weekStartISO(today);
        const by = {};
        ALL_DATA.filter((a) => a.date >= start && a.date <= today)
          .forEach((a) => { const g = typeGroup(a.type); by[g] = (by[g] || 0) + actDistIn(a); });
        return Object.entries(by).filter(([, d]) => d > 0)
          .sort((x, y) => y[1] - x[1]).map(([g]) => g);
      });
      assert(r.keys.length === week.length,
        `split shows ${r.keys.length} sports, the calendar week has ${week.length}`);
      week.forEach((g, i) => assert(new RegExp(g, 'i').test(r.keys[i]),
        `split key ${i} reads "${r.keys[i]}", expected ${g}`));
      if (week.length) {
        const sum = r.widths.reduce((a, b) => a + b, 0);
        assert(Math.abs(sum - 100) < 0.5, `split bar widths sum to ${sum.toFixed(2)}%, not 100`);
        // Sorted biggest first, so the bar reads left to right.
        for (let i = 1; i < r.widths.length; i++) {
          assert(r.widths[i] <= r.widths[i - 1] + 0.01, 'split is not sorted by size');
        }
      }
    });

    await check('"this week" is the calendar week, not the last seven days', async () => {
      await page.evaluate(() => { window.setYear('All'); window.setType('All'); window.setUnit('mi'); window.setHeroUnit('week'); window.setTab('summary'); });
      await page.waitForTimeout(800);

      const r = await page.evaluate(() => {
        const today = _today();
        const start = weekStartISO(today);
        const sum = (from) => ALL_DATA
          .filter((a) => a.date >= from && a.date <= today)
          .reduce((s, a) => s + (a.mt || 0) / 3600, 0);
        const d = new Date(new Date(today + 'T12:00:00').getTime() - 6 * 86400000);
        const sevenAgo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return {
          start,
          weekday: new Date(start + 'T12:00:00').getDay(),
          shown: parseFloat(document.getElementById('sumWeekHours').innerText),
          week: sum(start),
          seven: sum(sevenAgo),
          label: (document.querySelector('[data-panel="sum-load"] .stat-label') || {}).textContent || '',
        };
      });

      assert(r.weekday === 1, `the week starts on weekday ${r.weekday}, not Monday`);
      assert(/This week/i.test(r.label), `the figure is labelled "${r.label}"`);
      // The figure has to be Monday-to-today. On a Monday with nothing logged that
      // means zero, however full the seven days behind it were.
      assert(Math.abs(r.shown - r.week) < 0.05,
        `hero reads ${r.shown}h, calendar week is ${r.week.toFixed(2)}h (last seven days: ${r.seven.toFixed(2)}h)`);
    });

    await check('the hero cards can be read by month and by year, and remember which', async () => {
      // From a clean store, so it is the default being read and not what the checks
      // before this one asked for.
      await page.evaluate(() => localStorage.removeItem('fitness_hero_unit_v1'));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      // The Charts tab draws its charts on first opening; its load chart is read below.
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(500);
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(500);
      const read = () => page.evaluate(() => ({
        labels: [...document.querySelectorAll('.sum-hero-label')].map((e) => e.textContent),
        active: [...document.querySelectorAll('.hero-unit-ctl .chart-ctl-btn.active')].map((b) => b.dataset.unit),
        type: window.Chart.getChart(document.getElementById('chartSumDist')).config.type,
        hoursType: window.Chart.getChart(document.getElementById('chartSumLoad')).config.type,
        series: window.Chart.getChart(document.getElementById('chartSumDist')).data.datasets.map((d) => d.label),
        points: window.Chart.getChart(document.getElementById('chartSumDist')).data.datasets[0].data.length,
        chips: [...document.querySelectorAll('#sumDistChips .chart-chip')].map((e) => e.innerText.replace(/\s+/g, ' ')),
        split: document.querySelector('#sumDistSplit .sum-split-t').textContent,
        base: document.getElementById('sumDistBase').textContent,
        hoursBase: document.getElementById('sumWeekBase').textContent,
        chartsTab: (window.Chart.getChart(document.getElementById('chartLoad')) || { config: {} }).config.type || null,
      }));
      const first = await read();
      assert(first.active.length === 2 && first.active.every((u) => u === 'month'), 'Month is not the default');
      assert(first.labels.every((l) => l === 'This month'), `default labels read ${first.labels}`);
      await page.evaluate(() => window.setHeroUnit('week'));
      await page.waitForTimeout(500);
      const week = await read();
      assert(week.labels.length === 2 && week.labels.every((l) => l === 'This week'), `labels read ${week.labels}`);
      assert(week.type === 'line', 'the weekly chart is not the rolling line');
      assert(week.series.includes('7-day total'), `weekly series are ${week.series}`);

      await page.evaluate(() => window.setHeroUnit('month'));
      await page.waitForTimeout(500);
      const month = await read();
      assert(month.labels.every((l) => l === 'This month'), `month labels read ${month.labels}`);
      assert(month.active.every((u) => u === 'month'), 'both controls should show Month');
      // One form whatever the unit: the month view is the same line, over months.
      assert(month.type === 'line' && month.hoursType === 'line', `month view drew ${month.type} / ${month.hoursType}`);
      assert(month.series[0] === 'Per month', `month series are ${month.series}`);
      assert(month.points === 24, `the month view plots ${month.points} points, not 24`);
      assert(month.chips.some((c) => /this month so far/.test(c)), `month chips: ${month.chips.join(' | ')}`);
      assert(/This month by sport/.test(month.split), `split reads "${month.split}"`);
      assert(/average month/.test(month.base) && /average month/.test(month.hoursBase), `bases read "${month.base}" / "${month.hoursBase}"`);
      // The Charts tab's copy of the load chart is not a hero and stays weekly.
      assert(month.chartsTab === 'line', 'the Charts tab load chart followed the hero unit');

      await page.evaluate(() => window.setHeroUnit('year'));
      await page.waitForTimeout(500);
      const year = await read();
      assert(year.labels.every((l) => l === 'This year'), `year labels read ${year.labels}`);
      assert(year.chips.some((c) => /this year so far/.test(c)), `year chips: ${year.chips.join(' | ')}`);
      assert(year.type === 'line' && year.series[0] === 'Per year', `year view drew ${year.type} / ${year.series}`);
      // The fixture has no earlier year, so the honest base line is that there is nothing
      // to compare against; either wording is the year's.
      assert(/average year|compare this year against/.test(year.base), `year base reads "${year.base}"`);

      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      await page.waitForTimeout(500);
      const kept = await read();
      assert(kept.active.every((u) => u === 'year') && kept.labels.every((l) => l === 'This year'), 'the unit did not survive a reload');

      await page.evaluate(() => window.setHeroUnit('week'));
      await page.waitForTimeout(500);
      const back = await read();
      assert(back.type === 'line' && back.series.includes('7-day total') && back.labels.every((l) => l === 'This week'),
        `Week did not come back: ${back.type} / ${back.series}`);
      await page.evaluate(() => window.setHeroUnit('month'));
      await page.waitForTimeout(400);
    });

    await check('the distance hero follows the unit toggle', async () => {
      // The subtitle it reads is the week's; the cards open by month.
      await page.evaluate(() => window.setHeroUnit('week'));
      await page.waitForTimeout(400);
      const read = () => page.evaluate(() => ({
        unit: document.getElementById('sumWeekDistUnit').textContent,
        fig: parseFloat(document.getElementById('sumWeekDist').innerText),
        sub: document.getElementById('sumDistSub').textContent,
        key: (document.querySelector('#sumDistSplit .split-key span') || {}).innerText || '',
      }));
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(600);
      const mi = await read();
      await page.evaluate(() => window.setUnit('km'));
      await page.waitForTimeout(600);
      const km = await read();

      assert(km.unit === 'km' && mi.unit === 'miles', `units are ${mi.unit}/${km.unit}`);
      assert(/Kilometres per week/.test(km.sub), `km subtitle reads "${km.sub}"`);
      assert(/Miles per week/.test(mi.sub), `mi subtitle reads "${mi.sub}"`);
      // Same week, bigger number in km — the conversion has to reach the figure,
      // the axis and the per-sport split alike.
      assert(km.fig > mi.fig * 1.5, `${mi.fig} mi became ${km.fig} km`);
      assert(/km/.test(km.key) && /mi/.test(mi.key), `split key reads "${km.key}" in km mode`);
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(500);
    });

    await check('on desktop the hero’s chips sit under the figure, and the chart stretches to them', async () => {
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(400);
      const box = () => page.evaluate(() => {
        const hero = document.querySelector('.sum-hero[data-panel="sum-dist"]');
        const r = (sel) => hero.querySelector(sel).getBoundingClientRect();
        const fig = r('.sum-hero-fig'), chips = r('.chart-chips'), chart = r('.sum-hero-chart'), plot = r('.chart-wrap');
        return { fig, chips, chart, plot };
      });
      const d = await box();
      assert(Math.abs(d.chips.left - d.fig.left) < 2, 'the chips do not start where the figure does');
      assert(d.chips.top >= d.fig.bottom - 1, 'the chips are not under the figure');
      assert(d.chips.right <= d.chart.left + 1, 'the chips run under the chart');
      assert(d.plot.height >= 186, `the plot shrank to ${d.plot.height}px`);
      assert(d.chart.bottom >= d.chips.bottom - 1, 'the chart does not stretch to the foot of the chips column');
      // A phone stacks the same markup: figure, chart, then the chips.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      const p = await box();
      assert(p.chips.top >= p.chart.bottom - 1, 'on a phone the chips are not below the chart');
      assert(Math.abs(p.chips.width - p.chart.width) < 2, 'on a phone the chips do not run the card’s width');
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(300);
    });

    await check('gear is shelved by what it is, newest use first', async () => {
      await page.evaluate(() => window.setTab('gear'));
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => ({
        kinds: [...document.querySelectorAll('.gear-group')].map((g) => g.dataset.kind),
        heads: [...document.querySelectorAll('.gear-group-head h3')].map((e) => e.textContent),
        counts: [...document.querySelectorAll('.gear-group')].map((g) => g.querySelectorAll('.gear-card').length),
        // Every card sits inside a shelf, and each shelf has its own grid.
        loose: document.querySelectorAll('#gearCards > .gear-card').length,
        grids: document.querySelectorAll('.gear-group > .gear-grid').length,
        order: [...document.querySelectorAll('.gear-group[data-kind="shoe"] .gear-card [data-span="to"] .gear-span-value')].map((e) => e.textContent),
        wear: (document.querySelector('.gear-group[data-kind="shoe"] .gear-forecast-head') || {}).innerText || '',
        bikeWear: (document.querySelector('.gear-group[data-kind="bike"] .gear-forecast-head') || {}).innerText || '',
      }));
      assert(r.kinds.includes('bike') && r.kinds.includes('shoe'), `shelves are ${r.kinds}`);
      assert(r.kinds.indexOf('bike') < r.kinds.indexOf('shoe'), 'bikes should come before shoes');
      assert(r.heads.join() === 'Bikes,Shoes', `shelf headings read ${r.heads}`);
      assert(r.loose === 0, `${r.loose} cards are outside a shelf`);
      assert(r.grids === r.kinds.length, 'a shelf is missing its grid');
      assert(r.counts.every((c) => c > 0), 'an empty shelf was rendered');
      // Most recently used first, so the kit in rotation leads its shelf.
      const sortable = (d) => d.split('/').reverse().join('');
      for (let i = 1; i < r.order.length; i++) {
        assert(sortable(r.order[i - 1]) >= sortable(r.order[i]), `shoes are not newest-first: ${r.order}`);
      }
      // A shoe wears out against 750; a bike gets a usage rate and no wear bar.
      assert(/750/.test(r.wear), `the wear bar reads "${r.wear}"`);
      assert(!r.bikeWear, `a bike was given a wear bar: "${r.bikeWear}"`);
    });

    await check('an outstanding Zwift route is given an estimate from your own times', async () => {
      await page.evaluate(() => window.setTab('zwift'));
      // The catalogue is fetched, not bundled — wait for it rather than guessing.
      // Bare names, not window.*: these are top-level `let`s, which are script-scoped
      // bindings rather than properties of window.
      await page.waitForFunction(() => zwiftLoaded && ZWIFT_DATA.length > 0, null,
        { timeout: 15000 });
      // The tab opens filtered to "Not started"; every status has to be on screen.
      await page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); });
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const fit = zwiftFit(ZWIFT_DATA);
        const est = (id) => {
          const row = document.getElementById('zwift-row-' + id);
          const el = row && row.querySelector('.zwift-est');
          // lastChild, not textContent: the leading <span class="ms"> carries the
          // icon's ligature name ("schedule") as its text.
          return el ? el.lastChild.textContent.trim() : null;
        };
        return {
          fitN: fit && fit.n, mph: fit && fit.mph, b: fit && fit.b,
          todoA: est('todo-a'), todoB: est('todo-b'), todoC: est('todo-c'),
          done0: est('done-0'), impossible: est('impossible'),
          predA: zwiftPredictSec(fit, 10, 100),
        };
      });
      // The impossible row is in the catalogue but must not be in the fit.
      assert(r.fitN === 14, `the fit used ${r.fitN} routes, expected 14`);
      assert(Math.abs(r.mph - 20) < 0.01, `fitted flat speed ${r.mph}, expected 20`);
      assert(Math.abs(r.b - 1) < 0.01, `fitted climb cost ${r.b}, expected 1 s/ft`);
      assert(Math.abs(r.predA - 1900) < 1, `predicted ${r.predA}s for 10mi/100ft, expected 1900`);
      assert(r.todoA === '~31:40', `Todo A reads "${r.todoA}", expected ~31:40`);
      assert(r.todoB && r.todoC, 'an outstanding route is missing its estimate');
      // A route you have done states what it took; it is not given a guess.
      assert(r.done0 === null, `a completed route carries an estimate: "${r.done0}"`);
      assert(r.impossible === null, 'the impossible row was given an estimate');
    });

    await check('the Zwift estimate survives the sideways-scroll and phone checks', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => ({
        doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        wrapped: [...document.querySelectorAll('.zwift-est')]
          .map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h > 22),
      }));
      assert(r.doc <= 0, `the Zwift tab scrolls sideways by ${r.doc}px on a phone`);
      assert(!r.wrapped.length, `an estimate wrapped to ${r.wrapped.join(', ')}px`);
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(300);
    });

    await check('the stored estimate and the fitted one are shown separately', async () => {
      const r = await page.evaluate(() => {
        window.toggleZwiftEdit('todo-a');
        const rows = [...document.querySelectorAll('#zwift-row-todo-a .zwift-detail-info tr')]
          .map((tr) => [...tr.children].map((td) => td.textContent.trim()));
        return {
          published: (rows.find((x) => /in Notion/i.test(x[0])) || [])[1],
          mine: (rows.find((x) => /from your times/i.test(x[0])) || [])[1],
        };
      });
      // Whatever Est. Duration holds in Notion is shown verbatim, never recomputed.
      assert(r.published === '00:30', `the stored estimate reads "${r.published}"`);
      assert(r.mine && r.mine.startsWith('~31:40'), `the fitted estimate reads "${r.mine}"`);
      await page.evaluate(() => { window.cancelZwiftEdit(); window.setZwiftStatusFilter('Not started'); });
      await page.waitForTimeout(200);
    });

    await check('the Planned tab is flagged with a dot while it has routes and is not open', async () => {
      await page.evaluate(() => window.setZwiftStatusFilter('Not started'));
      const dotWhenOther = await page.evaluate(() =>
        !!document.querySelector('#zwiftStatusFilters .zwift-tab-dot'));
      await page.evaluate(() => window.setZwiftStatusFilter('Planned'));
      const dotWhenOpen = await page.evaluate(() =>
        !!document.querySelector('#zwiftStatusFilters .zwift-tab-dot'));
      assert(dotWhenOther, 'no dot on Planned while a Planned route exists');
      assert(!dotWhenOpen, 'the dot stays on Planned while Planned is the open tab');
    });

    await check('saving a time suggests completing, and completing counts down before the row leaves', async () => {
      // The list stub answers every /zwift-routes request with the whole catalogue;
      // a save needs the one route back, as the Worker returns it.
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      // Remembers what each save wrote, as Notion does: "Mark complete" sends only
      // the status and date, and the time saved a moment before must still be there.
      const store = {};
      await page.route(patchRoute, (r) => {
        const id = decodeURIComponent(r.request().url().split('/').pop());
        const body = JSON.parse(r.request().postData() || '{}');
        const row = store[id] = { ...(store[id] || ZWIFT_FIXTURE.find((x) => x.id === id)), ...body };
        if (row.time) {
          const [h, m, s] = row.time.split(':').map(Number);
          row.time_sec = h * 3600 + m * 60 + s;
        }
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: row }) });
      });
      try {
        await page.evaluate(() => { window.setZwiftStatusFilter('Planned'); window.toggleAllZwiftGroups(true); });
        await page.evaluate(() => window.toggleZwiftEdit('todo-b'));
        await page.fill('#ze-time-todo-b', '01:02:03');
        await page.click('#ze-save-todo-b');
        await page.waitForSelector('#zs-complete-todo-b', { timeout: 5000 });
        await page.click('#zs-complete-todo-b');
        await page.waitForSelector('#zwift-row-todo-b .zwift-move-count', { timeout: 5000 });
        const during = await page.evaluate(() => ({
          shown: !!document.getElementById('zwift-row-todo-b'),
          count: Number(document.querySelector('#zwift-row-todo-b .zwift-move-count').textContent),
          status: ZWIFT_DATA.find((r) => r.id === 'todo-b').status,
        }));
        assert(during.status === 'Complete', `the route saved as ${during.status}`);
        assert(during.shown, 'the completed route left the Planned list immediately');
        assert(during.count >= 4 && during.count <= 5, `the countdown read ${during.count}`);
        await page.waitForFunction(() => !document.getElementById('zwift-row-todo-b'), null, { timeout: 7000 });
      } finally {
        await page.unroute(patchRoute);
        // Put the fixture route back as it was for anything after this.
        await page.evaluate(() => {
          const r = ZWIFT_DATA.find((x) => x.id === 'todo-b');
          Object.assign(r, { status: 'Planned', time: null, time_sec: null, date_completed: null });
          zwiftSuggestCompleteId = null; zwiftMoving = {};
          window.setZwiftStatusFilter('All');
        });
      }
    });

    await check('a planned day and start time save once, move a Not started route to Planned, and dot the calendar', async () => {
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      let sent = null, patches = 0;
      await page.route(patchRoute, (r) => {
        const id = decodeURIComponent(r.request().url().split('/').pop());
        patches++;
        sent = JSON.parse(r.request().postData() || '{}');
        r.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ data: { ...ZWIFT_FIXTURE.find((x) => x.id === id), ...sent } }) });
      });
      try {
        await page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); window.toggleZwiftEdit('todo-a'); });
        // No Save button: letting go of the field is the save. A change alone must
        // not save, because iOS fires one with today the moment the picker opens.
        await page.fill('#ze-plan-todo-a', '2026-11-03');
        await page.dispatchEvent('#ze-plan-todo-a', 'change');
        await page.waitForTimeout(300);
        assert(patches === 0, `a change saved before the picker was closed (${JSON.stringify(sent)})`);
        // Day, then straight on to its start time: one save, not an all-day one
        // followed by a timed one.
        await page.focus('#ze-plantime-todo-a');
        await page.waitForTimeout(400);
        assert(patches === 0, `moving from the day to its time saved already (${JSON.stringify(sent)})`);
        await page.fill('#ze-plantime-todo-a', '18:30');
        await page.$eval('#ze-plantime-todo-a', (el) => el.blur());
        await page.waitForFunction(() => ZWIFT_DATA.find((r) => r.id === 'todo-a').planned_ride === '2026-11-03T18:30', null, { timeout: 5000 });
        assert(sent && sent.planned_ride === '2026-11-03T18:30' && sent.status === 'Planned',
          `picking the day and time sent ${JSON.stringify(sent)}`);
        // A second blur once the save is in has nothing new to send.
        await page.dispatchEvent('#ze-plantime-todo-a', 'blur');
        await page.waitForTimeout(400);
        assert(patches === 1, `one pick sent ${patches} saves`);
        const still = await page.evaluate(() => ({
          open: zwiftEditingId, status: document.getElementById('ze-status-todo-a')?.value,
        }));
        assert(still.open === 'todo-a' && still.status === 'Planned',
          `after the save the form was ${JSON.stringify(still)}`);
        await page.evaluate(() => window.toggleZwiftEdit('todo-b'));
        await page.evaluate(() => window.setZwiftStatusFilter('Planned'));
        const cal = await page.evaluate(() => ({
          month: document.querySelector('.zwift-cal-title')?.textContent,
          dots: document.querySelectorAll('.zwift-cal-dot').length,
        }));
        assert(cal.month === 'November 2026' && cal.dots === 1,
          `the calendar opened on ${cal.month} with ${cal.dots} dot(s), not on the planned day`);
        // done-0 is Complete with a January planned day; that is history, not a
        // reason to flag the back arrow.
        const backFlag = await page.evaluate(() =>
          document.querySelector('.zwift-cal-nav .page-btn').classList.contains('has-more'));
        assert(!backFlag, 'the back arrow is flagged for a completed route\'s old planned day');
      } finally {
        await page.unroute(patchRoute);
        await page.evaluate(() => {
          Object.assign(ZWIFT_DATA.find((x) => x.id === 'todo-a'), { status: 'Not started', planned_ride: null });
          window.setZwiftStatusFilter('All');
        });
      }
    });

    await check('a planned ride with a start time lands on its day, and a save leaves the time alone', async () => {
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      let sent = null;
      await page.route(patchRoute, (r) => {
        const id = decodeURIComponent(r.request().url().split('/').pop());
        sent = JSON.parse(r.request().postData() || '{}');
        r.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ data: { ...ZWIFT_FIXTURE.find((x) => x.id === id), ...sent } }) });
      });
      try {
        const days = await page.evaluate(() => {
          const m = getZwiftPlannedByDate();
          return Object.fromEntries(Object.entries(m).map(([d, rs]) => [d, rs.map((r) => r.id)]));
        });
        assert((days['2026-01-31'] || []).includes('done-0'), `the 17:05 ride on 31 January filed under ${JSON.stringify(days)}`);
        await page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); window.toggleZwiftEdit('done-0'); });
        const shown = await page.$eval('#ze-plan-done-0', (el) => el.value);
        assert(shown === '2026-01-31', `the date field showed "${shown}"`);
        await page.click('#ze-save-done-0');
        await page.waitForFunction(() => zwiftEditingId === null, null, { timeout: 5000 });
        assert(sent && !('planned_ride' in sent), `an unchanged day was sent back: ${JSON.stringify(sent)}`);
      } finally {
        await page.unroute(patchRoute);
        await page.evaluate(() => { zwiftMoving = {}; zwiftSuggestCompleteId = null; window.setZwiftStatusFilter('All'); });
      }
    });

    await check('routes completed by year shows on Complete only, with its figures', async () => {
      const read = () => page.evaluate(() => ({
        shown: document.getElementById('zwiftYearCard').style.display !== 'none',
        chips: document.getElementById('zwiftYearChips').textContent,
        verdict: document.getElementById('zwiftYearVerdict').textContent,
      }));
      await page.evaluate(() => window.setZwiftStatusFilter('Complete'));
      const on = await read();
      const done = await page.evaluate(() => ZWIFT_DATA.filter((r) => r.status === 'Complete').length);
      assert(on.shown, 'the chart card is hidden on the Complete tab');
      assert(on.chips.includes(`${done} completed of`), `the chips read "${on.chips}"`);
      assert(on.verdict.length > 20, `the verdict reads "${on.verdict}"`);
      for (const tab of ['All', 'Planned', 'Not started']) {
        await page.evaluate((t) => window.setZwiftStatusFilter(t), tab);
        assert(!(await read()).shown, `the chart card shows on the ${tab} tab`);
      }
      await page.evaluate(() => window.setZwiftStatusFilter('All'));
    });

    await check('a route listed under its world and under KOM saves what was typed in the KOM copy', async () => {
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      let sent = null;
      await page.route(patchRoute, (r) => {
        const id = decodeURIComponent(r.request().url().split('/').pop());
        sent = JSON.parse(r.request().postData() || '{}');
        r.fulfill({ status: 200, contentType: 'application/json',
          body: JSON.stringify({ data: { ...ZWIFT_FIXTURE.find((x) => x.id === id), maps: ['KOM', 'Watopia'], ...sent } }) });
      });
      try {
        await page.evaluate(() => {
          ZWIFT_DATA.find((r) => r.id === 'todo-c').maps = ['KOM', 'Watopia'];
          window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true);
        });
        // Tap the copy under KOM, the second group it appears in.
        await page.evaluate(() => {
          const kom = [...document.querySelectorAll('.zwift-group')].find((d) => d.querySelector('summary').textContent.startsWith('KOM'));
          [...kom.querySelectorAll('.zwift-list-row')].find((r) => r.textContent.includes('Todo Route C')).click();
        });
        const forms = await page.evaluate(() => document.querySelectorAll('#ze-time-todo-c').length);
        assert(forms === 1, `${forms} edit forms open for one route`);
        const inKom = await page.evaluate(() => document.getElementById('ze-time-todo-c').closest('.zwift-group').querySelector('summary').textContent.startsWith('KOM'));
        assert(inKom, 'the form opened in the world group, not the KOM copy that was tapped');
        await page.fill('#ze-time-todo-c', '00:42:00');
        await page.click('#ze-save-todo-c');
        await page.waitForFunction(() => zwiftEditingId === null, null, { timeout: 5000 });
        assert(sent && sent.time === '00:42:00', `the save sent ${JSON.stringify(sent)}`);
      } finally {
        await page.unroute(patchRoute);
        await page.evaluate(() => {
          Object.assign(ZWIFT_DATA.find((r) => r.id === 'todo-c'), { maps: ['Watopia'], time: null, time_sec: null, status: 'Blocked' });
          zwiftSuggestCompleteId = null; zwiftMoving = {};
          window.setZwiftStatusFilter('All');
        });
      }
    });

    await check('completing without a time keeps the route where it is until the time is in', async () => {
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      const store = {};
      let sent = null;
      await page.route(patchRoute, (r) => {
        const id = decodeURIComponent(r.request().url().split('/').pop());
        sent = JSON.parse(r.request().postData() || '{}');
        const row = store[id] = { ...(store[id] || ZWIFT_FIXTURE.find((x) => x.id === id)), ...sent };
        r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: row }) });
      });
      try {
        await page.evaluate(() => { window.setZwiftStatusFilter('Planned'); window.toggleAllZwiftGroups(true); window.toggleZwiftEdit('todo-b'); });
        await page.selectOption('#ze-status-todo-b', 'Complete');
        await page.dispatchEvent('#ze-status-todo-b', 'change');
        const dated = await page.$eval('#ze-date-todo-b', (el) => el.value);
        assert(dated === await page.evaluate(() => todayLocalISO()), `choosing Complete set the date to "${dated}"`);
        await page.click('#ze-save-todo-b');
        await page.waitForFunction(() => ZWIFT_DATA.find((r) => r.id === 'todo-b').status === 'Complete', null, { timeout: 5000 });
        await page.waitForTimeout(400);
        const held = await page.evaluate(() => ({
          row: !!document.getElementById('zwift-row-todo-b'),
          form: !!document.getElementById('ze-time-todo-b'),
          moving: !!zwiftMoving['todo-b'],
          notice: document.querySelector('#zwift-row-todo-b .zwift-row-notice')?.textContent || '',
          flag: !!document.querySelector('#zwift-row-todo-b .zwift-flag.notime'),
        }));
        assert(held.row && held.form && !held.moving, `without a time it ${JSON.stringify(held)}`);
        assert(/Add your time/.test(held.notice) && held.flag, `no prompt for the time: ${JSON.stringify(held)}`);
        // Digits only, as the iOS number pad types them.
        await page.fill('#ze-time-todo-b', '10203');
        await page.click('#ze-save-todo-b');
        await page.waitForSelector('#zwift-row-todo-b .zwift-move-count', { timeout: 5000 });
        assert(sent.time === '01:02:03', `the time went as ${JSON.stringify(sent.time)}`);
        await page.waitForFunction(() => !document.getElementById('zwift-row-todo-b'), null, { timeout: 7000 });
      } finally {
        await page.unroute(patchRoute);
        await page.evaluate(() => {
          Object.assign(ZWIFT_DATA.find((x) => x.id === 'todo-b'), { status: 'Planned', time: null, time_sec: null, date_completed: null });
          zwiftSuggestCompleteId = null; zwiftMoving = {}; Object.keys(zwiftAwaitingTime).forEach((k) => delete zwiftAwaitingTime[k]);
          zwiftEditingId = null; window.setZwiftStatusFilter('All');
        });
      }
    });

    await check('the edit form keeps status and completion date in step, and refuses a bad time or a future date', async () => {
      let patches = 0;
      const patchRoute = /\/zwift-routes\/[^/?]+$/;
      await page.route(patchRoute, (r) => { patches++; r.fulfill({ status: 500, body: '{}' }); });
      try {
        await page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); window.toggleZwiftEdit('todo-a'); });
        await page.fill('#ze-date-todo-a', '2026-01-02');
        await page.dispatchEvent('#ze-date-todo-a', 'change');
        assert(await page.$eval('#ze-status-todo-a', (el) => el.value) === 'Complete', 'a completion date left the status alone');
        await page.selectOption('#ze-status-todo-a', 'Not started');
        await page.dispatchEvent('#ze-status-todo-a', 'change');
        assert(await page.$eval('#ze-date-todo-a', (el) => el.value) === '', 'moving off Complete kept the completion date');
        await page.fill('#ze-time-todo-a', '00:75:00');
        await page.click('#ze-save-todo-a');
        const bad = await page.$eval('#ze-error-todo-a', (el) => el.textContent);
        assert(/not a time/.test(bad), `00:75:00 was answered with "${bad}"`);
        await page.fill('#ze-time-todo-a', '');
        await page.selectOption('#ze-status-todo-a', 'Complete');
        await page.fill('#ze-date-todo-a', '2099-01-01');
        await page.click('#ze-save-todo-a');
        const future = await page.$eval('#ze-error-todo-a', (el) => el.textContent);
        assert(/future/.test(future), `a 2099 completion was answered with "${future}"`);
        assert(patches === 0, `${patches} save(s) went out for a form that should have been refused`);
      } finally {
        await page.unroute(patchRoute);
        await page.evaluate(() => { zwiftEditingId = null; window.setZwiftStatusFilter('All'); });
      }
    });

    await check('calendar dots are green once ridden and red once their day has gone by, and today is marked', async () => {
      const saved = await page.evaluate(() => {
        const keep = ['todo-a', 'todo-b', 'done-1'].map((id) => ({ id, ...ZWIFT_DATA.find((r) => r.id === id) }));
        const d = new Date(), iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
        const ago = new Date(d); ago.setDate(d.getDate() - 1);
        const ahead = new Date(d); ahead.setDate(d.getDate() + 1);
        ZWIFT_DATA.find((r) => r.id === 'todo-b').planned_ride = iso(ago);     // Planned, yesterday: missed
        ZWIFT_DATA.find((r) => r.id === 'done-1').planned_ride = iso(ago);     // Complete, yesterday: ridden
        ZWIFT_DATA.find((r) => r.id === 'todo-a').planned_ride = iso(ahead);   // tomorrow: to come
        ZWIFT_DATA.find((r) => r.id === 'todo-a').status = 'Planned';
        zwiftCalDate = new Date(ago.getFullYear(), ago.getMonth(), 1);   // yesterday's month
        return keep;
      });
      try {
        await page.evaluate(() => window.setZwiftStatusFilter('Planned'));
        const cal = await page.evaluate(() => ({
          overdue: document.querySelectorAll('#zwiftCalendar .zwift-cal-dot.overdue').length,
          done: document.querySelectorAll('#zwiftCalendar .zwift-cal-dot.done').length,
          planned: document.querySelectorAll('#zwiftCalendar .zwift-cal-dot.planned').length,
          note: document.querySelector('#zwiftCalendar .zwift-cal-overdue')?.textContent || '',
          flag: !!document.querySelector('#zwift-row-todo-b .zwift-flag.overdue'),
        }));
        assert(cal.overdue === 1 && cal.done >= 1, `yesterday should carry a red and a green dot: ${JSON.stringify(cal)}`);
        assert(/1 planned ride has gone by/.test(cal.note), `the missed-ride note read "${cal.note}"`);
        assert(cal.flag, 'the missed route carries no flag in the list');
        // Today is marked, in whichever month it falls.
        await page.evaluate(() => { const d = new Date(); zwiftCalDate = new Date(d.getFullYear(), d.getMonth(), 1); renderZwiftCalendar(); });
        const today = await page.evaluate(() => [...document.querySelectorAll('#zwiftCalendar .zwift-cal-day.today')].map((e) => e.firstChild.textContent.trim()));
        assert(today.length === 1 && today[0] === String(new Date().getDate()), `today is marked on ${JSON.stringify(today)}`);
      } finally {
        await page.evaluate((keep) => {
          keep.forEach((k) => Object.assign(ZWIFT_DATA.find((r) => r.id === k.id), { planned_ride: k.planned_ride, status: k.status }));
          window.setZwiftStatusFilter('All');
        }, saved);
      }
    });

    await check('the Zwift tab says when it could not reach Notion, and recovers on refresh', async () => {
      await page.evaluate(() => window.setTab('zwift'));
      await page.waitForFunction(() => zwiftLoaded && !zwiftFetching, null, { timeout: 10000 });
      const ok = await page.evaluate(() => document.getElementById('zwiftSync').textContent);
      assert(/Up to date/.test(ok), `after a good load the sync line reads "${ok}"`);
      const fail = (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":true,"message":"down"}' });
      await page.route('**/zwift-routes**', fail);
      try {
        await page.evaluate(() => loadZwiftRoutes(true));
        const bad = await page.evaluate(() => ({
          text: document.getElementById('zwiftSync').textContent,
          stale: document.getElementById('zwiftSync').classList.contains('stale'),
          rows: ZWIFT_DATA.length,
        }));
        assert(bad.stale && /Not synced/.test(bad.text), `a failed fetch reads "${bad.text}"`);
        assert(bad.rows > 0, 'a failed fetch threw away the saved copy');
      } finally {
        await page.unroute('**/zwift-routes**', fail);
      }
      await page.evaluate(() => loadZwiftRoutes(true));
      const back = await page.evaluate(() => document.getElementById('zwiftSync').classList.contains('stale'));
      assert(!back, 'still marked stale after a successful refresh');
    });

    await check('the Eddington tab computes, and its curve crosses at E', async () => {
      await page.evaluate(() => window.setTab('eddington'));
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('#tab-eddington .stat-card')];
        const val = (i) => cards[i] ? cards[i].querySelector('.stat-value').childNodes[0].textContent.trim() : null;
        // Recompute from the raw data the page holds, independently of the DOM.
        const dists = eddDistances(getFiltered(), 'day');
        const E = eddingtonOf(dists);
        return {
          cards: cards.length,
          shown: val(0),
          need: val(1),
          E,
          truthNeed: eddingtonNeed(dists, E + 1),
          // The defining property, checked against the data rather than the label.
          holds: dists.filter((d) => d >= E).length >= E,
          overshoots: E > 0 && dists.filter((d) => d >= E + 1).length >= E + 1,
          canvases: document.querySelectorAll('#tab-eddington canvas').length,
          panels: [...document.querySelectorAll('#tab-eddington [data-panel]')].map((p) => p.dataset.panel),
        };
      });
      assert(r.cards === 3, `${r.cards} stat cards on the Eddington tab`);
      assert(r.shown === String(r.E), `the tab shows ${r.shown}, the data says ${r.E}`);
      assert(r.need === String(r.truthNeed), `"to reach E+1" shows ${r.need}, the data says ${r.truthNeed}`);
      assert(r.holds, `E=${r.E} but there are not ${r.E} days of ${r.E}+`);
      assert(!r.overshoots, `E=${r.E} is understated — E+1 is already satisfied`);
      assert(r.canvases === 2, `${r.canvases} canvases on the tab`);
      assert(r.panels.length >= 4, `only ${r.panels.length} reorderable panels: ${r.panels}`);
    });

    await check('the Eddington basis switches, persists, and changes the number honestly', async () => {
      const read = () => page.evaluate(() => ({
        pressed: [...document.querySelectorAll('.edd-basis-ctl .chart-ctl-btn')]
          .map((b) => `${b.textContent.trim()}:${b.getAttribute('aria-pressed')}`),
        shown: document.querySelector('#tab-eddington .stat-value').childNodes[0].textContent.trim(),
        byDay: eddingtonOf(eddDistances(getFiltered(), 'day')),
        byRide: eddingtonOf(eddDistances(getFiltered(), 'ride')),
        stored: (() => { try { return localStorage.getItem('fitness_edd_basis_v1'); } catch (e) { return null; } })(),
      }));
      const before = await read();
      assert(before.pressed.includes('By day:true'), `basis buttons read ${before.pressed}`);
      assert(before.shown === String(before.byDay), `by day shows ${before.shown}, data says ${before.byDay}`);

      await page.click('.edd-basis-ctl .chart-ctl-btn:nth-child(2)');
      await page.waitForTimeout(400);
      const after = await read();
      assert(after.pressed.includes('By ride:true'), `after switching, buttons read ${after.pressed}`);
      assert(after.shown === String(after.byRide), `by ride shows ${after.shown}, data says ${after.byRide}`);
      assert(after.stored === 'ride', `the basis stored as ${after.stored}`);

      await page.click('.edd-basis-ctl .chart-ctl-btn:nth-child(1)');
      await page.waitForTimeout(400);
      const back = await read();
      assert(back.shown === String(back.byDay), 'switching back did not restore the daily figure');
      await page.evaluate(() => { try { localStorage.removeItem('fitness_edd_basis_v1'); } catch (e) {} });
    });

    await check('the basis switch rides on the title, and the curve is marked at E', async () => {
      await page.evaluate(() => window.setTab('eddington'));
      await page.waitForTimeout(900);

      // The switch used to own a row under the header. It should now sit beside the
      // title — overlapping it vertically, and starting past its right edge.
      const geo = await page.evaluate(() => {
        const box = (s) => {
          const el = document.querySelector(s);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height };
        };
        return {
          h2: box('#tab-eddington .section-header h2'),
          ctl: box('#tab-eddington .edd-basis-ctl'),
          header: box('#tab-eddington .section-header'),
          inHeader: !!document.querySelector('#tab-eddington .section-header .edd-basis-ctl'),
          oldWrap: document.querySelectorAll('.edd-basis-wrap').length,
        };
      });
      assert(geo.ctl, 'the Eddington basis switch is not on the page');
      assert(geo.inHeader, 'the basis switch is not inside the section header');
      assert(!geo.oldWrap, `${geo.oldWrap} .edd-basis-wrap rows are still being drawn`);
      assert(geo.ctl.top < geo.h2.bottom && geo.ctl.bottom > geo.h2.top,
        `the switch (${Math.round(geo.ctl.top)}-${Math.round(geo.ctl.bottom)}) misses the title's line (${Math.round(geo.h2.top)}-${Math.round(geo.h2.bottom)})`);
      assert(geo.ctl.left >= geo.h2.right,
        `the switch starts at ${Math.round(geo.ctl.left)}, left of the title's right edge ${Math.round(geo.h2.right)}`);
      // Title, subtitle and the control inside one header — not three stacked rows.
      assert(geo.header.h < geo.h2.h + geo.ctl.h + 24,
        `the header is ${Math.round(geo.header.h)}px tall, which is a row too many`);

      // The crossing sits a pixel off the floor on an axis that runs to thousands,
      // so the mark is the only way to see it. Chart.js is a stub here and paints
      // nothing, so what is checkable is what the page asked for: one point, on the
      // curve, at E — and the plugin that turns it into a rule the height of the plot.
      const r = await page.evaluate(() => {
        const ch = charts.eddCurve;
        if (!ch) return { none: true };
        const E = eddingtonOf(eddDistances(getFiltered(), 'day'));
        const sets = ch.data.datasets;
        const mi = sets.findIndex((d) => d && d.isEddMark);
        const curve = sets[0] ? sets[0].data : [];
        return {
          E,
          sets: sets.length,
          // Distances the mark has a value at, 1-based like the axis.
          marked: mi < 0 ? [] : sets[mi].data
            .map((v, i) => (v == null ? null : i + 1)).filter((n) => n !== null),
          onCurve: mi < 0 ? null : sets[mi].data[E - 1] === curve[E - 1],
          label: mi < 0 ? null : sets[mi].label,
          mark: mi < 0 ? null : sets[mi].markLabel,
          hollow: mi < 0 ? null : (sets[mi].pointBackgroundColor !== sets[mi].pointBorderColor),
          plugins: (ch.config.plugins || []).map((p) => p.id),
        };
      });
      assert(!r.none, 'the Eddington curve never built a chart');
      assert(r.sets === 3, `${r.sets} datasets on the curve — the mark is missing`);
      assert(r.marked.length === 1 && r.marked[0] === r.E,
        `the mark sits at ${r.marked.join(',') || 'nothing'}, E is ${r.E}`);
      assert(r.onCurve, 'the mark is not sitting on the curve it is marking');
      assert(String(r.label).includes(String(r.E)), `the key reads "${r.label}" for E=${r.E}`);
      assert(String(r.mark).includes(String(r.E)), `the rule is labelled "${r.mark}" for E=${r.E}`);
      assert(r.hollow, 'the mark is a filled dot rather than a ring, so the curve reads through it');
      assert(r.plugins.includes('eddMark'), `the curve's plugins are ${r.plugins.join(',') || 'none'}`);
    });

    await check('Eddington follows the unit switch, like Mex', async () => {
      const read = () => page.evaluate(() => ({
        shown: document.querySelector('#tab-eddington .stat-value').childNodes[0].textContent.trim(),
        unit: document.querySelector('#tab-eddington .stat-unit').textContent.trim(),
        truth: eddingtonOf(eddDistances(getFiltered(), 'day')),
      }));
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(400);
      const mi = await read();
      await page.evaluate(() => window.setUnit('km'));
      await page.waitForTimeout(400);
      const kmR = await read();
      assert(mi.unit === 'mi' && kmR.unit === 'km', `units read ${mi.unit}/${kmR.unit}`);
      assert(mi.shown === String(mi.truth) && kmR.shown === String(kmR.truth),
        'the figure disagrees with the data in one of the units');
      // A km Eddington must be the larger of the two — the same ride is more km than miles.
      assert(+kmR.shown >= +mi.shown, `km E (${kmR.shown}) is below mi E (${mi.shown})`);
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(300);
    });

    await check('the Summary and the Eddington tab report the same number', async () => {
      // In BOTH units. The inline loop this replaced summed miles directly, so with
      // the header on km the Summary reported a miles Eddington next to a Mex that
      // had followed the switch — and only a km assertion catches that.
      const readSummary = () => page.evaluate(() => {
        const figs = [...document.querySelectorAll('.sum-career-fig')]
          .map((f) => ({ n: f.querySelector('b').textContent.trim(), l: f.querySelector('span').textContent.trim() }));
        return { edd: figs.find((f) => /Eddington/i.test(f.l)),
                 truth: eddingtonOf(eddDistances(getFiltered(), 'day')) };
      });
      for (const u of ['mi', 'km']) {
        await page.evaluate((x) => { window.setUnit(x); window.setTab('summary'); }, u);
        await page.waitForTimeout(600);
        const r = await readSummary();
        assert(r.edd, `the Summary carries no Eddington figure in ${u}`);
        assert(r.edd.n === String(r.truth),
          `in ${u} the Summary says ${r.edd.n}, the shared calculation says ${r.truth}`);
      }
      // And the two surfaces must agree with each other, not merely each with itself.
      await page.evaluate(() => window.setUnit('km'));
      await page.evaluate(() => window.setTab('eddington'));
      await page.waitForTimeout(600);
      const tab = await page.evaluate(() =>
        document.querySelector('#tab-eddington .stat-value').childNodes[0].textContent.trim());
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(600);
      const sum = await readSummary();
      assert(sum.edd.n === tab, `Summary says ${sum.edd.n} in km, the tab says ${tab}`);
      await page.evaluate(() => window.setUnit('mi'));
      await page.waitForTimeout(300);
    });

    await check('the span row says which date is which, and names the gap', async () => {
      await page.evaluate(() => window.setTab('gear'));
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const card = document.querySelector('.gear-card');
        const cell = (k) => {
          const el = card.querySelector(`[data-span="${k}"]`);
          return el ? { label: el.querySelector('.gear-span-label').textContent,
                        value: el.querySelector('.gear-span-value').textContent } : null;
        };
        const row = card.querySelector('.gear-span');
        return {
          from: cell('from'), to: cell('to'), service: cell('service'),
          // Three content-width columns in a 200px card is exactly where a date
          // wraps or pushes the card wider than its grid track.
          rowOverflow: row.scrollWidth - row.clientWidth,
          cardOverflow: card.scrollWidth - card.clientWidth,
          lines: [...card.querySelectorAll('.gear-span-value, .gear-span-label')]
            .map((e) => Math.round(e.getBoundingClientRect().height)),
        };
      });
      assert(r.from && r.to && r.service, 'the span row is missing a cell');
      assert(r.from.label === 'From' && r.to.label === 'To', `labels read ${r.from.label}/${r.to.label}`);
      assert(/^\d{2}\/\d{2}\/\d{4}$/.test(r.from.value), `From reads "${r.from.value}"`);
      assert(/^\d{2}\/\d{2}\/\d{4}$/.test(r.to.value), `To reads "${r.to.value}"`);
      assert(/^(\d+y( \d+m)?|\d+m|\d+d)$/.test(r.service.value), `In service reads "${r.service.value}"`);
      assert(r.rowOverflow <= 0 && r.cardOverflow <= 0,
        `the span row overflows its card by ${Math.max(r.rowOverflow, r.cardOverflow)}px`);
      // Every label and value on one line each — a wrapped date is the failure here.
      const tall = r.lines.filter((h) => h > 20);
      assert(!tall.length, `a span cell wrapped to ${tall.join(', ')}px`);
    });

    await check('the span row survives a phone', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.gear-card')];
        return {
          worst: Math.max(...cards.map((c) => c.scrollWidth - c.clientWidth)),
          tall: cards.flatMap((c) => [...c.querySelectorAll('.gear-span-value')])
            .map((e) => Math.round(e.getBoundingClientRect().height)).filter((h) => h > 20),
          doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      assert(r.worst <= 0, `a gear card overflows by ${r.worst}px on a phone`);
      assert(!r.tall.length, `a span value wrapped to ${r.tall.join(', ')}px on a phone`);
      assert(r.doc <= 0, `the page scrolls sideways by ${r.doc}px on a phone`);
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(300);
    });

    await check('retired gear is off the shelf until you ask for it', async () => {
      await page.evaluate(() => window.setTab('gear'));
      await page.waitForTimeout(400);
      const read = () => page.evaluate(() => {
        const btn = document.getElementById('gearRetiredBtn');
        const shoeHead = document.querySelector('.gear-group[data-kind="shoe"] .gear-group-head span');
        return {
          ctlHidden: document.getElementById('gearRetiredCtl').hidden,
          label: btn.textContent.trim(),
          pressed: btn.getAttribute('aria-pressed'),
          names: [...document.querySelectorAll('.gear-card .gear-name')].map((e) => e.textContent),
          retiredCards: document.querySelectorAll('.gear-card.is-retired').length,
          badge: document.getElementById('gearBadge').textContent,
          shoeHead: shoeHead ? shoeHead.textContent : '',
          // The charts below the shelves rank your whole history and are not filtered.
          chartLabels: (() => {
            const c = window.Chart.getChart(document.getElementById('chartGearDist'));
            return c ? (c.data.labels || []).join('|') : '';
          })(),
        };
      });

      const before = await read();
      assert(!before.ctlHidden, 'the control is hidden even though something is retired');
      assert(before.label === 'Show 1 retired', `the button reads "${before.label}"`);
      assert(before.pressed === 'false', `the button reports pressed=${before.pressed}`);
      assert(before.retiredCards === 0, `${before.retiredCards} retired cards are on the shelf by default`);
      assert(!before.names.some((n) => /Ghost/.test(n)), `the retired pair is listed: ${before.names}`);
      assert(/^2 items in rotation · 1 retired hidden$/.test(before.badge), `the badge reads "${before.badge}" with the retired pair away`);
      assert(/^1 item ·/.test(before.shoeHead), `the shoe shelf still counts the retired pair: "${before.shoeHead}"`);
      assert(/Ghost/.test(before.chartLabels), 'hiding a retired pair dropped it from the distance chart');

      await page.click('#gearRetiredBtn');
      await page.waitForTimeout(300);
      const after = await read();
      assert(after.label === 'Hide 1 retired', `the button reads "${after.label}"`);
      assert(after.pressed === 'true', `the button reports pressed=${after.pressed}`);
      assert(after.retiredCards === 1, `${after.retiredCards} cards came back marked retired`);
      assert(after.names.some((n) => /Ghost/.test(n)), `the retired pair did not come back: ${after.names}`);
      assert(/^3 items · 1 retired$/.test(after.badge), `the badge reads "${after.badge}" with the retired pair shown`);

      // The choice is a preference, so a re-render must not quietly undo it.
      const kept = await page.evaluate(() => {
        window.renderGear();
        return document.querySelectorAll('.gear-card.is-retired').length;
      });
      assert(kept === 1, 're-rendering the tab forgot that retired gear was showing');

      await page.click('#gearRetiredBtn');
      await page.waitForTimeout(300);
      const back = await read();
      assert(back.retiredCards === 0, 'the button does not put the retired kit away again');
      await page.evaluate(() => { try { localStorage.removeItem('fitness_gear_retired_v1'); } catch (e) {} });
    });

    await check('every gear picture is shown whole, on white, in the same block', async () => {
      const r = await page.evaluate(() => {
        const cards = [...document.querySelectorAll('.gear-card')];
        const pics = cards.map((c) => c.querySelector('.gear-photo, .gear-icon-tile'));
        const photo = document.querySelector('.gear-photo');
        const cs = photo && getComputedStyle(photo);
        return {
          cards: cards.length,
          bare: pics.filter((p) => !p).length,
          heights: [...new Set(pics.filter(Boolean).map((p) => Math.round(p.getBoundingClientRect().height)))],
          fit: cs && cs.objectFit, bg: cs && cs.backgroundColor,
          over: document.querySelectorAll('.gear-shot > :not(img):not(.gear-icon-tile)').length,
        };
      });
      assert(r.cards > 0, 'no gear cards');
      assert(r.bare === 0, 'a card has neither a picture nor a tile');
      assert(r.heights.length === 1, `the pictures are ${r.heights.join(', ')}px tall`);
      assert(r.over === 0, 'something is laid over the picture');
      if (r.fit) {
        assert(r.fit === 'contain', `the picture is fitted by ${r.fit}`);
        assert(r.bg === 'rgb(255, 255, 255)', `the picture sits on ${r.bg}`);
      }
    });

    await check('stepping through the gear changes the item and nothing moves', async () => {
      await page.evaluate(() => window.setTab('gear'));
      await page.waitForTimeout(500);
      const order = await page.evaluate(() => [...document.querySelectorAll('.gear-card')].map((c) => c.dataset.gear));
      assert(order.length > 1, 'needs two items to step between');
      await page.locator('.gear-card').first().click();
      await page.waitForTimeout(500);
      const at = () => page.evaluate(() => {
        const box = (q) => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(','); };
        return { place: [box('#gearModal .gear-modal-photo, #gearModal .gear-modal-icon'), box('#gearModal [data-gear-step="1"]')].join(' '), name: _gearOpen };
      });
      const first = await at();
      assert(first.name === order[0], `opened ${first.name}`);
      await page.keyboard.press('ArrowRight');
      const next = await at();
      assert(next.name === order[1], `the right arrow went to ${next.name}`);
      assert(next.place === first.place, `the window moved: ${first.place} to ${next.place}`);
      await page.locator('#gearModal [data-gear-step="-1"]').click();
      await page.locator('#gearModal [data-gear-step="-1"]').click();
      const round = await at();
      assert(round.name === order[order.length - 1], `back past the first went to ${round.name}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      const shut = await page.evaluate(() => ({ open: document.getElementById('gearModalBackdrop').classList.contains('open'), held: _gearOpen }));
      assert(!shut.open && shut.held === null, 'Escape did not close the gear window');
    });

    await check('the gear photo runs to the top and both sides of its card', async () => {
      await page.evaluate(() => window.setTab('gear'));
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const card = document.querySelector('.gear-card');
        if (!card) return null;
        // Either a real photo or the fallback tile that replaces it on a 404 —
        // both occupy the same slot and both should bleed.
        const ph = card.querySelector('.gear-photo, .gear-icon-tile');
        if (!ph) return null;
        const c = card.getBoundingClientRect(), i = ph.getBoundingClientRect();
        const cs = getComputedStyle(card);
        const bl = parseFloat(cs.borderLeftWidth), bt = parseFloat(cs.borderTopWidth),
              br = parseFloat(cs.borderRightWidth);
        return {
          top: i.top - (c.top + bt),
          left: i.left - (c.left + bl),
          right: (c.right - br) - i.right,
          padded: parseFloat(cs.paddingLeft),
        };
      });
      assert(r, 'no gear card to measure');
      assert(r.padded > 0, 'the card has no padding, so this proves nothing');
      for (const side of ['top', 'left', 'right']) {
        assert(Math.abs(r[side]) < 1, `${side} gap is ${r[side].toFixed(1)}px, not flush`);
      }
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(300);
    });

    await check("the year table's Total row sits in its columns, with room round every figure", async () => {
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForSelector('#yearTable tfoot td', { timeout: 10000 });
      const m = await page.evaluate(() => {
        const t = document.getElementById('yearTable');
        const body = [...t.querySelector('tbody tr').children], foot = [...t.querySelector('tfoot tr').children];
        const box = (c) => { const b = c.getBoundingClientRect(), cs = getComputedStyle(c); return { left: b.left, right: b.right, pl: parseFloat(cs.paddingLeft), pr: parseFloat(cs.paddingRight), pt: parseFloat(cs.paddingTop), nums: cs.fontVariantNumeric }; };
        return { body: body.map(box), foot: foot.map(box), tableLeft: t.getBoundingClientRect().left };
      });
      assert(m.body.length === m.foot.length, `${m.body.length} columns above, ${m.foot.length} in the Total row`);
      m.body.forEach((b, i) => {
        const f = m.foot[i];
        assert(Math.abs(b.left - f.left) < 1.5 && Math.abs(b.right - f.right) < 1.5, `column ${i}: ${Math.round(b.left)}–${Math.round(b.right)} above, ${Math.round(f.left)}–${Math.round(f.right)} in Total`);
        assert(f.pl >= 10 && f.pr >= 10 && f.pt >= 10, `column ${i} of the Total row has padding ${f.pt}/${f.pr}/${f.pl}`);
        assert(/tabular/.test(f.nums), `column ${i} figures do not line up digit under digit (${f.nums})`);
      });
      const label = m.foot[0];
      assert(label.left - m.tableLeft < 1.5 && label.pl >= 10, 'the Total label touches the edge of the table');
    });

    await check('every clickable row can be reached and opened from the keyboard', async () => {
      // Each of these is a div or a tr with a delegated click handler. A pointer
      // could open all four; a keyboard could open none of them.
      const cases = [
        { tab: 'log',    sel: '#logBody .act-row-click', opens: '#actModalBackdrop.open', close: 'Escape' },
        { tab: 'social', sel: '.soc-tbl > .soc-row',     opens: '#gearModalBackdrop.open, .soc-modal, #actModalBackdrop.open', close: 'Escape' },
        { tab: 'gear',   sel: '.gear-card',              opens: '#gearModalBackdrop.open', close: 'Escape' },
      ];
      for (const c of cases) {
        await page.evaluate((t) => window.setTab(t), c.tab);
        await page.waitForTimeout(600);
        const meta = await page.evaluate((sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          el.focus();
          return {
            focused: document.activeElement === el,
            tabindex: el.getAttribute('tabindex'),
            role: el.getAttribute('role'),
            label: (el.getAttribute('aria-label') || '').trim(),
          };
        }, c.sel);
        assert(meta, `${c.tab}: nothing matched ${c.sel}`);
        assert(meta.tabindex === '0', `${c.tab}: tabindex is ${meta.tabindex}`);
        assert(meta.role === 'button', `${c.tab}: role is ${meta.role}`);
        assert(meta.label.length > 0, `${c.tab}: no aria-label, so a screen reader hears the whole row`);
        assert(meta.focused, `${c.tab}: the row would not take focus`);

        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        assert(await page.locator(c.opens).count(), `${c.tab}: Enter did not open anything`);
        await page.keyboard.press(c.close);
        await page.waitForTimeout(350);
      }

      // Location pills carry an inline onclick rather than going through
      // delegation, which is why the handler dispatches a click rather than
      // calling an opener.
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(500);
      const pill = await page.evaluate(() => {
        const el = document.querySelector('.loc-pill');
        return el ? { tabindex: el.getAttribute('tabindex'), role: el.getAttribute('role') } : null;
      });
      if (pill) {
        assert(pill.tabindex === '0' && pill.role === 'button',
          `location pill is tabindex=${pill.tabindex} role=${pill.role}`);
      }
    });

    await check('sport and standing colours follow the theme', async () => {
      const read = () => page.evaluate(() => ({
        ride: groupColor('Ride'),
        soft: groupSoft('Ride'),
        lapsed: palette().standing.Lapsed.join(','),
      }));
      await page.evaluate(() => window.applyTheme('light'));
      await page.waitForTimeout(300);
      const light = await read();
      await page.evaluate(() => window.applyTheme('dark'));
      await page.waitForTimeout(300);
      const dark = await read();

      for (const k of ['ride', 'soft', 'lapsed']) {
        assert(light[k] && dark[k], `${k} resolved to nothing`);
        assert(light[k] !== dark[k], `${k} is the same in both themes (${light[k]}) — still pinned to one palette`);
      }
      // The soft background is what a fallback gear tile and a standing chip are
      // painted with; in dark mode it must actually be dark.
      const lum = (c) => { const n = c.match(/\d+/g).map(Number); return (n[0] + n[1] + n[2]) / 3; };
      const darkSoft = await page.evaluate(() => {
        const d = document.createElement('div');
        d.style.background = groupSoft('Ride');
        document.body.appendChild(d);
        const c = getComputedStyle(d).backgroundColor;
        d.remove();
        return c;
      });
      assert(lum(darkSoft) < 90, `dark-mode soft background is ${darkSoft}, still a daylight colour`);
      await page.evaluate(() => window.applyTheme('system'));
      await page.waitForTimeout(300);
    });

    await check('a collapsed disclosure actually hides its content', async () => {
      // The prior-year heatmaps are the case that was broken: their content carries
      // an explicit display, which a closed <details> does not reliably suppress, so
      // collapsing a year left its heatmap on the page and the toggle did nothing.
      await page.evaluate(() => window.setTab('heatmap'));
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const d = document.querySelector('details.hm-prior');
        if (!d) return null;
        d.open = true;
        const openH = [...d.children].filter((c) => c.tagName !== 'SUMMARY')
          .reduce((s, c) => s + c.getBoundingClientRect().height, 0);
        d.open = false;
        const shutH = [...d.children].filter((c) => c.tagName !== 'SUMMARY')
          .reduce((s, c) => s + c.getBoundingClientRect().height, 0);
        d.open = true;
        return { openH, shutH };
      });
      assert(r, 'no prior-year disclosure to test');
      assert(r.openH > 0, 'the disclosure has no content when open');
      assert(r.shutH === 0, `closed disclosure still renders ${r.shutH}px of content`);
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(400);
    });

    await check('the page never scrolls sideways, and the header lines up with the cards', async () => {
      // A card on an inactive tab is display:none and measures 0 — take the one on
      // whichever panel is actually showing.
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(400);
      for (const [w, h] of [[390, 844], [768, 900], [1280, 900], [1440, 900]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(350);
        const r = await page.evaluate(() => {
          const hi = document.querySelector('.header-inner');
          const card = document.querySelector('.tab-content.active .chart-card');
          return {
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            headerLeft: hi.getBoundingClientRect().left + parseFloat(getComputedStyle(hi).paddingLeft),
            cardLeft: card.getBoundingClientRect().left,
            gutter: card.getBoundingClientRect().left,
          };
        });
        // The tab strip scrolls on its own; the document must not.
        assert(r.over <= 0, `${w}px: document is ${r.over}px wider than the viewport`);
        assert(Math.abs(r.headerLeft - r.cardLeft) < 2,
          `${w}px: header starts at ${r.headerLeft} but cards at ${r.cardLeft}`);
        assert(r.gutter >= 12, `${w}px: only ${r.gutter}px of side gutter`);
      }
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(300);
    });

    await check('section explanations sit under the title, unboxed and light', async () => {
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(400);
      const r = await page.evaluate(() => {
        const hdr = [...document.querySelectorAll('.section-header')]
          .find((h) => h.querySelector('.badge') && h.querySelector('.badge').textContent.trim());
        if (!hdr) return null;
        const h2 = hdr.querySelector('h2').getBoundingClientRect();
        const badge = hdr.querySelector('.badge');
        const b = badge.getBoundingClientRect();
        const cs = getComputedStyle(badge);
        return {
          below: b.top >= h2.bottom - 1,
          alignedLeft: Math.abs(b.left - h2.left) < 2,
          border: cs.borderTopWidth,
          bg: cs.backgroundColor,
          text: badge.textContent.trim(),
        };
      });
      assert(r, 'no section header with an explanation found');
      assert(r.below, 'the explanation is still beside the title, not under it');
      assert(r.alignedLeft, 'the explanation does not line up with the title');
      assert(r.border === '0px', `the explanation still has a ${r.border} border`);
      assert(/rgba\(0, 0, 0, 0\)|transparent/.test(r.bg), `the explanation still has a ${r.bg} box`);
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(300);
    });

    await check('the brand tile, scope chip and settings button are one height', async () => {
      for (const [w, h] of [[390, 844], [1280, 900]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(350);
        const boxes = await page.evaluate(() =>
          ['.logo-icon', '.scope-chip', '.settings-btn']
            .map((sel) => {
              const e = document.querySelector(sel);
              if (!e || getComputedStyle(e).display === 'none') return null;
              const r = e.getBoundingClientRect();
              return { sel, h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
            })
            .filter(Boolean));
        assert(boxes.length >= 2, `${w}px: only ${boxes.length} header control visible`);
        const hs = [...new Set(boxes.map((b) => b.h))];
        assert(hs.length === 1, `${w}px: heights are ${JSON.stringify(boxes.map((b) => [b.sel, b.h]))}`);
        // Equal heights are not enough — they have to sit on the same line too.
        assert([...new Set(boxes.map((b) => b.top))].length === 1, `${w}px: tops differ`);
        assert([...new Set(boxes.map((b) => b.bottom))].length === 1, `${w}px: bottoms differ`);
        // The phone row must still clear the touch-target minimum the rest of the
        // phone styles enforce.
        if (w === 390) assert(hs[0] >= 40, `${w}px: controls are only ${hs[0]}px tall`);
      }
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(300);
    });

    await check('the header carries one control, not a row of them', async () => {
      const n = await page.evaluate(() =>
        document.querySelectorAll('.header-toolbar > *').length);
      assert(n === 1, `header toolbar holds ${n} controls`);
      assert(await page.locator('#settingsBtn').isVisible(), 'no settings button');
      assert(!(await page.locator('#settingsMenu.open').count()), 'menu starts open');
    });

    await check('the settings menu opens, closes and reports its state', async () => {
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open', { timeout: 3000 });
      assert((await page.getAttribute('#settingsBtn', 'aria-expanded')) === 'true', 'aria-expanded not set');
      assert(await page.locator('#settingsBackdrop.open').count(), 'no backdrop');
      // Anchored to the button rather than floating at the viewport edge.
      const { menu, btn } = await page.evaluate(() => ({
        menu: document.getElementById('settingsMenu').getBoundingClientRect().right,
        btn: document.getElementById('settingsBtn').getBoundingClientRect().right,
      }));
      assert(Math.abs(menu - btn) < 40, `menu right edge ${menu} vs button ${btn}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      assert(!(await page.locator('#settingsMenu.open').count()), 'Escape did not close it');
      assert((await page.getAttribute('#settingsBtn', 'aria-expanded')) === 'false', 'aria-expanded stuck');
    });

    await check('units and theme are both set from that one menu', async () => {
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');

      await page.click('#settingsUnits button[data-unit="km"]');
      await page.waitForTimeout(400);
      assert((await page.evaluate(() => unit)) === 'km', 'unit did not change');
      assert(await page.locator('#settingsUnits button[data-unit="km"].active').count(), 'km chip not marked active');

      await page.click('#settingsTheme button[data-theme-opt="dark"]');
      await page.waitForTimeout(400);
      assert((await page.evaluate(() => document.documentElement.getAttribute('data-theme'))) === 'dark', 'theme did not change');
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const [r, g, b] = bg.match(/\d+/g).map(Number);
      assert((r + g + b) / 3 < 60, `dark body background is ${bg}`);

      // All three states are offered, not hidden behind a cycling button.
      const opts = await page.evaluate(() =>
        [...document.querySelectorAll('#settingsTheme button')].map((b) => b.dataset.themeOpt));
      assert(opts.join(',') === 'system,light,dark', `theme options are ${opts}`);
      assert(
        (await page.locator('#settingsTheme button.active').count()) === 1,
        'more or less than one theme marked active'
      );

      await page.click('#settingsTheme button[data-theme-opt="system"]');
      await page.evaluate(() => window.setUnit('mi'));
      await page.click('#settingsBackdrop');
      await page.waitForTimeout(250);
      assert(!(await page.locator('#settingsMenu.open').count()), 'clicking the backdrop did not close it');
    });

    await check('refresh and the profile link live in the menu too', async () => {
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');
      assert(await page.locator('#settingsMenu #refreshBtn').count(), 'no refresh row');
      const note = await page.locator('#settingsUpdated').innerText();
      assert(note.trim().length, 'refresh row shows no last-updated time');
      const href = await page.getAttribute('#settingsMenu a[target="_blank"]', 'href');
      assert(/strava\.com/.test(href), `profile link is ${href}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    });

    await check('the menu becomes a bottom sheet on a phone', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');
      // The sheet slides up over 140ms; measuring mid-animation reads its
      // transform, not its resting position.
      await page.waitForTimeout(400);
      const box = await page.evaluate(() => {
        const r = document.getElementById('settingsMenu').getBoundingClientRect();
        return { left: r.left, right: r.right, bottom: r.bottom, w: window.innerWidth, h: window.innerHeight };
      });
      assert(box.left <= 1 && Math.abs(box.right - box.w) <= 1, `sheet is not full width: ${JSON.stringify(box)}`);
      assert(Math.abs(box.bottom - box.h) <= 1, 'sheet is not pinned to the bottom');
      assert(await page.locator('.settings-done').isVisible(), 'no Done button on the sheet');
      await page.click('.settings-done');
      await page.waitForTimeout(250);
      assert(!(await page.locator('#settingsMenu.open').count()), 'Done did not close the sheet');
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(200);
    });

    // ── Reordering the charts ───────────────────────────────────────────────
    const chartOrder = () => page.evaluate(() =>
      [...document.querySelectorAll('#tab-charts .chart-zone')].map((z) => ({
        zone: z.dataset.zone,
        cards: [...z.children].filter((c) => c.dataset.panel).map((c) => c.dataset.panel),
      })));
    const flatOrder = async () => (await chartOrder()).flatMap((z) => z.cards);
    // Rearranging acts on the tab you are looking at, so get there first.
    const enterReorder = async (tab = 'charts') => {
      await page.evaluate((t) => window.setTab(t), tab);
      await page.waitForTimeout(350);
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');
      await page.click('#reorderChartsBtn');
      await page.waitForSelector(`#tab-${tab}.reordering`, { timeout: 3000 });
      await page.waitForTimeout(250);
    };

    await check('the menu turns reordering on for the tab you are looking at', async () => {
      await enterReorder();
      assert((await page.evaluate(() => activeTab)) === 'charts', 'left the charts tab');
      assert(!(await page.locator('#settingsMenu.open').count()), 'the menu stayed open behind it');
      assert(await page.locator('#reorderBar').isVisible(), 'no reorder bar');
      // The point of the mode: every chart on one or two screens rather than five.
      const h = await page.evaluate(() =>
        document.querySelector('#tab-charts .chart-card[data-panel]').getBoundingClientRect().height);
      assert(h > 30 && h < 80, `a collapsed card is ${Math.round(h)}px tall`);
      assert((await page.evaluate(() => getComputedStyle(
        document.querySelector('#tab-charts .chart-card[data-panel] .chart-wrap')).display)) === 'none',
        'the canvas is still laid out');
    });

    await check('a chart can be walked down the list, across a section boundary', async () => {
      const before = await flatOrder();
      const last = (await chartOrder())[0].cards.slice(-1)[0];   // last card in Volume
      await page.evaluate((k) => document.querySelector(
        `#tab-charts .chart-card[data-panel="${k}"] .reorder-move[data-dir="1"]`).click(), last);
      const o = await chartOrder();
      assert(o.find((z) => z.cards.includes(last)).zone === 'intensity',
        `${last} did not cross into Intensity: ${JSON.stringify(o)}`);
      assert((await flatOrder()).length === before.length, 'a chart went missing');
      // The ends of the list say so rather than silently doing nothing.
      assert(await page.evaluate(() => document.querySelector(
        '#tab-charts .chart-card[data-panel] .reorder-move[data-dir="-1"]').disabled),
        'the first card offers to move earlier');
    });

    await check('dragging a chart with a pointer moves it to where it was dropped', async () => {
      const at = (k) => page.evaluate((kk) => {
        const r = document.querySelector(`#tab-charts .chart-card[data-panel="${kk}"]`).getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.y };
      }, k);
      const first = (await flatOrder())[0];
      const moving = (await chartOrder())[0].cards.slice(-1)[0];
      const from = await at(moving), to = await at(first);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(from.x, from.y - 20, { steps: 3 });   // past the drag threshold
      await page.mouse.move(to.x, to.top + 2, { steps: 20 });
      await page.mouse.up();
      await page.waitForTimeout(150);
      assert((await flatOrder())[0] === moving,
        `dropped on the first slot but the list starts ${(await flatOrder()).slice(0, 3)}`);
    });

    await check('the order is saved, survives a reload, and Reset undoes it', async () => {
      const before = await chartOrder();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      assert(JSON.stringify(await chartOrder()) === JSON.stringify(before), 'the saved order did not come back');

      await enterReorder();
      await page.click('#reorderResetBtn');
      await page.waitForTimeout(150);
      const o = await flatOrder();
      assert(o[0] === 'load' && o[1] === 'cum', `Reset left the list as ${o.slice(0, 3)}`);
      assert(await page.evaluate(() => localStorage.getItem('fitness_chart_order_v1') === null),
        'Reset left a saved order behind');
      assert(await page.evaluate(() => document.getElementById('reorderResetBtn').disabled),
        'Reset is still offered with nothing to reset');
    });

    await check('arrow keys move a focused chart and the move is announced', async () => {
      const before = await flatOrder();
      await page.evaluate((k) => document.querySelector(
        `#tab-charts .chart-card[data-panel="${k}"]`).focus(), before[0]);
      await page.keyboard.press('ArrowDown');
      const after = await flatOrder();
      assert(after[1] === before[0], `${before.slice(0, 3)} -> ${after.slice(0, 3)}`);
      const said = await page.evaluate(() => document.getElementById('reorderLive').textContent);
      assert(/position \d+ of \d+/.test(said), `announcement was "${said}"`);
    });

    await check('a move is sent to the Worker, so every other device picks it up', async () => {
      // Still in reorder mode from the check above. The push runs a second behind
      // the last move, so the request is awaited rather than looked for.
      const before = await flatOrder();
      // The Worker only takes a layout from the key holder, and the page keeps the key
      // once it has been opened with #admin=<key> on the address.
      await page.evaluate(() => localStorage.setItem('fitness_admin_key', 'test-key'));
      const put = page.waitForRequest((r) => r.method() === 'PUT' && /\/prefs\b/.test(r.url()), { timeout: 5000 });
      await page.evaluate((k) => document.querySelector(
        `#tab-charts .chart-card[data-panel="${k}"]`).focus(), before[0]);
      await page.keyboard.press('ArrowDown');
      const sent = await put;
      assert(sent.headers()['x-admin-key'] === 'test-key', 'the layout went up without the admin key');
      const body = sent.postDataJSON();
      assert(body && body.prefs && body.prefs.layout && typeof body.prefs.layout === 'object',
        `PUT body was ${JSON.stringify(body).slice(0, 120)}`);
      assert(Number(body.updatedAt) > 0,
        'the record carries no stamp, so the Worker could not tell which device is newer');
      assert(Object.values(body.prefs.layout).some((z) => Array.isArray(z) && z.includes(before[0])),
        'the chart that was just moved is not in the layout that went up');
    });

    await check('with no admin key the layout is not sent at all, rather than sent to be refused', async () => {
      await page.evaluate(() => localStorage.removeItem('fitness_admin_key'));
      let puts = 0;
      const count = (r) => { if (r.method() === 'PUT' && /\/prefs\b/.test(r.url())) puts++; };
      page.on('request', count);
      const now = await flatOrder();
      await page.evaluate((k) => document.querySelector(
        `#tab-charts .chart-card[data-panel="${k}"]`).focus(), now[1]);
      await page.keyboard.press('ArrowUp');
      await page.waitForTimeout(2500);
      page.off('request', count);
      assert(puts === 0, puts + ' PUT(s) went to /prefs with no key');
      await page.evaluate(() => localStorage.setItem('fitness_admin_key', 'test-key'));
    });

    await check('a chart the current filter hides can still be placed', async () => {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      await page.evaluate(() => window.setType('Ride'));
      await page.waitForTimeout(300);
      assert((await page.evaluate(() =>
        getComputedStyle(document.getElementById('donutChartCard')).display)) === 'none',
        'Activity Mix is meant to be hidden for a single sport');
      await enterReorder();
      assert((await page.evaluate(() =>
        getComputedStyle(document.getElementById('donutChartCard')).display)) !== 'none',
        'a filtered-out chart is unreachable in reorder mode');
      await page.evaluate(() => window.setType('All'));
      await page.waitForTimeout(200);
    });

    await check('leaving the mode brings the charts back at full size', async () => {
      await page.click('.reorder-done');
      await page.waitForTimeout(400);
      assert(!(await page.locator('#tab-charts.reordering').count()), 'still in reorder mode');
      assert(await page.locator('#reorderBar').isHidden(), 'the bar is still on screen');
      const h = await page.evaluate(() =>
        document.querySelector('#tab-charts .chart-card[data-panel]').getBoundingClientRect().height);
      assert(h > 200, `a card came back only ${Math.round(h)}px tall`);
      // And it does not follow you onto another tab.
      await enterReorder();
      await page.click('#tabbtn-heatmap');
      await page.waitForTimeout(300);
      assert(await page.locator('#reorderBar').isHidden(), 'the bar survived a tab change');
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(300);
    });

    await check('any tab with more than one panel can be rearranged, not just Charts', async () => {
      // The tab element itself can be the zone, so it has to be in the list too.
      const panelsOn = (tab) => page.evaluate((t) => {
        const el = document.getElementById('tab-' + t);
        const zones = [...el.querySelectorAll('[data-zone]')];
        if (el.dataset.zone) zones.unshift(el);
        return zones.flatMap((z) => [...z.children].filter((c) => c.dataset.panel).map((c) => c.dataset.panel));
      }, tab);

      for (const tab of ['summary', 'records', 'social', 'gear']) {
        const p = await panelsOn(tab);
        assert(p.length > 1, `${tab} exposes ${p.length} panel(s): ${p}`);
      }

      // Summary is the one with the most boxes, so it is the one worth driving.
      await enterReorder('summary');
      const before = await panelsOn('summary');
      await page.evaluate((k) => document.querySelector(
        `#tab-summary [data-panel="${k}"] .reorder-move[data-dir="1"]`).click(), before[0]);
      const after = await panelsOn('summary');
      assert(after[0] === before[1] && after[1] === before[0],
        `${before.slice(0, 3)} -> ${after.slice(0, 3)}`);
      assert(after.length === before.length, 'a panel went missing');

      // Saved per zone, so rearranging Summary must not disturb Charts.
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fitness_layout_v1') || '{}'));
      assert(Array.isArray(saved.summary), `no summary order saved: ${JSON.stringify(saved)}`);
      assert(saved.summary[0] === after[0], 'the saved summary order does not match the page');

      // And it survives a reload the same way the charts do.
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), { timeout: 15000 });
      await page.evaluate(() => window.setTab('summary'));
      await page.waitForTimeout(300);
      assert((await panelsOn('summary')).join() === after.join(), 'the summary order did not come back');
    });

    await check('a tab that is one thing says so rather than doing nothing', async () => {
      // Heatmap is a single calendar; there is no arrangement of one box, and a
      // pressed button that silently does nothing is worse than a sentence.
      await page.evaluate(() => window.setTab('heatmap'));
      await page.waitForTimeout(300);
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');
      assert(await page.evaluate(() => document.getElementById('reorderChartsBtn').disabled),
        'the rearrange row is offered on a tab with nothing to rearrange');
      const note = await page.evaluate(() => document.getElementById('reorderBtnNote').textContent);
      assert(/nothing/i.test(note), `the row says "${note}"`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      assert(!(await page.locator('#tab-heatmap.reordering').count()), 'it entered reorder mode anyway');
    });

    await check('the rearrange row names the tab it would act on', async () => {
      await page.evaluate(() => window.setTab('records'));
      await page.waitForTimeout(300);
      await page.click('#settingsBtn');
      await page.waitForSelector('#settingsMenu.open');
      assert(!(await page.evaluate(() => document.getElementById('reorderChartsBtn').disabled)),
        'Records has panels but the row is disabled');
      const note = await page.evaluate(() => document.getElementById('reorderBtnNote').textContent);
      assert(/records/i.test(note), `the row says "${note}" rather than naming Records`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
    });

    await check('reordering fits a phone without a sideways scroll', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(300);
      await enterReorder();
      const r = await page.evaluate(() => {
        const de = document.documentElement;
        const bar = document.getElementById('reorderBar').getBoundingClientRect();
        return {
          over: de.scrollWidth - de.clientWidth,
          cols: getComputedStyle(document.querySelector('#tab-charts .chart-zone'))
            .gridTemplateColumns.split(' ').length,
          barBottom: bar.bottom, h: window.innerHeight,
        };
      });
      // One order, two layouts: the grid collapses to a column and the same list reads
      // top to bottom. An icon font that has not arrived must not widen a card either.
      assert(r.over <= 0, `the document is ${r.over}px wider than the phone`);
      assert(r.cols === 1, `the grid is still ${r.cols} columns`);
      assert(Math.abs(r.barBottom - r.h) < 2, 'the bar is not pinned to the bottom');
      await page.click('.reorder-done');
      await page.setViewportSize({ width: 1400, height: 900 });
      await page.waitForTimeout(250);
    });

    await ctx.close();
  }

  // ── 2. The Worker answers 500 ───────────────────────────────────────────────
  if (runs('errors')) {
    const { ctx, page } = await open({ apiStatus: 500, apiBody: { error: 'kv unavailable' } });
    await check('a 500 surfaces an error card instead of hanging on "Syncing…"', async () => {
      await page.waitForSelector('#appError.show', { timeout: 15000 });
      const msg = await page.locator('#appErrorMsg').innerText();
      assert(/500/.test(msg), `error text does not name the status: "${msg}"`);
      assert(!(await page.locator('body.is-loading').count()), 'skeleton left shimmering after a failure');
      assert(await page.locator('#appErrorRetry').isVisible(), 'no retry button');
    });
    await ctx.close();
  }

  // ── 3. A 200 with a malformed envelope ──────────────────────────────────────
  if (runs('errors')) {
    const { ctx, page } = await open({ apiBody: { aiSummary: 'oops', updatedAt: 'now' } });
    await check('a 200 with no data array is reported, not thrown into the void', async () => {
      await page.waitForSelector('#appError.show', { timeout: 15000 });
      assert(!(await page.locator('body.is-loading').count()), 'skeleton left shimmering');
    });
    await ctx.close();
  }

  // ── 4. Network failure with nothing cached ──────────────────────────────────
  if (runs('errors')) {
    const { ctx, page } = await open({ offline: true });
    await check('a dead network with no cache shows an error rather than a blank page', async () => {
      await page.waitForSelector('#appError.show', { timeout: 15000 });
      assert(!(await page.locator('body.is-loading').count()), 'skeleton left shimmering');
    });
    await ctx.close();
  }

  // ── 4b. The admin key ───────────────────────────────────────────────────────
  // Refreshing, editing a Zwift route and syncing the layout need the Worker's key.
  // The page keeps it once it has been opened with #admin=<key>, and a plain
  // read must not carry it (a custom header on every read would add a preflight).
  if (runs('keys')) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
    await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());
    const seen = [];
    await page.route(ACTIVITIES_ROUTE, (r) => {
      seen.push({ url: r.request().url(), key: r.request().headers()['x-admin-key'] || null });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) });
    });
    await page.route('**/zwift-routes**', (r) => {
      seen.push({ url: r.request().url(), key: r.request().headers()['x-admin-key'] || null });
      return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) });
    });
    await page.goto(base + '/index.html#admin=s3cret%2Fkey', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });

    await check('the key in the address is kept and then removed from it', async () => {
      assert(await page.evaluate(() => localStorage.getItem('fitness_admin_key')) === 's3cret/key', 'the key was not stored');
      assert(!(await page.evaluate(() => location.hash)), 'the key is still in the address bar');
    });
    await check('an ordinary load of the public feed sends no key', async () => {
      const reads = seen.filter((x) => /\/activities$/.test(x.url));
      assert(reads.length > 0 && reads.every((x) => x.key === null), JSON.stringify(seen));
    });
    await check('but the private Zwift routes are asked for with it, every time', async () => {
      seen.length = 0;
      await page.evaluate(() => loadZwiftRoutes());
      const reads = seen.filter((x) => /\/zwift-routes$/.test(x.url));
      assert(reads.length > 0 && reads.every((x) => x.key === 's3cret/key'), JSON.stringify(seen));
    });
    await check('a refresh from Strava sends it', async () => {
      seen.length = 0;
      await page.evaluate(() => loadData(true));
      const r = seen.find((x) => /refresh=true/.test(x.url) && /\/activities/.test(x.url));
      assert(r && r.key === 's3cret/key', JSON.stringify(seen));
    });
    await check('so does refreshing the Zwift routes', async () => {
      seen.length = 0;
      await page.evaluate(() => loadZwiftRoutes(true));
      const r = seen.find((x) => /zwift-routes\?refresh=true/.test(x.url));
      assert(r && r.key === 's3cret/key', JSON.stringify(seen));
    });
    await ctx.close();
  }

  // ── 4d. Recovery, from Garmin: only with a key the Worker accepts ───────────
  // Health data is asked for only by a device holding a key, shown only when the
  // Worker answers it, and never written to the device.
  if (runs('garmin')) {
    const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const healthDays = () => {
      const days = {};
      for (let i = 0; i < 90; i++) {
        const d = new Date(); d.setDate(d.getDate() - i);
        const prev = new Date(d); prev.setDate(prev.getDate() - 1);
        days[iso(d)] = { hrv: 60 - (i % 5), hrvLow: 55, hrvHigh: 70, hrvStatus: 'BALANCED', rhr: 47, sleepScore: 81, sleepSec: 26100, steps: 9000, stepGoal: 8000, bbMax: 85,
          deepSec: 5000, lightSec: 14000, remSec: 6000, awakeSec: 1100, sleepStart: iso(prev) + 'T23:10', sleepEnd: iso(d) + 'T06:30', sleepNeed: 450, resp: 14 };
      }
      ENVELOPE.data.forEach((a) => { const k = a.date.slice(0, 10); days[k] = { ...(days[k] || {}), hrv: 58, hrvStatus: 'BALANCED', rhr: 47, sleepScore: 77, sleepSec: 25200, bbMax: 80 }; });
      return days;
    };
    // Readings as a real watch sends them: thirteen decimals, a nought for a cadence it never
    // took, and one stride of a hundred metres, on a run that is on Strava too.
    const oddRun = ENVELOPE.data.find((x) => x.type === 'Run' && x.time);
    const oddActs = () => {
      const form = { cad: 171, stride: 121.4, gct: 244, vr: 7.9 }, out = {};
      for (let i = 1; i <= 6; i++) { const d = new Date(); d.setDate(d.getDate() - 40 - i); out['f' + i] = { start: iso(d) + 'T03:00:00', type: 'running', dur: 1800, dist: 6200, run: { ...form, splits: [271.123456789012345, null, 1402.1234567890123, null, null, null] } }; }
      out.f6.run.cad = 0;
      out.odd = { start: oddRun.date.slice(0, 10) + 'T' + oddRun.time + ':00', type: 'running', dur: oddRun.mt, dist: oddRun.dist_mi * 1609.34, run: { ...form, stride: 10420 } };
      return out;
    };
    // Garmin's copy of the first activity (so it pairs), with power, VO2 max and what
    // you told the watch, and a run with its form.
    const healthActs = () => {
      const a = ENVELOPE.data[0];
      const pc = [900, 850, 760, 640, 520, 470, 380, 330, 300, 270, 262, 250, 230, null, null];
      return {
        g1: { start: a.date.slice(0, 10) + 'T' + (a.time || '07:00') + ':00', type: 'virtual_ride', dur: a.mt, pc, vo2: 52, ftp: 270, rpe: 6, feel: 75, comp: 90, workout: 'Sweet spot', recHr: 31 },
        g2: { start: a.date.slice(0, 10) + 'T05:00:00', type: 'running', dur: 1800, recHr: 33, vo2: 49, run: { cad: 170, stride: 110, gct: 240, vr: 7.8, splits: [270, 450, 1450, null, null, null] } },
        g3: { start: a.date.slice(0, 10) + 'T04:00:00', type: 'road_biking', dur: 3600, recHr: 29, pc },
        ...oddActs(),
      };
    };
    const open = async (key, status) => {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      await ctx.addInitScript(([k]) => { try { if (k) localStorage.setItem('fitness_admin_key', k); } catch (e) {} }, [key]);
      const page = await ctx.newPage();
      await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
      await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
      await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());
      await page.route(ACTIVITIES_ROUTE, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) }));
      await page.route('**/zwift-routes**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) }));
      await page.route(/chart\.umd\.min\.js/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: CHART_STUB }));
      const asked = [], notes = { events: [], goals: {}, seen: {}, updatedAt: 0 }, sent = [];
      await page.route(/workers\.dev\/notes$/, (r) => {
        const q = r.request(), h = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
        sent.push([q.method(), q.headers()['x-admin-key'] || null]);
        if (status === 401) return r.fulfill({ status: 401, contentType: 'application/json', headers: h, body: '{"error":true}' });
        if (q.method() === 'PUT') Object.assign(notes, q.postDataJSON().notes, { updatedAt: notes.updatedAt + 1 });
        return r.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify(notes) });
      });
      await page.route('**/health**', (r) => {
        asked.push(r.request().headers()['x-admin-key'] || null);
        if (status === 401) return r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":true}' });
        return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, days: healthDays(), acts: healthActs(), updatedAt: new Date().toISOString() }) });
      });
      await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
      await page.waitForTimeout(500);
      // The morning line lives on the Summary tab, the page that opens first.
      const morningShown = await page.evaluate(() => {
        const el = document.getElementById('sumMorning');
        return el && el.offsetParent !== null && el.getBoundingClientRect().height > 0 ? el.textContent : '';
      });
      const goalShown = await page.evaluate(() => document.getElementById('goalCard').offsetHeight > 0);
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(400);
      const state = await page.evaluate(() => {
        const id = String(ALL_DATA[0].id);
        openActivityModal(id);
        const modal = document.getElementById('actModal').innerText;
        closeActivityModal();
        const stored = Object.keys(localStorage).map((k) => localStorage.getItem(k) || '').join(' ');
        // Visible on screen, not merely un-hidden: a class's display can outrank the
        // hidden attribute, which is how this section once stayed on screen without a key.
        const seen = (id) => { const el = document.getElementById(id); return !!el && el.offsetParent !== null && el.getBoundingClientRect().height > 0; };
        const chips = ['readiness', 'sleep', 'hrv', 'steps', 'bedtime'].map((k) => document.getElementById(k + 'Chips').textContent).join(' | ');
        const garminZones = ['recoveryZone', 'recoveryHeader', 'perfZone', 'perfHeader', 'runZone', 'runHeader', 'eventsCard', 'tabbtn-check'];
        return {
          shown: seen('recoveryZone') && seen('recoveryHeader'),
          perf: seen('perfZone') && seen('runZone'),
          perfChips: ['powercurve', 'fitness', 'runform'].map((k) => document.getElementById(k + 'Chips').textContent).join(' | '),
          felt: /How it felt/.test(modal) && /6\/10/.test(modal) && /Strong/.test(modal) && /Sweet spot/.test(modal),
          weekly: (openSettings(), !document.getElementById('settingsWeeklySec').hidden),
          yearly: seen('yearlySendBtn'),
          anyVisible: garminZones.some(seen),
          chips,
          verdict: document.getElementById('readinessVerdict').textContent,
          night: /The night before/.test(modal) && /77/.test(modal),
          leaked: /sleepScore|hrvStatus/.test(stored),
        };
      });
      state.morning = morningShown;
      state.anyVisible = state.anyVisible || !!morningShown || goalShown;
      state.goal = goalShown;
      return { ctx, page, asked, state, notes, sent };
    };

    {
      const { ctx, page, asked, state, notes, sent } = await open('s3cret/key', 200);
      await check('with a key the Worker accepts, Recovery shows resting HR, sleep, HRV, steps and bedtime', async () => {
        assert(state.shown, 'the Recovery section is not on screen');
        assert(/bpm/.test(state.chips) && /average score/.test(state.chips) && / ms/.test(state.chips) && /a day on average/.test(state.chips) && /average bedtime/.test(state.chips), `the chips read "${state.chips}"`);
        assert(/nothing here says hold back/.test(state.verdict), `the verdict read "${state.verdict}"`);
        assert(/This morning/.test(state.morning), `the morning line read "${state.morning}"`);
        assert(asked.length > 0 && asked.every((k) => k === 's3cret/key'), `health was asked for with ${JSON.stringify(asked)}`);
      });
      await check('an activity shows the night before it', async () => {
        assert(state.night, 'no "The night before" block, or the wrong night, in the activity');
      });
      await check('an impossible reading is left out, listed, and leads to its activity; times are whole seconds', async () => {
        const page = ctx.pages()[0];
        const r = await page.evaluate(async (id) => {
          setYear('All'); setTab('charts'); await new Promise((ok) => setTimeout(ok, 700));
          const y = charts.runform.data.datasets, max = (i) => Math.max(...y[i].data.filter((v) => v != null)), min = (i) => Math.min(...y[i].data.filter((v) => v != null));
          const odd = document.getElementById('runformOdd'), out = { stride: max(1), cad: min(0), list: odd.textContent, open: !!odd.querySelector('details[open]'), said: document.getElementById('runformVerdict').textContent, splits: document.getElementById('runbestsTable').textContent };
          odd.querySelector(`[data-odd="${id}"]`).click(); await new Promise((ok) => setTimeout(ok, 200));
          out.modal = document.getElementById('actModal').innerText; closeActivityModal(); return out;
        }, String(oddRun.id));
        assert(r.stride < 2 && r.cad > 150, `the chart runs to a ${r.stride} m stride and down to ${r.cad} spm`);
        assert(/1 reading looks wrong/.test(r.list) && /Stride 104\.20 m/.test(r.list) && /usually about 1\.21 m/.test(r.list) && r.open, r.list);
        assert(/1 run has no cadence/.test(r.said), r.said);
        assert(!/\d\.\d/.test(r.splits), `the splits read ${r.splits}`);
        assert(/Looks wrong/.test(r.modal), 'the activity does not say its stride is wrong');
      });
      await check('with the key, Performance and Running show, and the activity says how it felt', async () => {
        assert(state.perf, 'the Performance or Running section is not on screen');
        assert(/best 20 min/.test(state.perfChips) && /VO2 max, rides now/.test(state.perfChips) && /spm/.test(state.perfChips), `the chips read "${state.perfChips}"`);
        assert(state.felt, 'no "How it felt" with the RPE, feel and workout in the activity');
        assert(state.weekly, 'the weekly email controls are not offered with a key');
        assert(state.yearly, 'the Look back email controls are not offered with a key');
      });
      await check('the data check is a tab only while there is something on it', async () => {
        const tab = () => page.evaluate(() => { const b = document.getElementById('tabbtn-check'); return b.offsetParent !== null ? b.textContent : ''; });
        assert(/Data check/.test(await tab()) && /\d/.test(await tab()), `the tab reads "${await tab()}"`);
        await page.evaluate(() => { closeSettings(); setTab('check'); });
        assert(/Stride 104\.20 m/.test(await page.innerText('#tab-check')), 'the odd stride is not on it');
        // A phone sends Strava links to the app, which cannot show the website's edit page.
        const race = await page.evaluate(async () => {
          const mm = window.matchMedia, run = ALL_DATA.find((a) => a.type === 'Run'), out = {}, row = () => document.querySelector('[data-ck-row="race:77"]');
          ALL_DATA.push({ ...run, id: '77', name: 'Village Half Marathon', date: '2024-03-03', wtype: null, workout_type: null }); _dataGen++; refreshChecks(); renderCheck();
          out.desk = row().querySelector('[data-ck-strava]').href;
          window.matchMedia = (q) => (/pointer:coarse/.test(q) ? { matches: true } : mm.call(window, q)); renderCheck();
          out.zones = /href="([^"]+)/.exec(checkRow({ kind: 'zones', key: 'zones:1', value: 170, month: '2026-09', lo: 148, hi: 167, outside: true, then: null, moved: 0, date: '2026-09-01' }, ''))[1];
          out.phone = row().querySelector('[data-ck-strava]').href; out.how = /Activity Tag/.test(document.getElementById('tab-check').innerText); out.before = !!row().querySelector('.ck-fixed');
          const link = row().querySelector('[data-ck-strava]'); document.addEventListener('click', (e) => e.preventDefault(), { once: true }); link.click();
          out.after = !!row().querySelector('.ck-fixed'); renderCheck(); out.kept = row().querySelectorAll('.ck-fixed').length;
          window.matchMedia = mm; row().querySelector('.ck-fixed').click(); out.gone = !row(); out.when = Math.abs(NOTES.seen['race:77'] - Date.now() / 1000) < 60;
          return out;
        });
        assert(/\/activities\/77\/edit$/.test(race.desk) && /\/activities\/77$/.test(race.phone) && /\/athletes\/\d+$/.test(race.zones) && race.how, JSON.stringify(race));
        assert(!race.before && race.after && race.kept === 1 && race.gone && race.when, JSON.stringify(race));
        // Answering everything, a tap at a time and faster than the store takes writes.
        for (let i = 0; i < 4 && await page.locator('#tab-check [data-ck]').count(); i++) await page.locator('#tab-check [data-ck]').first().click();
        for (let i = 0; i < 6 && await page.locator('#tab-check [data-ck-all]').count(); i++) await page.locator('#tab-check [data-ck-all]').first().click();
        for (let i = 0; i < 6 && await page.locator('#tab-check [data-ck]').count(); i++) await page.locator('#tab-check [data-ck]').first().click();
        await page.evaluate(() => _notesLine);
        assert(Object.keys(notes.seen).length > 0 && sent.filter((x) => x[0] === 'PUT').length <= 3, `${Object.keys(notes.seen).length} kept in ${sent.filter((x) => x[0] === 'PUT').length} write(s)`);
        await page.waitForFunction(() => activeTab === 'summary', null, { timeout: 6000 }).catch(() => {});
        assert(await tab() === '' && await page.evaluate(() => activeTab) === 'summary', 'the tab did not hide itself with nothing to check: ' + await page.evaluate(() => JSON.stringify([CHECKS, activeTab, NOTES.seen])));
        await page.evaluate(() => { ALL_DATA = ALL_DATA.filter((a) => a.id !== '77'); _dataGen++; setTab('charts'); });
      });
      await check('something that happened is marked on the charts, and can be taken off', async () => {
        await page.evaluate(() => { document.getElementById('evTitle').value = '<i>Alps</i>'; document.getElementById('evFrom').value = todayISO(); document.getElementById('evTo').value = todayISO(); document.getElementById('evForm').requestSubmit(); });
        await page.evaluate(() => _notesLine); await page.waitForTimeout(100);
        const list = await page.evaluate(() => ({ text: document.getElementById('evList').innerText, tags: document.querySelectorAll('#evList i').length, on: eventsOn({ keys: [todayISO()], unit: 'day' })[0].length }));
        assert(/<i>Alps<\/i>/.test(list.text) && !list.tags && list.on === 1 && notes.events.length === 1, JSON.stringify([list, notes.events]));
        await page.evaluate(() => document.querySelector('[data-ev-drop]').click()); await page.evaluate(() => _notesLine);
        assert(notes.events.length === 0, 'the event is still kept');
      });
      await check('targets show with the key, and a changed one is kept', async () => {
        assert(state.goal, 'the targets are not on the Summary tab');
        const start = await page.evaluate(() => ['Ride', 'Run', 'Walk'].map((k) => goalsFor(todayISO().slice(0, 4))[k]).join());
        assert(start === '5000,1000,750', `the targets start at ${start}`);
        const split = await page.evaluate(() => {
          const y = todayISO().slice(0, 4), keep = ALL_DATA;
          ALL_DATA = [...keep, { ...keep[0], id: 'v1', type: 'VirtualRide', date: `${y}-01-01`, dist_mi: 12 }, { ...keep[0], id: 'r1', type: 'Ride', date: `${y}-01-01`, dist_mi: 30 }]; _dataGen++; renderGoals();
          const row = document.querySelector('#goalRows .goal-row'), num = (t) => +t.replace(/,/g, ''), said = /([\d,]+) outdoors and ([\d,]+) virtual/.exec(row.innerText);
          const out = { said: said && [num(said[1]), num(said[2])], total: num(row.querySelector('strong').textContent) };
          ALL_DATA = keep; _dataGen++; renderGoals(); return out;
        });
        assert(split.said && split.said[1] >= 12 && split.said[0] >= 30 && split.said[0] + split.said[1] === split.total, JSON.stringify(split));
        await page.evaluate(() => { setTab('summary'); editGoals(true); document.querySelector('#goalForm [name=Ride]').value = '4200'; document.getElementById('goalForm').requestSubmit(); });
        await page.evaluate(() => _notesLine);
        const y = String(new Date().getFullYear());
        assert(notes.goals[y] && notes.goals[y].Ride === 4200 && /4,200/.test(await page.innerText('#goalRows')), JSON.stringify(notes.goals));
      });
      await check('health data and notes are never written to the device', async () => {
        assert(!state.leaked, 'health data was found in localStorage');
        const stored = await page.evaluate(() => JSON.stringify(localStorage));
        assert(!/Alps|_hrFill|odd:|goals/.test(stored), 'notes were found in localStorage');
      });
      await check('taking the key off the device takes everything private off the page', async () => {
        const left = await page.evaluate(async () => {
          setTab('charts'); localStorage.removeItem('fitness_admin_key'); afterAdminKeyChange(); await new Promise((ok) => setTimeout(ok, 400));
          return { notes: NOTES, health: HEALTH, goals: document.getElementById('goalRows').innerHTML, events: document.getElementById('eventsCard').offsetHeight, chips: document.getElementById('sleepChips').textContent, tab: document.getElementById('tabbtn-check').offsetHeight, filled: ALL_DATA.filter((a) => a._hrFill).length };
        });
        assert(!left.notes && !left.health && !left.goals && !left.events && !left.chips && !left.tab && !left.filled, JSON.stringify(left));
      });
      await ctx.close();
    }
    {
      const { ctx, asked, state, sent } = await open(null, 200);
      await check('without a key, health data is never asked for and nothing of it is on screen', async () => {
        assert(asked.length === 0 && sent.length === 0, `/health was asked for ${asked.length} time(s) and /notes ${sent.length} without a key`);
        assert(!state.anyVisible && !state.night && !state.felt, `visible ${state.anyVisible}, night ${state.night}, felt ${state.felt}`);
        assert(!state.weekly, 'the weekly email controls are offered without a key');
      });
      await ctx.close();
    }
    {
      const { ctx, state } = await open('revoked', 401);
      await check('a key the Worker refuses shows nothing of it either', async () => {
        assert(!state.anyVisible && !state.night && !state.felt, `visible ${state.anyVisible}, night ${state.night}, felt ${state.felt}`);
      });
      await ctx.close();
    }
  }

  // ── 4c. The Zwift routes: anyone reads, only an admin key edits ─────────────
  // A device with no key (or whose key the Worker did not recognise) sees the same
  // list as plain results, with an "Empty" where a field has nothing, and none of the
  // controls that would change it. A device the Worker recognises as an admin gets the
  // form. What the Worker says (X-Key-Level) decides, so a revoked key falls back to
  // read-only on its own.
  if (runs('zwift')) {
    const open = async (key, level) => {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      await ctx.addInitScript(([k]) => { try { if (k) localStorage.setItem('fitness_admin_key', k); } catch (e) {} }, [key]);
      const page = await ctx.newPage();
      await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
      await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
      await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());
      await page.route(ACTIVITIES_ROUTE, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) }));
      const asked = [];
      await page.route('**/zwift-routes**', (r) => {
        asked.push({ url: r.request().url(), key: r.request().headers()['x-admin-key'] || null });
        r.fulfill({ status: 200, contentType: 'application/json',
          headers: { 'X-Key-Level': level, 'Access-Control-Expose-Headers': 'X-Key-Level' },
          body: JSON.stringify({ data: ZWIFT_FIXTURE }) });
      });
      await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
      await page.evaluate(() => window.setTab('zwift'));
      await page.waitForFunction(() => zwiftLoaded && ZWIFT_DATA.length > 0, null, { timeout: 15000 });
      await page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); });
      await page.evaluate(() => window.toggleZwiftEdit('todo-a'));
      await page.waitForTimeout(300);
      const detail = await page.evaluate(() => {
        const d = document.querySelector('#zwift-row-todo-a .zwift-detail');
        return d ? { text: d.innerText, selects: d.querySelectorAll('select').length, inputs: d.querySelectorAll('input:not([type=checkbox])').length,
          buttons: [...d.querySelectorAll('button')].map((b) => b.textContent.trim()).filter((t) => /Save|Cancel/.test(t)).length } : null;
      });
      return { ctx, page, asked, detail };
    };

    await check('a device with no key sees the routes, and sends no key to ask', async () => {
      const d = await open(null, 'none');
      assert(d.detail, 'the route did not open');
      assert(d.asked.length > 0 && d.asked.every((x) => x.key === null), JSON.stringify(d.asked));
      await d.ctx.close();
    });
    await check('read-only: the fields are results, not dropdowns, boxes or buttons', async () => {
      const d = await open(null, 'none');
      assert(d.detail.selects === 0 && d.detail.inputs === 0 && d.detail.buttons === 0,
        `still has ${d.detail.selects} dropdown(s), ${d.detail.inputs} input(s), ${d.detail.buttons} button(s)`);
      assert(/Status\s+Not started/.test(d.detail.text), 'the status does not read as a result: ' + d.detail.text.slice(0, 160));
      await d.ctx.close();
    });
    await check('read-only: a blank date or time says Empty', async () => {
      const d = await open(null, 'none');
      assert(/Planned ride\s+Empty/.test(d.detail.text) && /Date completed\s+Empty/.test(d.detail.text) && /Time\s+Empty/.test(d.detail.text), d.detail.text.slice(0, 200));
      await d.ctx.close();
    });
    await check('read-only: a planned day shows as a date', async () => {
      const d = await open(null, 'none');
      await d.page.evaluate(() => {
        const r = ZWIFT_DATA.find((x) => x.id === 'todo-a'); r.planned_ride = '2026-03-14'; r.date_completed = '2026-02-01'; r.time = '01:02:03';
        window.renderZwiftTable();
      });
      const text = await d.page.evaluate(() => document.querySelector('#zwift-row-todo-a .zwift-detail').innerText);
      assert(/Planned ride\s+14\/03\/2026/.test(text), JSON.stringify(text.slice(0, 300)));
      assert(/Date completed\s+01\/02\/2026/.test(text) && /Time\s+01:02:03/.test(text), JSON.stringify(text.slice(0, 300)));
      await d.ctx.close();
    });
    await check('a key the Worker does not recognise falls back to read-only by itself', async () => {
      const d = await open('revoked', 'none');
      assert(d.detail.selects === 0 && d.detail.inputs === 0 && d.detail.buttons === 0, JSON.stringify(d.detail));
      assert(d.asked.some((x) => x.key === 'revoked'), 'it should still have offered its key');
      await d.ctx.close();
    });
    await check('read-only: the refresh button reads again and does not ask Notion to be re-read', async () => {
      const d = await open(null, 'none');
      d.asked.length = 0;
      await d.page.evaluate(() => loadZwiftRoutes(true));
      assert(d.asked.length > 0 && d.asked.every((x) => !/refresh=true/.test(x.url)), JSON.stringify(d.asked));
      await d.ctx.close();
    });
    // The home-screen app has its own storage and no address bar, so a key is also entered
    // from Settings, and checked with the Worker before it is kept.
    const settingsPage = async (whoami) => {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 } });
      const page = await ctx.newPage();
      await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
      await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
      await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());
      const seen = [];
      await page.route(ACTIVITIES_ROUTE, (r) => { seen.push(r.request().url()); return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) }); });
      await page.route('**/zwift-routes**', (r) => {
        const good = r.request().headers()['x-admin-key'] === 'abc';
        r.fulfill({ status: 200, contentType: 'application/json',
          headers: { 'X-Key-Level': good ? 'admin' : 'none', 'Access-Control-Expose-Headers': 'X-Key-Level' },
          body: JSON.stringify({ data: ZWIFT_FIXTURE }) });
      });
      await page.route('**/whoami', (r) => {
        if (whoami === 'down') return r.abort('failed');
        const good = r.request().headers()['x-admin-key'] === 'abc';
        r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Expose-Headers': 'X-Key-Level' }, body: JSON.stringify(good ? { level: 'admin', label: 'PHONE' } : { level: 'none' }) });
      });
      await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
      await page.evaluate(() => window.openSettings());
      return { ctx, page, seen };
    };
    const msg = (page) => page.evaluate(() => document.getElementById('adminKeyMsg').textContent);
    const NOT_ALLOWED = /Not allowed\. You need an authorised admin key to make changes, refresh, rearrange or edit\./;

    await check('Settings has an admin key section that says this device has none', async () => {
      const d = await settingsPage();
      assert(await d.page.locator('#adminKeyInput').count() === 1, 'no key box in Settings');
      const st = await d.page.evaluate(() => document.getElementById('adminKeyState').textContent);
      assert(/Not set on this device/.test(st) && /rearrange/.test(st), st);
      assert(await d.page.evaluate(() => getComputedStyle(document.getElementById('adminKeyForget')).display === 'none'), 'a Forget button showing with nothing to forget');
      assert(await d.page.evaluate(() => getComputedStyle(document.getElementById('adminKeyEntry')).display !== 'none'), 'no box to paste a key into');
      await d.ctx.close();
    });
    await check('a key the Worker does not recognise is refused in words and is not kept', async () => {
      const d = await settingsPage();
      await d.page.fill('#adminKeyInput', 'nope');
      await d.page.click('#adminKeyVerify');
      await d.page.waitForFunction(() => /Not allowed/.test(document.getElementById('adminKeyMsg').textContent), null, { timeout: 5000 });
      assert(await d.page.evaluate(() => localStorage.getItem('fitness_admin_key')) === null, 'a refused key was stored');
      assert(await d.page.evaluate(() => !hasAdminKey()), 'the device counts as authorised');
      await d.ctx.close();
    });
    await check('an empty box asks for a key rather than checking nothing', async () => {
      const d = await settingsPage();
      await d.page.click('#adminKeyVerify');
      assert(/Paste a key first/.test(await msg(d.page)), await msg(d.page));
      await d.ctx.close();
    });
    await check('a key that cannot be checked is not kept either', async () => {
      const d = await settingsPage('down');
      await d.page.fill('#adminKeyInput', 'abc');
      await d.page.click('#adminKeyVerify');
      await d.page.waitForFunction(() => /not kept/.test(document.getElementById('adminKeyMsg').textContent), null, { timeout: 5000 });
      assert(await d.page.evaluate(() => localStorage.getItem('fitness_admin_key')) === null, 'an unchecked key was stored');
      await d.ctx.close();
    });
    await check('a good key is verified, named, kept, and unlocks editing', async () => {
      const d = await settingsPage();
      await d.page.evaluate(() => window.setTab('zwift'));
      await d.page.waitForFunction(() => zwiftLoaded && ZWIFT_DATA.length > 0, null, { timeout: 15000 });
      assert(!(await d.page.evaluate(() => zwiftEditable)), 'editable before a key');
      await d.page.evaluate(() => window.openSettings());
      await d.page.fill('#adminKeyInput', 'abc');
      await d.page.click('#adminKeyVerify');
      await d.page.waitForFunction(() => /Verified/.test(document.getElementById('adminKeyMsg').textContent), null, { timeout: 5000 });
      assert(/as PHONE/.test(await msg(d.page)), await msg(d.page));
      assert(await d.page.evaluate(() => localStorage.getItem('fitness_admin_key')) === 'abc', 'the key was not kept');
      assert(await d.page.evaluate(() => document.getElementById('adminKeyInput').value) === '', 'the key is still sitting in the box');
      await d.page.waitForFunction(() => zwiftEditable === true, null, { timeout: 5000 });
      assert(await d.page.evaluate(() => getComputedStyle(document.getElementById('adminKeyForget')).display !== 'none'), 'no way to forget it');
      assert(await d.page.evaluate(() => getComputedStyle(document.getElementById('adminKeyEntry')).display === 'none'), 'the box is still offered with a key kept');
      await d.ctx.close();
    });
    await check('without a key, Rearrange is blocked and says why, and nothing starts', async () => {
      const d = await settingsPage();
      await d.page.click('#reorderChartsBtn');
      assert(await d.page.evaluate(() => reorderOn) === false, 'reorder mode started with no key');
      assert(NOT_ALLOWED.test(await msg(d.page)), await msg(d.page));
      assert(await d.page.evaluate(() => document.getElementById('settingsMenu').classList.contains('open')), 'the pane closed on a refusal');
      await d.ctx.close();
    });
    await check('without a key, Refresh from Strava is blocked and asks Strava for nothing', async () => {
      const d = await settingsPage();
      d.seen.length = 0;
      await d.page.click('#refreshBtn');
      await d.page.waitForTimeout(500);
      assert(!d.seen.some((u) => /refresh=/.test(u)), 'a refresh went to the Worker: ' + d.seen.join(' '));
      assert(NOT_ALLOWED.test(await msg(d.page)), await msg(d.page));
      await d.ctx.close();
    });
    await check('with a key, Rearrange starts', async () => {
      const d = await settingsPage();
      await d.page.evaluate(() => localStorage.setItem('fitness_admin_key', 'abc'));
      await d.page.evaluate(() => window.closeSettings());
      await d.page.evaluate(() => window.openSettings());
      await d.page.click('#reorderChartsBtn');
      assert(await d.page.evaluate(() => reorderOn), 'reorder did not start with a key');
      await d.ctx.close();
    });
    await check('forgetting the key ends a rearrange in progress and locks the controls again', async () => {
      const d = await settingsPage();
      await d.page.evaluate(() => localStorage.setItem('fitness_admin_key', 'abc'));
      await d.page.evaluate(() => { window.closeSettings(); window.startReorder(); });
      assert(await d.page.evaluate(() => reorderOn), 'reorder did not start');
      await d.page.evaluate(() => { window.confirm = () => true; window.openSettings(); });
      await d.page.click('#adminKeyForget');
      assert(await d.page.evaluate(() => reorderOn) === false, 'still rearranging with no key');
      assert(await d.page.evaluate(() => localStorage.getItem('fitness_admin_key')) === null, 'the key was not forgotten');
      await d.page.click('#reorderChartsBtn');
      assert(await d.page.evaluate(() => reorderOn) === false, 'Rearrange worked after forgetting the key');
      await d.ctx.close();
    });
    await check('Try again after a failed load reads again and does not ask Strava, without a key', async () => {
      const d = await settingsPage();
      await d.page.evaluate(() => window.closeSettings());
      d.seen.length = 0;
      await d.page.evaluate(() => retryData());
      await d.page.waitForTimeout(400);
      assert(!d.seen.some((u) => /refresh=/.test(u)), 'a retry asked for a refresh: ' + d.seen.join(' '));
      assert(d.seen.length > 0, 'a retry did not read again at all');
      assert(!(await d.page.evaluate(() => document.getElementById('settingsMenu').classList.contains('open'))), 'a plain retry opened Settings to say no');
      await d.ctx.close();
    });
    await check('a refused Zwift save says what the key is for', async () => {
      const d = await settingsPage();
      await d.page.evaluate(() => localStorage.setItem('fitness_admin_key', 'abc'));
      await d.page.evaluate(() => window.closeSettings());
      await d.page.route(/\/zwift-routes\/[^/?]+$/, (r) => r.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: true, message: 'Not allowed. You need an authorised admin key to make changes, refresh, rearrange or edit.' }) }));
      await d.page.evaluate(() => window.setTab('zwift'));
      await d.page.waitForFunction(() => zwiftLoaded && zwiftEditable, null, { timeout: 15000 });
      await d.page.evaluate(() => { window.setZwiftStatusFilter('All'); window.toggleAllZwiftGroups(true); window.toggleZwiftEdit('todo-b'); });
      await d.page.fill('#ze-time-todo-b', '01:02:03');
      await d.page.click('#ze-save-todo-b');
      await d.page.waitForFunction(() => /Not allowed/.test((document.getElementById('ze-error-todo-b') || {}).textContent || ''), null, { timeout: 5000 });
      const text = await d.page.evaluate(() => document.getElementById('ze-error-todo-b').textContent);
      assert(/authorised admin key/.test(text) && /Settings/.test(text), text);
      await d.ctx.close();
    });
    await check('the planned-routes calendar starts the week on Monday', async () => {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
      await ctx.addInitScript(() => { try { localStorage.setItem('fitness_admin_key', 'test-key'); } catch (e) {} });
      const page = await ctx.newPage();
      await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
      await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
      await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());
      await page.route(ACTIVITIES_ROUTE, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) }));
      await page.route('**/zwift-routes**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-Key-Level': 'admin', 'Access-Control-Expose-Headers': 'X-Key-Level' }, body: JSON.stringify({ data: ZWIFT_FIXTURE }) }));
      await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
      await page.evaluate(() => window.setTab('zwift'));
      await page.waitForFunction(() => zwiftLoaded && ZWIFT_DATA.length > 0, null, { timeout: 15000 });
      await page.evaluate(() => window.setZwiftStatusFilter('Planned'));
      const look = (y, m) => page.evaluate(([yy, mm]) => {
        zwiftCalDate = new Date(yy, mm, 1); renderZwiftCalendar();
        return { dow: [...document.querySelectorAll('.zwift-cal-dow')].map((e) => e.textContent).join(''),
          blanks: document.querySelectorAll('.zwift-cal-day.empty').length, days: document.querySelectorAll('.zwift-cal-day:not(.empty)').length };
      }, [y, m]);
      const mar = await look(2026, 2);   // 1 March 2026 is a Sunday: six blanks before it
      assert(mar.dow === 'MTWTFSS', 'the headings read ' + mar.dow);
      assert(mar.blanks === 6 && mar.days === 31, 'March 2026: ' + JSON.stringify(mar));
      const jun = await look(2026, 5);   // 1 June 2026 is a Monday: none
      assert(jun.blanks === 0 && jun.days === 30, 'June 2026: ' + JSON.stringify(jun));
      const sat = await look(2026, 7);   // 1 August 2026 is a Saturday: five blanks
      assert(sat.blanks === 5, 'August 2026: ' + JSON.stringify(sat));
      await ctx.close();
    });
    await check('an admin key gets the form: a dropdown, the two dates, the time, Save and Cancel', async () => {
      const d = await open('good', 'admin');
      assert(d.detail.selects === 1 && d.detail.inputs >= 3 && d.detail.buttons === 2, JSON.stringify(d.detail));
      await d.ctx.close();
    });
  }

  // ── 5. Network failure with a warm cache ────────────────────────────────────
  if (runs('offline')) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const page = await ctx.newPage();
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.route(/fonts\.g(oogleapis|static)\.com/, (r) => r.abort());
    await page.route(/nominatim\.openstreetmap\.org/, (r) => r.abort());

    let fail = false;
    await page.route(ACTIVITIES_ROUTE, (r) =>
      fail ? r.abort('failed')
           : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ENVELOPE) })
    );
    await page.route('**/zwift-routes**', (r) =>
      r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [] }) })
    );

    await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });

    await check('every successful pull rewrites the on-device fallback', async () => {
      const cached = () => page.evaluate(() => {
        const raw = localStorage.getItem('fitness_dashboard_v1');
        if (!raw) return null;
        const p = JSON.parse(raw);
        return { n: p.data.length, updatedAt: p.updatedAt, partial: p.partial || null };
      });
      const first = await cached();
      assert(first, 'the first successful load cached nothing');
      assert(first.n === ENVELOPE.data.length, `cached ${first.n} of ${ENVELOPE.data.length} activities`);
      assert(!first.partial, `a history this size should fit whole, got "${first.partial}"`);

      // A later pull brings one more activity and a newer timestamp. The device copy
      // has to move with it — a fallback that is only ever written once is a fallback
      // that is out of date by definition.
      const later = {
        ...ENVELOPE,
        data: [...ENVELOPE.data, { ...ENVELOPE.data[0], id: 999999, name: 'Brand new ride' }],
        updatedAt: new Date(Date.now() + 60000).toISOString(),
      };
      await page.unroute(ACTIVITIES_ROUTE);
      await page.route(ACTIVITIES_ROUTE, (r) =>
        fail ? r.abort('failed')
             : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(later) }));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
      await page.waitForTimeout(400);

      const second = await cached();
      assert(second.n === later.data.length, `fallback still holds ${second.n}, not ${later.data.length}`);
      assert(second.updatedAt === later.updatedAt, 'the cached timestamp did not move with the data');

      // And the newer copy is what a dead network then falls back to.
      fail = true;
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#appError.show.inline', { timeout: 15000 });
      const n = await page.evaluate(() => ALL_DATA.length);
      assert(n === later.data.length, `offline page fell back to ${n} activities, not ${later.data.length}`);
      fail = false;
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !document.body.classList.contains('is-loading'), null, { timeout: 20000 });
    });

    await check('a failed refresh keeps the cached page and says so inline', async () => {
      fail = true;
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#appError.show.inline', { timeout: 15000 });
      const hero = (await page.locator('#sumWeekHours').innerText()).trim();
      assert(hero && hero !== '—', 'cached data was not rendered');
      const lu = await page.locator('#lastUpdated').innerText();
      assert(/offline/i.test(lu), `last-updated does not mention offline: "${lu}"`);
    });
    await ctx.close();
  }

  // ── 5b. Closing a readout on a touchscreen ──────────────────────────────────
  // A touchscreen has no mouseout, so a tapped tooltip used to stay on top of the
  // plot for good. The subtlety is what a browser does AFTER a tap: it synthesises
  // mouseover, mousemove, mousedown, mouseup and click, and a chart library that
  // listens for mousemove and click will reopen a tooltip a few milliseconds after
  // it was closed. Stopping the click alone is not enough — this is the check that
  // says so.
  if (runs('touch')) {
    const { ctx, page, errors } = await open({ viewport: { width: 390, height: 800 }, hasTouch: true });
    const cdp = await ctx.newCDPSession(page);
    const tap = async (x, y) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(220);
    };

    await check('tapping a chart twice in the same place closes its readout', async () => {
      await page.evaluate(() => window.setTab('charts'));
      await page.waitForTimeout(600);
      const open_ = () => page.evaluate(() => {
        const c = window.Chart.getChart(document.getElementById('chartLoad'));
        return !!(c && c.tooltip.opacity > 0);
      });
      const at = async (frac) => {
        await page.evaluate(() => document.getElementById('chartLoad')
          .scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(200);
        return page.evaluate((f) => {
          const r = document.getElementById('chartLoad').getBoundingClientRect();
          return { x: r.x + r.width * f, y: r.y + r.height / 2 };
        }, frac);
      };

      assert(!(await open_()), 'a readout was open before anything was tapped');
      const a = await at(0.35);
      await tap(a.x, a.y);
      assert(await open_(), 'tapping the chart did not open a readout');
      await tap(a.x, a.y);
      assert(!(await open_()), 'tapping the same point again did not close it');
      await tap(a.x, a.y);
      assert(await open_(), 'a third tap did not open it again');

      // A different point moves the readout rather than closing it — "tap again to
      // dismiss" must not degrade into "one point per visit".
      const b = await at(0.75);
      await tap(b.x, b.y);
      assert(await open_(), 'tapping a different point closed the readout instead of moving it');
      await tap(b.x, b.y);
      assert(!(await open_()), 'the new point would not close on a repeat tap');

      // And a tap anywhere off the plot clears whatever is open. A heading, not a fixed
      // coordinate: on this 390px viewport the plots now run to the page margin, so a
      // point that used to be card padding can be the edge of a chart — and a tap on a
      // plot moves the readout rather than closing it, which is the intended behaviour.
      await tap(a.x, a.y);
      assert(await open_(), 'could not reopen for the tap-away case');
      const off = await page.evaluate(() => {
        const h = document.querySelector('#tab-charts .section-header h2');
        h.scrollIntoView({ block: 'center' });
        const r = h.getBoundingClientRect();
        return { x: r.x + Math.min(24, r.width / 2), y: r.y + r.height / 2 };
      });
      await page.waitForTimeout(200);
      await tap(off.x, off.y);
      assert(!(await open_()), 'tapping away from the chart left the readout on screen');
    });

    // The Charts calendar is only drawn for a single year. Until December 2026 choosing a day
    // on it called a function that did not exist.
    for (const [tab, year] of [['heatmap', 'All'], ['charts', null]])
    await check(`tapping a day on the ${tab} calendar opens it there, again closes it, and another moves it`, async () => {
      await page.evaluate(([tab, year]) => { window.setTab(tab); window.setYear(year || window.getFiltered()[0].date.slice(0, 4)); }, [tab, year]);
      await page.waitForTimeout(700);
      await page.evaluate((tab) => { const cs = document.querySelectorAll(`#tab-${tab} [data-day-tip]`); [...cs].filter((c) => c.offsetParent)[4].scrollIntoView({ block: 'center' }); }, tab);
      await page.waitForTimeout(150);
      const box = () => page.evaluate(() => {
        const el = document.getElementById('heatmapDayDetail');
        return { date: el.dataset.date || null, shown: el.offsetHeight > 0, readout: document.getElementById('dashTooltip').style.display === 'block' };
      });
      // Found again before each tap: opening a day moves the weeks beneath it.
      const day = (from) => page.evaluate(([from, tab]) => {
        const cs = [...document.querySelectorAll(`#tab-${tab} [data-day-tip]`)].filter((c) => {
          const r = c.getBoundingClientRect();
          return r.width > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === c;
        });
        const c = typeof from === 'string' ? cs.find((c) => c.dataset.dayTip === from) : cs[from];
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, d: c.dataset.dayTip };
      }, [from, tab]);
      const settle = () => page.waitForTimeout(500);
      const first = await day(0);
      assert(first, 'no calendar day on screen to tap');
      await tap(first.x, first.y); await settle();
      let now = await box();
      assert(now.shown && now.date === first.d, `a tap gave ${JSON.stringify(now)}`);
      assert(!now.readout, 'the floating readout covers the day it opened');
      const again = await day(first.d);
      await tap(again.x, again.y); await settle();
      assert(!(await box()).shown, 'tapping the same day again did not close it');
      const other = await day(1);
      await tap(first.x, first.y); await settle();
      const moved = await day(other.d);
      await tap(moved.x, moved.y); await settle();
      now = await box();
      assert(now.shown && now.date === other.d, `another day gave ${JSON.stringify(now)}`);
    });

    await check('none of that logged an error', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
    await ctx.close();
  }

  // ── 5c. Motion ──────────────────────────────────────────────────────────────
  // Movement is decoration, so what is checked is that it never becomes anything more:
  // the right figure is on the page at every moment, and it can all be turned off.
  if (runs('motion')) {
    const { ctx, page, errors } = await open();
    await page.waitForFunction(() => typeof ALL_DATA !== 'undefined' && ALL_DATA.length && !document.body.classList.contains('is-loading'));

    await check('a figure reads right all the way through its roll, and ends as plain text', async () => {
      const seen = await page.evaluate(async () => {
        setTab('eddington'); setType('All');
        const read = () => document.querySelector('#tab-eddington .stat-value').childNodes[0].textContent.trim();
        await new Promise((r) => setTimeout(r, 900));
        const all = read();
        setType('Run');
        const want = read(), during = [];
        let rolled = false;
        for (let i = 0; i < 14; i++) { await new Promise((r) => setTimeout(r, 70)); during.push(read()); rolled = rolled || !!document.querySelector('#tab-eddington .roll'); }
        const left = document.querySelectorAll('#tab-eddington .roll').length;
        setType('All');
        return { all, want, during: [...new Set(during)], rolled, left };
      });
      assert(seen.all !== seen.want, 'the filter did not change the figure, so nothing was tested');
      assert(seen.during.length === 1 && seen.during[0] === seen.want, `it read ${seen.during} on the way to ${seen.want}`);
      assert(seen.rolled, 'the figure did not roll');
      assert(seen.left === 0, 'the roll was left in the page');
    });

    await check('the underline slides and leaves nothing behind', async () => {
      const seen = await page.evaluate(async () => {
        const strip = document.getElementById('tabRow');
        setTab('gear');
        const during = strip.querySelectorAll('.ink').length;
        await new Promise((r) => setTimeout(r, 500));
        return { during, after: strip.querySelectorAll('.ink, .ink-soon').length };
      });
      assert(seen.during === 1 && seen.after === 0, JSON.stringify(seen));
    });

    await check('a window counts as closed the moment it is closed', async () => {
      const seen = await page.evaluate(async () => {
        openActivityModal(ALL_DATA[0].id);
        const el = document.getElementById('actModalBackdrop'), open = el.classList.contains('open');
        closeActivityModal();
        const at = [el.classList.contains('open'), el.classList.contains('closing')];
        await new Promise((r) => setTimeout(r, 350));
        return { open, at, end: getComputedStyle(el).display };
      });
      assert(seen.open && !seen.at[0] && seen.at[1] && seen.end === 'none', JSON.stringify(seen));
    });

    await check('nothing waits to be scrolled to when the page is printed', async () => {
      const seen = await page.evaluate(async () => {
        _entered.clear(); setTab('summary'); await new Promise((r) => setTimeout(r, 60));
        const waiting = document.querySelectorAll('.grow-wait').length;
        dispatchEvent(new Event('beforeprint'));
        return { waiting, after: document.querySelectorAll('.grow-wait, .sweep-wait').length };
      });
      assert(seen.waiting > 0, 'nothing was waiting, so nothing was tested');
      assert(seen.after === 0, `${seen.after} still hidden`);
    });

    await check('with reduced motion asked for, none of it runs', async () => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const seen = await page.evaluate(async () => {
        const moving = () => document.querySelectorAll('.roll, .ink, .grow, .grow-wait, .hm-wave, .sweep-wait, .turn-next, .turn-prev').length;
        await new Promise((r) => setTimeout(r, 1700));   // whatever the last check started
        const out = { before: moving() };
        _entered.clear(); _hmYear = null;
        for (const t of ['summary', 'heatmap', 'eddington']) { setTab(t); out[t] = moving(); }
        openActivityModal(ALL_DATA[0].id); closeActivityModal();
        out.closing = document.querySelectorAll('.closing').length;
        return out;
      });
      assert(Object.values(seen).every((n) => n === 0), JSON.stringify(seen));
    });

    await check('and none of that logged an error', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
    await ctx.close();
  }

  // ── 5d. Days, and what they link to ─────────────────────────────────────────
  // In British Summer Time, where local midnight is still yesterday in UTC. The browser's
  // zone is named because CI runs in UTC, where none of this could ever go wrong.
  if (runs('days')) {
    const y = new Date().getFullYear() - 1;      // a whole year, so July is always in it
    const act = (id, date, o = {}) => ({ id: String(id), date, time: '08:00', name: 'Run ' + id, type: 'Run', dist_mi: 6, mt: 3000, elv: 100, gear: 'Test Shoe', ...o });
    const july = `${y}-07-15`;
    const body = { ...ENVELOPE, data: [act(1, july, { name: '<b>Summer</b>' }), act(2, `${y}-07-16`), act(3, `${y}-12-02`), act(4, `${y - 1}-07-15`, { dist_mi: 900 }), act(5, new Date().toISOString().slice(0, 10))], gearMeta: { 'Test Shoe': { kind: 'shoe', retired: false } } };
    const { ctx, page, errors } = await open({ apiBody: body, timezoneId: 'Europe/London', viewport: { width: 390, height: 800 }, colorScheme: 'dark' });
    await page.waitForFunction(() => typeof ALL_DATA !== 'undefined' && ALL_DATA.length === 5 && !document.body.classList.contains('is-loading'));

    await check('a summer day sits in its own weekday column', async () => {
      const seen = await page.evaluate((d) => {
        setTab('heatmap');
        const cell = document.querySelector(`#tab-heatmap .hm-week [data-day-tip="${d}"]`);
        // The first child of a week is its month label, so Monday is child 1.
        return { row: cell && [...cell.parentNode.children].indexOf(cell) - 1, want: (new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7 };
      }, july);
      assert(seen.row === seen.want, JSON.stringify(seen));
    });

    await check('the day opens under the week it is in, whatever the year filter says, and closes again', async () => {
      const seen = await page.evaluate((d) => {
        const cell = document.querySelector(`#tab-heatmap .hm-week [data-day-tip="${d}"]`), box = document.getElementById('heatmapDayDetail');
        activeYear = String(new Date().getFullYear());
        cell.click();
        const out = { under: box.previousElementSibling === cell.closest('.hm-week'), text: box.textContent.includes('<b>Summer</b>'), shown: box.style.display };
        cell.click(); out.after = box.style.display; activeYear = 'All';
        return out;
      }, july);
      assert(seen.under && seen.text && seen.shown === 'block' && seen.after === 'none', JSON.stringify(seen));
    });

    await check('in the dark an empty day is darker than a day with something in it', async () => {
      const [empty, faint] = await page.evaluate(() => {
        const lum = (bg) => { const e = document.createElement('i'); e.style.background = bg; document.body.appendChild(e); const c = getComputedStyle(e).backgroundColor.match(/\d+/g).map(Number); e.remove(); return c[0] + c[1] + c[2]; };
        return [lum(dayCellBg(null, 10)), lum(dayCellBg({ dist: 0.1, time: { Run: 600 }, types: { Run: 1 } }, 100))];
      });
      assert(empty < faint && empty < 200, `empty ${empty}, faint ${faint}`);
    });

    await check('a shoe wears by its whole life, not by the year on screen', async () => {
      const text = await page.evaluate((yr) => { activeYear = yr; setTab('gear'); renderGear(); const t = document.querySelector('#gearCards .gear-forecast').textContent; activeYear = 'All'; return t; }, String(y));
      assert(/123% of/.test(text) && /past it/.test(text), text);
    });

    await check('"This gear" opens it from anywhere, and "View all gear" goes there', async () => {
      const seen = await page.evaluate(async () => {
        setTab('summary'); GEAR_DATA = {};
        openActivityModal('1');
        [...document.querySelectorAll('#actModalBackdrop button')].find((b) => b.textContent.trim() === 'This gear').click();
        const opened = document.querySelector('.gear-modal-backdrop.open') !== null && document.body.textContent.includes('Test Shoe');
        document.querySelectorAll('.gear-modal-backdrop.open').forEach((e) => e.classList.remove('open'));
        const link = document.querySelector('.gear-view-all'); if (link) link.click();
        return { opened, link: !!link, tab: activeTab };
      });
      assert(seen.opened && seen.link && seen.tab === 'gear', JSON.stringify(seen));
    });

    await check('a line stops where a train began, and carries on for a ride', async () => {
      const seen = await page.evaluate(() => {
        // Four points a few hundred yards apart, with ten miles missing in the middle.
        const enc = (pts) => { let o = '', x = 0, y = 0; const e = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; pts.forEach(([a, b]) => { a = Math.round(a * 1e5); b = Math.round(b * 1e5); e(a - x); e(b - y); x = a; y = b; }); return o; };
        const far = enc([[35, 135], [35.003, 135], [35.15, 135], [35.153, 135]]), near = enc([[35, 135], [35.003, 135], [35.05, 135], [35.053, 135]]);
        const n = (type, line) => routePaths({ type, polylines: [line] }).length;
        return [n('Walk', far), n('Walk', near), n('Ride', far), n('Ride', near)];
      });
      assert(JSON.stringify(seen) === '[2,2,2,1]', JSON.stringify(seen));
    });

    await check('the Summary sentence names the period its figures are for', async () => {
      const seen = await page.evaluate(() => { setTab('summary'); return ['week', 'month', 'year'].map((u) => { heroUnit = u; renderSummary(); const m = (document.getElementById('sumBand') || {}).textContent || ''; return [u, m.includes('so far this ' + u), m, document.getElementById('sumSportBadge').textContent]; }); });
      assert(seen.every(([, ok, m]) => ok || !m.trim()) && seen.some(([, ok]) => ok), JSON.stringify(seen));
      assert(seen.every(([, , , b]) => /Week of \d/.test(b)), JSON.stringify(seen));
    });

    await check('and none of that logged an error', async () => {
      assert(errors.length === 0, errors.join(' | '));
    });
    await ctx.close();
  }

  // ── What the newer cards say, and a page left open ──
  if (runs('reads')) {
    const { ctx, page, errors } = await open();
    await page.waitForFunction(() => typeof ALL_DATA !== 'undefined' && ALL_DATA.length > 0 && document.getElementById('sumBand').textContent.length > 20, null, { timeout: 15000 });
    await page.evaluate(() => setTab('charts')); await page.waitForTimeout(400); await page.evaluate(() => setTab('summary'));
    await check('hours or effort: the first card, its sentence and the load chart all follow, and it is remembered', async () => {
      const read = () => page.evaluate(() => ({ unit: document.querySelector('#sumWeekHours .sum-big-unit').textContent, band: document.getElementById('sumBand').textContent, sub: document.getElementById('sumLoadSub').textContent }));
      const before = await read();
      await page.click('.sum-hero .hero-measure-ctl [data-measure="effort"]');
      const after = await read();
      assert(before.unit === 'hours' && / hours so far/.test(before.band), JSON.stringify(before));
      assert(after.unit === 'effort' && / effort so far/.test(after.band) && /^Effort/.test(after.sub), JSON.stringify(after));
      await page.evaluate(() => setTab('charts')); await page.waitForTimeout(500);
      assert(/^Effort per week/.test(await page.textContent('#loadSub')), await page.textContent('#loadSub'));
      assert(await page.evaluate(() => localStorage.getItem('fitness_hero_measure_v1')) === 'effort', 'not remembered');
      await page.click('[data-panel="load"] [data-measure="hours"]');
      assert(/^Hours per week/.test(await page.textContent('#loadSub')), 'the load chart did not go back');
    });
    await check('the temperature chart and Strava\'s score are gone, and effort says where it comes from', async () => {
      const r = await page.evaluate(() => ({ temp: !!document.getElementById('chartTemp'), sub: document.getElementById('effortSub').textContent, title: document.querySelector('[data-panel="effort"] .chart-title').textContent, verdict: document.getElementById('effortVerdict').textContent }));
      assert(!r.temp && r.title === 'Effort' && /rather than by Strava/.test(r.sub) && r.verdict.length > 20, JSON.stringify(r));
      await page.evaluate(() => openActivityModal(ALL_DATA.find((a) => a.hr).id));
      const m = await page.textContent('#actModal'); await page.evaluate(() => closeActivityModal());
      assert(/Effort/.test(m) && !/Relative Effort/.test(m), 'the activity window does not show the new effort');
    });
    await check('a regular route shows every outing, and a dot opens its activity', async () => {
      const n = await page.locator('.rt-tile').count();
      assert(n > 0, 'no routes drawn: ' + await page.textContent('#routesGrid'));
      const id = await page.getAttribute('.rt-dots circle', 'data-act');
      await page.evaluate(() => document.querySelector('.rt-dots circle').dispatchEvent(new MouseEvent('click', { bubbles: true })));
      await page.waitForSelector('#actModalBackdrop.open');
      const name = await page.evaluate((i) => actById(i).name, id);
      assert((await page.textContent('#actModal')).includes(name), 'a different activity opened');
      await page.evaluate(() => closeActivityModal());
      await page.click('#routesCtl button:nth-child(2)');
      // Nothing ridden outdoors has a line in the fixture, and an empty card has to say so.
      assert(/No route here has been covered five times yet/.test(await page.textContent('#routesGrid')), await page.textContent('#routesGrid'));
    });
    await check('a chart with too little behind it says so rather than guessing', async () => {
      const r = await page.evaluate(() => ({ eff: document.getElementById('chartEff').parentElement.textContent + document.getElementById('effVerdict').textContent, link: document.getElementById('chartLink').parentElement.textContent }));
      assert(r.eff.trim().length > 20, r.eff); assert(/at least 150 runs/.test(r.link), r.link);
    });
    await check('shoes are held to the general figure until three pairs are retired, then to your own', async () => {
      const r = await page.evaluate(() => {
        const was = ALL_DATA, meta = GEAR_META, head = (n) => { const g = gearLife(n), d = document.createElement('div'); d.innerHTML = gearForecast('Run', g, '', n, 'shoe'); return (d.querySelector('.gear-forecast-head') || {}).textContent || ''; };
        const first = shoeLife().mi;
        const pair = (gear, mi) => Array.from({ length: 10 }, (_, i) => ({ id: gear + i, date: '2024-0' + (1 + i % 9) + '-01', type: 'Run', name: 'x', dist_mi: mi / 10, mt: 3000, gear }));
        ALL_DATA = [...pair('Nike A', 900), ...pair('Nike B', 1000), ...pair('Nike C', 600), ...pair('Nike Now', 450), ...pair('Hunter Wellies', 700)]; _dataGen++;
        GEAR_META = { 'Nike A': { retired: true, kind: 'shoe' }, 'Nike B': { retired: true, kind: 'shoe' }, 'Nike C': { retired: true, kind: 'shoe' }, 'Nike Now': { kind: 'shoe' }, 'Hunter Wellies': { kind: 'shoe' } };
        const out = { first, now: shoeLife().mi, head: head('Nike Now'), wellies: head('Hunter Wellies') };
        ALL_DATA = was; GEAR_META = meta; _dataGen++; return out;
      });
      assert(r.first === 750 && r.now === 900 && /50% of your usual 900/.test(r.head) && r.wellies === '', JSON.stringify(r));
    });
    await check('a page left open fetches what is new when you come back to it, and not before', async () => {
      const more = { ...ENVELOPE, updatedAt: new Date(Date.now() + 1000).toISOString(), data: [...ENVELOPE.data, { ...ENVELOPE.data[0], id: 99001, name: 'Uploaded since' }] };
      let asked = 0;
      await page.route(ACTIVITIES_ROUTE, (r) => { asked++; return r.fulfill({ json: more, headers: { 'access-control-allow-origin': '*' } }); });
      const back = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      const n = () => page.evaluate(() => ALL_DATA.length), was = await n();
      await back(); await page.waitForTimeout(200);
      assert(asked === 0, 'it asked again straight away');
      await page.evaluate(() => { setTab('summary'); openActivityModal(ALL_DATA[0].id); _askedAt = 0; });
      await back(); await page.waitForTimeout(400);
      assert(asked === 1 && await n() === was, `with a window open: asked ${asked}, ${await n()} of ${was}`);
      await page.evaluate(() => closeActivityModal()); await page.waitForTimeout(300);
      await back(); await page.waitForTimeout(300);
      assert(asked === 1 && await n() === was + 1, `once it closed: asked ${asked}, ${await n()} of ${was + 1}`);
    });
    await check('and none of that logged an error', async () => { assert(errors.length === 0, errors.join(' | ')); });
    await ctx.close();
  }

  // ── 6. Installability ───────────────────────────────────────────────────────
  if (runs('offline')) {
    const { ctx, page } = await open({ skipLibs: true, serviceWorkers: 'allow' });
    await check('the tab and the top left wear the same mark', async () => {
      const readMark = () => page.evaluate(() => {
        const link = document.querySelector('link[rel="icon"]');
        const href = link ? link.getAttribute('href') : '';
        const svg = decodeURIComponent(href.replace(/^data:image\/svg\+xml,/, ''));
        // The mark is a tile and one square of accent. Pull the square out of the
        // favicon as a share of its viewBox, so it can be compared with the header's
        // square, which is expressed in percentages of its own tile.
        const box = /viewBox='0 0 (\d+) \d+'/.exec(svg);
        const sq = /<rect x='([\d.]+)' y='[\d.]+' width='([\d.]+)'[^>]*fill='#ff385c'/.exec(svg);
        const side = box ? +box[1] : 0;
        const tile = document.querySelector('.logo-icon');
        const square = document.querySelector('.logo-square');
        const cs = tile ? getComputedStyle(tile) : null;
        const sqs = square ? getComputedStyle(square) : null;
        return {
          href,
          svg,
          favLeft: sq && side ? (+sq[1] / side) * 100 : null,
          favWidth: sq && side ? (+sq[2] / side) * 100 : null,
          hdrLeft: sqs ? (parseFloat(sqs.left) / parseFloat(cs.width)) * 100 : null,
          hdrWidth: sqs ? (parseFloat(sqs.width) / parseFloat(cs.width)) * 100 : null,
          hdrSquare: sqs ? sqs.backgroundColor : '',
          hdrTile: cs ? cs.backgroundColor : '',
          surface: getComputedStyle(document.querySelector('.hrow-nav').closest('header') || document.body).backgroundColor,
        };
      });

      const rasterised = await page.evaluate((href) => new Promise((res) => {
        const img = new Image();
        img.onload = () => res(img.naturalWidth > 0 && img.naturalHeight > 0);
        img.onerror = () => res(false);
        img.src = href;
      }), (await readMark()).href);
      assert(rasterised, 'the favicon data URI does not decode to an image');

      await page.evaluate(() => window.applyTheme('light'));
      await page.waitForTimeout(300);
      const light = await readMark();
      await page.evaluate(() => window.applyTheme('dark'));
      await page.waitForTimeout(300);
      const dark = await readMark();

      assert(/^data:image\/svg\+xml,/.test(light.href), `the icon link is "${light.href.slice(0, 40)}"`);
      assert(/#ff385c/i.test(light.svg), `the favicon has no accent square: ${light.svg}`);
      assert(light.hdrSquare === 'rgb(255, 56, 92)', `the header square is ${light.hdrSquare}`);
      assert(dark.hdrSquare === 'rgb(255, 56, 92)', `the accent square moved in dark: ${dark.hdrSquare}`);

      // One mark in two places: the square sits in the same spot and is the same
      // size in each. Both are hand-written numbers, which is exactly what drifts.
      assert(light.favLeft !== null && light.hdrLeft !== null, 'could not measure both squares');
      assert(Math.abs(light.favLeft - light.hdrLeft) < 0.05,
        `the square sits at ${light.favLeft.toFixed(2)}% in the tab and ${light.hdrLeft.toFixed(2)}% in the header`);
      assert(Math.abs(light.favWidth - light.hdrWidth) < 0.05,
        `the square is ${light.favWidth.toFixed(2)}% wide in the tab and ${light.hdrWidth.toFixed(2)}% in the header`);

      // The header tile inverts against its ground rather than matching it — a tile
      // the colour of the page is the bug this shape of mark invites.
      assert(light.hdrTile !== dark.hdrTile, `the logo tile is ${light.hdrTile} in both themes`);
      assert(light.hdrTile === 'rgb(18, 18, 20)', `the light-theme logo tile is ${light.hdrTile}`);
      assert(dark.hdrTile === 'rgb(247, 247, 247)', `the dark-theme logo tile is ${dark.hdrTile}`);
      assert(light.hdrTile !== light.surface && dark.hdrTile !== dark.surface,
        'the logo tile is the same colour as the surface behind it');

      await page.evaluate(() => window.applyTheme('system'));
      await page.waitForTimeout(200);
    });

    await check('ships a valid manifest', async () => {
      const href = await page.evaluate(() => {
        const l = document.querySelector('link[rel="manifest"]');
        return l && l.href;
      });
      assert(href, 'no manifest link');
      const res = await page.request.get(href);
      assert(res.ok(), `manifest returned ${res.status()}`);
      const m = await res.json();
      assert(m.name && m.short_name, 'manifest has no name');
      assert(m.start_url, 'manifest has no start_url');
      assert(m.display === 'standalone', `manifest display is ${m.display}`);
      const sizes = (m.icons || []).map((i) => i.sizes);
      assert(sizes.includes('192x192') && sizes.includes('512x512'), `icons are ${JSON.stringify(sizes)}`);
      assert((m.icons || []).some((i) => i.purpose === 'maskable'), 'no maskable icon');
    });

    await check('registers a service worker that caches the app shell', async () => {
      const ready = await page.evaluate(() =>
        navigator.serviceWorker
          ? navigator.serviceWorker.ready.then(() => true).catch(() => false)
          : false
      );
      assert(ready, 'service worker never reached ready');
      // Give install() a moment to populate the caches it opened.
      await page.waitForTimeout(1500);
      const cached = await page.evaluate(async () => {
        const names = await caches.keys();
        const out = [];
        for (const n of names) {
          const keys = await (await caches.open(n)).keys();
          out.push(...keys.map((k) => new URL(k.url).pathname));
        }
        return out;
      });
      assert(cached.includes('/index.html'), `index.html not cached (have ${JSON.stringify(cached)})`);
      assert(cached.includes('/calc.js'), 'calc.js not cached');
      assert(cached.includes('/review.js'), 'review.js not cached');
      assert(cached.some((p) => p.startsWith('/icons/')), 'no icons cached');
    });

    await check('serves the shell from cache when the network dies', async () => {
      await ctx.setOffline(true);
      const res = await page.goto(base + '/index.html', { waitUntil: 'domcontentloaded' });
      assert(res, 'no response at all while offline');
      const title = await page.title();
      assert(/Fitness/.test(title), `offline page title is "${title}"`);
      await ctx.setOffline(false);
    });

    await ctx.close();
  }

  await browser.close();
  server.close();

  console.log('\nBrowser smoke test\n' + results.join('\n'));
  console.log(failed ? `\n${failed} check(s) failed\n` : `\nAll ${results.length} checks passed\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
