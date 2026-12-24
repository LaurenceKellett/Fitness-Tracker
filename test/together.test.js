// What Garmin and Strava say together, and what you say about it: the data check, load for
// rides the watch never saw, shoes, tired legs, recovery, marathon builds, targets, events
// and the backup. Every figure and name here is made up.
import { describe, expect, it } from 'vitest';
import calc from '../calc.js';

const {
  dayOn, loadModel, loadDays, likelyRaces, savedTwice, tooQuick, thresholdCheck, dataChecks, shoeForm, tiredLegs,
  easyRuns, recoveryTime, marathonsIn, buildBlock, stepsParts, stepsSplit, yearMiles, suggestTarget, targetState,
  cleanNotes, eventsIn, trainingDips, trainingShifts, newKit, eventIdeas, diaryGuesses, eventKindOf,
  plainActivity, activitiesCsv, effortOf, readingFaults, daysBetween,
} = calc;

const MAX = 185;
let next = 1;
const act = (date, type, dist_mi, min, o = {}) => ({ id: String(next++), date, time: '08:00', type, name: 'Morning ' + type, dist_mi, mt: min * 60, et: min * 60, hr: 140, ...o });
const wobble = (i, n = 5) => (i * 7 % n) - (n - 1) / 2;

describe('days', () => {
  it('steps over months, leap days and the clocks changing', () => {
    expect(dayOn('2028-02-28', 1)).toBe('2028-02-29');
    expect(dayOn('2026-03-28', 2)).toBe('2026-03-30');
    expect(dayOn('2026-01-01', -1)).toBe('2025-12-31');
  });
});

describe('load for what Garmin missed', () => {
  // Thirty rides Garmin scored at exactly twice their effort, then one on Zwift it never saw.
  const known = Array.from({ length: 30 }, (_, i) => act(dayOn('2026-01-01', i), 'Ride', 20, 60, { hr: 120 + i }));
  const by = Object.fromEntries(known.map((a) => [a.id, { start: a.date + 'T08:00:00', dur: a.mt, load: 2 * effortOf(a, MAX) }]));
  const zwift = act('2026-02-10', 'VirtualRide', 20, 60, { hr: 150 });

  it('uses the rate of your own rides that have both', () => {
    const m = loadModel(known, by, MAX);
    expect(m.of('Virtual')).toBeCloseTo(2, 6);
    expect(m.miss).toBeCloseTo(0, 6);
    const L = loadDays([...known, zwift], by, by, MAX);
    expect(L.missed).toBe(1);
    expect(L.days['2026-02-10']).toEqual({ known: 0, est: expect.closeTo(2 * effortOf(zwift, MAX), 6) });
  });
  it('does not add a second load for something Garmin counted under another name', () => {
    const watch = { ...by, other: { start: '2026-02-10T08:05:00', dur: 3300, load: 90 } };
    const L = loadDays([...known, zwift], by, watch, MAX);
    expect(L.missed).toBe(0);
    expect(L.days['2026-02-10']).toEqual({ known: 90, est: 0 });
  });
  it('estimates nothing from too few pairs, and leaves out what has no heart rate', () => {
    expect(loadModel(known.slice(0, 5), by, MAX)).toBeNull();
    expect(loadDays([...known, { ...zwift, hr: null }], by, by, MAX).missed).toBe(0);
  });
});

describe('the data check', () => {
  it('asks about a name that says race, unless it is marked or says otherwise', () => {
    const n = (name, o) => act('2026-05-01', 'Run', 6, 50, { name, ...o });
    const names = (l) => likelyRaces(l).map((a) => a.name);
    expect(names([n('Millbrook Half Marathon'), n('Marathon training'), n('Parkrun shakeout'), n('Morning Run'), n('Village Parkrun')])).toEqual(['Millbrook Half Marathon', 'Village Parkrun']);
    expect(names([n('Millbrook Marathon', { wtype: 1 })])).toEqual([]);
    expect(likelyRaces([act('2026-05-01', 'Swim', 1, 30, { name: 'Lake race' })])).toEqual([]);
  });
  it('finds an outing saved twice, not a walk to the pool', () => {
    const a = act('2026-05-01', 'Run', 5, 40), b = act('2026-05-01', 'Run', 5, 41, { time: '08:01' });
    const swim = act('2026-05-01', 'Swim', 1, 30, { time: '10:30' }), walk = act('2026-05-01', 'Walk', 2, 100, { time: '10:00' });
    expect(savedTwice([b, a, swim, walk]).map((p) => p.map((x) => x.id))).toEqual([[a.id, b.id]]);
  });
  it('knows a speed no walk has', () => {
    const car = act('2026-05-01', 'Walk', 6, 45), dog = act('2026-05-01', 'Walk', 3, 60);
    expect(tooQuick([car, dog])).toEqual([car]);
  });
  it('speaks up about the threshold only when it has moved or sits outside the zone', () => {
    expect(thresholdCheck([{ month: '2026-01', value: 160 }, { month: '2026-09', value: 161 }], MAX)).toBeNull();
    expect(thresholdCheck([{ month: '2026-01', value: 158 }, { month: '2026-09', value: 163 }], MAX)).toMatchObject({ value: 163, outside: false, moved: 5, lo: 148, hi: 167 });
    expect(thresholdCheck([{ month: '2026-09', value: 172 }], MAX)).toMatchObject({ outside: true, then: null });
    expect(thresholdCheck([], MAX)).toBeNull();
  });
  it('is empty when nothing is odd, and what you have answered stays gone', () => {
    const fine = act('2026-05-01', 'Run', 5, 40), car = act('2026-05-02', 'Walk', 6, 45);
    expect(dataChecks({ acts: [fine], garmin: {}, byAct: {}, max: MAX, seen: {} })).toEqual([]);
    const got = dataChecks({ acts: [fine, car], garmin: {}, byAct: {}, max: MAX, seen: {} });
    expect(got.map((c) => c.key)).toEqual(['fast:' + car.id]);
    expect(dataChecks({ acts: [fine, car], garmin: {}, byAct: {}, max: MAX, seen: { [got[0].key]: 1 } })).toEqual([]);
  });
  it('puts a reading back in the charts once you say it is right', () => {
    const g = { start: '2026-05-01T08:00:00', type: 'running', dur: 2400, dist: 8000, run: { cad: 171, stride: 9120, gct: 244, vr: 7.9 } };
    expect(readingFaults(g).map((f) => f.k)).toContain('stride');
    expect(readingFaults({ ...g, right: ['stride'] }).map((f) => f.k)).not.toContain('stride');
  });
});

describe('shoes at the same pace', () => {
  // Quick shoes are worn on quick days. Ground contact depends on pace alone, plus 6 ms for Plod.
  const acts = [], by = {};
  for (let i = 0; i < 40; i++) {
    const plod = i % 2, pace = (plod ? 9 : 7.5) + wobble(i) * .3, a = act(dayOn('2026-01-01', i * 3), 'Run', 6, 6 * pace, { gear: plod ? 'Plod' : 'Dash' });
    acts.push(a); by[a.id] = { start: a.date + 'T08:00:00', type: 'running', dur: a.mt, dist: 9656, run: { gct: 270 - 1609.344 / pace * .15 + (plod ? 6 : 0) + wobble(i, 11) * .2, cad: 172, stride: 115, vr: 8 } };
  }
  it('takes the pace out before comparing', () => {
    const s = shoeForm(acts, by, 'gct'), [dash, plod] = ['Dash', 'Plod'].map((n) => s.rows.find((r) => r.name === n));
    expect(plod.v - dash.v).toBeGreaterThan(5.4);
    expect(plod.v - dash.v).toBeLessThan(6.6);
    expect(plod.raw - dash.raw).toBeGreaterThan(8);
    expect(dash.lo).toBeLessThan(dash.v);
  });
  it('needs two pairs with enough runs', () => {
    expect(shoeForm(acts.filter((a) => a.gear === 'Dash'), by, 'gct')).toBeNull();
  });
});

describe('the day after a hard ride', () => {
  const make = (extra) => {
    const acts = [];
    for (let w = 0; w < 40; w++) {
      const mon = dayOn('2026-01-05', w * 7), hard = w % 2;
      acts.push(act(mon, 'Ride', 20, hard ? 150 : 40, { hr: hard ? 155 : 120 }));
      acts.push(act(dayOn(mon, 1), 'Run', 5, 40 + wobble(w), { hr: 145 + wobble(w, 11) * .5 + (hard ? extra : 0) }));
      acts.push(act(dayOn(mon, 4), 'Run', 5, 40 + wobble(w), { hr: 145 + wobble(w + 3, 11) * .5 }));
    }
    return acts;
  };
  it('finds a real difference, and does not invent one', () => {
    const hr = (x) => tiredLegs(make(x), {}, MAX).rows.find((r) => r.k === 'hr');
    expect(hr(6).real).toBe(true);
    expect(hr(6).d).toBeCloseTo(6, 0);
    expect(hr(0).real).toBe(false);
  });
});

describe('easy runs', () => {
  it('holds what you called easy to 89% of threshold', () => {
    const a = act('2026-05-01', 'Run', 5, 45, { hr: 140 }), b = act('2026-05-02', 'Run', 5, 45, { hr: 158 }), c = act('2026-05-03', 'Run', 5, 45, { hr: 170 });
    const e = easyRuns([a, b, c], { [a.id]: { rpe: 2 }, [b.id]: { rpe: 3 }, [c.id]: { rpe: 8 } }, 170, MAX);
    expect(e.top).toBe(151);
    expect(e.runs.length).toBe(2);
    expect(e.over.map((r) => r.a.id)).toEqual([b.id]);
    expect(easyRuns([a], { [a.id]: { rpe: 2 } }, null, MAX)).toMatchObject({ top: 148, from: 'highest' });
  });
});

describe('time to recover', () => {
  // A big day every fortnight. HRV drops by 12 the next morning, 6 the one after, then is back.
  const acts = [], days = {};
  for (let i = 0; i < 280; i++) {
    const d = dayOn('2026-01-01', i), big = i % 14 === 0, since = i % 14;
    if (i % 2 === 0) acts.push(act(d, 'Ride', 20, big ? 240 : 40, { hr: big ? 150 : 125 }));
    days[d] = { hrv: 60 - (since === 1 ? 12 : since === 2 ? 6 : 0) + wobble(i) * .5, rhr: 50 + wobble(i) * .2 };
  }
  it('says which morning you are back to usual', () => {
    const r = recoveryTime(days, acts, MAX);
    expect(r.hrv.worst.day).toBe(1);
    expect(r.hrv.worst.v).toBeCloseTo(-20, 0);
    expect(r.hrv.settled).toBe(3);
    expect(r.rhr.hit).toBe(false);
  });
  it('says nothing from a handful of days', () => expect(recoveryTime(days, acts.slice(0, 10), MAX)).toBeNull());
});

describe('marathon builds', () => {
  const race = act('2026-10-04', 'Run', 26.3, 200, { name: 'Millbrook Marathon' });
  const runs = Array.from({ length: 112 }, (_, i) => dayOn('2026-06-14', i)).filter((_, i) => i % 7 === 6).map((d, w) => act(d, 'Run', 5 + w, 60));
  it('knows a marathon by its length', () => {
    expect(marathonsIn([race, act('2026-10-04', 'Run', 31, 300), act('2026-10-04', 'Walk', 26.2, 600)]).map((m) => m.id)).toEqual([race.id]);
  });
  it('counts sixteen whole weeks back from the start line, without the race', () => {
    const b = buildBlock([...runs, race], {}, race.date);
    expect(b.from).toBe('2026-06-14');
    expect(b.done).toBe(16);
    expect(b.weeks.map((w) => Math.round(w.run))).toEqual(Array.from({ length: 16 }, (_, i) => 5 + i));
    expect(b.long).toBe(20);
    expect(b.run).toBeCloseTo(12.5, 6);
  });
  it('holds an unfinished build to the same point of the other', () => {
    const b = buildBlock([...runs, race], {}, race.date, '2026-07-11');
    expect(b.done).toBe(4);
    expect(b.run).toBeCloseTo((5 + 6 + 7 + 8) / 4, 6);
    expect(b.weeks.filter((w) => w.on).length).toBe(4);
  });
});

describe('steps outside runs and walks', () => {
  it('counts both feet from a one-leg cadence, and never takes off more than there are', () => {
    const run = act('2026-05-01', 'Run', 5, 40, { cad: 86 }), walk = act('2026-05-01', 'Walk', 2, 40, { cad: 55 });
    const p = stepsParts([run, walk], {})['2026-05-01'];
    expect(p).toEqual({ run: 6880, walk: 4400 });
    expect(stepsSplit(15000, p)).toEqual({ run: 6880, walk: 4400, rest: 3720 });
    expect(stepsSplit(8000, p)).toEqual({ run: 6880, walk: 1120, rest: 0 });
    expect(stepsSplit(5000, undefined)).toEqual({ run: 0, walk: 0, rest: 5000 });
  });
});

describe('targets', () => {
  const miles = { 2023: { Walk: 400 }, 2024: { Walk: 450 }, 2025: { Walk: 500 } };
  it('counts Zwift as cycling', () => {
    expect(yearMiles([act('2026-01-01', 'Ride', 10, 40), act('2026-01-02', 'VirtualRide', 15, 40), act('2026-01-03', 'Hike', 4, 90)])['2026']).toMatchObject({ Ride: 25 });
  });
  it('suggests the next step on your line, within reach', () => {
    expect(suggestTarget(miles, 'Walk', 2026)).toBe(550);
    expect(suggestTarget({ 2023: { Walk: 100 }, 2024: { Walk: 300 }, 2025: { Walk: 600 } }, 'Walk', 2026)).toBe(700);
    expect(suggestTarget({ 2023: { Walk: 900 }, 2024: { Walk: 700 }, 2025: { Walk: 500 } }, 'Walk', 2026)).toBe(500);
    expect(suggestTarget(miles, 'Walk', 2027)).toBeNull();
  });
  it('says what is left and how it compares with an even pace', () => {
    const t = targetState(400, 1000, '2026', '2026-07-02');
    expect(t.left).toBe(182);
    expect(t.should).toBeCloseTo(501.4, 1);
    expect(t.perWeek).toBeCloseTo(600 / 26, 6);
    expect(targetState(0, 1000, '2027', '2026-12-24')).toMatchObject({ left: 365, should: 0, met: false });
    expect(targetState(1040, 1000, '2025', '2026-12-24')).toMatchObject({ left: 0, met: true, perWeek: null });
  });
});

describe('what was going on', () => {
  it('keeps only what it knows, whatever it is sent', () => {
    const n = cleanNotes({
      events: [{ from: '2026-02-30x', title: 'No' }, { from: '2026-05-08', to: '2026-05-01', title: '  Trip  ', kind: 'nonsense', extra: 1 }, { id: 7, from: '2026-01-01', title: 'x'.repeat(200), kind: 'kit' }, null],
      goals: { 2026: { Ride: '4000.4', Run: -5, Fly: 9 }, later: { Ride: 1 } }, seen: { 'race:1': 1, 'odd:2:stride': 2, off: 0 }, admin: true,
    });
    expect(n.events).toEqual([{ id: '7', from: '2026-01-01', to: '2026-01-01', title: 'x'.repeat(80), kind: 'kit' }, { id: '2026-05-08:  Trip  ', from: '2026-05-08', to: '2026-05-08', title: 'Trip', kind: 'other' }]);
    expect(n.goals).toEqual({ 2026: { Ride: 4000 } });
    expect(n.seen).toEqual({ 'race:1': 1, 'odd:2:stride': 2 });
    expect(Object.keys(n)).toEqual(['events', 'goals', 'seen']);
    expect(cleanNotes(null)).toEqual({ events: [], goals: {}, seen: {} });
    expect(cleanNotes('x')).toEqual({ events: [], goals: {}, seen: {} });
  });
  it('knows which point on a chart an event falls on', () => {
    const e = [{ from: '2026-01-30', to: '2026-02-02', title: 'A' }], on = (k, u) => eventsIn(e, k, u).length;
    expect([on('2026-01-29', 'day'), on('2026-01-30', 'day'), on('2026-01-26', 'week'), on('2026-02-09', 'week'), on('2026-01', 'month'), on('2026-02-01', 'month'), on('2026-03', 'month'), on('2026', 'year'), on('2025', 'year')]).toEqual([0, 1, 1, 0, 1, 1, 0, 1, 0]);
  });

  // Four rides a week from January, a fortnight with nothing, and one new bike.
  const week = (mon, min, gear) => [0, 2, 4, 5].map((n) => act(dayOn(mon, n), 'Ride', 20, min, { gear }));
  const year = Array.from({ length: 40 }, (_, w) => w === 20 || w === 21 ? [] : week(dayOn('2026-01-05', w * 7), 60, w < 25 ? 'Old' : 'New')).flat();
  it('names a dip by the days with nothing in them', () => {
    const d = trainingDips(year, '2026-10-12');
    expect(d.length).toBe(1);
    expect(d[0]).toMatchObject({ usual: 240, week: 0 });
    expect([d[0].from, d[0].to]).toEqual(['2026-05-24', '2026-06-07']);
  });
  it('sees the usual week change, and a bike arrive', () => {
    const more = Array.from({ length: 40 }, (_, w) => week(dayOn('2026-01-05', w * 7), w < 20 ? 60 : 110, 'Old')).flat();
    expect(trainingShifts(more, '2026-10-12').map((s) => [s.from, s.before, s.after])).toEqual([['2026-05-25', 240, 440]]);
    expect(trainingShifts(year, '2026-10-12')).toEqual([]);
    expect(newKit(year).map((g) => [g.name, g.first])).toEqual([['New', '2026-06-29']]);
  });
  it('stops asking once it is answered or an event is there', () => {
    const keys = (events, seen) => eventIdeas(year, events, seen, '2026-10-12').map((o) => o.key);
    expect(keys([], {})).toEqual(['kit:New', 'dip:2026-05-24']);
    expect(keys([], { 'kit:New': 1 })).toEqual(['dip:2026-05-24']);
    expect(keys([{ from: '2026-05-25', to: '2026-06-05', title: 'Trip', kind: 'holiday' }], {})).toEqual(['kit:New']);
  });

  it('puts trips ahead of evenings, and leaves out what comes round again', () => {
    const all = (summary, s, e, o) => ({ summary, start: { date: s }, end: { date: e }, ...o }), at = (summary, s, e, o) => ({ summary, start: { dateTime: s }, end: { dateTime: e }, ...o });
    const g = diaryGuesses([
      at('Dinner', '2026-05-26T18:00:00Z', '2026-05-26T20:00:00Z'), at('Yoga', '2026-05-27T18:00:00Z', '2026-05-27T19:00:00Z', { recurringEventId: 'r' }), all('Sam’s birthday 🎂', '2026-05-28', '2026-05-29'),
      all('Lisbon ✈️', '2026-05-24', '2026-06-07'), all('Zwift', '2026-05-26', '2026-05-27', { extendedProperties: { private: { zwiftSync: '1' } } }), all('Called off', '2026-05-25', '2026-06-01', { status: 'cancelled' }),
    ], '2026-05-24', '2026-06-07');
    expect(g).toEqual([{ title: 'Lisbon', from: '2026-05-24', to: '2026-06-06', away: true }]);
    expect(diaryGuesses(null, '2026-05-24', '2026-06-07')).toEqual([]);
  });
  it('guesses the kind from the name', () => {
    expect([['Millbrook Marathon', false], ['Physio', false], ['Lisbon', true], ['House move', false]].map((x) => eventKindOf(...x))).toEqual(['race', 'health', 'holiday', 'life']);
  });
});

describe('the backup', () => {
  it('gives an activity back as Strava had it', () => {
    const a = { id: '1', hr: 131, _hrFill: true, z1: 9, z2: 9, z3: 9, z4: 9, z5: 9, _zEst: [1, 2, 3, 4, 5], zMeasured: true, _key: 'x', name: 'Walk' };
    expect(plainActivity(a)).toEqual({ id: '1', hr: null, z1: 1, z2: 2, z3: 3, z4: 4, z5: 5, name: 'Walk' });
  });
  it('writes a file a spreadsheet can open safely', () => {
    const csv = activitiesCsv([act('2026-05-01', 'Run', 5, 40, { id: '9', name: '=1+1, "quoted"', gear: null }), act('2026-05-02', 'Run', 5, 40, { name: '-5 °C out' })]);
    const rows = csv.split('\r\n');
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(rows[0]).toMatch(/^\ufeffDate,Time,Name,Sport,Miles/);
    expect(rows[1]).toContain(`2026-05-01,08:00,"'=1+1, ""quoted""",Run,5,2400,2400`);
    expect(rows[1]).toMatch(/https:\/\/www\.strava\.com\/activities\/9$/);
    expect(rows[2]).toContain("'-5 °C out");
    expect(rows[1].endsWith('undefined')).toBe(false);
  });
});

it('days between still counts both ends', () => expect(daysBetween('2026-01-01', '2026-01-02')).toBe(2));
