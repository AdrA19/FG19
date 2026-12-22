// The offline copy (sw.js) must hold every file the game loads.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { stamp } from '../single.mjs';

const list = new Set([...readFileSync('sw.js', 'utf8').match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]));
const files = execSync('git ls-files -co --exclude-standard src vendor icons sounds/*.mp3 index.html style.css manifest.webmanifest', { encoding: 'utf8' }).trim().split('\n').filter((f) => !f.endsWith('LICENSE'));
const missing = files.filter((f) => !list.has(f)), gone = [...list].filter((f) => f !== './' && !files.includes(f));
if (missing.length || gone.length) { console.error('sw.js is out of date', { missing, gone }); process.exit(1); }
const remote = ['index.html', 'style.css'].filter((f) => /(?:href|src|url\()=?["(]?https?:/.test(readFileSync(f, 'utf8')));
if (remote.length) { console.error('loaded from another site:', remote); process.exit(1); }
if (!readFileSync('FG19.html', 'utf8').includes(stamp())) { console.error('FG19.html is an old one: npm run single'); process.exit(1); }
console.log('offline ok');
