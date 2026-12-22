// Puts what the `main` branch holds into a folder (a checkout of `main`):
// node site.mjs <folder>. The packed game, what the website needs to be
// installed and to run offline, and a README for players.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { argv } from 'node:process';

const to = argv[2];
if (!to) throw new Error('which folder?');
for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'icons', '.nojekyll']) cpSync(f, `${to}/${f}`, { recursive: true });

const [top, ...parts] = readFileSync('README.md', 'utf8').split(/^(?=## )/m);
const keep = parts.filter((p) => !/^## (Play|Under the hood|Deploying)/.test(p));
const play = `## Play

- **Online:** https://adra19.github.io/FG19/
- **Offline:** press *Download the game* on the home page, unpack it and open \`FG19.html\`, or take \`index.html\` from here. The whole game is in that one file.

`;
const credits = `## Credits

- Crowd sounds: [Free Crowd Cheering Sounds](https://opengameart.org/content/free-crowd-cheering-sounds) by Gregor Quendel (www.gregorquendel.com), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), edited. Applause: [Applause in a large hall or church](https://opengameart.org/content/applause-in-a-large-hall-or-church), posted by eXpl0it3r, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Samba instruments: FluidR3 by Frank Wen, MIT licence.
- 3D: [Three.js](https://threejs.org), MIT licence, copyright 2010-2026 three.js authors.
- Fonts: Source Serif 4 (Google Inc.) and JetBrains Mono (The JetBrains Mono Project Authors), [SIL Open Font License 1.1](https://scripts.sil.org/OFL).

The code the game is made from, its tests and the full licences are on the [\`source\` branch](https://github.com/AdrA19/FG19/tree/source).
`;
writeFileSync(`${to}/README.md`, `${top.split('\n\nThis is the `source` branch')[0].trimEnd()}\n\n${play}${keep.join('').trimEnd()}\n\n${credits}`);
