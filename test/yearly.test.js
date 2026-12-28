// The 31 December email: what it says (buildYearly, pure) and when it goes (maybeSendYearly,
// on the quarter-hour cron), sent through a stubbed Fastmail.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildYearly, lookBackUrl, maybeSendYearly, sendYearly, yearFor, yearlyStatus, YEARLY_HEADER } from '../yearly.js';
import worker from '../worker.js';

afterEach(() => vi.restoreAllMocks());
function fakeKV(seed = {}) {
  const m = new Map(Object.entries(seed));
  return { m, get: async (k) => (m.has(k) ? m.get(k) : null), put: async (k, v) => { m.set(k, String(v)); }, delete: async (k) => { m.delete(k); } };
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const act = (date, type, dist_mi, mt, elv = 100) => ({ id: date + type, date, time: '07:00', name: 'Out', type, dist_mi, mt, elv });
// 2026 so far is 60 miles; 2025 was 40 by 30 December and had 100 more on New Year's Eve.
const ACTS = [act('2026-03-01', 'Ride', 40, 7200), act('2026-06-01', 'VirtualRide', 15, 3600), act('2026-12-30', 'Run', 5, 2400),
  act('2025-05-01', 'Ride', 40, 7200), act('2025-12-31', 'Ride', 100, 3600), act('2024-05-01', 'Ride', 10, 1800)];

describe('what it says', () => {
  const mail = buildYearly(ACTS, '2026', '2026-12-30');
  it('says it is ready and opens that year, with every sport', () => {
    expect(mail.subject).toBe('Your 2026 Look back is ready to post');
    expect(lookBackUrl('2026')).toBe('https://activities.laurencekellett.co.uk/?tab=review&year=2026&type=All');
    expect(mail.html).toContain('href="https://activities.laurencekellett.co.uk/?tab=review&amp;year=2026&amp;type=All"');
    expect(mail.text).toContain(lookBackUrl('2026'));
  });
  it('holds an unfinished year against last year to the same day', () => {
    expect(mail.html).toContain('60 mi, 3h 40m and 3 activities so far');
    expect(mail.html).toContain('+50% on 2025 at this point');
    expect(mail.html).toContain('Your biggest year of 3, by hours so far.');
    expect(mail.text).toContain('From 31 December they say the whole of 2026');
  });
  it('stops saying so far on the last day of the year', () => {
    const whole = buildYearly(ACTS, '2026', '2026-12-31');
    expect(whole.html + whole.text).not.toMatch(/so far|at this point/);
    expect(whole.html).toContain('-57% on 2025');
    expect(whole.text).toContain('Still going out today?'); expect(whole.html).toContain('on 31 December');
    // By New Year's Day there is no more of it to come.
    expect(buildYearly(ACTS, '2026', '2027-01-01').text).not.toMatch(/so far|Still going out/);
  });
  it('never prints a broken figure, never shouts, and holds nothing from Garmin', () => {
    for (const m of [mail, buildYearly(ACTS, '2024', '2026-12-30'), buildYearly([], '2026', '2026-12-30')]) {
      expect(m.html + m.text).not.toMatch(/undefined|NaN|Infinity|\[object/);
      expect(m.html).not.toMatch(/uppercase/i);
      expect(m.html + m.text).not.toMatch(/sleep|HRV|heart|Garmin/i);
    }
  });
});

describe('when it goes', () => {
  const TEN = new Date('2026-12-31T10:00:00Z'), load = async () => ACTS;
  function fastmail() {
    const sent = [];
    globalThis.fetch = vi.fn(async (url, init = {}) => {
      if (String(url) === 'https://api.fastmail.com/jmap/session') return json({ apiUrl: 'https://api.fastmail.com/jmap/api/', primaryAccounts: { 'urn:ietf:params:jmap:mail': 'acc1' } });
      const calls = JSON.parse(init.body).methodCalls;
      if (calls[0][0] === 'Identity/get') return json({ methodResponses: [['Identity/get', { list: [{ id: 'id1', email: 'me@example.com', name: 'M' }] }, 'i'], ['Mailbox/query', { ids: ['drafts'] }, 'd'], ['Mailbox/query', { ids: ['sent'] }, 's']] });
      sent.push(calls[0][1].create.draft);
      return json({ methodResponses: [['Email/set', { created: { draft: { id: 'e1' } } }, 'e'], ['EmailSubmission/set', { created: { send: { id: 'sub1' } } }, 's']] });
    });
    return sent;
  }
  const env = (o = {}) => ({ FASTMAIL_TOKEN: 'fm', WEEKLY_FROM: 'me@example.com', WEEKLY_TO: 'me@example.com', ZWIFT_TZ: 'Europe/London', CACHE: fakeKV(), ...o });

  it('goes once, on 31 December from ten, and again the year after', async () => {
    const sent = fastmail(), e = env();
    for (const t of ['2026-12-30T12:00:00Z', '2026-12-31T00:00:00Z', '2026-12-31T09:45:00Z', '2027-01-02T10:00:00Z', '2026-10-31T10:00:00Z'])
      expect(await maybeSendYearly(e, new Date(t), load)).toEqual({ skipped: 'not 31 December' });
    expect(await maybeSendYearly(e, TEN, load)).toMatchObject({ sent: true, year: '2026' });
    expect(sent[0].subject).toBe('Your 2026 Look back is ready to post');
    expect(sent[0]['header:' + YEARLY_HEADER + ':asText']).toBe('fitness-look-back-email');
    expect(await maybeSendYearly(e, new Date('2026-12-31T10:15:00Z'), load)).toEqual({ skipped: 'done this year' });
    expect(await maybeSendYearly(e, new Date('2027-01-01T10:00:00Z'), load)).toEqual({ skipped: 'done this year' });
    expect((await yearlyStatus(e, TEN)).next).toBe('2027-12-31 from 10:00');
    const later = [...ACTS, act('2027-02-01', 'Run', 5, 2400)];
    expect(await maybeSendYearly(e, new Date('2027-12-31T10:00:00Z'), async () => later)).toMatchObject({ sent: true, year: '2027' });
    expect(sent).toHaveLength(2);
  });
  it('stops after three tries, and catches up on New Year\'s Day about the year before', async () => {
    globalThis.fetch = vi.fn(async () => json({}, 500));
    const bad = env();
    for (let i = 0; i < 3; i++) await expect(maybeSendYearly(bad, TEN, load)).rejects.toThrow();
    expect(await maybeSendYearly(bad, TEN, load)).toEqual({ skipped: 'no tries left today' });
    expect(JSON.parse(bad.CACHE.m.get('yearly_email_v1'))).toMatchObject({ year: '2026', tries: 3, error: expect.any(String) });
    const sent = fastmail(), next = new Date('2027-01-01T10:00:00Z');
    expect((await yearlyStatus(bad, next)).next).toBe('2027-01-01 from 10:00');
    expect(await maybeSendYearly(bad, next, load)).toMatchObject({ sent: true, year: '2026' });
    expect(sent.map((m) => m.subject)).toEqual(['Your 2026 Look back is ready to post']);
    expect(await maybeSendYearly(bad, new Date('2027-01-01T10:15:00Z'), load)).toEqual({ skipped: 'done this year' });
    expect((await yearlyStatus(bad, next)).next).toBe('2027-12-31 from 10:00');
  });
  it('one sent by hand counts on the day and not before it', async () => {
    const sent = fastmail(), e = env();
    await sendYearly(e, '2026', '2026-12-30', ACTS);
    expect(await maybeSendYearly(e, TEN, load)).toMatchObject({ sent: true });
    const f = env();
    await sendYearly(f, '2026', '2026-12-31', ACTS);
    expect(await maybeSendYearly(f, TEN, load)).toEqual({ skipped: 'done this year' });
    expect(sent).toHaveLength(3);
  });
  it('sends nothing without a token, or for a year with nothing in it', async () => {
    const sent = fastmail();
    expect(await maybeSendYearly(env({ FASTMAIL_TOKEN: '' }), TEN, load)).toEqual({ skipped: 'no token' });
    await expect(maybeSendYearly(env(), TEN, async () => [])).rejects.toThrow('Nothing recorded in 2026');
    expect(sent).toHaveLength(0);
  });
  it('rides on the quarter-hour cron', async () => {
    const sent = fastmail(), pending = [], e = env({ CACHE: fakeKV({ activities_last_good_v3: JSON.stringify({ data: ACTS }) }) });
    await worker.scheduled({ cron: '*/15 * * * *', scheduledTime: TEN.getTime() }, e, { waitUntil: (p) => pending.push(p) });
    await Promise.all(pending);
    expect(sent.map((m) => m.subject)).toEqual(['Your 2026 Look back is ready to post']);
  });
});

describe('which year it is about', () => {
  const on = (t, param) => yearFor(param, { ZWIFT_TZ: 'Europe/London' }, new Date(t)).year;
  it('is this one, except on the first day of the next', () => {
    expect([on('2026-06-01T12:00:00Z'), on('2026-12-31T23:00:00Z'), on('2027-01-01T12:00:00Z'), on('2027-01-02T12:00:00Z'), on('2027-01-01T12:00:00Z', '2024')]).toEqual(['2026', '2026', '2026', '2027', '2024']);
  });
});

describe('who can see it', () => {
  const KEY = 'correct-horse-battery-staple', env = () => ({ ADMIN_KEY: KEY, CACHE: fakeKV({ activities_last_good_v3: JSON.stringify({ data: ACTS }) }) });
  const call = (path, key, method = 'GET') => worker.fetch(new Request('https://api.example' + path, { method, headers: key ? { 'X-Admin-Key': key } : {} }), env());
  it('needs the admin key, and previews without sending', async () => {
    globalThis.fetch = vi.fn(async () => json({}, 404));
    expect((await call('/yearly/preview')).status).toBe(401);
    expect((await call('/yearly/status', 'wrong')).status).toBe(401);
    expect((await call('/yearly/send', null, 'POST')).status).toBe(401);
    expect((await call('/yearly/send', KEY)).status).toBe(405);
    const res = await call('/yearly/preview?year=2025', KEY);
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(await res.text()).toContain('Your 2025 Look back is ready to post');
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
