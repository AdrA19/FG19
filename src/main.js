import * as THREE from 'three';
import { Match } from './sim/match.js';
import { CLUBS } from './sim/teams.js';
import { HALF_L, HALF_W, HEAD_H, SIM_DT, BALL_R, BOX_DEPTH, BOX_W, CIRCLE_R, SCALE, GOAL_W, GOAL_H, setArena } from './sim/constants.js';
import { dirFromYaw, clamp } from './sim/vec.js';
import { buildWorld } from './render/world.js';
import { buildBlockWorld } from './render/blocks.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { PlayerView } from './render/players.js';
import { Input } from './input.js';
import { initTouch } from './touch.js';
import { HumanController, ACTIONS } from './controller.js';
import { Audio } from './audio.js';
import { renderTacticsForm } from './tacticsUI.js';
import { defaultTactics, describe, MENTALITY } from './sim/tactics.js';

const $ = (id) => document.getElementById(id);
window.addEventListener('error', (e) => { const el = $('error'); el.textContent = String(e.message || e); el.classList.remove('hidden'); });

// ------------------------------------------------------------------ settings
const SETTINGS_KEY = 'touchline.settings.v1';
// Storage can be blocked (private windows, embedded pages): play on without it.
function loadSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } }
const settings = Object.assign(
  { sensitivity: 1, fov: 82, touchCam: true, graphics: 'high', pixel: 'off', invertY: false, theme: 'auto', mode: 'match', practiceOn: 'full', practiceVs: 'keeper', ballControl: 'normal', volume: 0.6, view: 'fps', switching: 'smart', half: 240, difficulty: 'pro', home: 0, away: 1 },
  loadSettings(),
);
settings.tactics = Object.assign(defaultTactics(), settings.tactics);
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* not saved */ } };

// ------------------------------------------------------------------ renderer
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// One scene per arena, built the first time it is needed.
const worlds = {};
const arenaFor = () => (settings.mode === 'cage' || (settings.mode === 'practice' && settings.practiceOn === 'cage') ? 'cage' : 'full');
const blocky = () => settings.graphics === 'ultra';
function worldFor(arena) {
  setArena(arena);
  const clubs = [CLUBS[settings.home] || CLUBS[0], CLUBS[settings.away] || CLUBS[1]];
  return blocky() ? (worlds[`${arena} blocks`] ||= buildBlockWorld(clubs)) : (worlds[arena] ||= buildWorld(renderer, clubs));
}
let world = worldFor(arenaFor());
let { scene } = world;
const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.05, 600);
camera.rotation.order = 'YXZ';
// Post-processing: bloom makes the floodlights and roof strips glow.
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.5, 0.92);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// Pixel mode: a tiny picture scaled up in hard squares, with few colours and a
// checker pattern between shades.
const retro = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float checker = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) * 0.5 - 0.25;
      gl_FragColor = vec4(floor(c * 15.0 + 0.5 + checker) / 15.0, 1.0);
    }`,
});
composer.addPass(retro);
const pixelMode = () => settings.pixel === 'on';
function applyQuality() {
  const high = settings.graphics === 'high';
  bloom.enabled = high;
  retro.enabled = pixelMode();
  // Smooth before shrinking to big pixels, or thin pitch lines break up.
  for (const t of [composer.renderTarget1, composer.renderTarget2]) { t.samples = pixelMode() ? 4 : 0; t.dispose(); }
  document.body.classList.toggle('pixel', pixelMode());
  world.sun.shadow.mapSize.set(high ? 4096 : 1024, high ? 4096 : 1024);
  if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
  resize();
}
function resize() {
  // One pixel-mode square is a whole number of screen pixels.
  const ratio = pixelMode() ? 1 / Math.max(2, Math.round(innerHeight / 270)) : settings.graphics === 'high' ? Math.min(devicePixelRatio, 2) : 1;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  // Same whole-pixel size as the canvas.
  composer.setPixelRatio(1);
  composer.setSize(canvas.width, canvas.height);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
applyQuality();
// Light mode plays by day, dark mode at night. Auto follows the device.
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && prefersDark.matches);
  document.documentElement.dataset.look = dark ? 'dark' : 'light';
  world.setDay(!dark);
  bloom.strength = dark ? 0.32 : 0.06;
}
prefersDark.addEventListener('change', applyTheme);
applyTheme();

/** Swap to the arena the current settings ask for (menu and kick-off only). */
function setVenue() {
  const next = worldFor(arenaFor());
  if (next === world) return;
  for (const v of views) scene.remove(v.root);
  world = next;
  scene = renderPass.scene = world.scene;
  applyQuality();
  applyTheme();
  makeViews();
}
/** Player models for the current match, in the current graphics style. */
function makeViews() {
  views = running ? match.players.map((p) => new PlayerView(p, match.teams[p.team].club, scene, blocky())) : [];
}

const input = new Input(canvas);
const audio = new Audio();
initTouch(input, { pause: () => setPaused(true), tactics: () => toggleTactics(true), newBall: () => match?.newBall(), look: () => viewMode === 'fps' });

// ------------------------------------------------------------------- game
let match = null, controller = null, views = [], viewMode = settings.view;
let running = false, paused = false;
const camState = { pos: new THREE.Vector3(0, 30, 60), look: new THREE.Vector3(), from: new THREE.Vector3(), blend: 1 };
const ballQuat = new THREE.Quaternion();

function startMatch() {
  const clubs = [CLUBS[settings.home], CLUBS[settings.away === settings.home ? (settings.home + 1) % CLUBS.length : settings.away]];
  setVenue();
  match = new Match({
    arena: arenaFor(), practice: settings.mode === 'practice' ? settings.practiceVs : null, stickyBall: settings.ballControl !== 'advanced',
    halfSeconds: Number(settings.half), difficulty: settings.difficulty, humanTeam: 0,
    playerLock: settings.switching === 'off', autoSwitch: settings.switching === 'smart', clubs, seed: (Math.random() * 1e9) | 0,
    tactics: [{ ...settings.tactics }, null],
  });
  for (const v of views) scene.remove(v.root);
  running = true;
  makeViews();
  controller = new HumanController(match, input, settings);
  viewMode = settings.view;
  $('sb-home').textContent = clubs[0].short; $('sb-home').style.setProperty('--c', clubs[0].shirt);
  $('sb-away').textContent = clubs[1].short; $('sb-away').style.setProperty('--c', clubs[1].shirt);
  $('menu').classList.add('hidden');
  $('result').classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.body.dataset.playing = settings.mode;
  document.body.classList.toggle('pro', settings.switching === 'off');
  running = true; paused = false;
  audio.start(); audio.setVolume(settings.volume);
  audio.whistle();
  if (viewMode === 'fps') input.lock();
  camState.blend = 1;
}

function setPaused(on) {
  if (!running) return;
  paused = on;
  input.releaseAll();
  $('pause').classList.toggle('hidden', !on);
  if (on) { input.unlock(); syncPauseUI(); }
  else if (viewMode === 'fps') input.lock();
}

input.onLockChange = (locked) => {
  if (!locked && running && viewMode === 'fps' && !paused && !tacticsOpen && match.state !== 'fulltime') setPaused(true);
};
let tacticsOpen = false;
function applySwitching() {
  match.opts.autoSwitch = settings.switching === 'smart';
  match.opts.playerLock = settings.switching === 'off';
  document.body.classList.toggle('pro', settings.switching === 'off');
}
function toggleTactics(on) {
  if (!running) return;
  tacticsOpen = on;
  input.releaseAll();
  $('tactics').classList.toggle('hidden', !on);
  if (on) {
    paused = true;
    input.unlock();
    const [a, b] = match.teams;
    $('tactics-score').textContent = `${a.club.short} ${a.score} - ${b.score} ${b.club.short} · ${match.minute}'`;
    renderTacticsForm($('game-tactics'), () => match.teams[0].tactics, (patch) => {
      match.setTactics(0, patch);
      Object.assign(settings.tactics, patch); saveSettings();
    });
  } else {
    paused = false;
    if (viewMode === 'fps') input.lock();
  }
}

addEventListener('keydown', (e) => {
  if (!running) return;
  if (e.code === 'KeyT' && $('pause').classList.contains('hidden')) { toggleTactics(!tacticsOpen); return; }
  if (tacticsOpen) { if (e.code === 'Escape') toggleTactics(false); return; }
  const digit = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(e.code);
  if (digit >= 0 && !paused) match.setTactics(0, { mentality: MENTALITY[digit].key });
  if (e.code === 'Escape' && viewMode !== 'fps') setPaused(!paused);
  if (e.code === 'KeyP') setPaused(!paused);
  if (e.code === 'KeyB' && !paused) match.newBall();
  if (e.code === 'KeyH') $('controls-panel').classList.toggle('hidden');
  if (e.code === 'KeyV' && !paused) {
    viewMode = viewMode === 'fps' ? 'broadcast' : 'fps';
    if (viewMode === 'fps') input.lock(); else input.unlock();
    camState.blend = 0; camState.from.copy(camera.position);
  }
});
canvas.addEventListener('click', () => { if (running && !paused && viewMode === 'fps' && !input.locked) input.lock(); });

// -------------------------------------------------------------- menu UI
function syncMode() {
  document.body.dataset.mode = settings.mode;
  $('start').textContent = settings.mode === 'practice' ? 'Start practice' : 'Kick off';
}
function initMenu() {
  for (const seg of document.querySelectorAll('.seg')) {
    const key = seg.dataset.opt;
    for (const b of seg.querySelectorAll('button')) {
      b.classList.toggle('on', String(settings[key]) === b.dataset.v);
      b.addEventListener('click', () => {
        settings[key] = b.dataset.v; saveSettings();
        // The same option can appear in both the menu and the pause screen.
        for (const o of document.querySelectorAll(`.seg[data-opt="${key}"] button`)) o.classList.toggle('on', o.dataset.v === b.dataset.v);
        if (key === 'theme') applyTheme();
        if (key === 'graphics') setVenue();
        if (key === 'graphics' || key === 'pixel') applyQuality();
        if (key === 'ballControl' && match) match.opts.stickyBall = settings.ballControl !== 'advanced';
        if (key === 'switching' && match) applySwitching();
        if (key === 'mode' || key === 'practiceOn') { syncMode(); if (!running) setVenue(); }
      });
    }
  }
  for (const [id, key] of [['club-home', 'home'], ['club-away', 'away']]) {
    const sel = $(id);
    CLUBS.forEach((c, i) => { const o = document.createElement('option'); o.value = i; o.textContent = c.name; sel.appendChild(o); });
    sel.value = settings[key];
    sel.addEventListener('change', () => { settings[key] = Number(sel.value); saveSettings(); });
  }
  $('start').addEventListener('click', startMatch);
  syncMode();
  renderTacticsForm($('menu-tactics'), () => settings.tactics, (patch) => { Object.assign(settings.tactics, patch); saveSettings(); });
  $('tactics-close').addEventListener('click', () => toggleTactics(false));
  $('again').addEventListener('click', () => { $('result').classList.add('hidden'); $('menu').classList.remove('hidden'); running = false; $('hud').classList.add('hidden'); });
  $('resume').addEventListener('click', () => setPaused(false));
  $('quit').addEventListener('click', () => { paused = false; running = false; $('pause').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden'); });
  const bind = (id, key, prop = 'value', conv = Number) => {
    const el = $(id);
    el.addEventListener('input', () => { settings[key] = conv(el[prop]); saveSettings(); applySettings(); });
  };
  bind('sens', 'sensitivity'); bind('fov', 'fov'); bind('vol', 'volume'); bind('invert', 'invertY', 'checked', Boolean); bind('touchcam', 'touchCam', 'checked', Boolean);
}
function syncPauseUI() { $('sens').value = settings.sensitivity; $('fov').value = settings.fov; $('vol').value = settings.volume; $('invert').checked = settings.invertY; $('touchcam').checked = settings.touchCam; }
function applySettings() { audio.setVolume(settings.volume); }
initMenu();

// ---------------------------------------------------------------- events
let toastTimer = 0;
function toast(text, dur = 1.6) {
  const el = $('toast');
  el.textContent = text; el.classList.add('show');
  toastTimer = dur;
}
function handleEvents() {
  for (const e of match.drainEvents()) {
    switch (e.type) {
      case 'kick': audio.kick(e.strength); break;
      case 'touch': case 'deflect': audio.kick(Math.min(6, (e.strength || 4))); break;
      case 'tackle': audio.kick(5); audio.react(0.2); break;
      case 'whistle': audio.whistle(e.long); break;
      case 'shot': audio.react(0.5); break;
      case 'save': audio.react(0.9); toast(e.caught ? 'SAVED' : 'PARRIED', 1); break;
      case 'goal': {
        audio.goal();
        const club = match.teams[e.team].club;
        const who = e.scorer ? `${e.scorer.name} (${e.scorer.number})` : 'Own goal';
        toast('GOAL!', 3);
        $('hint').textContent = `${club.name} — ${who}`;
        hintHold = 3;
        break;
      }
      case 'restart': if (e.kind !== 'kickoff' && e.kind !== 'penalty') toast(e.text, 1.2); break;
      case 'toast': toast(e.text, 2.2); break;
      case 'fulltime': setTimeout(showResult, 2500); break;
      case 'switch': camState.blend = 0; camState.from.copy(camera.position); break;
      case 'reset': controller.yaw = match.human.yaw; controller.pitch = -0.08; break;
      case 'call': toast('“Here!”', 0.7); break;
      case 'tactics': toast(e.text, 1.4); break;
    }
  }
  for (const be of match.ball.events) {
    if (be.type === 'post') { audio.post(); toast('WOODWORK!', 1.2); }
    else if (be.type === 'net') audio.net();
    else if (be.type === 'cage') audio.fence(be.strength);
    else if (be.type === 'bounce' && be.strength > 2) audio.kick(be.strength * 0.4);
  }
  match.ball.events.length = 0;
}

function showResult() {
  input.unlock();
  const [a, b] = match.teams;
  $('result-score').textContent = `${a.club.short} ${a.score} - ${b.score} ${b.club.short}`;
  const tot = match.stats[0].possession + match.stats[1].possession || 1;
  const rows = [
    ['Possession', `${Math.round(100 * match.stats[0].possession / tot)}%`, `${Math.round(100 * match.stats[1].possession / tot)}%`],
    ['Shots', match.stats[0].shots, match.stats[1].shots],
    ['On target', match.stats[0].onTarget, match.stats[1].onTarget],
    ['Passes', match.stats[0].passes, match.stats[1].passes],
  ];
  $('result-stats').innerHTML = rows.map(([k, x, y]) => `<tr><td>${x}</td><td style="text-align:center">${k}</td><td style="text-align:right">${y}</td></tr>`).join('');
  $('result').classList.remove('hidden');
}

// ------------------------------------------------------------------ camera
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
// Broadcast view: what the mouse is pointing at. The goal mouth first, so you
// can pick a corner; otherwise the ground.
const ray = new THREE.Raycaster();
const cursorAt = new THREE.Vector3();
function cursorSpot() {
  if (!input.cursor || input.touch || !match.human) return null;
  camera.updateMatrixWorld();
  ray.setFromCamera(tmpV2.set((input.cursor.x / innerWidth) * 2 - 1, 1 - (input.cursor.y / innerHeight) * 2, 0), camera);
  const { origin: o, direction: d } = ray.ray;
  const gx = match.attackGoalX(match.human.team);
  if (Math.abs(d.x) > 1e-4) {
    const t = (gx - o.x) / d.x, y = o.y + d.y * t, z = o.z + d.z * t;
    if (t > 0 && y > 0.05 && y < GOAL_H && Math.abs(z) < GOAL_W / 2) return cursorAt.set(gx, y, z);
  }
  if (d.y > -0.02) return null;
  const t = -o.y / d.y;
  return cursorAt.set(clamp(o.x + d.x * t, -HALF_L, HALF_L), 0, clamp(o.z + d.z * t, -HALF_W, HALF_W));
}
function updateCamera(dt) {
  const h = match.human;
  const fps = viewMode === 'fps' && h;
  const targetFov = fps ? settings.fov + (h.input.sprint && Math.hypot(h.vel.x, h.vel.z) > 6 ? 7 : 0) : 42;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
  camera.updateProjectionMatrix();

  if (fps) {
    const sp = Math.hypot(h.vel.x, h.vel.z);
    const bob = Math.sin(h.animPhase * 2) * 0.035 * Math.min(1, sp / 7);
    const sway = Math.cos(h.animPhase) * 0.025 * Math.min(1, sp / 7);
    const f = dirFromYaw(controller.yaw);
    let y = h.pos.y + HEAD_H - 0.06 + bob;
    if (h.slide > 0) y -= 0.9;
    tmpV.set(h.pos.x + f.x * 0.12 - f.z * sway, y, h.pos.z + f.z * 0.12 + f.x * sway);
    // Smooth hop between players on switch
    camState.blend = Math.min(1, camState.blend + dt / 0.35);
    const k = 1 - Math.pow(1 - camState.blend, 3);
    camera.position.lerpVectors(camState.from, tmpV, k);
    camera.rotation.set(controller.pitch, -controller.yaw - Math.PI / 2, h.slide > 0 ? 0.15 : 0);
  } else {
    const b = match.ball.pos;
    const tx = clamp(b.x * 0.88, -HALF_L + 8, HALF_L - 8);
    if (match.cage) tmpV.set(b.x * 0.5, 15, HALF_W + 13);
    else tmpV.set(tx, 19, HALF_W + 15 + b.z * 0.12);
    tmpV2.set(clamp(b.x * 0.95, -HALF_L, HALF_L), 0, b.z * 0.55);
    camState.pos.lerp(tmpV, Math.min(1, dt * 2.5));
    camState.look.lerp(tmpV2, Math.min(1, dt * 3));
    camState.blend = Math.min(1, camState.blend + dt / 0.6);
    camera.position.lerpVectors(camState.from, camState.pos, 1 - Math.pow(1 - camState.blend, 3));
    camera.lookAt(camState.look);
  }
}

// --------------------------------------------------------------- render sync
function syncScene(dt) {
  const h = match.human;
  const fps = viewMode === 'fps';
  for (const v of views) {
    const isMe = v.p === h;
    v.setFirstPerson(fps && isMe && camState.blend > 0.6);
    const showLabel = fps ? (!isMe && v.p.team === h?.team) : false;
    v.update(camera, showLabel, match.ball.pos, performance.now() / 1000, isMe && controller.charge ? Math.max(0.05, controller.power) : 0);
    v.setHighlight(v.p === controller.passCandidate);
  }
  // Ball
  const b = match.ball;
  // Drawn larger from the broadcast camera, still resting on the grass.
  const big = fps ? 1 : 1.35;
  world.ballMesh.scale.setScalar(big);
  world.ballMesh.position.set(b.pos.x, b.pos.y + BALL_R * (big - 1), b.pos.z);
  const onGround = b.pos.y < BALL_R + 0.02;
  if (onGround) tmpV.set(b.vel.z, 0, -b.vel.x).divideScalar(BALL_R);
  else tmpV.set(b.spin.x, b.spin.y, b.spin.z);
  const w = tmpV.length();
  if (w > 1e-3) {
    const q = new THREE.Quaternion().setFromAxisAngle(tmpV.normalize(), w * dt);
    ballQuat.premultiply(q);
    world.ballMesh.quaternion.copy(ballQuat);
  }
  world.blob.position.set(b.pos.x, 0.012, b.pos.z);
  const hs = Math.max(0.3, 1 - b.pos.y / 6);
  world.blob.scale.setScalar(big * (1 + b.pos.y * 0.25));
  world.blob.material.opacity = 0.35 * hs;

  // Shadow camera follows the action
  world.sun.target.position.set(b.pos.x * 0.8, 0, b.pos.z * 0.6);
  world.sun.position.set(world.sun.target.position.x - 30, 60, world.sun.target.position.z + 25);

  // Pass-target ring
  const pc = controller.passCandidate;
  world.ring.visible = !!pc;
  if (pc) { world.ring.position.set(pc.pos.x, 0.02, pc.pos.z); world.ring.rotation.z += dt * 2; }
  // Controlled player marker (broadcast)
  world.marker.visible = !fps && !!h;
  world.marker.scale.setScalar(1.8);
  world.meRing.visible = !fps && !!h;
  if (h) {
    // Shrinks in on the new player after a switch.
    world.meRing.position.set(h.pos.x, 0.025, h.pos.z);
    world.meRing.scale.setScalar(1 + 3 * Math.max(0, 1 - (match.time - (match.lastSwitch ?? -9)) / 0.35));
  }
  if (h) world.marker.position.set(h.pos.x, h.pos.y + 2.75 + Math.sin(performance.now() / 200) * 0.08, h.pos.z);
  // Crosshair landing marker on the goal mouth
  const aiming = fps ? controller.aimValid
    : controller.cursor && controller.context === 'attack';
  world.aimDot.visible = !!aiming;
  if (aiming) {
    const a = fps ? controller.aimPoint : controller.cursor;
    world.aimDot.scale.setScalar(fps ? Math.max(1.5, Math.hypot(a.x - h.pos.x, a.z - h.pos.z) * 0.075) : 4);
    world.aimDot.position.set(a.x, Math.max(a.y, 0.03), a.z);
    if (a.y === 0) world.aimDot.rotation.set(-Math.PI / 2, 0, 0);
    else world.aimDot.rotation.set(0, Math.PI / 2, 0);
  }
}

// ------------------------------------------------------------------- HUD
let hintHold = 0;
// Touch cam: small picture-in-picture over the shoulder when the ball is at
// your feet but below the first-person view.
const feetCam = new THREE.PerspectiveCamera(55, 300 / 170, 0.05, 300);
let feetCamOn = false;
function updateFeetCam() {
  const h = match.human;
  feetCamOn = false;
  if (viewMode !== 'fps' || !h || !settings.touchCam) return;
  const bp = match.ball.pos;
  if (h.pos.distXZ(bp) > 4) return;
  tmpV.set(bp.x, bp.y, bp.z).project(camera);
  if (tmpV.z <= 1 && tmpV.y > -0.92 && Math.abs(tmpV.x) < 0.95) return; // already visible
  const f = dirFromYaw(controller.yaw);
  feetCam.position.set(h.pos.x - f.x * 2.6, 2.3, h.pos.z - f.z * 2.6);
  feetCam.lookAt(bp.x + f.x * 1.5, 0.2, bp.z + f.z * 1.5);
  feetCamOn = true;
}
const mm = $('minimap').getContext('2d');
const ACTION_LABEL = { shot: 'Hard', pass: 'Low', lob: 'Lofted', press: 'Pressure', slide: 'Slide', switch: 'Switch', call: 'Call' };
const actionBtns = [...document.querySelectorAll('.act')];
/** How the hint names an action button: the key, or its label on touch. */
const key = (slot) => (input.touch ? ACTION_LABEL[ACTIONS[controller.context][slot]] : ['L-click', 'R-click', 'C'][slot]);
function updateActions(h) {
  if (!h) return;
  for (const el of actionBtns) {
    const slot = Number(el.dataset.slot);
    const c = controller.charge?.slot === slot ? controller.charge : null;
    const pressing = controller.press?.slot === slot;
    // While held, the button shows what it is doing, not the new context.
    const action = c ? c.action : pressing ? 'press' : ACTIONS[controller.context][slot];
    if (el.dataset.action !== action) { el.dataset.action = action; el.children[1].textContent = ACTION_LABEL[action]; }
    el.classList.toggle('down', !!c || pressing || controller.slotDown(slot));
    el.classList.toggle('off', action === 'switch' && match.opts.playerLock);
    el.style.setProperty('--p', c ? controller.power : 0);
  }
}
function updateHUD(dt) {
  const [a, b] = match.teams;
  $('sb-score').textContent = `${a.score} - ${b.score}`;
  $('tactic-tag').textContent = `Plan: ${describe(match.teams[0].tactics, match.cage)}  ·  T to change`;
  $('sb-clock').textContent = match.opts.practice ? 'Practice' : match.state === 'halftime' ? 'HT' : match.state === 'fulltime' ? 'FT' : `${match.minute}'`;
  const h = match.human;
  const fps = viewMode === 'fps';
  if (document.body.dataset.view !== viewMode) document.body.dataset.view = viewMode;
  $('crosshair').classList.toggle('hidden', !fps);
  $('powerbar').classList.toggle('hidden', fps || !controller.charge);
  const pw = controller.power;
  $('power-ring').style.strokeDashoffset = String(163.4 * (1 - pw));
  $('crosshair').classList.toggle('hot', pw > 0.85 && controller.charge?.action === 'shot');
  $('crosshair').classList.toggle('reach', !!(h && match.canReach(h)));
  $('powerfill').style.width = `${pw * 100}%`;
  const curl = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ') ? 1 : 0);
  $('curl-ind').textContent = curl < 0 ? '⟲ curl left' : curl > 0 ? 'curl right ⟳' : '';
  if (h) {
    $('pc-num').textContent = h.number;
    $('pc-name').textContent = h.name;
    $('stamina-fill').style.width = `${h.stamina * 100}%`;
    $('stamina-fill').style.background = h.stamina < 0.25 ? '#D97757' : '#788C5D';
  }

  toastTimer -= dt;
  if (toastTimer <= 0) $('toast').classList.remove('show');

  updateActions(h);

  // Context hint
  hintHold -= dt;
  if (hintHold <= 0) {
    let hint = '';
    const r = match.restart;
    if (match.state === 'restart' && r && r.taker === h) {
      const names = { throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'Penalty', kickoff: 'Kick-off' };
      hint = `${names[r.type]} — ${r.type === 'throw' ? `${key(1)} or ${key(2)} to throw` : `${key(0)} hard · ${key(1)} low · ${key(2)} lofted`}`;
    } else if (match.state === 'restart' && r && r.type === 'penalty' && r.taker.team !== h?.team) {
      hint = 'Penalty against you…';
    } else if (h && match.ball.owner === h && controller.passCandidate && !controller.charge) {
      hint = `${key(1)}: low to ${controller.passCandidate.number} · ${key(2)}: lofted`;
    } else if (h && match.ball.owner && match.ball.owner.team !== h.team && match.ball.owner.pos.distXZ(h.pos) < 2.2) {
      hint = `${key(0)}: tackle · ${key(1)}: slide`;
    } else if (match.opts.practice && match.state === 'play' && h && match.ball.owner !== h) {
      hint = input.touch ? 'New ball brings one to your feet' : 'B: new ball at your feet';
    }
    $('hint').textContent = hint;
  }

  // Off-screen ball indicator (first person)
  const arrow = $('ball-arrow');
  if (fps && h) {
    const bp = match.ball.pos;
    tmpV.set(bp.x, bp.y, bp.z).project(camera);
    const behind = tmpV.z > 1;
    let nx = tmpV.x, ny = tmpV.y;
    if (behind) { nx = -nx; ny = -ny; }
    const off = behind || Math.abs(nx) > 0.95 || Math.abs(ny) > 0.95;
    arrow.classList.toggle('hidden', !off);
    if (off) {
      const ang = Math.atan2(ny, nx);
      const m = Math.max(Math.abs(nx), Math.abs(ny)) || 1;
      const ex = (nx / m) * 0.9, ey = (ny / m) * 0.9;
      arrow.style.transform = `translate(${(ex * 0.5 + 0.5) * innerWidth}px, ${(-ey * 0.5 + 0.5) * innerHeight}px) rotate(${Math.PI / 2 - ang}rad)`;
      $('ball-dist').textContent = `${Math.round(h.pos.distXZ(bp))}m`;
    }
  } else arrow.classList.add('hidden');

  // The controls panel lists what the buttons do right now.
  if (h) {
    if (controlsPanel.dataset.ctx !== controller.context) controlsPanel.dataset.ctx = controller.context;
  }
  drawMinimap();
}
const controlsPanel = $('controls-panel');

function drawMinimap() {
  const W = 240, H = 156, pad = 6;
  const sx = (W - pad * 2) / (HALF_L * 2), sz = (H - pad * 2) / (HALF_W * 2);
  // Always draw the human team attacking to the right.
  const flip = match.teams[0].attackDir;
  const X = (x) => pad + (x * flip + HALF_L) * sx;
  const Z = (z) => pad + (z * flip + HALF_W) * sz;
  mm.clearRect(0, 0, W, H);
  mm.strokeStyle = 'rgba(250,249,245,0.7)'; mm.lineWidth = 1;
  mm.strokeRect(X(-HALF_L * flip), Z(-HALF_W * flip), HALF_L * 2 * sx, HALF_W * 2 * sz);
  mm.beginPath(); mm.moveTo(X(0), pad); mm.lineTo(X(0), H - pad); mm.stroke();
  mm.beginPath(); mm.arc(X(0), Z(0), CIRCLE_R * sx, 0, Math.PI * 2); mm.stroke();
  for (const s of [-1, 1]) {
    const x0 = Math.min(X(s * HALF_L), X(s * (HALF_L - BOX_DEPTH)));
    mm.strokeRect(x0, Z(-BOX_W / 2 * flip), BOX_DEPTH * sx, BOX_W * sz);
  }
  for (const p of match.players) {
    const club = match.teams[p.team].club;
    mm.fillStyle = p.role === 'GK' ? club.gk : club.shirt;
    mm.beginPath(); mm.arc(X(p.pos.x), Z(p.pos.z), p.isHuman ? 4.2 : 3.2, 0, Math.PI * 2); mm.fill();
    if (p.isHuman) {
      mm.strokeStyle = '#D97757'; mm.lineWidth = 2.5; mm.stroke();
      // view cone
      const yaw = viewMode === 'fps' ? controller.yaw : p.yaw;
      const ang = Math.atan2(Math.sin(yaw) * flip, Math.cos(yaw) * flip);
      mm.fillStyle = 'rgba(217,119,87,0.35)';
      mm.beginPath(); mm.moveTo(X(p.pos.x), Z(p.pos.z));
      mm.arc(X(p.pos.x), Z(p.pos.z), 22, ang - 0.6, ang + 0.6); mm.closePath(); mm.fill();
    } else { mm.strokeStyle = 'rgba(0,0,0,0.6)'; mm.lineWidth = 1; mm.stroke(); }
  }
  const b = match.ball.pos;
  mm.fillStyle = '#FAF9F5';
  mm.beginPath(); mm.arc(X(b.x), Z(b.z), 2.6, 0, Math.PI * 2); mm.fill();
}

// ----------------------------------------------------------------- loop
let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (running && match) {
    if (!paused) {
      if (viewMode === 'fps' && !input.locked && !input.touch) { input.mouse.dx = 0; input.mouse.dy = 0; }
      controller.cursor = viewMode === 'fps' ? null : cursorSpot();
      controller.update(dt, viewMode === 'fps');
      acc += dt;
      while (acc >= SIM_DT) { match.update(SIM_DT); acc -= SIM_DT; }
      handleEvents();
      const bp = match.ball.pos;
      const tension = Math.max(0, 1 - (HALF_L - Math.abs(bp.x)) / (30 * SCALE));
      audio.update(dt, tension);
    }
    updateCamera(dt);
    syncScene(dt);
    updateHUD(dt);
    updateFeetCam();
  } else {
    // Menu backdrop: slow orbit
    const t = now / 1000;
    const cage = arenaFor() === 'cage';
    camera.position.set(Math.cos(t * 0.05) * (cage ? 25 : 55), cage ? 9 : 24, Math.sin(t * 0.05) * (cage ? 18 : 42));
    camera.lookAt(0, 0, 0);
  }
  input.endFrame();
  world.skyTime.value = now / 1000;
  // Crowd bounces when excited
  const ex = Math.min(1.5, audio.excite) * (running ? 1 : 0);
  for (const [i, mtl] of world.crowdMats.entries()) mtl.map.offset.y = Math.abs(Math.sin(now / 90 + i)) * 0.012 * ex;
  if (settings.graphics === 'high' || pixelMode()) composer.render(); else renderer.render(scene, camera);
  $('feetcam-frame').classList.toggle('hidden', !(running && feetCamOn));
  if (running && feetCamOn) {
    const me = views.find((v) => v.p === match.human);
    if (me) me.setFirstPerson(false);
    const w = input.touch ? 180 : 300, hh = input.touch ? 102 : 170, x = (innerWidth - w) / 2, y = 12;
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, w, hh);
    renderer.setViewport(x, y, w, hh);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, feetCam);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    if (me) me.setFirstPerson(true);
  }
}
requestAnimationFrame(frame);

// Hooks for automated testing / debugging.
window.__touchline = { get match() { return match; }, get controller() { return controller; }, input, startMatch, settings, setView: (v) => { viewMode = v; } };
if (new URLSearchParams(location.search).has('autostart')) startMatch();
