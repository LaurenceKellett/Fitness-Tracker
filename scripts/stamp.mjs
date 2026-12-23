// Rewrites index.html's calc.js and review.js stamps. Run after editing either;
// `npm test` fails while the stamp is stale.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calcStamp, STAMP_RE, REVIEW_RE } from './calc-stamp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stamp = calcStamp(root);
const file = path.join(root, 'index.html');
const html = readFileSync(file, 'utf8');
if (!STAMP_RE.test(html)) {
  console.error('index.html has no stamped calc.js tag (<script src="calc.js?v=…"></script>)');
  process.exit(1);
}
if (!REVIEW_RE.test(html)) {
  console.error("index.html has no stamped review.js constant (const REVIEW_SRC='review.js?v=…';)");
  process.exit(1);
}
const review = calcStamp(root, 'review.js');
const out = html.replace(STAMP_RE, `<script src="calc.js?v=${stamp}"></script>`)
  .replace(REVIEW_RE, `const REVIEW_SRC='review.js?v=${review}';`);
const both = `calc.js?v=${stamp} and review.js?v=${review}`;
if (out === html) {
  console.log(`index.html already asks for ${both}`);
} else {
  writeFileSync(file, out);
  console.log(`index.html now asks for ${both}`);
}
