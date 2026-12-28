import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import calc from '../calc.js';

const {
  fmtDist, distUnit, fmtElv, fmtElevUnit, fmtElevVal, fmtTime, fmtSpeed, fmtPace, fmtDate,
  fmtNum, fmtCal, fmtPRTime, fmtHours, chipNum, artFor, escapeAttr, escapeHtml, typeGroup,
  mapTypeGroup, typeMatches, isFootSport, isRace, dayOfYear, daysBetween, monthsBetween,
  fmtServiceSpan, eddDistances, eddingtonOf, eddingtonNeed, eddingtonCurve,
  zwiftFitRows, zwiftFit, zwiftPredictSec, fmtEstTime, ZW_MIN_FIT,
  monthLabel, haversineMi, decodePolylinePts, gearKey, gearSlug, socCanon, socInitials,
  extractPartners, formatUpdatedAt, recLongestStreak, recCurrentStreak, mexBuckets, mexOf,
  actDistIn, distIn, ROLLING_ORDER, todayISO, isYearScope, isRollingScope, periodStart,
  scopeIncludes, periodLabel, periodPhrase, isValidScope, rollingWeekly, ratioBand,
  calendarWeek, weekStartISO, weeklyTotals,
  calendarPeriod, periodTotals, periodStartISO, periodLength, PERIOD_BASE,
  CHRONIC_DAYS, CHRONIC_WEIGHTS, weeklyLoadStats, MONOTONY_CAP,
  yearEndProjection, projectionWindow, daysInYear, PROJ_WINDOW_MIN,
  zwiftYearStats, zwiftYearVerdict, ZW_PACE_MIN_DAYS, zwiftPlanState, parseZwiftTime,
  healthNight, restingHrTrend, hrvRecent, recoveryVerdict, respTrend, healthRange, healthAutoUnit,
  healthBuckets, nightMinutes, nightClock, sdOf, garminMatch, teLabel,
  streakUpTo, careerReview, reviewSpan, reviewBars, crc32, zipParts, mp4Parts, logFresh, logMatches, logChips, logDrop, reviewFirsts, reviewLoop, effortOf, leastSquares, sameHeartRate, rideRunLink, shoeLimit, regularRoutes, routeCells, yearReview, reviewYears, reviewPrompt, reviewDistanceLine, reviewClimbLine,
  setScope, highPoint, osGrid, osNear, kmSquares, reviewSquares, reviewTrips, reviewRaces, reviewTemps, sunTimes, clockAhead,
  reviewDaylight, reviewEmoji, reviewRace, reviewMilestones, reviewPassed,
  routeGist, reviewTurns, reviewDoor, reviewLand, landLine, reviewTwins, reviewTenths, reviewStill, reviewGap,
  reviewHalf, reviewDigits, turnedUp, routeKm,
  unitShape, shapeBits, shapeShare, shapeEgg, reviewLookalikes, reviewVersus, reviewInADay, reviewChristmas, reviewSpot,
} = calc;

const miles = () => setScope({ unit: 'mi' });
const km = () => setScope({ unit: 'km' });

beforeEach(() => setScope({ unit: 'mi', activeYear: 'All', activeType: 'All' }));

// ── UNIT CONVERSION ───────────────────────────────────────────────────────────
// Every figure on the page runs through one of these, and the mi/km toggle means
// each has two answers. A silent conversion bug is the kind this app could carry
// for months without anyone noticing.

describe('fmtDist', () => {
  it('keeps one decimal below 100 and drops it at or above', () => {
    miles();
    expect(fmtDist(12.34)).toBe('12.3');
    expect(fmtDist(99.94)).toBe('99.9');
    expect(fmtDist(100.4)).toBe('100');
  });

  it('converts to km when the unit is km', () => {
    km();
    expect(fmtDist(10)).toBe('16.1');
    // 62.14 mi is 100.0 km, which crosses the drop-the-decimal threshold in km
    // but not in miles — the threshold is applied after conversion, not before.
    expect(fmtDist(62.14)).toBe('100');
  });

  it('groups thousands', () => {
    miles();
    expect(fmtDist(12345)).toBe('12,345');
  });

  it('renders a dash for null, but not for zero', () => {
    expect(fmtDist(null)).toBe('—');
    expect(fmtDist(undefined)).toBe('—');
    expect(fmtDist(0)).toBe('0');
  });
});

describe('elevation', () => {
  it('reports feet in miles mode and metres in km mode', () => {
    miles();
    expect(fmtElv(1000)).toBe('1,000ft');
    expect(fmtElevUnit()).toBe('ft');
    expect(fmtElevVal(1000)).toBe(1000);
    km();
    expect(fmtElv(1000)).toBe('305m');
    expect(fmtElevUnit()).toBe('m');
    expect(fmtElevVal(1000)).toBeCloseTo(304.8, 5);
  });

  it('keeps a real zero and rejects only absent values', () => {
    miles();
    expect(fmtElv(0)).toBe('0ft');
    expect(fmtElv(null)).toBe('—');
  });
});

describe('fmtSpeed', () => {
  it('labels the unit it converted to', () => {
    miles();
    expect(fmtSpeed(15)).toBe('15.0 mph');
    km();
    expect(fmtSpeed(15)).toBe('24.1 km/h');
  });

  it('treats zero and negative speed as absent', () => {
    expect(fmtSpeed(0)).toBe('—');
    expect(fmtSpeed(-3)).toBe('—');
  });
});

describe('fmtPace', () => {
  it('formats minutes per mile', () => {
    miles();
    expect(fmtPace(480)).toBe('8:00/mi');
    expect(fmtPace(485)).toBe('8:05/mi');
  });

  it('converts to minutes per km, which is a smaller number', () => {
    km();
    expect(fmtPace(480)).toBe('4:58/km');
  });

  it('rejects paces slower than an hour a mile as bad data', () => {
    expect(fmtPace(3601)).toBe('—');
    expect(fmtPace(0)).toBe('—');
  });
});

describe('actDistIn / distIn', () => {
  it('prefers a supplied km distance over converting the mile one', () => {
    km();
    // Strava's own km figure, not dist_mi * 1.60934 — they differ in the last decimal
    expect(actDistIn({ dist_mi: 10, dist_km: 16.09 })).toBe(16.09);
    expect(actDistIn({ dist_mi: 10 })).toBeCloseTo(16.0934, 4);
  });

  it('falls back to zero for an activity with no distance', () => {
    miles();
    expect(actDistIn({})).toBe(0);
    expect(distIn({})).toBe(0);
  });
});

// ── TIME FORMATTING ───────────────────────────────────────────────────────────

describe('fmtTime', () => {
  it('drops the hour component under an hour', () => {
    expect(fmtTime(1800)).toBe('30m');
  });

  it('zero-pads minutes once hours appear', () => {
    expect(fmtTime(3660)).toBe('1h 01m');
    expect(fmtTime(7200)).toBe('2h 00m');
  });

  it('groups thousands of hours', () => {
    expect(fmtTime(3600 * 1234)).toBe('1,234h 00m');
  });

  it('treats zero as absent', () => {
    expect(fmtTime(0)).toBe('—');
  });
});

describe('fmtPRTime', () => {
  it('uses h:mm:ss over an hour and m:ss under it', () => {
    expect(fmtPRTime(3725)).toBe('1:02:05');
    expect(fmtPRTime(125)).toBe('2:05');
  });
});

describe('fmtHours', () => {
  it('switches from minutes to hours at an hour', () => {
    expect(fmtHours(1800)).toBe('30m');
    expect(fmtHours(3600)).toBe('1.0h');
  });

  it('drops the decimal at ten hours, where it stops earning its width', () => {
    expect(fmtHours(3600 * 9.5)).toBe('9.5h');
    expect(fmtHours(3600 * 12.4)).toBe('12h');
  });
});

describe('formatUpdatedAt', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-13T12:00:00Z'));
  });
  afterEach(() => vi.useRealTimers());

  it('steps through the units as the gap widens', () => {
    expect(formatUpdatedAt('2026-09-13T11:59:30Z')).toBe('Updated just now');
    expect(formatUpdatedAt('2026-09-13T11:30:00Z')).toBe('Updated 30m ago');
    expect(formatUpdatedAt('2026-09-13T06:00:00Z')).toBe('Updated 6h ago');
    expect(formatUpdatedAt('2026-09-10T12:00:00Z')).toBe('Updated 3d ago');
  });

  it('returns an empty string rather than "Invalid Date" when nothing is known', () => {
    expect(formatUpdatedAt(null)).toBe('');
    expect(formatUpdatedAt(undefined)).toBe('');
  });
});

// ── DATES ─────────────────────────────────────────────────────────────────────

describe('dayOfYear', () => {
  it('is 1-indexed from January 1st', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
  });

  it('accounts for the leap day', () => {
    expect(dayOfYear('2024-03-01')).toBe(61);
    expect(dayOfYear('2023-03-01')).toBe(60);
    expect(dayOfYear('2024-12-31')).toBe(366);
  });

  it('is computed in UTC, so a BST date does not slide by one', () => {
    // Local-time arithmetic here would make a summer date off-by-one in the UK,
    // which is exactly the bug the cumulative-distance chart would show.
    expect(dayOfYear('2026-07-01')).toBe(182);
  });
});

describe('daysBetween', () => {
  it('counts inclusively', () => {
    expect(daysBetween('2026-01-01', '2026-01-01')).toBe(1);
    expect(daysBetween('2026-01-01', '2026-01-31')).toBe(31);
  });

  it('spans a DST boundary without losing the hour', () => {
    // 2026-03-29 is the UK clock change; a naive local-time subtraction rounds wrong.
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(3);
  });
});

describe('monthsBetween', () => {
  it('is inclusive of both ends and rolls the year over', () => {
    expect(monthsBetween('2025-11', '2026-02')).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
  });

  it('returns a single month when both ends match', () => {
    expect(monthsBetween('2026-05', '2026-05')).toEqual(['2026-05']);
  });

  it('returns nothing when the range runs backwards', () => {
    expect(monthsBetween('2026-05', '2026-01')).toEqual([]);
  });
});

describe('fmtDate / monthLabel', () => {
  it('renders ISO dates in UK order', () => {
    expect(fmtDate('2026-09-13')).toBe('13/09/2026');
    expect(fmtDate(null)).toBe('—');
  });

  it('abbreviates a month key', () => {
    expect(monthLabel('2026-01')).toBe('Jan 26');
  });
});

describe('fmtServiceSpan', () => {
  it('counts calendar years and months, not averaged ones', () => {
    expect(fmtServiceSpan('2021-03-14', '2024-09-20')).toBe('3y 6m');
    expect(fmtServiceSpan('2023-01-05', '2023-08-05')).toBe('7m');
  });

  it('drops the months when a span lands on whole years', () => {
    expect(fmtServiceSpan('2020-06-10', '2024-06-10')).toBe('4y');
    expect(fmtServiceSpan('2020-06-10', '2021-06-09')).toBe('11m');
  });

  it('will not call a month a month until the date comes round again', () => {
    // One day short of three months is two months, not three.
    expect(fmtServiceSpan('2024-01-15', '2024-04-14')).toBe('2m');
    expect(fmtServiceSpan('2024-01-15', '2024-04-15')).toBe('3m');
  });

  it('says it in days under a month, counting inclusively', () => {
    expect(fmtServiceSpan('2024-05-01', '2024-05-01')).toBe('1d');
    expect(fmtServiceSpan('2024-05-01', '2024-05-18')).toBe('18d');
    // A month boundary crossed with fewer than a month's days is still days.
    expect(fmtServiceSpan('2024-01-31', '2024-02-05')).toBe('6d');
  });

  it('has nothing to say without both ends', () => {
    expect(fmtServiceSpan(null, '2024-01-01')).toBe('—');
    expect(fmtServiceSpan('2024-01-01', null)).toBe('—');
    expect(fmtServiceSpan('2024-06-01', '2024-01-01')).toBe('—');
  });
});

describe('Eddington', () => {
  const act = (date, mi) => ({ date, type: 'Ride', dist_mi: mi, dist_km: mi * 1.60934 });

  it('is the largest E with E days of at least E', () => {
    // 5,4,3,2,1 → E=3: three days of 3+ (5,4,3). Not 4: only 2 days of 4+.
    expect(eddingtonOf([5, 4, 3, 2, 1])).toBe(3);
    expect(eddingtonOf([])).toBe(0);
    expect(eddingtonOf([0.5])).toBe(0);
    expect(eddingtonOf([1])).toBe(1);
    // Ten days at exactly 10 is a clean E=10.
    expect(eddingtonOf(Array(10).fill(10))).toBe(10);
    // One enormous day does nothing — that is the whole point of the metric.
    expect(eddingtonOf([500, 2, 1])).toBe(2);
  });

  it('sums a day rather than counting each ride, unless asked', () => {
    miles();
    const acts = [act('2026-01-01', 30), act('2026-01-01', 30), act('2026-01-02', 50)];
    expect(eddDistances(acts, 'day')).toEqual([60, 50]);
    expect(eddDistances(acts, 'ride')).toEqual([50, 30, 30]);
  });

  it('does not order the two bases — splitting trades size for count', () => {
    miles();
    // Days of [60,50] cap at 2 for want of a third day; rides of [50,30,30] reach 3.
    // Neither basis dominates, so the tab must show the one asked for rather than
    // whichever happens to be larger.
    const acts = [act('2026-01-01', 30), act('2026-01-01', 30), act('2026-01-02', 50)];
    expect(eddingtonOf(eddDistances(acts, 'day'))).toBe(2);
    expect(eddingtonOf(eddDistances(acts, 'ride'))).toBe(3);
  });

  it('follows the unit switch', () => {
    const acts = [act('2026-01-01', 10), act('2026-01-02', 10)];
    miles();
    expect(eddDistances(acts, 'day')).toEqual([10, 10]);
    km();
    const [a, b] = eddDistances(acts, 'day');
    expect(a).toBeCloseTo(16.0934, 3);
    expect(b).toBeCloseTo(16.0934, 3);
    miles();
  });

  it('drops days with no distance', () => {
    miles();
    expect(eddDistances([act('2026-01-01', 0), act('2026-01-02', 4)], 'day')).toEqual([4]);
  });

  it('counts how many more days a target would take', () => {
    // 5,4,3,2,1 is E=3. E+1 = 4 needs four days of 4+; there are two.
    expect(eddingtonNeed([5, 4, 3, 2, 1], 4)).toBe(2);
    // Nothing clears 10, so reaching E=10 means ten new days, not nine.
    expect(eddingtonNeed([5, 4, 3, 2, 1], 10)).toBe(10);
    // Already met costs nothing.
    expect(eddingtonNeed([5, 4, 3, 2, 1], 3)).toBe(0);
    expect(eddingtonNeed([], 1)).toBe(1);
    expect(eddingtonNeed([5], 0)).toBe(0);
  });

  it('draws a falling curve that crosses at E', () => {
    const c = eddingtonCurve([5, 4, 3, 2, 1], 6);
    expect(c.map((p) => p.days)).toEqual([5, 4, 3, 2, 1, 0]);
    // The crossing — last n where days >= n — is the Eddington itself.
    const cross = c.filter((p) => p.days >= p.n).map((p) => p.n).pop();
    expect(cross).toBe(eddingtonOf([5, 4, 3, 2, 1]));
  });

  it('agrees with a slow count at every threshold', () => {
    const vals = [42, 40, 40, 31, 22, 18, 9, 9, 3, 0.4];
    const slow = (n) => vals.filter((v) => v >= n).length;
    eddingtonCurve(vals, 45).forEach((p) => expect(p.days).toBe(slow(p.n)));
  });
});

describe('Zwift route time estimate', () => {
  // A rider who does exactly 20 mph flat and loses exactly 1 s per foot climbed.
  const synth = (n) => Array.from({ length: n }, (_, i) => {
    const d = 2 + i * 1.5, e = 50 + i * 40;
    return { distance_mi: d, elevation_ft: e, time_sec: d * 180 + e * 1 };
  });

  it('recovers the coefficients it was built from', () => {
    const f = zwiftFit(synth(20));
    expect(f.a).toBeCloseTo(180, 4);
    expect(f.b).toBeCloseTo(1, 4);
    expect(f.mph).toBeCloseTo(20, 4);
    expect(f.r2).toBeGreaterThan(0.999);
    expect(zwiftPredictSec(f, 10, 100)).toBeCloseTo(1900, 3);
  });

  it('refuses to fit on too little history', () => {
    expect(zwiftFit(synth(ZW_MIN_FIT - 1))).toBeNull();
    expect(zwiftFit([])).toBeNull();
    expect(zwiftFit(synth(ZW_MIN_FIT))).not.toBeNull();
  });

  it('throws out times nobody could have ridden', () => {
    // The real database has a 19.8-mile route logged at 60 seconds.
    const rows = [...synth(20), { distance_mi: 19.8, elevation_ft: 810, time_sec: 60 }];
    expect(zwiftFitRows(rows)).toHaveLength(20);
    // And the fit is therefore unmoved by it.
    expect(zwiftFit(rows).a).toBeCloseTo(180, 4);
  });

  it('ignores rows missing any of the three numbers', () => {
    const bad = [
      { distance_mi: null, elevation_ft: 100, time_sec: 600 },
      { distance_mi: 5, elevation_ft: 100, time_sec: 0 },
      { distance_mi: 5, elevation_ft: null, time_sec: 600 },
      { distance_mi: 5, elevation_ft: 100, time_sec: null },
    ];
    expect(zwiftFitRows(bad)).toHaveLength(0);
  });

  it('falls back to distance alone rather than paying you to climb', () => {
    // Times that fall as climbing rises would fit a negative b. A model that says
    // hills make you faster is worse than one that ignores them.
    const perverse = Array.from({ length: 20 }, (_, i) => {
      const d = 10, e = 100 + i * 100;
      return { distance_mi: d, elevation_ft: e, time_sec: 3600 - i * 60 };
    });
    const f = zwiftFit(perverse);
    expect(f.b).toBe(0);
    expect(f.a).toBeGreaterThan(0);
  });

  it('survives every route climbing at the same rate', () => {
    // Perfectly collinear columns: the split between distance and climbing is
    // arbitrary, so it must not produce a wild pair of coefficients.
    const flatRatio = Array.from({ length: 20 }, (_, i) => {
      const d = 1 + i, e = d * 100;
      return { distance_mi: d, elevation_ft: e, time_sec: d * 300 };
    });
    const f = zwiftFit(flatRatio);
    expect(f).not.toBeNull();
    expect(f.a).toBeGreaterThan(0);
    expect(zwiftPredictSec(f, 10, 1000)).toBeCloseTo(3000, 0);
  });

  it('formats an estimate the way the logged times read', () => {
    expect(fmtEstTime(0)).toBe('0:00');
    expect(fmtEstTime(59)).toBe('0:59');
    expect(fmtEstTime(600)).toBe('10:00');
    expect(fmtEstTime(3600)).toBe('1:00:00');
    expect(fmtEstTime(5415)).toBe('1:30:15');
    expect(fmtEstTime(null)).toBe('—');
    expect(fmtEstTime(-5)).toBe('—');
  });

  it('predicts nothing without a fit or a distance', () => {
    expect(zwiftPredictSec(null, 10, 100)).toBeNull();
    expect(zwiftPredictSec(zwiftFit(synth(20)), 0, 100)).toBeNull();
  });
});

// ── SPORT CLASSIFICATION ──────────────────────────────────────────────────────

describe('typeGroup', () => {
  it('separates virtual rides from outdoor ones', () => {
    expect(typeGroup('VirtualRide')).toBe('Virtual');
    expect(typeGroup('Ride')).toBe('Ride');
  });

  it('folds the ride and run variants into their group', () => {
    expect(typeGroup('EBikeRide')).toBe('Ride');
    expect(typeGroup('Velomobile')).toBe('Ride');
    expect(typeGroup('TrailRun')).toBe('Run');
  });

  it('counts only actual swims as swimming', () => {
    // Strava has one Swim type; pool, indoor and open water all arrive as this.
    expect(typeGroup('Swim')).toBe('Swim');
  });

  it('keeps the boats out of swimming', () => {
    // These used to group as Swim because they happen in water, which put paddled
    // distances into the Records tab as swimming bests.
    for (const boat of ['Kayaking', 'Canoeing', 'Rowing', 'StandUpPaddling',
                        'Surfing', 'Kitesurf', 'Windsurf', 'Sail']) {
      expect(typeGroup(boat)).toBe('Other');
    }
  });

  it('sends everything unrecognised to Other', () => {
    expect(typeGroup('WeightTraining')).toBe('Other');
    expect(typeGroup(undefined)).toBe('Other');
  });
});

describe('mapTypeGroup', () => {
  it('puts virtual rides back with rides, because the map colours by route', () => {
    expect(mapTypeGroup('VirtualRide')).toBe('Ride');
    expect(mapTypeGroup('EBikeRide')).toBe('Other');
  });
});

describe('typeMatches', () => {
  it('passes everything when no sport is selected', () => {
    setScope({ activeType: 'All' });
    expect(typeMatches({ type: 'WeightTraining' })).toBe(true);
  });

  it('counts virtual rides as rides, so "Ride" is not silently missing Zwift', () => {
    setScope({ activeType: 'Ride' });
    expect(typeMatches({ type: 'Ride' })).toBe(true);
    expect(typeMatches({ type: 'VirtualRide' })).toBe(true);
    expect(typeMatches({ type: 'Run' })).toBe(false);
  });

  it('matches other sports on their own group only', () => {
    setScope({ activeType: 'Run' });
    expect(typeMatches({ type: 'TrailRun' })).toBe(true);
    expect(typeMatches({ type: 'Walk' })).toBe(false);
  });
});

describe('isFootSport / isRace', () => {
  it('treats running and walking as foot sports', () => {
    expect(isFootSport('Run')).toBe(true);
    expect(isFootSport('Walk')).toBe(true);
    expect(isFootSport('Ride')).toBe(false);
  });

  it('recognises both of Strava’s race workout types', () => {
    expect(isRace({ wtype: 1 })).toBe(true);
    expect(isRace({ wtype: 11 })).toBe(true);
    expect(isRace({ wtype: 0 })).toBe(false);
    expect(isRace({})).toBe(false);
  });
});

// ── ESCAPING ──────────────────────────────────────────────────────────────────
// Both of these guard innerHTML, so they are the difference between a Strava
// activity called <img onerror=…> being text and being markup.

describe('escapeAttr', () => {
  it('neutralises the quote that would end a double-quoted attribute', () => {
    expect(escapeAttr('a "b" c')).toBe('a &quot;b&quot; c');
  });

  it('escapes ampersands first, so an entity is not double-decoded', () => {
    expect(escapeAttr('Tom & "Jerry"')).toBe('Tom &amp; &quot;Jerry&quot;');
    expect(escapeAttr('&quot;')).toBe('&amp;quot;');
  });

  it('coerces non-strings rather than throwing', () => {
    expect(escapeAttr(42)).toBe('42');
    expect(escapeAttr(null)).toBe('null');
  });
});

describe('escapeHtml', () => {
  it('defuses a script tag', () => {
    expect(escapeHtml('<script>alert(1)</script>')).toBe(
      '&lt;script&gt;alert(1)&lt;/script&gt;'
    );
  });

  it('escapes both quote characters and the ampersand', () => {
    expect(escapeHtml(`'"&`)).toBe('&#39;&quot;&amp;');
  });
});

// ── DERIVATIONS ───────────────────────────────────────────────────────────────

describe('decodePolylinePts', () => {
  it('decodes Google’s reference polyline', () => {
    const pts = decodePolylinePts('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
    expect(pts).toHaveLength(3);
    expect(pts[0][0]).toBeCloseTo(38.5, 5);
    expect(pts[0][1]).toBeCloseTo(-120.2, 5);
    expect(pts[2][0]).toBeCloseTo(43.252, 5);
    expect(pts[2][1]).toBeCloseTo(-126.453, 5);
  });

  it('returns nothing for an empty string', () => {
    expect(decodePolylinePts('')).toEqual([]);
  });
});

describe('haversineMi', () => {
  it('measures a known distance', () => {
    // Longridge to Preston, as the crow flies
    expect(haversineMi([53.8362, -2.5964], [53.7632, -2.7031])).toBeCloseTo(6.66, 2);
    // London to Edinburgh, a long enough leg to catch a bad earth radius
    expect(haversineMi([51.5, -0.12], [55.95, -3.19])).toBeCloseTo(332.0, 1);
  });

  it('is zero for a point against itself', () => {
    expect(haversineMi([53.8362, -2.5964], [53.8362, -2.5964])).toBe(0);
  });

  it('is symmetric', () => {
    const a = [51.5, -0.12], b = [55.95, -3.19];
    expect(haversineMi(a, b)).toBeCloseTo(haversineMi(b, a), 9);
  });
});

describe('mexBuckets / mexOf', () => {
  const acts = (...miles) => miles.map((m) => ({ dist_mi: m, type: 'Run' }));

  it('buckets on the whole-mile floor', () => {
    miles();
    const b = mexBuckets(acts(1.9, 2.0, 2.7));
    expect([...b.keys()].sort()).toEqual([1, 2]);
    expect(b.get(2).counts.Run).toBe(2);
  });

  it('ignores anything under a mile, which cannot fill a bucket', () => {
    miles();
    expect(mexBuckets(acts(0.9)).size).toBe(0);
  });

  it('is the last unbroken rung of the ladder', () => {
    expect(mexOf(new Map([[1, 1], [2, 1], [3, 1], [5, 1]]))).toBe(3);
  });

  it('is zero when the first rung is missing, however much else is there', () => {
    expect(mexOf(new Map([[2, 1], [3, 1], [4, 1]]))).toBe(0);
    expect(mexOf(new Map())).toBe(0);
  });

  it('re-buckets in km, so the score is unit-dependent by design', () => {
    km();
    // 1.9 mi is 3.06 km, so it lands in bucket 3 rather than bucket 1
    expect([...mexBuckets(acts(1.9)).keys()]).toEqual([3]);
  });
});

describe('recLongestStreak', () => {
  it('finds the longest run of consecutive days', () => {
    const s = recLongestStreak(
      ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05'].map((date) => ({ date }))
    );
    expect(s.len).toBe(3);
    expect(s.from).toBe('2026-01-01');
    expect(s.to).toBe('2026-01-03');
  });

  it('counts a day once however many activities it holds', () => {
    const s = recLongestStreak([
      { date: '2026-01-01' }, { date: '2026-01-01' }, { date: '2026-01-02' },
    ]);
    expect(s.len).toBe(2);
  });

  it('is unbothered by input order', () => {
    const s = recLongestStreak(
      ['2026-01-03', '2026-01-01', '2026-01-02'].map((date) => ({ date }))
    );
    expect(s.len).toBe(3);
  });

  it('marks a streak ending today as current, and an old one as not', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-13T18:00:00Z'));
    expect(recLongestStreak([{ date: '2026-09-12' }, { date: '2026-09-13' }]).current).toBe(true);
    expect(recLongestStreak([{ date: '2026-01-01' }, { date: '2026-01-02' }]).current).toBe(false);
    vi.useRealTimers();
  });

  it('returns null with nothing to measure', () => {
    expect(recLongestStreak([])).toBeNull();
  });
});

describe('recCurrentStreak', () => {
  const run = (from, len) => {
    const out = [];
    const d = new Date(from + 'T00:00:00Z');
    for (let i = 0; i < len; i++) {
      out.push({ date: d.toISOString().slice(0, 10) });
      d.setUTCDate(d.getUTCDate() - 1);
    }
    return out;
  };

  it('counts back from today', () => {
    expect(recCurrentStreak(run('2026-09-13', 5), '2026-09-13')).toBe(5);
  });

  it('still counts when today has not been logged yet', () => {
    // The whole point: at 09:55 you have not necessarily trained yet, and that is
    // not a broken streak.
    expect(recCurrentStreak(run('2026-09-12', 5), '2026-09-13')).toBe(5);
  });

  it('stops at the first real gap', () => {
    const acts = [...run('2026-09-13', 3), { date: '2026-09-08' }];
    expect(recCurrentStreak(acts, '2026-09-13')).toBe(3);
  });

  it('is zero once two days have been missed', () => {
    expect(recCurrentStreak(run('2026-09-11', 10), '2026-09-13')).toBe(0);
  });

  // The regression this function exists for: the loop it replaced carried an
  // `if(k>400)break` ceiling, so a 2,365-day streak reported 401 while the
  // longest-streak figure next to it reported 2,365.
  it('does not cap a long streak at 401 days', () => {
    expect(recCurrentStreak(run('2026-09-12', 2365), '2026-09-13')).toBe(2365);
  });

  it('agrees with recLongestStreak when the longest streak is the current one', () => {
    const acts = run('2026-09-12', 500);
    const longest = recLongestStreak(acts);
    expect(recCurrentStreak(acts, '2026-09-13')).toBe(longest.len);
  });

  it('counts a day once however many activities it holds', () => {
    const acts = [...run('2026-09-13', 3), { date: '2026-09-13' }, { date: '2026-09-12' }];
    expect(recCurrentStreak(acts, '2026-09-13')).toBe(3);
  });

  it('is zero with nothing logged', () => {
    expect(recCurrentStreak([], '2026-09-13')).toBe(0);
  });
});

// ── ROLLING WEEKLY SERIES ─────────────────────────────────────────────────────
// Both hero charts on the Summary tab are this function with a different `pick`.
// It replaced an inline copy inside renderLoad, so these also pin the behaviour
// that chart had before the extraction.

describe('rollingWeekly', () => {
  const hours = (a) => (a.mt || 0) / 3600;
  const dist = (a) => a.dist_mi || 0;
  const day = (from, n) => {
    const d = new Date(from + 'T12:00:00');
    d.setDate(d.getDate() - n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  it('totals the trailing seven days into the acute series', () => {
    const acts = [0, 1, 2].map((n) => ({ date: day('2026-09-13', n), mt: 3600 }));
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    expect(r.latest.acute).toBe(3);
  });

  it('puts the 28-day average on the same weekly scale as the 7-day total', () => {
    const acts = Array.from({ length: 28 }, (_, n) => ({ date: day('2026-09-13', n), mt: 3600 }));
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    expect(r.latest.acute).toBe(7);     // 7 days x 1h
    // An hour a day is 7h/week however the 28 days are weighted — the weighting
    // changes how bumps are spread, never the level of a steady input.
    expect(r.latest.chronic).toBe(7);
  });

  it('weights the 28 days heaviest in the middle and lightly at both ends', () => {
    expect(CHRONIC_WEIGHTS).toHaveLength(CHRONIC_DAYS);
    const mid = Math.floor(CHRONIC_DAYS / 2);
    expect(CHRONIC_WEIGHTS[mid]).toBeGreaterThan(CHRONIC_WEIGHTS[0] * 10);
    expect(CHRONIC_WEIGHTS[mid]).toBeGreaterThan(CHRONIC_WEIGHTS[CHRONIC_DAYS - 1] * 10);
    // Symmetric, which is what keeps the centre of mass at 13.5 days — the same
    // place a flat 28-day average sits. Front-loading the weights would smooth
    // nothing and make the line jumpier; back-loading would just add lag.
    for (let k = 0; k < CHRONIC_DAYS; k++) {
      expect(CHRONIC_WEIGHTS[k]).toBeCloseTo(CHRONIC_WEIGHTS[CHRONIC_DAYS - 1 - k], 10);
    }
    const total = CHRONIC_WEIGHTS.reduce((s, v) => s + v, 0);
    const com = CHRONIC_WEIGHTS.reduce((s, v, k) => s + v * k, 0) / total;
    expect(com).toBeCloseTo((CHRONIC_DAYS - 1) / 2, 6);
  });

  it('does not step the 28-day line up and down around one big day', () => {
    // The whole point. A flat 28-day average moves by value/4 the day a session
    // lands and by the same amount AGAIN 28 days later, when it drops out of the
    // window — a visible drop on a day with nothing logged, caused by the filter.
    const acts = [{ date: day('2026-09-13', 40), mt: 8 * 3600 }];
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });

    let worst = 0;
    for (let i = 1; i < r.chronic.length; i++) {
      worst = Math.max(worst, Math.abs(r.chronic[i] - r.chronic[i - 1]));
    }
    // A flat average would post two 2.00 h/wk steps for this single 8-hour day.
    expect(worst).toBeLessThan(0.6);

    // It still carries the full weight of that session through the window.
    expect(Math.max(...r.chronic)).toBeGreaterThan(3);
    // And every point is a real weighted average — never negative, never beyond
    // what the day itself was worth on a weekly scale.
    expect(Math.min(...r.chronic)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...r.chronic)).toBeLessThanOrEqual(8 * 7);
  });

  it('is smoother than the flat average it replaced, on the same data', () => {
    // Four sessions a week, one of them long — the shape that made the old line
    // look almost as busy as the raw data.
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const acts = [];
    for (let n = 0; n < 200; n++) {
      if (rnd() < 0.4) continue;
      // A spread of session lengths rather than two fixed ones: real weeks are
      // uneven, and it is the unevenness the old line was passing straight through.
      acts.push({ date: day('2026-09-13', n), mt: (rnd() < 0.15 ? 3 + rnd() * 2 : 0.5 + rnd() * 1.5) * 3600 });
    }
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    const series = r.chronic.slice(-200);

    // The same series under a flat 28-day average, for comparison.
    const byDay = {};
    acts.forEach((a) => { byDay[a.date] = (byDay[a.date] || 0) + a.mt / 3600; });
    const flat = r.labels.slice(-200).map((lab) => {
      const ms = new Date(lab + 'T12:00:00').getTime();
      let t = 0;
      for (let k = 0; k < 28; k++) {
        const d = new Date(ms - k * 86400000);
        t += byDay[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] || 0;
      }
      return t / 4;
    });

    const rough = (s) => s.slice(1).reduce((t, v, i) => t + Math.abs(v - s[i]), 0) / (s.length - 1);
    const turns = (s) => {
      let n = 0;
      for (let i = 2; i < s.length; i++) {
        const a = s[i - 1] - s[i - 2], b = s[i] - s[i - 1];
        if (Math.abs(a) > 1e-9 && Math.abs(b) > 1e-9 && Math.sign(a) !== Math.sign(b)) n++;
      }
      return n;
    };
    // Direction changes are the honest measure of "messy", and the steadier of the
    // two: across a range of seeds this lands between 0.12x and 0.39x of the flat
    // average, while the roughness ratio swings with how the random draw falls.
    // Both are 1.0 if the weighting is ever flattened back out, so this test bites.
    expect(turns(series)).toBeLessThan(turns(flat) * 0.5);
    expect(rough(series)).toBeLessThan(rough(flat) * 0.85);
    // Smoother, not lower: the two describe the same training at the same level.
    const mean = (s) => s.reduce((a, b) => a + b, 0) / s.length;
    expect(mean(series)).toBeCloseTo(mean(flat), 0);
  });

  it('drops activities older than the window out of the acute total', () => {
    const acts = [{ date: day('2026-09-13', 0), mt: 3600 }, { date: day('2026-09-13', 10), mt: 36000 }];
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    expect(r.latest.acute).toBe(1);
  });

  it('counts days from before the window towards the first plotted average', () => {
    // The first label is 364 days back; an activity the day before it must still
    // reach the 28-day average there, or the line ramps up from a false zero.
    const acts = [{ date: day('2026-09-13', 364), mt: 3600 }];
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    expect(r.chronic[0]).toBeGreaterThan(0);
  });

  it('returns whatever unit pick returns, so one function serves both charts', () => {
    const acts = [{ date: '2026-09-13', mt: 7200, dist_mi: 25 }];
    const opts = { today: '2026-09-13', scope: 'All' };
    expect(rollingWeekly(acts, hours, opts).latest.acute).toBe(2);
    expect(rollingWeekly(acts, dist, opts).latest.acute).toBe(25);
  });

  it('spans a year for all-time, a year plus a base for a calendar year', () => {
    const o = { today: '2026-09-13' };
    expect(rollingWeekly([], hours, { ...o, scope: 'All' }).span).toBe(365);
    expect(rollingWeekly([], hours, { ...o, scope: '2026' }).span).toBe(370);
  });

  it('gives a rolling scope its own length plus the 28-day base behind it', () => {
    const o = { today: '2026-09-13' };
    expect(rollingWeekly([], hours, { ...o, scope: '30d' }).span).toBe(58);
    expect(rollingWeekly([], hours, { ...o, scope: '90d' }).span).toBe(118);
  });

  it('ends a past year on its own last day, not on today', () => {
    const o = { today: '2026-09-13' };
    expect(rollingWeekly([], hours, { ...o, scope: '2024' }).end).toBe('2024-12-31');
    // The current year still ends today — 31 December has not happened yet.
    expect(rollingWeekly([], hours, { ...o, scope: '2026' }).end).toBe('2026-09-13');
    expect(rollingWeekly([], hours, { ...o, scope: 'All' }).end).toBe('2026-09-13');
  });

  it('reports whether anything falls inside the window at all', () => {
    const o = { today: '2026-09-13', scope: 'All' };
    expect(rollingWeekly([{ date: '2026-09-01', mt: 60 }], hours, o).hasData).toBe(true);
    expect(rollingWeekly([{ date: '2019-01-01', mt: 60 }], hours, o).hasData).toBe(false);
    expect(rollingWeekly([], hours, o).hasData).toBe(false);
  });

  it('reports the biggest week in the window', () => {
    const acts = [{ date: '2026-09-13', mt: 3600 }, { date: '2026-05-01', mt: 36000 }];
    const r = rollingWeekly(acts, hours, { today: '2026-09-13', scope: 'All' });
    expect(r.peak).toBe(10);
  });

  it('produces one label per day with no repeats or gaps across a clock change', () => {
    // 2026-03-29 is the UK spring change. Stepping in fixed 24h from midnight
    // would repeat or skip a date here; the noon anchor is what prevents it.
    const r = rollingWeekly([], hours, { today: '2026-04-05', scope: 'All' });
    expect(new Set(r.labels).size).toBe(r.labels.length);
    expect(r.labels.length).toBe(365);
    const i = r.labels.indexOf('2026-03-28');
    expect(r.labels[i + 1]).toBe('2026-03-29');
    expect(r.labels[i + 2]).toBe('2026-03-30');
  });

  it('survives an empty history without throwing', () => {
    const r = rollingWeekly([], hours, { today: '2026-09-13', scope: 'All' });
    expect(r.latest.acute).toBe(0);
    expect(r.peak).toBe(0);
  });
});

// ── THE CALENDAR WEEK ─────────────────────────────────────────────────────────
// The figure under "This week" is the week you are standing in, not a rolling
// seven days. The two only agree on a Sunday night, and the difference is most of
// the point: a Monday you have not trained has to read zero.

describe('weekStartISO', () => {
  it('returns the Monday of the week containing the date', () => {
    expect(weekStartISO('2026-09-14')).toBe('2026-09-14');   // a Monday is its own start
    expect(weekStartISO('2026-09-16')).toBe('2026-09-14');   // Wednesday
    expect(weekStartISO('2026-09-20')).toBe('2026-09-14');   // Sunday still belongs to it
  });

  it('treats Sunday as the end of a week, never the start of one', () => {
    // What this guards: getDay() numbers Sunday 0, so the obvious arithmetic rolls
    // Sunday forward into a week that has not begun and loses six days of training.
    expect(weekStartISO('2026-09-13')).toBe('2026-09-07');
  });
});

describe('calendarWeek', () => {
  const hours = (a) => (a.mt || 0) / 3600;
  const on = (date, h) => ({ date, mt: h * 3600 });

  it('reads zero on a Monday you have not trained, however full the week before', () => {
    // The reason the function exists. Seven straight days of training, every one of
    // them last week: a rolling window still calls that a full week.
    const acts = ['2026-09-07', '2026-09-08', '2026-09-09', '2026-09-10',
                  '2026-09-11', '2026-09-12', '2026-09-13'].map((d) => on(d, 1));
    const cw = calendarWeek(acts, hours, { today: '2026-09-14' });
    expect(cw.total).toBe(0);
    expect(cw.elapsed).toBe(1);
    expect(cw.weekStart).toBe('2026-09-14');
    // Same data, same day, rolling: six hours still inside the trailing window.
    expect(rollingWeekly(acts, hours, { today: '2026-09-14', scope: 'All' }).latest.acute).toBe(6);
  });

  it('totals Monday to today and stops there', () => {
    const acts = [on('2026-09-14', 1), on('2026-09-15', 2), on('2026-09-16', 3), on('2026-09-17', 9)];
    const cw = calendarWeek(acts, hours, { today: '2026-09-16' });
    expect(cw.total).toBe(6);          // Thursday's nine hours have not happened yet
    expect(cw.elapsed).toBe(3);
    expect(cw.complete).toBe(false);
  });

  it('counts Monday as day one and Sunday as day seven', () => {
    expect(calendarWeek([], hours, { today: '2026-09-14' }).elapsed).toBe(1);
    expect(calendarWeek([], hours, { today: '2026-09-20' }).elapsed).toBe(7);
    expect(calendarWeek([], hours, { today: '2026-09-20' }).complete).toBe(true);
    expect(calendarWeek([], hours, { today: '2026-09-14' }).complete).toBe(false);
  });

  it('measures against the same slice of earlier weeks, not against whole ones', () => {
    // Two hours every Monday for four weeks, plus a six-hour Saturday in each. A
    // whole-week base would hold Monday morning against all eight hours and call
    // it a 75% shortfall every week of the year.
    const acts = ['2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07'].map((d) => on(d, 2))
      .concat(['2026-08-22', '2026-08-29', '2026-09-05', '2026-09-12'].map((d) => on(d, 6)));

    const cw = calendarWeek(acts.concat([on('2026-09-14', 2)]), hours, { today: '2026-09-14' });
    expect(cw.total).toBe(2);
    expect(cw.pace).toBe(2);           // one Monday against four Mondays
    expect(cw.ratio).toBe(1);          // on pace, which is the truth of it
    expect(cw.fullWeek).toBe(8);       // the whole-week figure is still there to be used
  });

  it('lets empty weeks drag the base down, because they are real weeks', () => {
    // Trained one week in four. Averaging over "the weeks you trained" would
    // compare you against your good weeks only and call a normal week a collapse.
    const cw = calendarWeek([on('2026-09-07', 4)], hours, { today: '2026-09-14' });
    expect(cw.pace).toBe(1);
  });

  it('marks the rest of the week as not yet happened', () => {
    const cw = calendarWeek([on('2026-09-14', 1)], hours, { today: '2026-09-15' });
    expect(cw.days).toHaveLength(7);
    expect(cw.days.map((d) => d.future)).toEqual([false, false, true, true, true, true, true]);
    expect(cw.days[0].date).toBe('2026-09-14');
    expect(cw.days[0].value).toBe(1);
  });

  it('reports no ratio at all rather than a wrong one when there is no base', () => {
    const cw = calendarWeek([on('2026-09-14', 3)], hours, { today: '2026-09-14' });
    expect(cw.pace).toBe(0);
    expect(cw.ratio).toBe(0);          // the caller shows nothing on a zero base
  });

  it('survives an empty history without throwing', () => {
    const cw = calendarWeek([], hours, { today: '2026-09-16' });
    expect(cw.total).toBe(0);
    expect(cw.pace).toBe(0);
    expect(cw.days).toHaveLength(7);
  });
});

describe('weeklyTotals', () => {
  const hours = (a) => (a.mt || 0) / 3600;
  const on = (date, h) => ({ date, mt: h * 3600 });

  it('puts this week last and the oldest week first', () => {
    // Wednesday 16 September 2026; the week began on Monday the 14th.
    const acts = [on('2026-09-14', 1), on('2026-09-16', 2), on('2026-09-13', 4), on('2026-09-07', 3)];
    const t = weeklyTotals(acts, hours, { today: '2026-09-16', weeks: 3 });
    expect(t).toEqual([0, 7, 3]);   // 31 Aug–6 Sep, 7–13 Sep (4 + 3), 14 Sep onwards (1 + 2)
  });

  it('treats Sunday as the end of the week it belongs to, not the start of the next', () => {
    const t = weeklyTotals([on('2026-09-13', 5)], hours, { today: '2026-09-14', weeks: 2 });
    expect(t).toEqual([5, 0]);
  });

  it('drops anything older than the window and anything after this week', () => {
    const acts = [on('2026-06-01', 9), on('2026-09-25', 9), on('2026-09-15', 1)];
    const t = weeklyTotals(acts, hours, { today: '2026-09-16', weeks: 12 });
    expect(t.reduce((a, b) => a + b, 0)).toBe(1);
    expect(t).toHaveLength(12);
  });

  it('returns zeros, not NaNs, for an empty history', () => {
    expect(weeklyTotals([], hours, { today: '2026-09-16', weeks: 4 })).toEqual([0, 0, 0, 0]);
  });
});

describe('ratioBand', () => {
  it('names each band of acute against chronic', () => {
    expect(ratioBand(1.8).word).toBe('stepping up hard');
    expect(ratioBand(1.4).word).toBe('building');
    expect(ratioBand(1.0).word).toBe('steady');
    expect(ratioBand(0.7).word).toBe('easing off');
    expect(ratioBand(0.4).word).toBe('backing off');
  });

  it('puts the boundaries where the thresholds say, not one side out', () => {
    expect(ratioBand(1.5).word).toBe('building');   // > 1.5, not >=
    expect(ratioBand(1.3).word).toBe('steady');
    expect(ratioBand(0.8).word).toBe('steady');
    expect(ratioBand(0.6).word).toBe('easing off');
  });

  it('carries a tone so both hero figures colour the same way', () => {
    expect(ratioBand(1.8).tone).toBe('danger');
    expect(ratioBand(1.0).tone).toBe('good');
    expect(ratioBand(0.5).tone).toBe('warn');
  });
});

// ── SCOPE PERIODS ─────────────────────────────────────────────────────────────

describe('rolling periods', () => {
  it('counts the window inclusively, ending today', () => {
    expect(periodStart('30d', '2026-09-13')).toBe('2026-08-15');
    expect(periodStart('90d', '2026-09-13')).toBe('2026-06-16');
    expect(periodStart('12m', '2026-09-13')).toBe('2025-09-14');
  });

  it('includes both ends of the window and nothing outside it', () => {
    expect(scopeIncludes('2026-09-13', '30d', '2026-09-13')).toBe(true);
    expect(scopeIncludes('2026-08-15', '30d', '2026-09-13')).toBe(true);
    expect(scopeIncludes('2026-08-14', '30d', '2026-09-13')).toBe(false);
  });

  it('excludes a future-dated activity from a rolling window', () => {
    expect(scopeIncludes('2026-09-14', '30d', '2026-09-13')).toBe(false);
  });

  it('nests, so a shorter window never holds more than a longer one', () => {
    const d = '2026-07-01';
    expect(scopeIncludes(d, '30d', '2026-09-13')).toBe(false);
    expect(scopeIncludes(d, '90d', '2026-09-13')).toBe(true);
    expect(scopeIncludes(d, '12m', '2026-09-13')).toBe(true);
  });

  it('keeps year and all-time scopes working exactly as before', () => {
    expect(scopeIncludes('2025-06-01', 'All', '2026-09-13')).toBe(true);
    expect(scopeIncludes('2025-06-01', '2025', '2026-09-13')).toBe(true);
    expect(scopeIncludes('2025-06-01', '2026', '2026-09-13')).toBe(false);
  });

  it('shows everything rather than nothing for a token it does not know', () => {
    // A stale URL must not render an empty dashboard with no explanation.
    expect(scopeIncludes('2020-01-01', 'nonsense', '2026-09-13')).toBe(true);
  });

  it('tells years and rolling windows apart', () => {
    expect(isYearScope('2026')).toBe(true);
    expect(isYearScope('30d')).toBe(false);
    expect(isYearScope('All')).toBe(false);
    expect(isRollingScope('30d')).toBe(true);
    expect(isRollingScope('2026')).toBe(false);
  });

  it('labels each scope for the chip and the scope line', () => {
    expect(periodLabel('All')).toBe('All time');
    expect(periodLabel('2026')).toBe('2026');
    expect(periodLabel('90d')).toBe('Last 90 days');
    expect(periodPhrase('2026')).toBe('in 2026');
    expect(periodPhrase('30d')).toBe('in the last 30 days');
    expect(periodPhrase('All')).toBe('across your whole history');
  });

  it('accepts only scopes the UI can actually produce', () => {
    ['All', '2026', '30d', '90d', '12m'].forEach((v) => expect(isValidScope(v)).toBe(true));
    ['', 'yesterday', '20266', '7d', null].forEach((v) => expect(isValidScope(v)).toBe(false));
  });

  it('reads today in local time, not UTC', () => {
    // A UTC read would roll over at 1am BST and shift the window by a day.
    const t = todayISO();
    expect(t).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const local = new Date();
    expect(t).toBe(
      `${local.getFullYear()}-${String(local.getMonth() + 1).padStart(2, '0')}-${String(local.getDate()).padStart(2, '0')}`
    );
  });
});

describe('extractPartners', () => {
  it('reads the names after a w/ marker', () => {
    expect(extractPartners('Morning ride w/ Dave')).toEqual(['Dave']);
  });

  it('splits on commas, ampersands and the word and', () => {
    expect(extractPartners('Ride w/ Dave, Sarah & Tom')).toEqual(['Dave', 'Sarah', 'Tom']);
    expect(extractPartners('Ride w/ Dave and Sarah')).toEqual(['Dave', 'Sarah']);
  });

  it('cuts a trailing note off the last name', () => {
    expect(extractPartners('Ride w/ Dave - hilly one')).toEqual(['Dave']);
  });

  it('returns nothing when there is no marker', () => {
    expect(extractPartners('Morning ride')).toEqual([]);
    expect(extractPartners('')).toEqual([]);
    expect(extractPartners(null)).toEqual([]);
  });

  it('drops single characters and runaway strings', () => {
    expect(extractPartners('Ride w/ D')).toEqual([]);
    expect(extractPartners('Ride w/ ' + 'x'.repeat(40))).toEqual([]);
  });
});

describe('socCanon / socInitials', () => {
  it('folds case, accents and punctuation so one person is one person', () => {
    expect(socCanon("Siobhán O'Brien")).toBe('siobhan obrien');
    expect(socCanon('Dave')).toBe(socCanon('  dave  '));
  });

  it('strips emoji out of a Strava display name', () => {
    expect(socCanon('Dave 🚴')).toBe('dave');
  });

  it('takes at most two initials', () => {
    expect(socInitials('Dave Smith')).toBe('DS');
    expect(socInitials('Dave Michael Smith')).toBe('DM');
    expect(socInitials('Dave')).toBe('D');
  });
});

describe('gearKey / gearSlug', () => {
  it('reduces a gear name to a comparable key', () => {
    expect(gearKey('Canyon Ultimate CF SL 8')).toBe('canyonultimatecfsl8');
    expect(gearKey('Canyon-Ultimate')).toBe(gearKey('Canyon Ultimate'));
  });

  it('makes a filename-safe slug without leading or trailing dashes', () => {
    expect(gearSlug('Canyon Ultimate CF SL 8')).toBe('canyon-ultimate-cf-sl-8');
    expect(gearSlug("Rapha's Shoes!")).toBe('raphas-shoes');
    expect(gearSlug('  spaced  out  ')).toBe('spaced-out');
  });
});

describe('small formatters', () => {
  it('groups and rounds numbers, with a dash for nothing', () => {
    expect(fmtNum(1234.6)).toBe('1,235');
    expect(fmtNum(0)).toBe('0');
    expect(fmtNum(null)).toBe('—');
    expect(fmtCal(2500)).toBe('2,500');
    expect(fmtCal(0)).toBe('—');
  });

  it('honours the requested decimal places', () => {
    expect(chipNum(1234.56, 1)).toBe('1,234.6');
    expect(chipNum(1234.56)).toBe('1,235');
  });

  // Its only caller passes a weekly-hours figure from toFixed(1), so the domain is
  // roughly 0.0–30.0. The trailing non-digit guard is what keeps "18.2" on "an"
  // while leaving "180" alone — irrelevant for hours-per-week, and the reason this
  // is not a general-purpose article picker.
  it('picks the article by how the number is said, not how it is spelled', () => {
    expect(artFor('8.0')).toBe('an');
    expect(artFor('11.5')).toBe('an');
    expect(artFor('18.2')).toBe('an');
    expect(artFor(8)).toBe('an');
    expect(artFor('1.0')).toBe('a');
    expect(artFor('12.0')).toBe('a');
    expect(artFor('9.5')).toBe('a');
    // Documented limit, not an endorsement: a number that merely starts 8/11/18
    // and carries on in digits falls through to "a".
    expect(artFor('80.0')).toBe('a');
  });

  it('reports the current distance unit', () => {
    miles();
    expect(distUnit()).toBe('mi');
    km();
    expect(distUnit()).toBe('km');
  });
});

// ── TRAINING MONOTONY ───────────────────────────────────────────────────────────
// The point of monotony is that it separates two weeks a total cannot: the same
// hours spread evenly and the same hours in two sessions. These tests are built
// around exactly that pair.

describe('weeklyLoadStats', () => {
  const hours = (a) => (a.mt || 0) / 3600;
  // 2026-09-14 is a Monday, so a week built from it lines up with the Monday-start
  // weeks the function uses and nothing straddles a boundary.
  const MON = '2026-09-14';
  const day = (n) => {
    const d = new Date(MON + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // A week of equal days, and a week of the same total in two sessions.
  const evenWeek = Array.from({ length: 7 }, (_, n) => ({ date: day(n), mt: 3600 }));
  const spikyWeek = [{ date: day(0), mt: 3.5 * 3600 }, { date: day(3), mt: 3.5 * 3600 }];
  const opts = { end: day(6) };

  it('scores a week of identical days at the cap, because its spread is zero', () => {
    const [w] = weeklyLoadStats(evenWeek, hours, opts);
    expect(w.total).toBe(7);
    expect(w.sd).toBe(0);
    expect(w.monotony).toBe(MONOTONY_CAP);
  });

  it('separates two weeks a total cannot tell apart', () => {
    const [even] = weeklyLoadStats(evenWeek, hours, opts);
    const [spiky] = weeklyLoadStats(spikyWeek, hours, opts);
    expect(even.total).toBe(spiky.total);          // identical volume
    expect(spiky.monotony).toBeLessThan(even.monotony);
    expect(spiky.strain).toBeLessThan(even.strain);
  });

  it('counts rest days as zeros, which is what creates the spread', () => {
    const [w] = weeklyLoadStats(spikyWeek, hours, opts);
    expect(w.days).toBe(2);
    expect(w.mean).toBeCloseTo(1, 6);             // 7 hours over SEVEN days, not two
    // [3.5,0,0,3.5,0,0,0] against a mean of 1: squared deviations are 2.5^2 twice
    // and 1^2 five times, so sd = sqrt(17.5/7) = sqrt(2.5).
    expect(w.sd).toBeCloseTo(Math.sqrt(2.5), 2);
    expect(w.monotony).toBeCloseTo(1 / Math.sqrt(2.5), 2);
  });

  it('reports strain as the week total times its monotony', () => {
    const [w] = weeklyLoadStats(spikyWeek, hours, opts);
    expect(w.strain).toBeCloseTo(w.total * w.monotony, 1);
  });

  it('skips a week with nothing in it rather than dividing by zero', () => {
    // Two weeks apart, so the week between them is empty.
    const acts = [{ date: day(0), mt: 3600 }, { date: day(14), mt: 3600 }];
    const out = weeklyLoadStats(acts, hours, { end: day(20) });
    expect(out).toHaveLength(2);
    expect(out.every((w) => w.total > 0)).toBe(true);
  });

  it('leaves out the week still in progress', () => {
    // Ending mid-week, the later days are zeros that have not happened yet — which
    // would otherwise score as the most varied week of the year.
    const acts = Array.from({ length: 10 }, (_, n) => ({ date: day(n), mt: 3600 }));
    const out = weeklyLoadStats(acts, hours, { end: day(9) });
    expect(out).toHaveLength(1);
    expect(out[0].week).toBe(day(0));
  });

  it('returns nothing at all for no activities', () => {
    expect(weeklyLoadStats([], hours, opts)).toEqual([]);
    expect(weeklyLoadStats(null, hours, opts)).toEqual([]);
  });
});

// ── YEAR-END PROJECTION ──────────────────────────────────────────────────────
// The dial runs from this year's own rate to the last week's. The tests are built
// around making each end wrong so the other can be seen to be right.

describe('yearEndProjection', () => {
  // A year of exactly 1 a day is the easiest thing to reason about: any rate carried
  // forward lands on the number of days in the year.
  const flat = (n, v = 1) => { const a = new Array(n + 1).fill(0); for (let d = 1; d <= n; d++) a[d] = v; return a; };

  it('projects a perfectly steady year onto its own total, whatever the dial says', () => {
    for (const mix of [0, 0.5, 1]) {
      const r = yearEndProjection({ 2026: flat(365) }, '2026', 200, mix);
      expect(r.ytd).toBe(200);
      expect(r.projected).toBeCloseTo(365, 6);
    }
  });

  it('reads the whole year so far at the left and the last seven days at the right', () => {
    expect(projectionWindow(0, 257)).toBe(257);
    expect(projectionWindow(1, 257)).toBe(PROJ_WINDOW_MIN);
    // Halfway is the geometric middle — about six weeks on day 257, not four months.
    const mid = projectionWindow(0.5, 257);
    expect(mid).toBeGreaterThan(35);
    expect(mid).toBeLessThan(50);
    // Early in January there is nothing longer than the year to read.
    expect(projectionWindow(0, 4)).toBe(PROJ_WINDOW_MIN);
  });

  it('lets the right end see a stop that the left end cannot', () => {
    // Trained daily to day 170, then nothing for a month.
    const stopped = flat(365); for (let d = 171; d <= 200; d++) stopped[d] = 0;
    const daily = { 2026: stopped };
    const week = yearEndProjection(daily, '2026', 200, 1);
    const year = yearEndProjection(daily, '2026', 200, 0);
    // Nothing in the last seven days, so the right end adds nothing at all.
    expect(week.projected).toBeCloseTo(week.ytd, 6);
    // The whole-year rate still remembers May and carries it on.
    expect(year.projected).toBeGreaterThan(week.projected * 1.5);
    expect(year.projected).toBeCloseTo(170 + (170 / 200) * 165, 6);
  });

  it('lets the left end see a year the right end cannot', () => {
    // A quiet year with one huge final week: the right end promises fifty-two of them.
    const spike = flat(365, 0.2); for (let d = 194; d <= 200; d++) spike[d] = 5;
    const daily = { 2026: spike };
    const week = yearEndProjection(daily, '2026', 200, 1);
    const year = yearEndProjection(daily, '2026', 200, 0);
    expect(week.projected).toBeGreaterThan(year.projected * 3);
  });

  it('moves monotonically between the two ends', () => {
    const stopped = flat(365); for (let d = 171; d <= 200; d++) stopped[d] = 0;
    const at = (m) => yearEndProjection({ 2026: stopped }, '2026', 200, m).projected;
    const steps = [0, 0.25, 0.5, 0.75, 1].map(at);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeLessThanOrEqual(steps[i - 1] + 1e-6);
    expect(steps[0]).toBeGreaterThan(steps[steps.length - 1]);
  });

  it('reports both ends so the spread between them can be shown', () => {
    const stopped = flat(365); for (let d = 171; d <= 200; d++) stopped[d] = 0;
    const r = yearEndProjection({ 2026: stopped }, '2026', 200, 0.5);
    expect(r.yearRate).toBe(yearEndProjection({ 2026: stopped }, '2026', 200, 0).projected);
    expect(r.weekRate).toBe(yearEndProjection({ 2026: stopped }, '2026', 200, 1).projected);
    expect(r.projected).toBeLessThanOrEqual(r.yearRate);
    expect(r.projected).toBeGreaterThanOrEqual(r.weekRate);
    expect(r.wholeYear).toBe(false);
    expect(yearEndProjection({ 2026: stopped }, '2026', 200, 0).wholeYear).toBe(true);
  });

  it('draws a straight path from today to the projection', () => {
    const r = yearEndProjection({ 2026: flat(365) }, '2026', 200, 0.5);
    expect(r.path[200]).toBeCloseTo(r.ytd, 1);
    expect(r.path[365]).toBeCloseTo(r.projected, 1);
    expect(r.path[100]).toBeNull();                      // nothing drawn over the past
    const mid = r.ytd + (r.projected - r.ytd) * (280 - 200) / (365 - 200);
    expect(r.path[280]).toBeCloseTo(mid, 1);
  });

  it('consults no other year', () => {
    const cur = flat(365); for (let d = 171; d <= 200; d++) cur[d] = 0;
    const alone = yearEndProjection({ 2026: cur }, '2026', 200, 0.5);
    const withOthers = yearEndProjection({ 2026: cur, 2025: flat(365, 9), 2024: flat(366, 0.1) }, '2026', 200, 0.5);
    expect(withOthers.projected).toBe(alone.projected);
  });

  it('accepts the app\'s 367-slot day arrays as well as exact-length ones', () => {
    const loose = (v) => { const a = new Array(367).fill(0); for (let d = 1; d <= 365; d++) a[d] = v; return a; };
    const tight = yearEndProjection({ 2026: flat(365) }, '2026', 200, 0.5);
    const padded = yearEndProjection({ 2026: loose(1) }, '2026', 200, 0.5);
    expect(padded.projected).toBeCloseTo(tight.projected, 6);
  });

  it('knows which years have 366 days', () => {
    expect(daysInYear('2024')).toBe(366);
    expect(daysInYear('2026')).toBe(365);
    expect(daysInYear('2000')).toBe(366);
    expect(daysInYear('1900')).toBe(365);
  });
});

// ── THE CALENDAR MONTH AND YEAR ──────────────────────────────────────────────
// The week's arithmetic one size up. The tests mirror calendarWeek's: the slice stops
// at today, the base is the same slice of earlier periods, and a slice never runs past
// the end of a shorter month into the next one.

describe('calendarPeriod', () => {
  const hours = (a) => (a.mt || 0) / 3600;
  const on = (date, h) => ({ date, mt: h * 3600 });

  it('hands the week to calendarWeek, under the shared names', () => {
    const acts = [on('2026-09-14', 1), on('2026-09-15', 2)];
    const cp = calendarPeriod(acts, hours, { today: '2026-09-15', unit: 'week' });
    const cw = calendarWeek(acts, hours, { today: '2026-09-15' });
    expect(cp.total).toBe(cw.total);
    expect(cp.start).toBe(cw.weekStart);
    expect(cp.length).toBe(7);
    expect(cp.unit).toBe('week');
    expect(cp.fullPeriod).toBe(cw.fullWeek);
  });

  it('totals the month from the 1st to today and stops there', () => {
    const acts = [on('2026-09-01', 1), on('2026-09-10', 2), on('2026-09-14', 3), on('2026-09-20', 9)];
    const cp = calendarPeriod(acts, hours, { today: '2026-09-14', unit: 'month' });
    expect(cp.total).toBe(6);
    expect(cp.elapsed).toBe(14);
    expect(cp.start).toBe('2026-09-01');
    expect(cp.length).toBe(30);
    expect(cp.complete).toBe(false);
  });

  it('measures a month against the same slice of the three before it', () => {
    // Two hours on the 3rd and ten on the 25th of each of the last three months. By
    // the 14th an average month has done two hours, not twelve.
    const acts = [];
    ['2026-06', '2026-07', '2026-08'].forEach((m) => { acts.push(on(m + '-03', 2), on(m + '-25', 10)); });
    acts.push(on('2026-09-03', 4));
    const cp = calendarPeriod(acts, hours, { today: '2026-09-14', unit: 'month' });
    expect(cp.total).toBe(4);
    expect(cp.pace).toBe(2);
    expect(cp.fullPeriod).toBe(12);
    expect(cp.ratio).toBe(2);
    expect(cp.prior).toHaveLength(3);
    expect(cp.prior[0].start).toBe('2026-08-01');
    expect(cp.prior[2].start).toBe('2026-06-01');
  });

  it('never lets a 31-day slice reach past a shorter month', () => {
    // 31 March against February: the slice is the whole of February, and 1 March's
    // seven hours belong to March, not to a 31-day February.
    const acts = [on('2026-02-28', 5), on('2026-03-01', 7)];
    const cp = calendarPeriod(acts, hours, { today: '2026-03-31', unit: 'month' });
    expect(cp.elapsed).toBe(31);
    expect(cp.total).toBe(7);
    expect(cp.prior[0].start).toBe('2026-02-01');
    expect(cp.prior[0].toDate).toBe(5);
    expect(cp.prior[0].full).toBe(5);
  });

  it('reads the year from 1 January against the same day-count of earlier years', () => {
    const acts = [on('2025-01-10', 3), on('2025-12-25', 9), on('2024-01-05', 1), on('2024-11-01', 4), on('2026-01-02', 2)];
    const cp = calendarPeriod(acts, hours, { today: '2026-03-01', unit: 'year' });   // day 60
    expect(cp.total).toBe(2);
    expect(cp.elapsed).toBe(60);
    expect(cp.length).toBe(365);
    // 2025 and 2024 to day 60 are 3 and 1; 2023 is empty and counts, as an empty week does.
    expect(cp.pace).toBeCloseTo((3 + 1 + 0) / 3, 6);
    expect(cp.fullPeriod).toBeCloseTo((12 + 5 + 0) / 3, 6);
  });

  it('is complete on the last day of the period', () => {
    expect(calendarPeriod([], hours, { today: '2026-09-30', unit: 'month' }).complete).toBe(true);
    expect(calendarPeriod([], hours, { today: '2026-09-29', unit: 'month' }).complete).toBe(false);
    expect(calendarPeriod([], hours, { today: '2026-12-31', unit: 'year' }).complete).toBe(true);
    expect(calendarPeriod([], hours, { today: '2026-12-30', unit: 'year' }).complete).toBe(false);
  });

  it('knows where periods start and how long they are', () => {
    expect(periodStartISO('2026-09-14', 'month')).toBe('2026-09-01');
    expect(periodStartISO('2026-09-14', 'year')).toBe('2026-01-01');
    expect(periodStartISO('2026-09-16', 'week')).toBe('2026-09-14');
    expect(periodLength('2026-02-01', 'month')).toBe(28);
    expect(periodLength('2024-02-01', 'month')).toBe(29);
    expect(periodLength('2024-01-01', 'year')).toBe(366);
    expect(PERIOD_BASE.month).toBe(3);
    expect(PERIOD_BASE.year).toBe(3);
  });
});

describe('periodTotals', () => {
  const miles = (a) => a.dist_mi || 0;

  it('gives the last 24 months oldest first, the current one marked unfinished', () => {
    const acts = [{ date: '2026-09-03', dist_mi: 10 }, { date: '2026-08-20', dist_mi: 5 },
                  { date: '2024-10-01', dist_mi: 99 }, { date: '2024-09-15', dist_mi: 1 }];
    const t = periodTotals(acts, miles, { today: '2026-09-14', unit: 'month' });
    expect(t).toHaveLength(24);
    expect(t[0].key).toBe('2024-10');
    expect(t[0].value).toBe(99);
    expect(t[23].key).toBe('2026-09');
    expect(t[23].value).toBe(10);
    expect(t[23].partial).toBe(true);
    expect(t[22].value).toBe(5);
    expect(t[22].partial).toBe(false);
    expect(t.find((p) => p.key === '2024-09')).toBeUndefined();   // outside the window
  });

  it('gives every year from the first activity, the current one unfinished', () => {
    const acts = [{ date: '2023-06-01', dist_mi: 1 }, { date: '2026-01-01', dist_mi: 2 }];
    const t = periodTotals(acts, miles, { today: '2026-09-14', unit: 'year' });
    expect(t.map((p) => p.key)).toEqual(['2023', '2024', '2025', '2026']);
    expect(t[1].value).toBe(0);
    expect(t[0].partial).toBe(false);
    expect(t[3].partial).toBe(true);
  });

  it('ignores anything dated after today', () => {
    const t = periodTotals([{ date: '2026-09-20', dist_mi: 7 }], miles, { today: '2026-09-14', unit: 'month' });
    expect(t[23].value).toBe(0);
  });
});

// ── ZWIFT ROUTES BY YEAR ─────────────────────────────────────────────────────
describe('zwiftYearStats', () => {
  const done = (date, mi = 10) => ({ status: 'Complete', date_completed: date, distance_mi: mi });
  const todo = () => ({ status: 'Not started', date_completed: null, distance_mi: 5 });

  it('counts completions by year and fills a quiet year with zero', () => {
    const st = zwiftYearStats([done('2023-03-01'), done('2023-07-09'), done('2025-01-02', 20), todo()], '2025-06-01');
    expect(st.years.map((y) => [y.year, y.count])).toEqual([[2023, 2], [2024, 0], [2025, 1]]);
    expect(st.years[2].mi).toBe(20);
    expect(st.complete).toBe(3);
    expect(st.total).toBe(4);
  });

  it('runs the axis through the current year even with nothing done yet', () => {
    const st = zwiftYearStats([done('2024-05-05')], '2026-03-01');
    expect(st.years.map((y) => y.year)).toEqual([2024, 2025, 2026]);
    expect(st.years[2].count).toBe(0);
  });

  it('counts a completed route with no date but does not place it', () => {
    const st = zwiftYearStats([done('2025-02-02'), done(null), done('')], '2025-06-01');
    expect(st.complete).toBe(3);
    expect(st.undated).toBe(2);
    expect(st.years[0].count).toBe(1);
  });

  it('projects the current year from the share of it gone, and not too early', () => {
    const rows = Array.from({ length: 10 }, (_, i) => done(`2026-01-0${(i % 9) + 1}`));
    // 2 July 2026 is day 183 of 365: ten routes so far comes to about twenty.
    expect(zwiftYearStats(rows, '2026-07-02').pace.count).toBe(20);
    expect(zwiftYearStats(rows, '2026-01-20').pace).toBeNull();
    expect(ZW_PACE_MIN_DAYS).toBe(30);
  });
});

describe('zwiftYearStats: planned routes', () => {
  const planned = (day, mi = 5) => ({ status: 'Planned', planned_ride: day, distance_mi: mi });
  const done = (date) => ({ status: 'Complete', date_completed: date, distance_mi: 10 });

  it('puts a planned route on the year it is planned for, and an undated or overdue one on this year', () => {
    const st = zwiftYearStats([done('2025-05-05'), planned('2026-11-03'), planned(null), planned('2025-12-01'),
      planned('2027-02-02T17:05:00.000+00:00')], '2026-10-20');
    const by = Object.fromEntries(st.years.map((y) => [y.year, y.planned]));
    expect(by).toEqual({ 2025: 0, 2026: 3, 2027: 1 });
    expect(st.years.find((y) => y.year === 2026).plannedMi).toBe(15);
  });

  it('does not count a planned route as complete', () => {
    const st = zwiftYearStats([done('2026-01-05'), planned(null)], '2026-10-20');
    expect(st.complete).toBe(1);
    expect(st.years.find((y) => y.year === 2026).count).toBe(1);
  });
});

describe('zwiftYearVerdict', () => {
  // The real catalogue on 20 October 2026: 318 of 361 done.
  const real = () => {
    const per = { 2021: 24, 2022: 41, 2023: 52, 2024: 60, 2025: 98, 2026: 43 };
    const rows = [];
    Object.entries(per).forEach(([y, n]) => {
      for (let i = 0; i < n; i++) rows.push({ status: 'Complete', date_completed: `${y}-01-15`, distance_mi: 10 });
    });
    for (let i = 0; i < 40; i++) rows.push({ status: 'Not started', date_completed: null, distance_mi: 10 });
    for (let i = 0; i < 3; i++) rows.push({ status: 'Planned', date_completed: null, planned_ride: null, distance_mi: 10 });
    return rows;
  };

  it('says where this year is heading and what is left', () => {
    const st = zwiftYearStats(real(), '2026-10-20');
    expect(st.pace.count).toBe(54);
    expect(zwiftYearVerdict(st)).toBe('On pace for about 54 this year, behind 2024 and 2025. '
      + '43 routes are left, so at this rate the catalogue is done in about 10 months, unless Zwift adds more first. '
      + '3 more are planned.');
  });

  it('calls a pace above every earlier year the best yet', () => {
    const rows = [{ status: 'Complete', date_completed: '2025-03-03' },
      ...Array.from({ length: 5 }, () => ({ status: 'Complete', date_completed: '2026-02-02' }))];
    expect(zwiftYearVerdict(zwiftYearStats(rows, '2026-07-02'))).toMatch(/^On pace for about 10 this year, which would be your best year yet\./);
  });

  it('names the best year when there is no pace yet', () => {
    const rows = [{ status: 'Complete', date_completed: '2025-03-03' }, { status: 'Complete', date_completed: '2025-04-03' }];
    expect(zwiftYearVerdict(zwiftYearStats(rows, '2026-01-10'))).toBe('2025 is your best year so far, with 2 routes.');
  });
});

describe('zwiftPlanState', () => {
  const r = (status, planned_ride) => ({ status, planned_ride });
  it('is done for a completed route, overdue for a past day, planned for today on', () => {
    expect(zwiftPlanState(r('Complete', '2026-10-01'), '2026-10-23')).toBe('done');
    expect(zwiftPlanState(r('Planned', '2026-10-22'), '2026-10-23')).toBe('overdue');
    expect(zwiftPlanState(r('Planned', '2026-10-23'), '2026-10-23')).toBe('planned');
    expect(zwiftPlanState(r('Planned', '2026-11-01'), '2026-10-23')).toBe('planned');
    expect(zwiftPlanState(r('Planned', null), '2026-10-23')).toBeNull();
  });
  it('compares the day of a timed plan, not its hour', () => {
    expect(zwiftPlanState(r('Planned', '2026-10-23T12:00:00.000Z'), '2026-10-23')).toBe('planned');
  });
});

describe('parseZwiftTime', () => {
  it('reads colon times as m:ss or h:mm:ss and pads them', () => {
    expect(parseZwiftTime('1:02:03')).toBe('01:02:03');
    expect(parseZwiftTime('30:21')).toBe('00:30:21');
    expect(parseZwiftTime('01:02:03')).toBe('01:02:03');
  });
  it('reads bare digits right to left, for a keypad with no colon', () => {
    expect(parseZwiftTime('10203')).toBe('01:02:03');
    expect(parseZwiftTime('3021')).toBe('00:30:21');
    expect(parseZwiftTime('45')).toBe('00:00:45');
  });
  it('is empty for nothing and null for what is not a time', () => {
    expect(parseZwiftTime('  ')).toBe('');
    expect(parseZwiftTime('00:75:00')).toBeNull();
    expect(parseZwiftTime('1:2:3:4')).toBeNull();
    expect(parseZwiftTime('abc')).toBeNull();
    expect(parseZwiftTime('0')).toBeNull();
    expect(parseZwiftTime('1234567')).toBeNull();
  });
});

// ── RECOVERY (GARMIN) ────────────────────────────────────────────────────────
describe('recovery', () => {
  const day = (iso, n) => new Date(Date.UTC(2026, 9, 24 - n)).toISOString().slice(0, 10);
  const build = (fn, n = 70) => Object.fromEntries(Array.from({ length: n }, (_, i) => [day('2026-10-24', i), fn(i)]));

  it('finds the night before an activity under the activity\'s own date', () => {
    const days = { '2026-10-24': { sleepScore: 82, hrv: 58 }, '2026-10-23': { steps: 9000 } };
    expect(healthNight(days, '2026-10-24').sleepScore).toBe(82);
    expect(healthNight(days, '2026-10-23')).toBeNull();   // steps alone are not a night
    expect(healthNight(null, '2026-10-24')).toBeNull();
  });

  it('measures this week\'s resting HR against the 60 days before', () => {
    const days = build((i) => ({ rhr: i < 7 ? 53 : 47 }));
    expect(restingHrTrend(days, '2026-10-24')).toEqual({ avg7: 53, base: 47, delta: 6 });
  });
  it('says nothing about resting HR on too few readings', () => {
    expect(restingHrTrend(build((i) => (i < 3 ? { rhr: 50 } : {})), '2026-10-24')).toBeNull();
  });

  it('counts the nights below the balanced range', () => {
    const days = build((i) => ({ hrv: i < 3 ? 48 : 60, hrvLow: 55, hrvHigh: 70, hrvStatus: i < 3 ? 'UNBALANCED' : 'BALANCED' }), 7);
    expect(hrvRecent(days, '2026-10-24')).toMatchObject({ hrv: 48, below: 3, nights: 7, status: 'UNBALANCED' });
  });

  it('leads with a resting HR rise, then a run of low HRV, then the all-clear', () => {
    expect(recoveryVerdict({ avg7: 53, base: 47, delta: 6 }, { below: 4, nights: 7 })).toMatch(/^Resting heart rate is 6 bpm above/);
    expect(recoveryVerdict({ delta: 1 }, { below: 3, nights: 7 })).toMatch(/^HRV has been below its balanced range on 3 of the last 7/);
    expect(recoveryVerdict({ delta: 0 }, { below: 0, nights: 7, status: 'BALANCED' })).toMatch(/nothing here says hold back/);
    expect(recoveryVerdict(null, null)).toBe('');
  });
});

describe('recovery over a period', () => {
  const days = { '2026-10-20': { steps: 8000 }, '2026-10-21': { steps: 10000 }, '2026-10-23': { steps: 6000 }, '2013-05-01': { steps: 1 } };

  it('turns the period control into a date range', () => {
    expect(healthRange('All', days, '2026-10-24')).toEqual({ from: '2013-05-01', to: '2026-10-24' });
    expect(healthRange('2025', days, '2026-10-24')).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(healthRange('2026', days, '2026-10-24')).toEqual({ from: '2026-01-01', to: '2026-10-24' });
    expect(healthRange('30d', days, '2026-10-24')).toEqual({ from: '2026-09-25', to: '2026-10-24' });
    expect(healthRange('All', {}, '2026-10-24')).toBeNull();
  });
  it('groups by day for a month, week for a year, month beyond', () => {
    expect(healthAutoUnit('2026-09-25', '2026-10-24')).toBe('day');
    expect(healthAutoUnit('2026-01-01', '2026-10-24')).toBe('week');
    expect(healthAutoUnit('2013-05-01', '2026-10-24')).toBe('month');
  });
  it('buckets with gaps kept, as an average per day with data or a sum', () => {
    const daily = healthBuckets(days, '2026-10-20', '2026-10-23', 'day', (r) => r.steps, 'avg');
    expect(daily.map((b) => b.value)).toEqual([8000, 10000, null, 6000]);
    const weekly = healthBuckets(days, '2026-10-19', '2026-10-25', 'week', (r) => r.steps, 'avg');
    expect(weekly).toEqual([{ key: '2026-10-19', n: 3, value: 8000 }]);
    expect(healthBuckets(days, '2026-10-19', '2026-10-25', 'week', (r) => r.steps, 'sum')[0].value).toBe(24000);
  });
  it('puts bedtimes and wake times on one evening-to-noon axis', () => {
    expect(nightMinutes('2026-10-23T23:30')).toBe(330);
    expect(nightMinutes('2026-10-24T00:30')).toBe(390);
    expect(nightMinutes('2026-10-24T06:45')).toBe(765);
    expect(nightClock(330)).toBe('23:30');
    expect(nightClock(765)).toBe('06:45');
    expect(Math.round(sdOf([300, 330, 360]))).toBe(30);
  });
  it('warns on a rise in breathing rate asleep, after resting HR and before HRV', () => {
    const d = {};
    for (let i = 0; i < 70; i++) d[new Date(Date.UTC(2026, 9, 24 - i)).toISOString().slice(0, 10)] = { resp: i < 7 ? 15.6 : 14.2 };
    const r = respTrend(d, '2026-10-24');
    expect(r).toEqual({ avg7: 15.6, base: 14.2, delta: 1.4 });
    expect(recoveryVerdict({ delta: 1 }, { below: 4, nights: 7 }, r)).toMatch(/^Breathing rate asleep is up 1.4/);
    expect(recoveryVerdict({ delta: 6, avg7: 53, base: 47 }, null, r)).toMatch(/^Resting heart rate/);
  });
});

describe('garminMatch', () => {
  const g = (start, dur) => ({ start, dur });
  it('pairs a Strava activity with the Garmin one starting within three minutes', () => {
    const m = garminMatch(
      [{ id: 1, date: '2026-10-24', time: '07:30', mt: 3600 }, { id: 2, date: '2026-10-24', time: '18:00', mt: 1800 }],
      { a: g('2026-10-24T07:31:40', 3550), b: g('2026-10-24T12:00:00', 1800), c: g('2026-10-24T18:05:00', 1800) });
    expect(Object.keys(m)).toEqual(['1']);
    expect(m['1'].start).toBe('2026-10-24T07:31:40');
  });
  it('refuses a pair whose moving times disagree, and uses each Garmin activity once', () => {
    expect(garminMatch([{ id: 1, date: '2026-10-24', time: '07:30', mt: 3600 }], { a: g('2026-10-24T07:30:00', 900) })).toEqual({});
    const m = garminMatch(
      [{ id: 1, date: '2026-10-24', time: '07:30', mt: 3600 }, { id: 2, date: '2026-10-24', time: '07:32', mt: 3600 }],
      { a: g('2026-10-24T07:32:00', 3600) });
    expect(Object.keys(m)).toEqual(['2']);   // the nearer start wins
  });
  it('names Training Effect labels, and tidies one it does not know', () => {
    expect(teLabel('LACTATE_THRESHOLD')).toBe('Threshold');
    expect(teLabel('NEW_KIND_OF_THING')).toBe('New kind of thing');
    expect(teLabel(null)).toBe('Unlabelled');
  });
});

// ── GARMIN: PERFORMANCE AND RUNNING ──────────────────────────────────────────
describe('Garmin performance and running', () => {
  const { PC_SECS, pcLabel, powerCurve, fitnessSeries, recHrMeaning, needAdjusted, needReasons, clockToNight,
    bestSplits, runDays, readingFaults, runForm, oddReadings, fmtPRTime, feelWord, rpeWord, garminIn } = calc;
  const pc = (o) => PC_SECS.map((s) => o[s] ?? null);
  const acts = {
    a: { start: '2025-03-02T08:00:00', type: 'road_biking', pc: pc({ 5: 700, 60: 400, 1200: 260 }), vo2: 52, ftp: 270 },
    b: { start: '2025-03-20T08:00:00', type: 'virtual_ride', pc: pc({ 5: 750, 60: 380, 1200: 255 }), vo2: 53, ftp: 275 },
    c: { start: '2026-06-01T08:00:00', type: 'running', vo2: 49, run: { cad: 170, stride: 110, splits: [280, 460, 1500, null, null, null] } },
    d: { start: '2026-06-03T08:00:00', type: 'running', run: { cad: 174, splits: [270, null, 1530, 3200, null, null] } },
  };
  it('takes the best power at each duration, and the ride it came from', () => {
    const c = powerCurve(acts);
    expect(c[PC_SECS.indexOf(5)]).toMatchObject({ w: 750, id: 'b' });
    expect(c[PC_SECS.indexOf(60)]).toMatchObject({ w: 400, id: 'a' });
    expect(c[PC_SECS.indexOf(3600)]).toBeNull();
    expect(powerCurve(acts, '2025-03-10', '2025-12-31')[PC_SECS.indexOf(60)].w).toBe(380);
    expect(pcLabel(5)).toBe('5s');
    expect(pcLabel(300)).toBe('5 min');
    expect(pcLabel(3600)).toBe('1 h');
  });
  it('keeps VO2 max and FTP as the last value each month, rides and runs apart', () => {
    const f = fitnessSeries(acts);
    expect(f.vo2Ride).toEqual([{ month: '2025-03', value: 53, start: '2025-03-20T08:00:00' }]);
    expect(f.vo2Run.map((x) => x.value)).toEqual([49]);
    expect(f.ftp.map((x) => x.value)).toEqual([275]);
  });
  it('tells a fall in heart rate from a heart rate', () => {
    expect(recHrMeaning([28, 34, 40])).toBe('drop');
    expect(recHrMeaning([110, 98, 104])).toBe('level');
    expect(recHrMeaning([])).toBe('drop');
  });
  it('counts what moved sleep need off its baseline', () => {
    expect(needAdjusted('NO_CHANGE')).toBe(false);
    expect(needAdjusted(0)).toBe(false);
    expect(needAdjusted('INCREASING')).toBe(true);
    const r = needReasons([
      { sleepNeed: 500, needBase: 470, needTrain: 'HIGH', needHrv: 'NO_CHANGE' },
      { sleepNeed: 490, needBase: 470, needTrain: 'HIGH', needHrv: 'INCREASING' },
      { sleepNeed: 470, needBase: 470, needTrain: 'NO_CHANGE' },
      { sleepSec: 100 },
    ]);
    expect(r).toEqual({ nights: 3, raised: 2, factors: [{ key: 'needTrain', label: 'training load', nights: 2 }, { key: 'needHrv', label: 'HRV', nights: 1 }] });
  });
  it('puts a recommended bedtime on the night axis', () => {
    expect(clockToNight(22 * 60 + 30)).toBe(270);
    expect(clockToNight(30)).toBe(390);
    expect(clockToNight(null)).toBeNull();
  });
  it('finds the fastest split at each distance, and averages a day of runs', () => {
    const b = bestSplits(acts);
    expect(b[0]).toMatchObject({ sec: 270, id: 'd' });
    expect(b[2]).toMatchObject({ sec: 1500, id: 'c' });
    expect(b[3].sec).toBe(3200);
    expect(b[4]).toBeNull();
    expect(runDays(acts)).toEqual({ '2026-06-01': { cad: 170, stride: 110 }, '2026-06-03': { cad: 174 } });
    expect(garminIn(acts, '2026-01-01').map((g) => g.id)).toEqual(['c', 'd']);
  });
  it('writes a time in whole seconds, whatever the watch sent', () => {
    expect(fmtPRTime(200.876543210987654)).toBe('3:21');
    expect(fmtPRTime(7199.6123456789)).toBe('2:00:00');      // not 1:59:60
    expect(fmtPRTime(59.4)).toBe('0:59');
    expect(fmtPRTime(5405)).toBe('1:30:05');
    expect(fmtPRTime(0)).toBe('—');
  });
  it('takes the quicker of Garmin and Strava at each distance', () => {
    const strava = [{ id: 's1', date: '2022-05-01', time: '12:00', type: 'Run', pr_hm: 5400, pr_1km: 275, pr_1mi: 440 }, { id: 's2', date: '2022-05-02', type: 'Ride', pr_1km: 90 }];
    const b = bestSplits({ ...acts, e: { start: '2025-05-03T08:00:00', type: 'running', run: { splits: [null, null, null, null, 7000.5, null] } } }, null, null, strava);
    expect(b[4]).toMatchObject({ sec: 5400, id: 's1', strava: true });
    expect(b[1]).toMatchObject({ sec: 440, strava: true });
    expect(b[0]).toMatchObject({ sec: 270, id: 'd' }); expect(b[0].strava).toBeUndefined();
    expect(bestSplits(acts, '2026-01-01', null, strava)[4]).toBeNull();
  });
  it('leaves an impossible reading out of the average, and says which and where', () => {
    const run = (day, form, o) => ({ start: `2023-09-${day}T08:00:00`, type: 'running', dist: 10000, dur: 2850, run: { cad: 172, stride: 122, gct: 245, ...form }, ...o });
    const list = { a: run('01'), b: run('02'), c: run('03'), d: run('04'), e: run('05'), bad: run('06', { stride: 10420 }), half: run('07', { cad: 43 }), none: run('08', { cad: 0, stride: 0 }) };
    expect(readingFaults(list.a)).toEqual([]);
    expect(runForm(list.bad)).toEqual({ cad: 172, gct: 245 });
    expect(runDays(list)['2023-09-06']).toEqual({ cad: 172, gct: 245 });
    // Nought is a figure the watch never took: out of the average, and not a fault either.
    expect(runDays(list)['2023-09-08']).toEqual({ gct: 245 }); expect(readingFaults(list.none)).toEqual([]);
    expect(oddReadings(list)).toMatchObject([
      { id: 'half', k: 'cad', what: 'Cadence', says: '43 spm', why: 'usually about 172 spm' },
      { id: 'bad', k: 'stride', what: 'Stride', says: '104.20 m', why: 'usually about 1.22 m' }]);
    expect(oddReadings(list, '2023-09-07')).toHaveLength(1);
  });
  it('holds a stride to the pace and cadence of its own run, but does not call a strange day a fault', () => {
    const run = (stride, o) => ({ start: '2023-09-01T08:00:00', type: 'running', dist: 10000, dur: 2850, run: { cad: 172, stride }, ...o });
    expect(readingFaults(run(210)).map((f) => f.k)).toEqual(['stride']);   // possible for someone, not at this pace
    expect(readingFaults(run(140))).toEqual([]);
    expect(readingFaults(run(75, { dist: 5000, dur: 2400, run: { cad: 150, stride: 75 } }))).toEqual([]);   // a slow plod
    expect(readingFaults(run(150, { dist: null }))).toEqual([]);
  });
  it('refuses a split quicker than the world record and power no one has made', () => {
    const list = { a: { start: '2026-01-01T08:00:00', type: 'running', run: { splits: [70, 400, null, null, null, null] } }, b: { start: '2026-01-02T08:00:00', type: 'road_biking', pc: pc({ 5: 9000, 60: 400.4 }) } };
    expect(bestSplits(list)[0]).toBeNull(); expect(bestSplits(list)[1].sec).toBe(400);
    expect(powerCurve(list)[PC_SECS.indexOf(5)]).toBeNull(); expect(powerCurve(list)[PC_SECS.indexOf(60)].w).toBe(400);
    expect(oddReadings(list).map((f) => f.what)).toEqual(['Best 5s of power', 'Fastest 1 km']);
  });
  it('says RPE and feel in words', () => {
    expect(feelWord(75)).toBe('Strong');
    expect(feelWord(0)).toBe('Very weak');
    expect(feelWord(null)).toBeNull();
    expect(rpeWord(7)).toBe('hard');
    expect(rpeWord(3)).toBe('easy');
  });
});

// ── YEAR IN REVIEW ────────────────────────────────────────────────────────────
describe('yearReview', () => {
  const act = (date, type, mi, over = {}) => ({ id: date + type, date, time: '07:30', type, name: `${type} ${date}`, dist_mi: mi, mt: 3600, elv: 100, polylines: ['x'], ...over });
  // Two whole years and one that is not over yet.
  const acts = [
    act('2024-03-01', 'Run', 5, { pr_5km: 1500 }), act('2024-03-02', 'Ride', 40),
    act('2025-01-10', 'Run', 6, { pr_5km: 1440, pr_10km: 3000 }), act('2025-06-10', 'Ride', 55, { elv: 4000, kudos: 9, mt: 9000 }), act('2025-11-20', 'Run', 7),
    act('2026-02-01', 'Run', 8, { pr_5km: 1400, temp: -2, time: '06:05', name: 'Early one w/ Sarah' }), act('2026-02-02', 'Run', 4, { temp: 9, time: '20:40' }),
    act('2026-02-03', 'Walk', 2, { gear: 'Shoe' }), act('2026-06-01', 'Ride', 30, { temp: 24, time: '01:15' }),
  ];
  const at = (year, opts) => yearReview(acts, year, { today: '2026-12-20', unit: 'mi', ...opts });

  it('adds up one year and nothing from its neighbours', () => {
    const r = at('2025');
    expect([r.n, r.mi, r.activeDays]).toEqual([3, 68, 3]);
    expect(r.partial).toBe(false);
    expect(r.reach).toEqual([]);
    expect(r.epic.date).toBe('2025-06-10');
  });

  it('is nothing at all for a year with nothing in it', () => {
    expect(at('2019')).toBeNull();
    expect(yearReview([], '2026', { today: '2026-12-20' })).toBeNull();
  });

  it('holds an unfinished year against last year to the same day, and a finished one against all of it', () => {
    expect(yearReview(acts, '2026', { today: '2026-06-30', unit: 'mi' }).prev.n).toBe(2);   // November is not in it
    expect(at('2025').prev.n).toBe(2);
    expect(at('2024').prev).toBeNull();
  });

  it('counts a best only when it beat something', () => {
    expect(at('2026').pbs.map((p) => [p.k, p.now, p.was])).toEqual([['pr_5km', 1400, 1440]]);
    // The first 10 km ever recorded is a start, not a record.
    expect(at('2025').pbs.map((p) => p.k)).toEqual(['pr_5km']);
    expect(at('2024').pbs).toEqual([]);
  });

  it('reads the small hours as the night before, not as an early start', () => {
    const r = at('2026');
    expect([r.early.time, r.late.time]).toEqual(['06:05', '20:40']);
  });

  it('says who you were out with and what you wore', () => {
    const r = at('2026');
    expect(r.people[0]).toMatchObject({ name: 'Sarah', n: 1 });
    expect(r.gear[0]).toMatchObject({ name: 'Shoe', mi: 2 });
  });

  it('has no Garmin card unless Garmin days were handed to it', () => {
    expect(at('2026').body).toBeNull();
    const days = {};
    for (let i = 1; i <= 28; i++) ['01', '02', '03'].forEach((m) => { days[`2026-${m}-${String(i).padStart(2, '0')}`] = { steps: 1000 * i, sleepSec: 25200, rhr: m === '01' ? 50 : 46 }; });
    const b = at('2026', { days }).body;
    expect(b.topSteps.n).toBe(28000);
    expect(b.sleep).toBe(25200);
    expect(b.rhrTo).toBeLessThan(b.rhrFrom);
  });

  it('offers only what the last four weeks say can still be reached', () => {
    const daily = [];
    for (let i = 1; i <= 30; i++) daily.push(act(`2026-11-${String(i).padStart(2, '0')}`, 'Run', 8));
    for (let i = 1; i <= 20; i++) daily.push(act(`2026-12-${String(i).padStart(2, '0')}`, 'Run', 8));
    const r = yearReview(daily, '2026', { today: '2026-12-20', unit: 'mi' });   // 400 miles, eleven days left
    expect(r.daysLeft).toBe(11);
    expect(r.reach.length).toBeGreaterThan(0);
    r.reach.forEach((x) => expect(x.left).toBeGreaterThan(0));
    // Eight miles a day for eleven days is 88, or 110 with a stretch: 500 is in range, 1,000 is not.
    expect(r.reach.filter((x) => x.unit === 'miles').map((x) => x.goal)).toEqual([500]);
    // Someone who has stopped is not told they can still make it.
    expect(yearReview(acts, '2026', { today: '2026-12-20', unit: 'mi' }).reach).toEqual([]);
  });

  it('is finished on the last day of the year', () => {
    const r = yearReview(acts, '2026', { today: '2026-12-31', unit: 'mi' });
    expect([r.partial, r.daysLeft]).toEqual([false, 0]);
  });

  it('does not call the first year a comeback', () => {
    expect(at('2024').headline).toBe('Where it started');
  });

  it('lists the years newest first', () => {
    expect(reviewYears(acts)).toEqual(['2026', '2025', '2024']);
  });
});

describe('effort from heart rate', () => {
  it('counts an hour hard for several times an hour easy, and nothing without a heart rate', () => {
    const easy = effortOf({ hr: 110, mt: 3600 }, 185), hard = effortOf({ hr: 165, mt: 3600 }, 185);
    expect(hard / easy).toBeGreaterThan(3);
    expect(effortOf({ hr: 145, mt: 7200 }, 185)).toBeCloseTo(2 * effortOf({ hr: 145, mt: 3600 }, 185), 6);
    expect(effortOf({ hr: 0, mt: 3600 }, 185)).toBe(0);
    expect(effortOf({ hr: 45, mt: 3600 }, 185)).toBe(0);
    expect(effortOf({ hr: 145 }, 185)).toBe(0);
  });
  it('is Banister\'s sum, and stands up without a maximum', () => {
    const h = (145 - 50) / (185 - 50);
    expect(effortOf({ hr: 145, mt: 3600 }, 185)).toBeCloseTo(60 * h * 0.64 * Math.exp(1.92 * h), 6);
    expect(effortOf({ hr: 145, mt: 3600 }, null)).toBe(effortOf({ hr: 145, mt: 3600 }, 190));
  });
});

describe('pace at the same heart rate, and what riding does for it', () => {
  // Runs whose speed is known exactly: 200 m/min at 145 bpm, plus what each thing is worth.
  const iso = (i) => new Date(Date.UTC(2023, 0, 1) + i * 86400000).toISOString().slice(0, 10);
  const wob = (i, k) => Math.sin(i * k) * 0.5 + Math.sin(i * k * 1.7 + 1) * 0.5;
  const run = (i, date, speed, hr) => { const dist_mi = 5 + 2 * wob(i, 1.3), elv = dist_mi * (50 + 30 * wob(i, 2.1)); const v = speed + (hr - 145) * 1.2 - (elv / dist_mi - 50) * 0.1; return { id: 'r' + i, date, type: 'Run', dist_mi, elv, hr, mt: dist_mi * 1609.344 / v * 60 }; };

  it('solves a sum it knows the answer to, and refuses one it cannot', () => {
    const X = [[1, 0], [1, 1], [1, 2], [1, 5]];
    const { b } = leastSquares(X, X.map((r) => 3 + 2 * r[1]));
    expect(b[0]).toBeCloseTo(3, 9); expect(b[1]).toBeCloseTo(2, 9);
    expect(leastSquares([[1, 2], [1, 2], [1, 2]], [1, 2, 3])).toBeNull();
  });
  it('sees fitness gained under easier running, which pace alone calls slower', () => {
    const acts = Array.from({ length: 240 }, (_, i) => { const late = i >= 120; return run(i, iso(i * 3), late ? 206 : 200, (late ? 132 : 150) + 6 * wob(i, 0.9)); });
    const r = sameHeartRate(acts), a = r.rows[0], z = r.rows[r.rows.length - 1];
    expect(r).toMatchObject({ ref: 145, power: false, quarters: false });
    expect(z.v).toBeLessThan(a.v);                  // faster at the same heart rate
    expect(z.raw).toBeGreaterThan(a.raw);           // slower on the clock
    expect(z.hi).toBeLessThan(z.v); expect(z.lo).toBeGreaterThan(z.v);
  });
  it('goes by quarters inside a year, and says nothing on too few runs', () => {
    const acts = Array.from({ length: 80 }, (_, i) => run(i, iso(i * 4), 200, 145 + 6 * wob(i, 0.9)));
    expect(sameHeartRate(acts.slice(0, 70)).rows.map((r) => r.key).slice(0, 2)).toEqual(['2023Q1', '2023Q2']);
    expect(sameHeartRate(acts.slice(0, 10))).toBeNull();
    expect(sameHeartRate([])).toBeNull();
  });
  it('finds what riding was worth when it was worth something, and does not find it afterwards', () => {
    const acts = [];
    const hours = (w) => 4 + 3 * Math.sin(w * 0.9) + 2 * Math.sin(w * 2.3 + 1);
    for (let w = 0; w < 156; w++) acts.push({ id: 'b' + w, date: iso(w * 7), type: 'Ride', mt: Math.max(0, hours(w)) * 3600, dist_mi: 10, elv: 0 });
    for (let i = 0; i < 480; i++) {
      const day = 60 + i * 2; let h = 0;
      for (let w = 0; w < 156; w++) { const d = day - w * 7; if (d >= 1 && d <= 42) h += Math.max(0, hours(w)); }
      acts.push(run(i, iso(day), 195 + 2 * (h / 6), 145 + 6 * wob(i, 0.9)));
    }
    const L = rideRunLink(acts), per = 1609.344 * 60 / (205 * 205) * 2;
    expect(L.ride.sec).toBeCloseTo(per, 0);
    expect(L.ride.lo).toBeGreaterThan(0);
    expect(Math.abs(L.after.sec)).toBeLessThan(L.ride.sec / 4);
    expect(L.points).toHaveLength(480);
    expect(L.bins[4].y).toBeLessThan(L.bins[0].y);
    expect(rideRunLink(acts.slice(0, 200))).toBeNull();
  });
});

describe('shoes and regular routes', () => {
  it('takes a pair\'s life from the ones already retired, and the general figure until there are three', () => {
    expect(shoeLimit([588, 679, 722, 746, 947, 1030, 1305, 1511])).toEqual({ mi: 850, n: 8, own: true, lo: 588, hi: 1511 });
    expect(shoeLimit([900, 1000])).toMatchObject({ mi: 750, own: false });
    expect(shoeLimit([900, 1000, 12, 40])).toMatchObject({ own: false });      // a pair given up on is not a life
    expect(shoeLimit()).toMatchObject({ mi: 750, own: false });
  });
  const line = (pts) => pts.map(([a, b]) => [53.8 + a / 111, -2.6 + b / 70]);
  const loop = [[0, 0], [1, 0], [1, 1.5], [0, 1.5], [0, 0]], other = [[0, 0], [-1, 0], [-1, -1.5], [0, -1.5], [0, 0]];
  const go = (id, pts, dist_mi = 3.1) => ({ id, date: '2026-01-01', type: 'Run', dist_mi, mt: 1500, polylines: [line(pts)] });
  it('puts the same loop together whichever way round, and keeps a different one apart', () => {
    const acts = [0, 1, 2, 3, 4].map((i) => go('a' + i, i % 2 ? loop : [...loop].reverse())).concat([0, 1, 2, 3, 4, 5].map((i) => go('b' + i, other)), go('once', [[0, 0], [3, 3]]));
    const r = regularRoutes(acts);
    expect(r.routes.map((x) => x.n)).toEqual([6, 5]);
    expect(r).toMatchObject({ total: 12, covered: 11 });
    expect(r.routes[1].shape.id).toBe('a4');
  });
  it('wants the distances to agree too, and does not count a train ride as ground covered', () => {
    const twice = [0, 1, 2, 3, 4].map((i) => go('a' + i, loop)).concat([0, 1, 2, 3].map((i) => go('t' + i, loop, 6.2)));
    expect(regularRoutes(twice).routes.map((x) => x.n)).toEqual([5]);
    expect(routeCells(go('x', [[0, 0], [1, 0], [60, 0], [61, 0]])).size).toBeLessThan(30);
  });
});

describe('what a review makes of a real year', () => {
  const iso = (d) => new Date(d).toISOString().slice(0, 10);
  const daysFrom = (from, to, o = {}) => { const out = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) out.push({ id: iso(t), date: iso(t), time: '08:00', name: 'Walk', type: 'Walk', dist_mi: 2, mt: 2400, elv: 10, ...o }); return out; };
  const at = (acts, year = '2026', today = '2026-12-20') => yearReview(acts, year, { today, unit: 'mi' });

  it('counts a run of days from where it began, not from 1 January', () => {
    const r = at(daysFrom('2025-06-01', '2026-12-20'));
    expect(r.streak.len).toBe(354);
    expect(r.run).toEqual({ len: 568, from: '2025-06-01', to: '2026-12-20' });
    // A finished year says how far it had got by then.
    expect(at(daysFrom('2025-06-01', '2026-12-20'), '2025').run.len).toBe(214);
  });
  it('is still going on a day that has nothing in it yet, but only today', () => {
    const now = todayISO(), yesterday = iso(Date.parse(now) - 86400000), acts = daysFrom(iso(Date.parse(now) - 5 * 86400000), yesterday);
    expect(streakUpTo(acts, now).len).toBe(5);
    expect(streakUpTo(daysFrom('2025-01-01', '2025-03-01'), '2025-03-02')).toBeNull();
  });
  it('says so when no day was missed, and asks for the rest of them', () => {
    const r = at(daysFrom('2025-06-01', '2026-12-20'));
    expect(r.reach[0]).toMatchObject({ k: 'days', goal: 365, left: 11 });
    expect(['Not a day missed', 'Your biggest year of walking yet']).toContain(r.headline);
  });
  it('does not call a day of sightseeing the big one over a longer ride', () => {
    const line = { polylines: ['_p~iF~ps|U_ulLnnqC'] };
    const walk = { id: 'w', date: '2026-09-27', name: 'Walk', type: 'Walk', dist_mi: 14, mt: 23600, elv: 550, ...line };
    const ride = { id: 'r', date: '2026-07-26', name: 'Ride', type: 'Ride', dist_mi: 104, mt: 21900, elv: 6591, ...line };
    expect(at([walk, ride]).epic.id).toBe('r');
    expect(at([{ ...walk, mt: 50000 }, ride]).epic.id).toBe('w');
  });
  it('gathers trips into places, furthest first, and leaves Zwift and home out', () => {
    const home = daysFrom('2026-01-01', '2026-01-10', { near_home: true, lat: 53.8, lng: -2.6 });
    const go = (id, date, lat, lng, type = 'Walk') => ({ id, date, name: id, type, dist_mi: 3, mt: 3600, elv: 0, near_home: false, lat, lng });
    const r = at([...home, go('a', '2026-09-27', 35.68, 139.7), go('b', '2026-09-29', 35.7, 139.8), go('c', '2026-10-06', 26.2, 127.7),
      go('near', '2026-03-01', 53.9, -2.4), go('zwift', '2026-02-01', -11.6, 166.9, 'VirtualRide')]);
    expect(r.away.map((p) => [p.n, p.from, p.to])).toEqual([[1, '2026-10-06', '2026-10-06'], [2, '2026-09-27', '2026-09-29']]);
    expect(r.away[0].mi).toBeGreaterThan(r.away[1].mi);
    expect(at(home).away).toEqual([]);
  });
});

describe('firsts, and every year at once', () => {
  const a = (id, date, type, dist_mi, o = {}) => ({ id, date, time: '08:00', name: id, type, dist_mi, mt: dist_mi * 300, elv: 0, ...o });
  const labels = (r) => r.firsts.map((f) => f.label);
  const at = (acts, y, u = 'mi') => yearReview(acts, y, { today: '2026-12-20', unit: u });

  it('gives an outing the longest first it earned, and only once', () => {
    const acts = [a('old', '2024-05-01', 'Ride', 40), a('ton', '2025-04-14', 'Ride', 105), a('next', '2025-05-19', 'Ride', 111)];
    expect(labels(at(acts, '2025'))).toEqual(['First 100-mile ride']);
    expect(at(acts, '2025').firsts[0].act.id).toBe('ton');
    expect(at(acts, '2025').headline).toBe('The year of your first hundred miles');
    expect(labels(at([...acts, a('later', '2026-01-01', 'Ride', 101)], '2026'))).toEqual([]);
  });
  it('counts a sport as a first only once there was something before it', () => {
    const acts = [a('w', '2025-02-01', 'Ride', 5), a('r', '2025-09-05', 'Run', 2), a('s', '2026-06-02', 'Swim', 0.3)];
    expect(labels(at(acts, '2025'))).toEqual(['First run']);   // the ride began it all, the run did not
    expect(labels(at(acts, '2026'))).toEqual(['First swim']);
    expect(labels(careerReview(acts, { today: '2026-12-20', unit: 'mi' }))).toEqual(['First run', 'First swim']);
  });
  it('names a climb in the units being read', () => {
    const acts = [a('w', '2024-02-01', 'Ride', 5), a('hill', '2025-09-05', 'Ride', 40, { elv: 8122 })];
    expect(labels(at(acts, '2025'))).toEqual(['First 5,000 ft in one go']);
    expect(labels(at(acts, '2025', 'km'))).toEqual(['First 1,500 m in one go']);
  });
  it('says something different about a second whole year without a day off', () => {
    const acts = [];
    for (let t = Date.parse('2023-01-01'); t <= Date.parse('2025-12-31'); t += 86400000) { const d = new Date(t).toISOString().slice(0, 10); acts.push(a(d, d, 'Walk', 2, { mt: 2400 })); }
    acts.unshift(a('big', '2022-06-01', 'Walk', 9, { mt: 4000000 }));
    expect(at(acts, '2023').headline).toBe('The year you never missed a day');
    expect(at(acts, '2024').headline).toBe('A second year without a day missed');
    expect(at(acts, '2025').headline).toBe('A third year without a day missed');
  });
  it('keeps a year with nothing in it in its place, and counts only the ones with something', () => {
    const c = careerReview([a('x', '2022-05-01', 'Ride', 10, { pr_5km: 1500 }), a('y', '2024-05-01', 'Run', 5, { pr_5km: 1400, elv: 100 }), a('z', '2024-05-02', 'Run', 5, { pr_5km: 1450 })], { today: '2024-05-02', unit: 'mi' });
    expect(c.years.map((y) => [y.y, y.n])).toEqual([['2022', 1], ['2023', 0], ['2024', 2]]);
    expect([c.used, c.from, c.to, c.mi]).toEqual([2, '2022', '2024', 20]);
    expect(c.years[1].topHour).toBeNull();
    expect(c.pbs).toMatchObject([{ label: '5 km', now: 1400, was: 1500, since: '2022', steps: 2 }]);
    expect(c.streak).toMatchObject({ len: 2, live: true });
    expect(c.streakDays).toEqual(['Run', 'Run']);
    expect(c.monthFt).toHaveLength(36); expect(c.monthFt[28]).toBe(100);
  });
  it('adds up to the same as its years, and is nothing for one year', () => {
    const acts = Array.from({ length: 300 }, (_, i) => a('n' + i, new Date(Date.UTC(2023, 0, 1) + i * 3 * 86400000).toISOString().slice(0, 10), ['Ride', 'Run', 'Walk'][i % 3], 1 + i % 9, { elv: i }));
    const c = careerReview(acts, { today: '2026-12-20', unit: 'mi' });
    const sum = (k) => c.years.reduce((s, y) => s + y[k], 0);
    ['n', 'mi', 'sec', 'ft'].forEach((k) => expect(sum(k)).toBeCloseTo(c[k], 6));
    c.years.forEach((y) => expect(y.mi).toBeCloseTo(at(acts, y.y).mi, 6));
    expect(careerReview(acts.slice(0, 20), { today: '2026-12-20', unit: 'mi' })).toBeNull();
    expect(careerReview([], {})).toBeNull();
  });
  it('finds the way round gone most, whichever sport it was', () => {
    const line = (k) => [[[53.8, -2.6], [53.81, -2.6], [53.81, -2.58 + k], [53.8, -2.58 + k], [53.8, -2.6]]];
    const many = (type, n, k) => Array.from({ length: n }, (_, i) => a(type + k + i, '2026-01-' + String(i + 1).padStart(2, '0'), type, 3, { polylines: line(k) }));
    expect(reviewLoop([...many('Run', 6, 0), ...many('Walk', 9, 0.05)])).toMatchObject({ g: 'Walk', n: 9, mi: 27 });
    expect(reviewLoop(many('Run', 4, 0))).toBeNull();
  });
  it('gives pace a year at a time when asked', () => {
    const run = (i, y) => a('p' + y + i, `${y}-0${1 + i % 9}-1${i % 9}`, 'Run', 4 + i % 4, { hr: 140 + i % 11, elv: 100 + 40 * (i % 5), mt: (4 + i % 4) * (y === 2024 ? 480 : 460) });
    const acts = [2024, 2025].flatMap((y) => Array.from({ length: 30 }, (_, i) => run(i, y)));
    expect(sameHeartRate(acts, 'run', true).rows.map((r) => r.key)).toEqual(['2024', '2025']);
  });
});

describe('a look back over the last days rather than a year', () => {
  const a = (date, dist_mi, o = {}) => ({ id: date + dist_mi, date, time: '08:00', name: date, type: 'Run', dist_mi, mt: dist_mi * 600, elv: 50, ...o });
  const daily = (from, to, mi = 2) => { const out = []; for (let t = Date.parse(from); t <= Date.parse(to); t += 86400000) out.push(a(new Date(t).toISOString().slice(0, 10), mi)); return out; };
  const at = (acts, scope, today = '2026-12-24') => yearReview(acts, scope, { today, unit: 'mi' });

  it('covers exactly the days the header does', () => {
    expect(reviewSpan('30d', '2026-12-24')).toMatchObject({ from: '2026-11-25', to: '2026-12-24', len: 30, partial: false });
    expect(reviewSpan('12m', '2026-12-24')).toMatchObject({ from: '2025-12-25', to: '2026-12-24', len: 365 });
    expect(reviewSpan('2026', '2026-12-24')).toMatchObject({ from: '2026-01-01', to: '2026-12-24', len: 365, through: 358, partial: true });
    const r = at([a('2026-11-24', 5), a('2026-11-25', 3), a('2026-12-24', 4)], '30d');
    expect([r.n, r.mi, r.from, r.to]).toEqual([2, 7, '2026-11-25', '2026-12-24']);
  });
  it('puts every activity in one bar and one point of the climb', () => {
    const acts = daily('2025-06-01', '2026-12-24');
    [['30d', 30, 'day', 30], ['90d', 13, 'week', 13], ['12m', 13, 'month', 53], ['2026', 12, 'month', 53]].forEach(([s, n, word, points]) => {
      const r = at(acts, s);
      expect([s, r.bars.length, r.barWord, r.weekFt.length]).toEqual([s, n, word, points]);
      expect(r.bars.reduce((x, b) => x + b.mi, 0)).toBeCloseTo(r.mi, 6);
      expect(r.weekFt.reduce((x, y) => x + y, 0)).toBeCloseTo(r.ft, 6);
      expect(r.days.filter((d) => d.g).length).toBe(r.activeDays);
    });
    // The newest week is a whole one, so the last bar is never low for being cut short.
    expect(at(acts, '90d').bars.map((b) => b.n)).toEqual([6, ...Array(12).fill(7)]);
  });
  it('is held against the same days of other years', () => {
    const acts = [...daily('2024-12-01', '2024-12-10'), ...daily('2025-12-01', '2025-12-20'), ...daily('2026-12-01', '2026-12-24', 1)];
    const r = at(acts, '30d');
    expect(r.years.map((y) => [y.y, y.n])).toEqual([['2026', 24], ['2025', 20], ['2024', 10]]);
    expect([r.prev.n, r.rank.days, r.rank.mi]).toEqual([20, 1, 2]);
    expect(at(acts, '30d', '2024-02-29')).toBeNull();
    expect(at([a('2023-02-28', 1), a('2024-02-29', 1)], '30d', '2024-02-29').years.map((y) => y.n)).toEqual([1, 1]);
  });
  it('is only the biggest yet when no stretch as long ever held more', () => {
    const quiet = daily('2026-01-01', '2026-12-24', 1);
    expect(at([...quiet, ...daily('2026-12-10', '2026-12-24', 6)], '30d').headline).toBe('Your biggest 30 days yet');
    // More than the same days last year, but not more than that June.
    expect(at([...daily('2025-06-01', '2025-06-30', 9), ...quiet, ...daily('2026-12-10', '2026-12-24', 6)], '30d').headline).not.toMatch(/biggest/);
  });
  it('does not call today missed before it is over', () => {
    const r = at(daily('2025-11-01', '2026-12-23'), '30d');
    expect([r.activeDays, r.through, r.headline]).toEqual([29, 29, 'Not a day missed']);
    const y = at(daily('2026-01-01', '2026-12-23'), '2026');
    expect([y.activeDays, y.through, y.daysLeft]).toEqual([357, 357, 7]);
    expect(y.reach[0]).toMatchObject({ goal: 365, left: 8 });
    expect(at(daily('2026-01-01', '2026-12-22'), '2026').through).toBe(357);   // yesterday is over
  });
  it('is nothing when nothing was done', () => { expect(at([a('2026-01-01', 3)], '30d')).toBeNull(); });
});

describe('one file for many', () => {
  const bytes = (s) => new TextEncoder().encode(s);
  it('has the checksum everyone else gets', () => { expect(crc32(bytes('123456789'))).toBe(0xCBF43926); expect(crc32(bytes(''))).toBe(0); });
  it('says where each file is, and each is there whole', () => {
    const files = [{ name: '2025/a.png', data: bytes('one') }, { name: 'Värmland.png', data: new Uint8Array(70000).map((_, i) => i * 7) }, { name: 'c', data: bytes('') }];
    const parts = zipParts(files, new Date(2026, 11, 24, 9, 30, 10)), all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let o = 0; parts.forEach((p) => { all.set(p, o); o += p.length; });
    const v = new DataView(all.buffer), end = all.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50); expect(v.getUint16(end + 10, true)).toBe(3);
    let at = v.getUint32(end + 16, true); expect(at + v.getUint32(end + 12, true)).toBe(end);
    files.forEach((f) => {
      expect(v.getUint32(at, true)).toBe(0x02014b50);
      const n = v.getUint16(at + 28, true), size = v.getUint32(at + 24, true), where = v.getUint32(at + 42, true);
      expect(new TextDecoder().decode(all.subarray(at + 46, at + 46 + n))).toBe(f.name);
      expect(v.getUint32(where, true)).toBe(0x04034b50); expect(v.getUint32(where + 14, true)).toBe(crc32(f.data));
      const from = where + 30 + v.getUint16(where + 26, true); expect(size).toBe(f.data.length);
      expect(Buffer.compare(Buffer.from(all.subarray(from, from + size)), Buffer.from(f.data))).toBe(0);
      at += 46 + n;
    });
  });
});

describe('the cards of a look back', () => {
  // Google's polyline encoding, so the squares can be asked about lines made up here.
  const enc = (pts) => { let p = [0, 0], out = ''; pts.forEach((q) => { const c = q.map((v) => Math.round(v * 1e5)); c.forEach((v, i) => { let d = v - p[i]; d = d < 0 ? ~(d << 1) : d << 1; while (d >= 32) { out += String.fromCharCode((32 | (d & 31)) + 63); d >>= 5; } out += String.fromCharCode(d + 63); }); p = c; }); return out; };
  const act = (id, date, type, dist_mi, o = {}) => ({ id, date, time: '08:00', name: id, type, dist_mi, mt: dist_mi * 300, elv: 0, ...o });
  const home = { near_home: true, lat: 53.8, lng: -2.6 }, days = (from, n) => Array.from({ length: n }, (_, i) => new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10));

  it('puts the Ordnance Survey\'s own worked example where they do', () => {
    const [e, n] = osGrid(52 + 39 / 60 + 28.723 / 3600, 1 + 42 / 60 + 57.787 / 3600);
    expect(Math.hypot(e - 651.4099, n - 313.1773)).toBeLessThan(0.005);
    // The quick reading between corners stays within three metres of it, end to end.
    [[50.1, -5.5], [53.77, -2.63], [58.6, -3.1], [54.6, -7.9], [60.3, -1.2]].forEach(([a, b]) => {
      const x = osGrid(a, b), y = osNear(a, b); expect(Math.hypot(x[0] - y[0], x[1] - y[1])).toBeLessThan(0.003);
    });
  });

  it('fills every square a line goes through, and none under a gap or on Zwift', () => {
    const line = (pts, o) => ({ ...act('l', '2026-05-01', 'Ride', 5), lat: pts[0][0], lng: pts[0][1], polylines: [enc(pts)], ...o });
    // Two points three kilometres apart, north: the squares between them count too.
    const up = kmSquares(line([[53.8, -2.6], [53.827, -2.6]]));
    expect(up.size).toBeGreaterThanOrEqual(3); expect(up.size).toBeLessThanOrEqual(5);
    // Thirty kilometres with nothing in between is a train.
    expect(kmSquares(line([[53.8, -2.6], [54.07, -2.6]])).size).toBe(2);
    expect(kmSquares(line([[53.8, -2.6], [53.827, -2.6]], { type: 'VirtualRide' })).size).toBe(0);
    expect(kmSquares(line([[41.38, 2.17], [41.4, 2.17]])).size).toBe(0);
  });

  it('tells new squares from old ones, and finds the busiest block', () => {
    const at = (id, date, lat) => act(id, date, 'Run', 3, { lat, lng: -2.6, polylines: [enc([[lat, -2.6], [lat + 0.018, -2.6]])] });
    const acts = [at('a', '2025-03-01', 53.8), at('b', '2025-04-01', 54.6), at('c', '2026-03-01', 53.8), at('d', '2026-04-01', 53.9)];
    const q = reviewSquares(acts, { from: '2026-01-01', to: '2026-12-31' }, () => true);
    expect(q.n).toBe(q.fresh * 2);                       // one way round again, one for the first time
    expect(q.before.length).toBeGreaterThan(1);
    expect(q.busy).toMatchObject({ n: q.n, side: 40 });
    // With room to spare the squares sit in the middle of the block, not in a corner.
    const e = q.list.map((s) => s[0] - q.busy.e); expect(Math.min(...e)).toBeGreaterThan(10); expect(Math.max(...e)).toBeLessThan(30);
    expect(reviewSquares(acts, { from: '2024-01-01', to: '2024-12-31' }, () => true)).toBeNull();
    expect(reviewSquares(acts, { from: '2026-01-01', to: '2026-12-31' }, () => false)).toBeNull();
  });

  // Between the lines: what the shape of a route says. Points are kilometres from home, east and north.
  const H = [53.8, -2.6], path = (km) => enc(km.map(([x, y]) => [H[0] + y / 110.57, H[1] + x / (111.32 * Math.cos(H[0] * Math.PI / 180))]));
  const goes = (id, date, type, km, o = {}) => act(id, date, type, 5, { ...home, polylines: [path(km)], ...o });
  // From the top: east first is clockwise.
  const ring = (r, cw, x = 0, y = 0, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = (cw ? 1 : -1) * i / n * 2 * Math.PI; return [x + r * Math.sin(t), y - r + r * Math.cos(t)]; });

  it('knows a loop from there-and-back, and which way round it went', () => {
    expect(routeGist(goes('l', '2026-01-01', 'Run', ring(1, true))).loop).toBe(true);
    const out = routeGist(goes('o', '2026-01-01', 'Run', [...Array.from({ length: 11 }, (_, i) => [0, i / 5]), ...Array.from({ length: 10 }, (_, i) => [0.01, 2 - (i + 1) / 5])]));
    expect(out.loop).toBe(false); expect(out.deg).toBeCloseTo(0, 0); expect(out.far).toBeCloseTo(2, 1);
    const mix = days('2026-01-01', 20).map((d, i) => goes('m' + i, d, i < 12 ? 'Run' : 'Walk', ring(1, i % 4 !== 0)));
    const t = reviewTurns(mix); expect([t.n, t.cw]).toEqual([20, 15]); expect(t.by).toEqual([{ g: 'Run', n: 12, cw: 9 }, { g: 'Walk', n: 8, cw: 6 }]);
    expect(reviewTurns(mix.slice(0, 11))).toBeNull();
    expect(reviewTurns(mix.map((a) => ({ ...a, type: 'VirtualRide' })))).toBeNull();      // Zwift's roads go whichever way Zwift's roads go
  });

  it('says which way out of the door, from home only', () => {
    const line = (deg, km) => Array.from({ length: 12 }, (_, i) => [Math.sin(deg * Math.PI / 180) * km * i / 11, Math.cos(deg * Math.PI / 180) * km * i / 11]);
    const acts = days('2026-01-01', 60).map((d, i) => goes('d' + i, d, 'Run', line(i < 40 ? 225 : i < 59 ? 88 : 2, 4), i === 5 ? { near_home: false } : {}));
    const D = reviewDoor(acts); expect(D.n).toBe(59); expect([D.top, D.by[5], D.by[2], D.by[0]]).toEqual([5, 39, 19, 1]);
    expect(reviewDoor(acts.slice(0, 39))).toBeNull();
  });

  it('counts land gone round once, however many loops go round it', () => {
    const big = ring(5, true), acts = [0, 1, 2, 3, 4].map((i) => goes('r' + i, '2026-01-0' + (i + 1), 'Ride', i ? ring(2, i % 2 > 0) : big));
    const L = reviewLand(acts); expect(L.km2).toBeGreaterThan(Math.PI * 25 * 0.96); expect(L.km2).toBeLessThan(Math.PI * 25 * 1.04);
    expect(L.big.a.id).toBe('r0'); expect(L.loops.length).toBe(5);
    // A second one somewhere else is new ground.
    expect(reviewLand([...acts, goes('s', '2026-02-01', 'Ride', ring(5, false, 0, 30), {})]).km2).toBeGreaterThan(L.km2 * 1.9);
    expect(reviewLand(acts.slice(0, 4))).toBeNull();
    expect(landLine(400)).toBe('More than the whole of the Isle of Wight'); expect(landLine(5)).toBe('');
  });

  it('finds the same run twice in the same time, and not one the clock chose', () => {
    const same = (id, date, mt, o = {}) => goes(id, date, 'Run', ring(1, true), { mt, ...o });
    const a = [same('a', '2025-03-01', 2124), same('b', '2026-05-01', 2125), same('c', '2026-05-02', 2160), same('d', '2026-07-01', 2124)];
    const w = reviewTwins(a.filter((x) => x.date > '2026'), a); expect([w.a.id, w.b.id, w.off]).toEqual(['a', 'd', 0]); expect(w.n).toBe(3);
    // Stopped on the half hour both times is a watch being read.
    expect(reviewTwins([same('e', '2026-01-01', 1800), same('f', '2026-06-01', 1801)], [same('e', '2026-01-01', 1800), same('f', '2026-06-01', 1801)])).toBeNull();
    // The other way round is another run, and so is the day after a habit.
    const x = same('g', '2026-01-01', 2124); expect(reviewTwins([x], [x, goes('h', '2026-06-01', 'Run', ring(1, false), { mt: 2124 })])).toBeNull();
    expect(reviewTwins([x], [x, same('i', '2026-01-08', 2124)])).toBeNull();
  });

  it('sees runs stopping just past a whole mile only where they do', () => {
    const run = (i, d) => act('t' + i, '2026-01-01', 'Run', d, { dist_km: d * 1.60934 });
    const even = Array.from({ length: 100 }, (_, i) => run(i, 3 + i / 100)); expect(reviewTenths(even, 'mi')).toBeNull();
    const past = Array.from({ length: 40 }, (_, i) => run('p' + i, 4 + (i % 9) / 100)), T = reviewTenths([...even, ...past], 'mi');
    expect([T.n, T.past, T.short]).toEqual([140, 50, 10]); expect(reviewTenths(past, 'mi')).toBeNull();   // forty is too few
  });

  it('adds up standing still, and who it was with', () => {
    const ride = (id, name, stop) => act(id, '2026-01-01', 'Ride', 30, { name, mt: 7200, et: 7200 + stop });
    const acts = [...[1, 2, 3, 4, 5].map((i) => ride('a' + i, 'Morning Ride', 72)), ...[1, 2, 3, 4, 5].map((i) => ride('b' + i, 'Loop w/ Sam', i === 5 ? 36000 : 1800)), act('z', '2026-01-01', 'VirtualRide', 20, { mt: 3600, et: 36000 })];
    const S = reviewStill(acts); expect(S.still).toBe(5 * 72 + 4 * 1800 + 36000); expect(S.alone.share).toBeCloseTo(0.0099, 3);
    expect(S.rows).toEqual([{ name: 'Sam', share: 0.2, n: 5 }]);                         // the middle ride, so one long lunch does not decide it
    expect(reviewStill(acts.slice(0, 5))).toBeNull();
  });

  it('measures the longest gap from the end of one outing to the start of the next', () => {
    const a = act('a', '2026-01-01', 'Walk', 3, { time: '08:00', et: 7200 }), b = act('b', '2026-01-02', 'Walk', 3, { time: '18:00', et: 3600 }), c = act('c', '2026-01-02', 'Run', 3, { time: '20:00' });
    expect(reviewGap([c, a, b])).toEqual({ h: 32, to: '2026-01-02' }); expect(reviewGap([a])).toBeNull();
    expect(reviewHalf([act('a', '2026-01-01', 'Ride', 50), act('b', '2026-01-02', 'Run', 10), act('c', '2026-01-03', 'Run', 10), act('d', '2026-01-03', 'Run', 20)])).toEqual({ n: 1, of: 3 });
  });

  it('writes a year in routes only when every digit can be read', () => {
    const turn = (P, deg) => { const t = deg * Math.PI / 180; return P.map(([x, y]) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)]); };
    const two = [...Array.from({ length: 20 }, (_, i) => { const t = (165 - i * 200 / 19) * Math.PI / 180; return [(0.31 + 0.29 * Math.cos(t)) * 6, (0.7 + 0.3 * Math.sin(t)) * 6]; }), [0.12, 0], [3.7, 0]];
    const oval = Array.from({ length: 41 }, (_, i) => { const t = i / 40 * 2 * Math.PI; return [2 * Math.sin(t), 3 * Math.cos(t)]; }), seven = [[0, 6], [1, 6], [2, 6], [3.6, 6], [3, 4.6], [2.4, 3], [1.8, 1.8], [1.4, 0.8], [1.1, 0]];
    const pool = [goes('two', '2025-01-01', 'Ride', turn(two, 70)), goes('oval', '2025-01-02', 'Run', turn(oval, 200)), goes('seven', '2025-01-03', 'Walk', turn(seven, 130))];
    const D = reviewDigits(pool, '2027'); expect(D.map((e) => e.a.id)).toEqual(['two', 'oval', 'two', 'seven']);
    // Turned back the right way up: taller than wide, and the foot of the 2 along the bottom.
    const up = turnedUp(routeKm(D[0].a), D[0].t); expect(up[up.length - 1][1]).toBeLessThan(0.08); expect(up[0][1]).toBeGreaterThan(0.6);
    expect(reviewDigits(pool, '2026')).toBeNull(); expect(reviewDigits([], '2026')).toBeNull();
  });

  it('does not believe a summit higher than the climbing', () => {
    expect(highPoint({ elev_hi: 16000, elev_lo: -90, elv: 2400 })).toBe(0);
    expect(highPoint({ elev_hi: 2800, elev_lo: 300, elv: 2700 })).toBe(2800);
    expect(highPoint({ elev_hi: 500 })).toBe(500);
    expect(highPoint({})).toBe(0);
  });

  it('takes the temperature from rides, never from a watch on a wrist', () => {
    const t = [act('ride', '2026-01-05', 'Ride', 20, { temp: 4 }), act('walk', '2026-01-05', 'Walk', 3, { temp: 26 }), act('run', '2026-01-06', 'Run', 6, { temp: 12 }), act('fault', '2026-08-27', 'Ride', 0, { temp: 0 })];
    expect(reviewTemps(t).map((x) => x.t)).toEqual([4]);
  });

  it('makes one race of a triathlon, changes and all', () => {
    const leg = (word, time, et, mi, type) => act('Lake Triathlon - ' + word, '2026-09-01', type, mi, { id: word, time, et });
    const [r, ...rest] = reviewRaces([leg('Run', '11:00', 3600, 6, 'Run'), leg('Swim', '08:30', 1800, 1, 'Swim'), leg('Bike', '09:05', 6600, 25, 'Ride')]);
    expect(rest).toEqual([]);
    expect(r).toMatchObject({ name: 'Lake Triathlon', legs: ['swim', 'ride', 'run'], mi: 32, sec: 3.5 * 3600 });
    // Clocks that overlap cannot say when it ended, so the legs are added up.
    expect(reviewRaces([leg('Swim', '09:30', 1800, 1, 'Swim'), leg('Bike', '09:05', 6600, 25, 'Ride')])[0].sec).toBe(8400);
    const one = act('Town Half Marathon', '2026-05-01', 'Run', 6.2, { et: 2400 });
    expect(reviewRaces([one])[0]).toMatchObject({ name: 'Town Half Marathon', legs: [], sec: 2400 });
    expect(reviewRaces([one], { ['race:' + one.id]: 1 })).toEqual([]);
    expect(reviewRaces([{ ...one, name: 'Lunch Run' }])).toEqual([]);
  });

  it('keeps a trip whole until there is an outing at home', () => {
    const base = days('2026-01-01', 10).map((d) => act('h' + d, d, 'Walk', 2, home)), away = (id, date, type = 'Walk') => act(id, date, type, 3, { near_home: false, lat: 41.4, lng: 2.2 });
    const all = [...base, away('a', '2026-05-01'), away('b', '2026-05-04', 'Run'), act('back', '2026-05-06', 'Walk', 2, home), away('c', '2026-05-07'), away('d', '2026-05-20')];
    expect(reviewTrips(all, all).map((t) => [t.from, t.to, t.n, t.days])).toEqual([['2026-05-01', '2026-05-04', 2, 4], ['2026-05-07', '2026-05-07', 1, 1], ['2026-05-20', '2026-05-20', 1, 1]]);
    // Only the runs asked for: still the same trip, with the one run in it.
    const runs = all.filter((a) => a.type === 'Run');
    expect(reviewTrips(runs, all, all).map((t) => [t.from, t.to, t.n, t.dist])).toEqual([['2026-05-01', '2026-05-04', 1, 3]]);
  });

  it('knows when the sun was up, and when the clocks were ahead', () => {
    const near = (got, want) => expect(Math.abs(got - want)).toBeLessThan(4), min = (h, m) => h * 60 + m;
    // London: 04:43 and 21:21 by the clock in midsummer, 08:04 and 15:53 in midwinter.
    const j = sunTimes('2026-06-21', 51.5, -0.12), d = sunTimes('2026-12-21', 51.5, -0.12);
    near(j[0], min(3, 43)); near(j[1], min(20, 21)); near(d[0], min(8, 4)); near(d[1], min(15, 53));
    expect([clockAhead('2026-06-21', 'Europe/London'), clockAhead('2026-12-21', 'Europe/London')]).toEqual([60, 0]);
  });

  it('counts what began in the dark, at home only', () => {
    const span = { from: '2026-01-01', to: '2026-01-31', len: 31 };
    const acts = days('2026-01-01', 24).map((d, i) => act('w' + i, d, 'Walk', 2, { ...home, mt: 1800, time: i < 6 ? '06:30' : '12:00' }));
    const r = reviewDaylight(acts, acts, span);
    expect([r.n, r.began, r.dark, r.sun.length]).toEqual([24, 6, 180, 31]);
    const abroad = [...acts, act('far', '2026-01-30', 'Run', 3, { lat: 41.4, lng: 2.2, time: '05:00' })];
    expect(reviewDaylight(abroad, abroad, span)).toMatchObject({ n: 24, began: 6 });
    expect(reviewDaylight(acts.slice(0, 19), acts, span)).toBeNull();
  });

  it('reads an emoji whole, once an outing', () => {
    const e = reviewEmoji([act('🐾 walk 🐾', '2026-02-01', 'Walk', 1), act('Dogs 🐾', '2026-01-01', 'Walk', 1), act('Best man 🤵🏼‍♂️', '2026-03-01', 'Run', 1), act('No. 7', '2026-03-02', 'Run', 1)]);
    expect(e).toEqual([{ e: '🐾', n: 2, from: '2026-01-01' }, { e: '🤵🏼‍♂️', n: 1, from: '2026-03-01' }]);
  });

  it('runs this year against the others and stops it at today', () => {
    const acts = [act('a', '2024-01-01', 'Ride', 50), act('b', '2024-12-01', 'Ride', 500), act('c', '2025-01-02', 'Ride', 30), act('d', '2026-01-03', 'Ride', 40)];
    const spans = ['2024', '2025', '2026'].map((y) => ({ y, from: `${y}-01-01`, to: `${y}-12-31` })), r = reviewRace(acts, spans, '2026', 10), me = r.rows.find((o) => o.y === '2026');
    expect(me.at).toHaveLength(10); expect(me.at.slice(1, 4)).toEqual([0, 40, 40]);
    expect([r.place, r.n]).toEqual([2, 3]);
    expect(reviewRace(acts, spans.slice(1), '2026', 10)).toBeNull();
  });

  it('times each round number of miles, and finds the last one to go by', () => {
    const acts = days('2026-01-01', 60).map((d, i) => act('r' + i, d, 'Ride', i < 30 ? 10 : 40));   // 300, then 1,200
    const m = reviewMilestones(acts, 'mi');
    expect([m.step, m.rows.length, m.rows[0].goal, m.over]).toEqual([250, 6, 250, 0]);
    expect(m.rows[0].days).toBeGreaterThan(m.rows[2].days);
    expect(reviewMilestones(acts.slice(0, 5), 'mi')).toBeNull();
    expect(reviewPassed(acts, { from: '2026-01-01', to: '2026-12-31' }, 'mi')).toMatchObject({ goal: 1000 });
    expect(reviewPassed(acts, { from: '2026-02-28', to: '2026-12-31' }, 'mi')).toBeNull();
  });
});

describe('reviewPrompt', () => {
  it('comes round in the middle of December and again in January', () => {
    expect(reviewPrompt('2026-12-14', {})).toBeNull();
    expect(reviewPrompt('2026-12-15', {})).toEqual({ kind: 'soon', year: '2026' });
    expect(reviewPrompt('2027-01-01', { soon: 2026 })).toEqual({ kind: 'ready', year: '2026' });
    expect(reviewPrompt('2027-02-01', {})).toBeNull();
  });

  it('is answered once, and comes back the next year', () => {
    expect(reviewPrompt('2026-12-20', { soon: 2026 })).toBeNull();
    expect(reviewPrompt('2027-01-09', { soon: 2026, ready: 2026 })).toBeNull();
    expect(reviewPrompt('2027-12-15', { soon: 2026, ready: 2026 })).toEqual({ kind: 'soon', year: '2027' });
  });
});

describe('the yardsticks', () => {
  it('never claims more than the distance covers', () => {
    expect(reviewDistanceLine(437)).toBe('50% of the way from Land’s End to John o’Groats');
    expect(reviewDistanceLine(900)).toBe('More than Land’s End to John o’Groats');
    expect(reviewDistanceLine(4866)).toBe('Land’s End to John o’Groats, 5.6 times over');
    expect(reviewClimbLine(14516)).toBe('50% of the way up Everest from sea level');
    expect(reviewClimbLine(215491)).toBe('Everest from sea level, 7.4 times');
  });
});

describe('the log filters', () => {
  const run = { date: '2026-03-08', type: 'Run', dist_mi: 6.2, mt: 3630, elv: 0, speed_mph: 6.2, hr: 150, time: '08:15', gear: 'Red shoes', wtype: 1, has_map: true, athletes: 2 };
  const on = (o) => ({ ...logFresh(), ...o });
  it('lets everything through until something is set', () => { expect(logMatches({ date: '2020-01-01' }, logFresh())).toBe(true); expect(logChips(logFresh())).toEqual([]); });
  it('compares as the table prints: up to 10 km keeps a run it calls 10.0, and 60 minutes one it calls 1h 00m', () => {
    calc.setScope({ unit: 'km' });
    expect(logMatches(run, on({ r: { dist: [10 / 1.60934, 10 / 1.60934] } }))).toBe(true);
    expect(logMatches(run, on({ r: { dist: [10.1 / 1.60934, null] } }))).toBe(false);
    expect(logMatches(run, on({ r: { time: [null, 3600] } }))).toBe(true);
    expect(logChips(on({ r: { dist: [10 / 1.60934, null], elv: [null, 100 / 0.3048] } })).map((c) => c.t)).toEqual(['10 km or more', 'Up to 100 m climbed']);
    calc.setScope({ unit: 'mi' });
  });
  it('does not call a missing reading a low one, but does count no climbing', () => {
    expect(logMatches({ ...run, hr: null }, on({ r: { hr: [null, 160] } }))).toBe(false);
    expect(logMatches({ ...run, dist_mi: 0 }, on({ r: { dist: [null, 5] } }))).toBe(false);
    expect(logMatches(run, on({ r: { elv: [null, 50] } }))).toBe(true);
  });
  it('goes round midnight, knows its Sundays, and wants every one of the "only"s', () => {
    const late = on({ start: ['22:00', '05:00'] });
    expect([['23:10'], ['04:59'], ['08:15'], [null]].map(([time]) => logMatches({ ...run, time }, late))).toEqual([true, true, false, false]);
    expect(logMatches(run, on({ days: [6] }))).toBe(true); expect(logMatches(run, on({ days: [0, 1] }))).toBe(false);
    expect(logMatches(run, on({ only: ['race', 'group'] }))).toBe(true); expect(logMatches(run, on({ only: ['race', 'commute'] }))).toBe(false);
    expect(logMatches(run, on({ sports: ['Ride'] }))).toBe(false); expect(logMatches(run, on({ from: '2026-03-08', to: '2026-03-08', gear: 'Red shoes' }))).toBe(true);
  });
  it('takes off one at a time', () => {
    const f = on({ sports: ['Run'], from: '2026-01-01', start: ['', '12:00'], days: [6], gear: 'Red shoes', only: ['race', 'group'], r: { dist: [5, null] } });
    const keys = logChips(f).map((c) => c.k); expect(keys).toHaveLength(8);
    keys.forEach((k, i) => { logDrop(f, k); expect(logChips(f)).toHaveLength(7 - i); }); expect(f).toEqual(logFresh());
  });
});

describe('the later cards of a look back', () => {
  const enc = (pts) => { let p = [0, 0], out = ''; pts.forEach((q) => { const c = q.map((v) => Math.round(v * 1e5)); c.forEach((v, i) => { let d = v - p[i]; d = d < 0 ? ~(d << 1) : d << 1; while (d >= 32) { out += String.fromCharCode((32 | (d & 31)) + 63); d >>= 5; } out += String.fromCharCode(d + 63); }); p = c; }); return out; };
  const act = (id, date, type, dist_mi, o = {}) => ({ id, date, time: '08:00', name: id, type, dist_mi, mt: dist_mi * 300, elv: 0, ...o });
  const HOME = [53.8, -2.6], turn = (P, a) => P.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
  // Two countries nobody has been to: an L and an arrowhead, x to the east and y to the north, with points all the way round.
  const round = (c, n = 12) => c.flatMap((a, i) => { const b = c[(i + 1) % c.length]; return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
  const ELL = round([[0, 0], [3, 0], [3, 1], [1, 1], [1, 4], [0, 4]]), ARROW = round([[0, 0], [2, 1], [4, 0], [2, 5]]), LANDS = [{ n: 'Ell', P: ELL }, { n: 'Arrow', P: ARROW }];
  const loop = (id, date, P, km = 1, o = {}) => { const pts = [...P, P[0]].map(([x, y]) => [HOME[0] + y * km / 111.2, HOME[1] + x * km / (111.2 * Math.cos(HOME[0] * Math.PI / 180))]); return act(id, date, 'Ride', 14 * km / 1.609, { lat: pts[0][0], lng: pts[0][1], polylines: [enc(pts)], ...o }); };

  it('knows a country by its shape, at any size, and not one that was turned round', () => {
    const hit = reviewLookalikes([loop('a', '2026-03-01', ELL)], LANDS)[0];
    expect([hit.n, hit.a.id]).toEqual(['Ell', 'a']); expect(hit.share).toBeGreaterThan(0.93);
    expect(reviewLookalikes([loop('b', '2026-03-01', ELL, 3)], LANDS)[0].n).toBe('Ell');
    expect(reviewLookalikes([loop('c', '2026-03-01', turn(ELL, Math.PI))], LANDS)).toEqual([]);
    expect(reviewLookalikes([loop('d', '2026-03-01', ELL.map(([x, y]) => [-x, y]))], LANDS)).toEqual([]);
  });
  it('gives a country one route and a route one country, and the same loop is one route', () => {
    const acts = [loop('a', '2026-03-01', ELL), loop('again', '2026-04-01', ELL), loop('b', '2026-05-01', ARROW), loop('zwift', '2026-06-01', ARROW, 1, { type: 'VirtualRide' })];
    const hits = reviewLookalikes(acts, LANDS); expect(hits.map((h) => h.n).sort()).toEqual(['Arrow', 'Ell']); expect(hits.find((h) => h.n === 'Arrow').a.id).toBe('b');
    expect(reviewLookalikes(acts, LANDS, 1)).toHaveLength(1);
    // There and back along one road has no inside to be a country.
    expect(reviewLookalikes([loop('line', '2026-03-01', [[0, 0], [2, 0.01], [4, 0], [2, 0.02]])], LANDS)).toEqual([]);
  });
  it('measures a shape by what is inside it', () => {
    const area = (P) => Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + (p[0] * q[1] - q[0] * p[1]) / 2; }, 0));
    expect(area(unitShape(ELL))).toBeCloseTo(1, 6); expect(unitShape([[0, 0], [1, 1], [2, 2]])).toBe(null);
    const bits = shapeBits(unitShape(ELL), 96); expect(shapeShare(bits, bits)).toBe(1);
    // An egg is all egg; an L is a good way from being one.
    const egg = unitShape(Array.from({ length: 60 }, (_, i) => [2 * Math.cos(i / 30 * Math.PI), Math.sin(i / 30 * Math.PI)]));
    expect(shapeShare(shapeBits(egg, 96), shapeBits(shapeEgg(egg), 96))).toBeGreaterThan(0.97);
    expect(shapeShare(bits, shapeBits(shapeEgg(unitShape(ELL)), 96))).toBeLessThan(0.75);
  });

  const best = (y, o) => act('r' + y + Object.keys(o)[0], y + '-05-01', 'Run', 7, o);
  it('lines every year up over 5 km and 10 km, by how far back they are', () => {
    const all = [best(2023, { pr_5km: 1500, pr_10km: 3000 }), best(2024, { pr_5km: 1250, pr_10km: 3200 }), best(2024, { pr_5km: 1300 }), best(2025, { pr_5km: 1200, pr_10km: 2880 }), best(2026, { pr_5km: 1000 })];
    const V = reviewVersus(all, '2025'); expect(V.map((R) => [R.name, R.top.y, R.me.place])).toEqual([['5 km', '2026', 2], ['10 km', '2025', 1]]);
    // The quickest is home in 1,000 seconds, when somebody on for 1,250 has done four fifths of it.
    expect(V[0].rows.map((o) => [o.y, Math.round(o.back)])).toEqual([['2023', 1667], ['2024', 1000], ['2025', 833], ['2026', 0]]);
    expect(reviewVersus(all, null).map((R) => [R.k, R.me])).toEqual([['pr_5km', null], ['pr_10km', null]]);
    // A year with no 10 km has its one race, the one it does best over.
    expect(reviewVersus(all, '2026').map((R) => R.name)).toEqual(['5 km']); expect(reviewVersus(all, '2019')).toBe(null);
  });
  it('needs three years, runs only, and a long race only for the year that won it', () => {
    expect(reviewVersus([best(2025, { pr_5km: 1200 }), best(2026, { pr_5km: 1100 })], '2026')).toBe(null);
    expect(reviewVersus([2024, 2025, 2026].map((y) => ({ ...best(y, { pr_5km: 1200 }), type: 'Ride' })), '2026')).toBe(null);
    const half = [best(2024, { pr_hm: 6000 }), best(2025, { pr_hm: 5400 }), best(2026, { pr_hm: 5700 })];
    expect(reviewVersus(half, '2025')[0].name).toBe('half marathon'); expect(reviewVersus(half, '2026')).toBe(null);
  });

  it('squeezes a stretch of days into one', () => {
    const D = reviewInADay([{ g: 'Run', sec: 36000 }, { g: 'Walk', sec: 72000 }, { g: 'Swim', sec: 0 }], 10);
    expect(D.rows).toEqual([{ g: 'Walk', min: 120 }, { g: 'Run', min: 60 }]); expect(D.min).toBe(180);
    expect(reviewInADay([], 10)).toEqual({ rows: [], min: 0 });
  });

  it('counts Christmas Days back from the last one there has been', () => {
    const x = (y, type) => act(type + y, y + '-12-25', type, 4), all = [x(2019, 'Ride'), x(2021, 'Ride'), x(2022, 'Run'), x(2023, 'Run'), x(2023, 'Walk'), x(2024, 'Run'), act('eve', '2025-12-24', 'Run', 4)];
    const X = reviewChristmas(all, '2025-12-24'); expect([X.last, X.date, X.any, X.n]).toEqual([2024, '2024-12-25', 4, 5]); expect(X.sport).toEqual({ g: 'Run', n: 3, since: 2022 });
    expect(X.rows.map((o) => [o.y, o.acts.length])).toEqual([[2019, 1], [2020, 0], [2021, 1], [2022, 1], [2023, 2], [2024, 1]]);
    // On the day itself this year's counts, and nothing done breaks the run.
    expect(reviewChristmas(all, '2025-12-25').any).toBe(0); expect(reviewChristmas([x(2025, 'Run'), ...all], '2025-12-25').sport.n).toBe(4);
    expect(reviewChristmas([act('a', '2026-05-01', 'Run', 3)], '2026-12-30')).toBe(null);
  });

  it('finds the spot most outings went past, away from the doorstep, once an outing', () => {
    const k = 111.2 * Math.cos(HOME[0] * Math.PI / 180), way = (id, pts, o) => act(id, '2026-05-01', 'Run', 5, { lat: HOME[0], lng: HOME[1], polylines: [enc(pts.map(([x, y]) => [HOME[0] + y / 111.2, HOME[1] + x / k]))], ...o });
    // Three go east past the same gate, one of them twice; one goes north; all five leave by the same door.
    const acts = [way('a', [[0, 0], [3, 0.05]]), way('b', [[0, 0], [3, 0.05], [0, 0], [3, 0.05]]), way('c', [[0, 0], [3, 0.05]]), way('d', [[0, 0], [0, 3]]), way('short', [[0, 0], [0.5, 0]]), way('zwift', [[0, 0], [3, 0.05]], { type: 'VirtualRide' })];
    expect(reviewSpot(acts, HOME)).toEqual({ n: 3, of: 5 }); expect(reviewSpot(acts, null)).toBe(null);
    // Only a count comes out: a picture made from it cannot say where.
    expect(Object.keys(reviewSpot(acts, HOME))).toEqual(['n', 'of']);
  });
});

describe('the video file', () => {
  const join = (p) => { const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let at = 0; p.forEach((x) => { out.set(x, at); at += x.length; }); return out; };
  const HOLD = ['moov', 'trak', 'edts', 'mdia', 'minf', 'dinf', 'stbl'];
  const boxes = (b, from = 0, to = b.length, out = {}) => { const v = new DataView(b.buffer); for (let i = from; i < to;) { const at = i + 8, n = v.getUint32(i), name = String.fromCharCode(...b.subarray(i + 4, at)); expect(n).toBeGreaterThan(7); expect(i + n).toBeLessThanOrEqual(to); out[name] = { at, end: i + n, v: (k) => v.getUint32(at + k * 4) }; if (HOLD.includes(name)) boxes(b, i + 8, i + n, out); i += n; } return out; };
  const frame = (at, n, key) => ({ data: new Uint8Array(n).fill(at + 1), key, at }), o = { w: 1080, h: 1920, fps: 30, avcC: new Uint8Array([1, 100, 0, 40]), color: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } };
  it('says where every frame is, how big, and which can be started from', () => {
    const b = join(mp4Parts([frame(0, 50, true), frame(1, 7), frame(2, 9, true)], o)), x = boxes(b);
    expect(x.mdat.at).toBe(x.stco.v(2)); expect(b[x.mdat.at]).toBe(1); expect(b[x.mdat.at + 50]).toBe(2);
    expect([x.stsz.v(2), x.stsz.v(3), x.stsz.v(4), x.stsz.v(5)]).toEqual([3, 50, 7, 9]); expect(x.mdat.end - x.mdat.at).toBe(66);
    expect([x.stss.v(1), x.stss.v(2), x.stss.v(3)]).toEqual([2, 1, 3]); expect(x.mvhd.v(4) / x.mvhd.v(3)).toBeCloseTo(0.1); expect(x.ctts).toBeUndefined();
  });
  it('keeps the order when the encoder sends a later frame first', () => {
    const x = boxes(join(mp4Parts([frame(0, 5, true), frame(2, 5), frame(1, 5)], o)));
    // Shown at 0, 2, 1 but stored 0, 1, 2: each is held back one, and the start is moved to match.
    expect([x.ctts.v(3), x.ctts.v(5), x.ctts.v(7)]).toEqual([512, 1024, 0]); expect(x.elst.v(3)).toBe(512);
  });
});
