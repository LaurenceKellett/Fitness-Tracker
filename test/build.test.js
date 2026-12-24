import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcStamp, STAMP_RE, REVIEW_RE } from '../scripts/calc-stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// One deploy served a new index.html against a cached older calc.js, and the page died
// on a function the old file did not have. The page now names the exact calc.js it was
// written against; this is what keeps the name honest. Edit calc.js, run
// `npm run stamp`, or this fails.
describe('index.html and calc.js ship as a pair', () => {
  it('asks for the calc.js it was written against', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const m = STAMP_RE.exec(html);
    expect(m, 'index.html has no stamped calc.js tag').not.toBeNull();
    expect(m[1], 'the stamp is stale — run `npm run stamp`').toBe(calcStamp(root));
  });

  it('asks for the review.js it was written against', () => {
    const m = REVIEW_RE.exec(readFileSync(path.join(root, 'index.html'), 'utf8'));
    expect(m, 'index.html has no stamped review.js constant').not.toBeNull();
    expect(m[1], 'the stamp is stale — run `npm run stamp`').toBe(calcStamp(root, 'review.js'));
  });
});

describe('the gear photo map', () => {
  it('points every local entry at a file that exists', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const block = /const GEAR_IMAGES=\{([\s\S]*?)\n\};/.exec(html);
    expect(block, 'GEAR_IMAGES not found').not.toBeNull();
    const locals = [...block[1].matchAll(/'([^']+)':'(gear-images\/[^']+)'/g)];
    expect(locals.length).toBeGreaterThan(20);
    const missing = locals.filter(([, , file]) => !existsSync(path.join(root, file))).map(([, name, file]) => `${name} → ${file}`);
    expect(missing, 'photos named but not on disk').toEqual([]);
  });

  // Side-on, on white, wheels and soles at the same place: none of that can be tested, but
  // one size can, and a picture that skipped the treatment is almost never this shape.
  it('holds only local pictures, all of one size', () => {
    const html = readFileSync(path.join(root, 'index.html'), 'utf8');
    const block = /const GEAR_IMAGES=\{([\s\S]*?)\n\};/.exec(html)[1];
    expect(block.match(/'https?:[^']+'/g), 'a picture on someone else\'s server').toBeNull();
    const files = [...new Set([...block.matchAll(/'(gear-images\/[^']+)'/g)].map((m) => m[1]))];
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((f) => jpegSize(readFileSync(path.join(root, f))) !== '1000x625')).toEqual([]);
  });
});

// Width and height from the first start-of-frame marker.
function jpegSize(b) {
  for (let i = 2; i < b.length;) {
    if (b[i] !== 0xff) return 'not a jpeg';
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return `${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`;
    i += 2 + b.readUInt16BE(i + 2);
  }
  return 'no size';
}
