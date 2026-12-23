// The stamps index.html carries on its calc.js and review.js requests: the first eight hex digits of a
// SHA-1 of the file, line endings normalised so a CRLF checkout on Windows and the LF
// copy Pages serves agree on it. Shared by `npm run stamp` and the test that checks it.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

export function calcStamp(root, file = 'calc.js') {
  const src = readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  return createHash('sha1').update(src).digest('hex').slice(0, 8);
}

export const STAMP_RE = /<script src="calc\.js\?v=([0-9a-f]{8})"><\/script>/;
// review.js is fetched on demand, so its stamp lives in a constant instead of a tag.
export const REVIEW_RE = /const REVIEW_SRC='review\.js\?v=([0-9a-f]{8})';/;
