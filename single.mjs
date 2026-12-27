// Packs the whole game (game.html and everything it loads) into one page,
// index.html: the website, the download and the artifact are all this one file.
// It also runs straight from disk. npm run single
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
  for (const f of ['game.html', 'single.mjs', 'style.css', 'icons/192.png', ...under('src', /\.js$/), ...under('vendor', /\.(js|woff2)$/), ...under('sounds', /\.mp3$/)]) h.update(f).update(readFileSync(f));
  return `<!-- made by single.mjs from ${h.digest('hex').slice(0, 16)} -->`;
}

// The page as it was sent, before the game touches it: this is what Download saves.
const COPY = `<script>
window.fg19copy = (() => {
  const head = [...document.querySelectorAll('head > meta[charset], head > meta[name=viewport], title, head > link[rel=icon], head > [data-fg]')].map((e) => e.outerHTML).join('\\n');
  const body = document.body.cloneNode(true);
  for (const e of body.querySelectorAll('script')) e.remove();
  body.querySelector('#loading').removeAttribute('style'); // its bar has moved since
  const sounds = [...document.querySelectorAll('body > script[data-fg]')].map((e) => e.outerHTML).join('\\n');
  return () => '<!DOCTYPE html>\\n<html lang="en">\\n<head>\\n' + head + '\\n</head>\\n<body>\\n' + body.innerHTML + '\\n' + sounds + '\\n' + document.getElementById('game').outerHTML + '\\n</body>\\n</html>\\n';
})();
</script>`;

function build() {
  const args = ['src/main.js', '--bundle', '--format=esm', '--charset=utf8', '--minify-whitespace', '--minify-syntax', '--legal-comments=inline', '--alias:three=./vendor/three.module.js', '--alias:three/addons=./vendor/addons', '--log-level=warning'];
  const [cmd, first] = env.ESBUILD ? [env.ESBUILD, []] : ['npx', ['--yes', 'esbuild@0.25.0']];
  const js = execFileSync(cmd, [...first, ...args], { encoding: 'utf8', maxBuffer: 1e8 }).replace(/<\/script/gi, '<\\/script');
  let html = read('game.html');
  const swap = (from, to) => {
    if (html.split(from).length !== 2) throw new Error(`game.html should have this once: ${from}`);
    html = html.replace(from, () => to);
  };
  const css = read('style.css').replace(/vendor\/fonts\/[\w-]+\.woff2/g, (f) => `data:font/woff2;base64,${base64(f)}`);
  const sounds = Object.fromEntries(under('sounds', /\.mp3$/).map((f) => [f.slice(7, -4), base64(f)]));
  swap('<link rel="icon" href="icons/192.png">', `<link rel="icon" href="data:image/png;base64,${base64('icons/192.png')}">`);
  html = html.replace(/ {2}<script type="importmap">[\s\S]*?<\/script>\n/, '');
  swap('<link rel="stylesheet" href="style.css">', `<style data-fg>\n${css}</style>`);
  swap('</head>', `  <script data-fg>window.fg19build = ${JSON.stringify(stamp().match(/[0-9a-f]{16}/)[0])}; window.fg19sounds = {};</script>\n</head>`);
  swap('<script data-fg src="src/loadingScene.js"></script>', `<script data-fg>\n${read('src/loadingScene.js')}</script>`);
  // Most of the page is sounds. They come after what is seen, in pieces, and each one moves the bar of the loading screen on.
  const pieces = [[]], all = Object.values(sounds).reduce((n, v) => n + v.length, 0);
  let size = 0, done = 0;
  for (const pair of Object.entries(sounds)) { if (size > 3e5) { pieces.push([]); size = 0; } pieces.at(-1).push(pair); size += pair[1].length; }
  const loading = pieces.map((list) => {
    done += list.reduce((n, [, v]) => n + v.length, 0);
    return `<script data-fg>Object.assign(window.fg19sounds, ${JSON.stringify(Object.fromEntries(list))}); window.fg19load?.(${(0.05 + 0.75 * done / all).toFixed(2)});</script>`;
  }).join('\n');
  swap('<script type="module" src="src/main.js"></script>', `${loading}\n${COPY}\n<script type="module" id="game">\n${js}\n</script>`);
  writeFileSync('index.html', `${html.trimEnd()}\n${stamp()}\n`);
}

if (import.meta.url === pathToFileURL(argv[1]).href) build();
