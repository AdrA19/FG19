// The game is one file, index.html: it must be up to date and need nothing from another site.
import { readFileSync } from 'node:fs';
import { stamp } from '../single.mjs';

const remote = ['game.html', 'style.css'].filter((f) => /(?:href|src|url\()=?["(]?https?:/.test(readFileSync(f, 'utf8')));
if (remote.length) { console.error('loaded from another site:', remote); process.exit(1); }
if (!readFileSync('index.html', 'utf8').includes(stamp())) { console.error('index.html is an old one: npm run single'); process.exit(1); }
console.log('offline ok');
