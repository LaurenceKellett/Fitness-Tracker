/* yearly.js — the 30 December email: the year's Look back is ready to post.
 *
 * buildYearly is pure, like buildWeekly: the stored activities, a year and today in, and
 * { subject, html, text } out. The pictures are drawn by the page, on the phone that saves
 * them, so the email carries the link that opens the right year and not the pictures.
 *
 * Strava's figures only. Nothing from Garmin is in it, because it is about what gets posted.
 *
 * It goes on the 30th from 10:00 London, after the 09:00 sync has brought in the morning's
 * outing, and on the 31st only if the 30th failed. It rides on the quarter-hour cron with the
 * weekly email, and the same WEEKLY_FROM, WEEKLY_TO and FASTMAIL_TOKEN send it.
 */
import calc from './calc.js';
import { sendMail } from './jmap.js';
import { DASHBOARD_URL, P, SPORT, card, delta, esc, f, figures, hrs, mi, note, ownerClock, page, plural, split, totals, weeklyTo } from './weekly.js';

const { typeGroup, reviewSpan } = calc;

export const YEARLY_HEADER = 'X-Fitness-Yearly';
export const YEARLY_HEADER_VALUE = 'fitness-look-back-email';
export const YEARLY_CODE = 'FT-LOOKBACK';
export const YEARLY_KV = 'yearly_email_v1';
const FROM_HOUR = 10, TRIES = 3;

// The whole year whatever sport the page was last left on: a link that says nothing about
// the sport opens on the one that was picked last.
export const lookBackUrl = (year) => `${DASHBOARD_URL}/?tab=review&year=${year}&type=All`;
const nth = (n) => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th');

/**
 * @param acts  the stored Strava activities
 * @param year  '2026'
 * @param today the owner's today, which decides whether the year is over
 */
export function buildYearly(acts, year, today) {
  const span = reviewSpan(year, today), so = span.partial ? ' so far' : '';
  const all = (acts || []).filter((a) => a && a.date), of = (y) => all.filter((a) => a.date.slice(0, 4) === String(y));
  const mine = of(year), t = totals(mine);
  const last = totals(of(+year - 1).filter((a) => !span.partial || a.date.slice(5) <= today.slice(5)));
  const secs = {};
  all.forEach((a) => { const y = a.date.slice(0, 4); if (y <= year) secs[y] = (secs[y] || 0) + (a.mt || 0); });
  const years = Object.keys(secs).length, rank = 1 + Object.values(secs).filter((v) => v > t.time).length;
  const place = !t.n || years < 3 || rank > 3 ? '' : `${rank === 1 ? 'Your biggest year' : `Your ${nth(rank)} biggest year`} of ${years}, by hours${so}.`;
  const headline = t.n ? `${mi(t.dist)} mi, ${hrs(t.time)} and ${plural(t.n, 'activity', 'activities')}${so}` : `Nothing recorded in ${year}`;
  // In grey: a quieter year than the last is not a warning.
  const vs = (k) => { const d = last.n ? delta(t[k], last[k]) : null; return d ? `<span class="mu" style="color:${P.muted};">${d.text} ${+year - 1}${span.partial ? ' at this point' : ''}</span>` : ''; };
  const by = {};
  mine.forEach((a) => { const g = typeGroup(a.type); by[g] = (by[g] || 0) + (a.mt || 0); });
  const mix = Object.entries(by).filter(([, v]) => v >= t.time * 0.005).sort((a, b) => b[1] - a[1]);
  const url = lookBackUrl(year);

  const steps = [
    ['Open the Look back', `The button below opens ${year}, with every sport in it.`],
    ['Save the pictures', 'On a phone, "Save all to your photos" is under the cards. Or open one card and save that one.'],
    ['Pick up to 20', 'That is as many as Instagram takes in one post. The feed and story sizes are both there.'],
    ['Add the video', 'The card with every route on it saves as a video too.'],
  ];
  // From the 31st the page counts the year as whole, and the pictures stop saying "so far".
  const wait = span.partial ? `The pictures say "so far" today. From 31 December they say the whole of ${year}, if you would rather wait for that.` : '';
  const row = ([a, b], i) => `<div style="${f(13, 600, 1.45)}color:${P.ink};margin:${i ? 12 : 0}px 0 0 0;">${i + 1}. ${esc(a)}</div><div style="${f(13, 400, 1.5)}color:${P.muted};">${esc(b)}</div>`;

  const sections = [];
  if (t.n) {
    sections.push(card(`${year}${so}`, esc(place), figures([
      { n: mi(t.dist) + ' mi', label: 'distance', sub: vs('dist') },
      { n: hrs(t.time), label: 'moving', sub: vs('time') },
      { n: Math.round(t.elv).toLocaleString('en-GB') + ' ft', label: 'climbed', sub: vs('elv') },
    ]) + (mix.length > 1 ? `<div style="margin-top:12px;">${split(mix.map(([g, v]) => ({ v, col: SPORT[g] || SPORT.Other, label: g === 'Virtual' ? 'Indoor ride' : g })))}</div>` : '')));
    sections.push(card('How to post it', '', steps.map(row).join('') + note(esc(wait))));
  }
  const subject = `Your ${year} Look back is ready to post`;
  const html = page({ subject, eyebrow: subject, headline, sections, button: `Open the ${year} Look back`, url,
    foot: `Sent once a year, on 30 December · fitness Look back email <span style="white-space:nowrap;">${YEARLY_CODE}</span>` });
  const text = [subject, '', headline + '.', place, '', url, '', ...(t.n ? steps.map(([a, b], i) => `${i + 1}. ${a}. ${b}`) : []), '', wait, '', `Fitness Look back email ${YEARLY_CODE}`]
    .join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
  return { subject, html, text, n: t.n };
}

// ── When it goes ─────────────────────────────────────────────────────────────
// ?year= takes any year; without it, the one the owner is in.
export function yearFor(param, env, at = new Date()) {
  const today = ownerClock(env, at).day;
  return { year: /^\d{4}$/.test(param || '') ? param : today.slice(0, 4), today };
}
const due = (clock) => /-12-3[01]$/.test(clock.day) && (clock.day.endsWith('31') || clock.hour >= FROM_HOUR);
async function readMark(env) {
  try { return JSON.parse((await env.CACHE.get(YEARLY_KV)) || 'null'); } catch (e) { return null; }
}
const writeMark = (env, o) => env.CACHE.put(YEARLY_KV, JSON.stringify(o));

export async function sendYearly(env, year, today, acts, { tries = 1, auto = false } = {}) {
  const mail = buildYearly(acts, year, today);
  if (!mail.n) throw new Error(`Nothing recorded in ${year}, so there is nothing to post.`);
  const id = await sendMail(env, { to: weeklyTo(env), subject: mail.subject, html: mail.html, text: mail.text, headers: { [YEARLY_HEADER]: YEARLY_HEADER_VALUE } });
  // One sent by hand on the day is that year's. One sent by hand to try it out in March is not.
  if (env.CACHE && year === today.slice(0, 4) && today.slice(5) >= '12-30') {
    await writeMark(env, { year, tries, sentAt: new Date().toISOString(), subject: mail.subject, ...(auto ? {} : { byHand: true }) });
  }
  return { year, subject: mail.subject, id };
}

export async function yearlyStatus(env, at) {
  const clock = ownerClock(env, at), last = env.CACHE ? await readMark(env) : null, y = clock.day.slice(0, 4);
  const done = !!(last && last.year === y && last.sentAt);
  return { ownerDay: clock.day, hour: clock.hour, next: `${done ? +y + 1 : y}-12-30 from ${FROM_HOUR}:00`, to: weeklyTo(env).map((x) => x.email), from: env.WEEKLY_FROM || null, tokenSet: !!env.FASTMAIL_TOKEN, last };
}

// `load` reads the stored activities, and is only called when there is something to send.
export async function maybeSendYearly(env, at, load) {
  if (!env.FASTMAIL_TOKEN || !env.CACHE) return { skipped: 'no token' };
  const clock = ownerClock(env, at), year = clock.day.slice(0, 4);
  if (!due(clock)) return { skipped: 'not 30 December' };
  const mark = await readMark(env), same = mark && mark.year === year;
  if (same && (mark.sentAt || (mark.tries || 0) >= TRIES)) return { skipped: 'done this year' };
  const tries = same ? (mark.tries || 0) + 1 : 1;
  // Written before each try, so a send whose own mark fails to save can repeat three times at most.
  await writeMark(env, { year, tries, triedAt: at.toISOString() });
  try {
    return { sent: true, ...(await sendYearly(env, year, clock.day, await load(), { tries, auto: true })) };
  } catch (err) {
    await writeMark(env, { year, tries, triedAt: at.toISOString(), error: err.message });
    throw err;
  }
}
