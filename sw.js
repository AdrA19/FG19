// Keeps a copy of the whole game so it runs without a connection. Online, the
// newest files always win; the copy is only used when the network isn't there.
const CACHE = 'fg19';
// Everything the game loads (tests/offline.test.mjs checks that none is missing).
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/192.png', 'icons/512.png', 'icons/icon.svg',
  'vendor/fonts/jetbrains-mono.woff2',
  'vendor/fonts/source-serif-4.woff2',
  'sounds/applause-1.mp3',
  'sounds/boo-1.mp3',
  'sounds/bounce-1.mp3',
  'sounds/bounce-2.mp3',
  'sounds/calm-1.mp3',
  'sounds/catch-1.mp3',
  'sounds/catch-2.mp3',
  'sounds/chant-1.mp3',
  'sounds/cheer-1.mp3',
  'sounds/cheer-2.mp3',
  'sounds/clap-1.mp3',
  'sounds/clap-2.mp3',
  'sounds/click-1.mp3',
  'sounds/drum-1.mp3',
  'sounds/fence-1.mp3',
  'sounds/fence-2.mp3',
  'sounds/groan-1.mp3',
  'sounds/kick-1.mp3',
  'sounds/kick-2.mp3',
  'sounds/kick-3.mp3',
  'sounds/loud-1.mp3',
  'sounds/net-1.mp3',
  'sounds/net-2.mp3',
  'sounds/ooh-1.mp3',
  'sounds/ooh-2.mp3',
  'sounds/post-1.mp3',
  'sounds/post-2.mp3',
  'sounds/roar-1.mp3',
  'sounds/roar-2.mp3',
  'sounds/shot-1.mp3',
  'sounds/shot-2.mp3',
  'sounds/shot-3.mp3',
  'sounds/slide-1.mp3',
  'sounds/slide-2.mp3',
  'sounds/step-1.mp3',
  'sounds/step-2.mp3',
  'sounds/step-3.mp3',
  'sounds/step-4.mp3',
  'sounds/tackle-1.mp3',
  'sounds/tackle-2.mp3',
  'sounds/tap-1.mp3',
  'sounds/tap-2.mp3',
  'sounds/tap-3.mp3',
  'sounds/english-1.mp3',
  'sounds/english-2.mp3',
  'sounds/english-3.mp3',
  'sounds/samba-1.mp3',
  'sounds/spanish-1.mp3',
  'sounds/spanish-2.mp3',
  'sounds/spanish-3.mp3',
  'sounds/whistle-1.mp3',
  'sounds/whistle-2.mp3',
  'sounds/whoosh-1.mp3',
  'src/audio.js',
  'src/cards.js',
  'src/clips.js',
  'src/controller.js',
  'src/crest.js',
  'src/input.js',
  'src/leagueUI.js',
  'src/main.js',
  'src/music.js',
  'src/render/animate.js',
  'src/render/blocks.js',
  'src/render/body.js',
  'src/render/cage.js',
  'src/render/ground.js',
  'src/render/flesh.js', 'src/render/hands.js',
  'src/render/players.js',
  'src/render/portraits.js',
  'src/render/rooftop.js',
  'src/render/world.js',
  'src/replay.js',
  'src/cupUI.js',
  'src/playlist.js',
  'src/sim/cup.js',
  'src/shouts.js', 'src/squadUI.js',
  'src/sim/ai.js',
  'src/sim/ball.js',
  'src/sim/constants.js',
  'src/sim/injuries.js',
  'src/sim/league.js',
  'src/sim/match.js',
  'src/sim/player.js',
  'src/sim/referee.js',
  'src/sim/squad.js',
  'src/sim/tactics.js',
  'src/sim/teams.js',
  'src/sim/vec.js',
  'src/tacticsUI.js',
  'src/touch.js',
  'src/tutorial.js',
  'vendor/addons/postprocessing/EffectComposer.js',
  'vendor/addons/postprocessing/MaskPass.js',
  'vendor/addons/postprocessing/OutputPass.js',
  'vendor/addons/postprocessing/Pass.js',
  'vendor/addons/postprocessing/RenderPass.js',
  'vendor/addons/postprocessing/ShaderPass.js',
  'vendor/addons/postprocessing/UnrealBloomPass.js',
  'vendor/addons/shaders/CopyShader.js',
  'vendor/addons/shaders/LuminosityHighPassShader.js',
  'vendor/addons/shaders/OutputShader.js',
  'vendor/three.core.js',
  'vendor/three.module.js',
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request, { ignoreSearch: true });
    try {
      // 'no-cache' asks the server whether the file changed, so old and new files never mix.
      const res = await fetch(url.href, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
      if (res.ok) { if (!url.search) e.waitUntil(cache.put(e.request, res.clone())); return res; }
      return (await saved()) || res;
    } catch (err) {
      const copy = await saved();
      if (copy) return copy;
      throw err;
    }
  })());
});
