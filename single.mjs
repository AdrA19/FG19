// Packs the whole game into one page, FG19.html, that also runs straight from
// disk: npm run single
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { argv, env } from 'node:process';
import { pathToFileURL } from 'node:url';

const read = (f) => readFileSync(f, 'utf8'), base64 = (f) => readFileSync(f).toString('base64');
const under = (dir, end) => readdirSync(dir, { recursive: true }).map((f) => `${dir}/${f}`.replaceAll('\\', '/')).filter((f) => end.test(f)).sort();

/** Says which files the page was made from: tests/offline.test.mjs checks that it isn't an old one. */
export function stamp() {
  const h = createHash('sha256');
  for (const f of ['index.html', 'style.css', 'icons/192.png', ...under('src', /\.js$/), ...under('vendor', /\.(js|woff2)$/), ...under('sounds', /\.mp3$/)]) h.update(f).update(readFileSync(f));
  return `<!-- made by single.mjs from ${h.digest('hex').slice(0, 16)} -->`;
}

function build() {
  const args = ['src/main.js', '--bundle', '--format=esm', '--charset=utf8', '--minify-whitespace', '--minify-syntax', '--legal-comments=inline', '--alias:three=./vendor/three.module.js', '--alias:three/addons=./vendor/addons', '--log-level=warning'];
  const [cmd, first] = env.ESBUILD ? [env.ESBUILD, []] : ['npx', ['--yes', 'esbuild@0.25.0']];
  const js = execFileSync(cmd, [...first, ...args], { encoding: 'utf8', maxBuffer: 1e8 }).replace(/<\/script/gi, '<\\/script');
  let html = read('index.html');
  const swap = (from, to) => {
    if (html.split(from).length !== 2) throw new Error(`index.html should have this once: ${from}`);
    html = html.replace(from, () => to);
  };
  const css = read('style.css').replace(/vendor\/fonts\/[\w-]+\.woff2/g, (f) => `data:font/woff2;base64,${base64(f)}`);
  const sounds = Object.fromEntries(under('sounds', /\.mp3$/).map((f) => [f.slice(7, -4), base64(f)]));
  swap('<link rel="icon" href="icons/192.png">', `<link rel="icon" href="data:image/png;base64,${base64('icons/192.png')}">`);
  html = html.replace(/ {2}<link rel="(manifest|apple-touch-icon)".*\n/g, '').replace(/ {2}<script type="importmap">[\s\S]*?<\/script>\n/, '');
  swap('<link rel="stylesheet" href="style.css">', `<style>\n${css}</style>`);
  swap('</head>', `  <script>window.fg19sounds = ${JSON.stringify(sounds)};</script>\n</head>`);
  swap('<script type="module" src="src/main.js"></script>', `<script type="module">\n${js}\n</script>`);
  writeFileSync('FG19.html', `${html.trimEnd()}\n${stamp()}\n`);
}

if (import.meta.url === pathToFileURL(argv[1]).href) build();
