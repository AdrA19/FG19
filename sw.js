// Keeps a copy of the whole game so it runs without a connection. Online, the
// newest files always win; the copy is only used when the network isn't there.
const CACHE = 'fg19';
// Everything the game loads (tests/offline.test.mjs checks that none is missing).
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/192.png', 'icons/512.png',
  'vendor/fonts/jetbrains-mono.woff2',
  'vendor/fonts/source-serif-4.woff2',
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
  'src/render/players.js',
  'src/render/portraits.js',
  'src/render/world.js',
  'src/replay.js',
  'src/squadUI.js',
  'src/sim/ai.js',
  'src/sim/ball.js',
  'src/sim/constants.js',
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
