// The notes record (events, targets, what you have said is right) and the look round the
// diary: who may ask, what is kept, and that two devices never write over each other.
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../worker.js';

const KEY = 'correct-horse-battery-staple';
const kv = (seed = {}) => { const m = new Map(Object.entries(seed)); return { m, get: vi.fn(async (k) => m.get(k) ?? null), put: vi.fn(async (k, v) => { m.set(k, String(v)); }), delete: async (k) => { m.delete(k); } }; };
const env = (o = {}) => ({ CACHE: kv(), ADMIN_KEY: KEY, ...o });
const send = async (e, method, path, body) => {
  const r = await worker.fetch(new Request('https://api.example' + path, { method, headers: { 'X-Admin-Key': KEY, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), e);
  return { status: r.status, cache: r.headers.get('Cache-Control'), body: await r.json() };
};
const trip = { id: 't', from: '2026-05-24', to: '2026-06-06', title: 'Lisbon', kind: 'holiday' };
afterEach(() => vi.restoreAllMocks());

describe('/notes', () => {
  it('starts empty, keeps what it is given, and is never cached', async () => {
    const e = env();
    const first = await send(e, 'GET', '/notes');
    expect(first.body).toEqual({ events: [], goals: {}, seen: {}, updatedAt: 0 });
    expect(first.cache).toBe('no-store, private');
    const put = await send(e, 'PUT', '/notes', { notes: { events: [trip], goals: { 2026: { Ride: 4000 } }, seen: {}, admin: 1 }, base: 0 });
    expect(put.status).toBe(200);
    expect(put.body).toEqual({ events: [trip], goals: { 2026: { Ride: 4000 } }, seen: {}, updatedAt: expect.any(Number) });
    expect((await send(e, 'GET', '/notes')).body).toEqual(put.body);
  });
  it('refuses a write made from an older copy, and hands back the newer one', async () => {
    const e = env(), a = (await send(e, 'PUT', '/notes', { notes: { events: [trip] }, base: 0 })).body;
    const late = await send(e, 'PUT', '/notes', { notes: { events: [] }, base: 0 });
    expect(late.status).toBe(409);
    expect(late.body).toEqual(a);
    expect((await send(e, 'PUT', '/notes', { notes: { events: [] }, base: a.updatedAt })).status).toBe(200);
  });
  it('takes a write built on something newer than a slow read shows', async () => {
    const e = env(), a = (await send(e, 'PUT', '/notes', { notes: { events: [trip] }, base: 0 })).body;
    e.CACHE.get.mockResolvedValueOnce(null);
    const b = await send(e, 'PUT', '/notes', { notes: { events: [trip], seen: { 'race:1': 1 } }, base: a.updatedAt });
    expect(b.status).toBe(200);
    expect(b.body.updatedAt).toBeGreaterThan(a.updatedAt);
  });
  it('never takes a failed read for an empty record', async () => {
    const e = env(); await send(e, 'PUT', '/notes', { notes: { events: [trip] }, base: 0 });
    const writes = e.CACHE.put.mock.calls.length;
    e.CACHE.get.mockRejectedValue(new Error('down'));
    expect((await send(e, 'GET', '/notes')).status).toBe(503);
    expect((await send(e, 'PUT', '/notes', { notes: { events: [] }, base: 0 })).status).toBe(503);
    expect(e.CACHE.put.mock.calls.length).toBe(writes);
  });
  it('says so when it cannot be saved, or is not something it can keep', async () => {
    const e = env(); e.CACHE.put.mockRejectedValueOnce(new Error('429 Too Many Requests'));
    expect((await send(e, 'PUT', '/notes', { notes: { events: [trip] }, base: 0 })).status).toBe(503);
    for (const bad of ['{', { base: 0 }, { notes: 'x', base: 0 }]) expect((await send(e, 'PUT', '/notes', bad)).status).toBe(400);
    expect((await send(e, 'POST', '/notes', { notes: {} })).status).toBe(405);
  });
});

describe('/calendar-around', () => {
  const google = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', GOOGLE_REFRESH_TOKEN: 'r' };
  const range = { from: '2026-05-24', to: '2026-06-07' };
  const stub = (items, status = 200) => {
    const asked = [];
    globalThis.fetch = vi.fn(async (url, o = {}) => { const u = String(url); asked.push((o.method || 'GET') + ' ' + u); return new Response(JSON.stringify(u.includes('/token') ? { access_token: 'g' } : { items }), { status: u.includes('/token') ? 200 : status, headers: { 'Content-Type': 'application/json' } }); });
    return asked;
  };
  it('says when there is no calendar to look in, and asks no one', async () => {
    const asked = stub([]);
    expect((await send(env(), 'POST', '/calendar-around', { ranges: [range] })).body).toEqual({ configured: false, found: [] });
    expect(asked).toEqual([]);
  });
  it('reads the main calendar only, gives back names and dates only, and keeps nothing', async () => {
    const asked = stub([{ summary: 'Lisbon ✈️', description: 'booking ref ABC', location: 'Gate 4', attendees: [{ email: 'a@example.com' }], start: { date: '2026-05-24' }, end: { date: '2026-06-07' } }]);
    const e = env(google), r = await send(e, 'POST', '/calendar-around', { ranges: [range, { from: 'x', to: 'y' }, { from: '2026-02-02', to: '2026-02-01' }] });
    expect(r.body).toEqual({ configured: true, found: [{ ...range, events: [{ title: 'Lisbon', from: '2026-05-24', to: '2026-06-06', away: true }] }] });
    expect(r.cache).toBe('no-store, private');
    const reads = asked.filter((u) => u.includes('/calendar/v3/'));
    expect(reads.length).toBe(1);
    expect(reads[0]).toMatch(/^GET .*\/calendars\/primary\/events\?/);
    expect(decodeURIComponent(reads[0])).not.toMatch(/description|location|attendees/);
    expect(e.CACHE.put).not.toHaveBeenCalled();
  });
  it('asks about a dozen stretches at most, and says when Google refuses', async () => {
    const asked = stub([]);
    await send(env(google), 'POST', '/calendar-around', { ranges: Array(40).fill(range) });
    expect(asked.filter((u) => u.includes('/calendar/v3/')).length).toBe(12);
    stub([], 403);
    expect((await send(env(google), 'POST', '/calendar-around', { ranges: [range] })).status).toBe(502);
  });
});
