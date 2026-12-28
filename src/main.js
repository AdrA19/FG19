import * as THREE from 'three';
import { Match } from './sim/match.js';
import { Ball } from './sim/ball.js';
import { mainColour, CLUBS, isCasual, LEAGUES, LEAGUE_ORDER, kits, typicalAttrs, teamOverall, squadNames, squadNumbers, SQUAD_NUMBERS, ratedAttrs } from './sim/teams.js';
import { HALF_L, HALF_W, HEAD_H, SIM_DT, BALL_R, BOX_DEPTH, BOX_W, CIRCLE_R, SCALE, GOAL_W, GOAL_H, setArena } from './sim/constants.js';
import { dirFromYaw, clamp } from './sim/vec.js';
import { buildWorld } from './render/world.js';
import { buildBlockWorld } from './render/blocks.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Shade } from './render/shade.js';
import { GRAIN, people } from './render/light.js';
import { ramp } from './render/air.js';
import { calmDown, cheer, liven } from './render/crowd.js';
import { wearDown } from './render/wear.js';
import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { PlayerView, lookOf } from './render/players.js';
import { Official } from './render/official.js';
import { Medic } from './render/medic.js';
import { strict } from './sim/referee.js';
import { Input } from './input.js';
import { initTouch, wholeScreen } from './touch.js';
import { hud } from './scale.js';
import { HumanController } from './controller.js';
import { Audio } from './audio.js';
import { Replay } from './replay.js';
import { Intro } from './intro.js';
import { goalShout, missShout, saveShout, pick as pickShout } from './shouts.js';
import { ENDINGS } from './memeLines.js';
import { fun } from './fun.js';
import { behindLoading, loaded } from './loading.js';
import { setSize } from './scale.js';
import { AsciiPass } from './render/ascii.js';
import { asciiUI } from './asciiUI.js';
import { ACTIONS, bindKey, keyName, keyOf, myKeys, readKeys, resetKeys, withKeys } from './keys.js';
import { Hands } from './render/hands.js';
import { Film, videoType, VIEWS, saveClip, saveFile, clipsScreen, allClips, fileName, folderName, nextNumber } from './clips.js';
import { allowed, gameFolder } from './folder.js';
import { renderTacticsForm, takersFrom } from './tacticsUI.js';
import { renderSquad, renderShape, renderChoice, lineUp, benchOf } from './squadUI.js';
import { newCup, nextCup, isCup, myTie, thirdTie, playCupRound, champion, cupPlace } from './sim/cup.js';
import { cupScreen, cupResult } from './cupUI.js';
import { EACH } from './sim/shootout.js';
import { Playlist, drawPlaylist } from './playlist.js';
import { newLeague, nextSeason, isLeague, leaguesToFile, leaguesFromFile, finished, fixture, playRound, position, topScorers } from './sim/league.js';
import { homeLeague, leagueScreen, ordinal } from './leagueUI.js';
import { newCareer, nextCareerSeason, readCareer, sameNames, proneIn, playCareer, lineup, matchSquads, trade, bid, talkOf, wageAsked, offerTerms, askMore, forSale, answer, release, upgrade, find, boostFor, valueOf, showFaces, nextMatch, cupName, roundName, tellPress, sendScout, CAREER_LEAGUES } from './sim/career.js';
import { careerScreen, careerTile, careerView } from './careerUI.js';
import { RefGame } from './refmode.js';
import { Kept, keptBox, keptLine, pack, plain, unpack } from './kept.js';
import { COMPETITIONS, LEAGUE_KEYS, addMedal, allMedals, medalLine, awardLine, AWARDS } from './medals.js';
import { crest } from './crest.js';
import { Online } from './net/online.js';
import { onlineScreen, passed, pauseLine, WHY } from './onlineUI.js';
import { statRow, bigCard } from './cards.js';
import { cleanStars, notYet, starAttrs, starsFor } from './sim/stars.js';
import { Portraits } from './render/portraits.js';
import { Customs } from './customs.js';
import { Chants, hear } from './chants.js';
import { Memes, memesList } from './memes.js';
import { clubsScreen } from './clubsUI.js';
import { Looks } from './net/looks.js';
import { RANKS, addPoints, cleanPoints, rankOf, rankChange } from './ranks.js';
import { cleanPlan } from './net/wire.js';
import { Tutorial } from './tutorial.js';
import { Commentary } from './commentary.js';
import { Pointer, Tour } from './tour.js';
import { defaultTactics, slotsOf, positionName, playerAt, describe, MENTALITY, SET_PIECES } from './sim/tactics.js';

const $ = (id) => document.getElementById(id);
let errorGoes = 0;
window.addEventListener('error', (e) => { loaded(); const el = $('error'); el.textContent = String(e.message || e); el.classList.remove('hidden'); clearTimeout(errorGoes); errorGoes = setTimeout(() => el.classList.add('hidden'), 8000); }); // long enough to read, then out of the way

// ------------------------------------------------------------------ settings
const SETTINGS_KEY = 'touchline.settings.v1';
// Storage can be blocked (private windows, embedded pages): play on without it.
/** Something kept that can't be read (any more): leave the text beside it, before a save goes over it. */
function putAside(key) { try { const text = localStorage.getItem(key); if (text) localStorage.setItem(`${key}.old`, text); } catch { /* no room */ } }
function loadSettings() { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } }
const settings = Object.assign(
  { sensitivity: 1, sprint: 'hold', touchCam: true, replays: true, sides: true, graphics: 'high', pixel: 'off', pixelSize: 'auto', ascii: 'off', asciiSize: 'auto', uiSize: 100, invertY: false, theme: 'auto', mode: 'match', practiceOn: 'full', practiceVs: 'keeper', practiceKicks: 'both', music: 0.3, effects: 0.6, playlistVolume: 0.5, menuMusic: 'playlist', matchMusic: 'meme', settingsTab: 'game', shuffle: false, repeat: false, memeMusic: 'on', memeShuffle: true, memeRepeat: false, view: 'fps', switching: 'smart', autoPlay: 'off', commentary: 'on', dives: 'me', touchSize: 'normal', memes: 'off', memeVolume: 0.6, position: 'ST', spot: 9, half: 240, venue: 'home', var: 'on', injuries: 'on', difficulty: 'pro', home: 20, away: 19 },
  loadSettings(),
);
if (!Object.keys(loadSettings()).length) settings.welcome = true; // the first time here: see welcome
if ('volume' in settings) { // there used to be one slider over all the others: as loud as it was
  const was = (v) => Math.round(v * settings.volume * 20) / 20;
  settings.playlistVolume = settings.music = was(settings.music);
  settings.effects = was(loadSettings().effects ?? 1);
  delete settings.volume;
}
if (!settings.shadersOff) { settings.shaders = 'off'; settings.shadersOff = true; } // they were on by themselves for a while, which is too much for many computers
delete settings.weather; // there was a choice of it once
if (settings.playlist) { if (!['both', 'home'].includes(settings.playlist)) settings.menuMusic = 'game'; delete settings.playlist; } // one setting for the menus and one for matches since
settings.memeSongVolume ??= settings.memeVolume; // they shared one slider
settings.cageHalf ||= settings.half; // the cage has shorter halves to choose from
if (Number(settings.half) < 120) settings.half = 120;
settings.keeper ||= settings.difficulty; // it used to be one setting
settings.tactics = Object.assign(defaultTactics(), cleanPlan(settings.tactics));
settings.cageTactics = Object.assign(defaultTactics(), cleanPlan(settings.cageTactics || settings.tactics)); // there used to be one plan for both
settings.stars = cleanStars(settings.stars, CLUBS); // your players who are 99 at everything, by club
const starsOf = (club) => settings.stars[club] || [];
/** Your game plan for 11v11, or the one for the cage. */
const planFor = (cage) => (cage ? settings.cageTactics : settings.tactics);
settings.online = { arena: 'full', together: false, half: 240, var: true, injuries: true, difficulty: 'pro', keeper: 'pro', ...settings.online };
settings.profile = { name: '', club: CLUBS[settings.home] ? settings.home : 0, record: [0, 0, 0], goals: [0, 0], ...settings.profile }; // won, drawn, lost; for, against
{
  const { profile } = settings, counts = (v, n) => Array.from({ length: n }, (_, i) => (Number.isInteger(v?.[i]) && v[i] > 0 ? v[i] : 0));
  Object.assign(profile, { name: String(profile.name ?? '').replace(/[<>"&`]/g, '').slice(0, 14), record: counts(profile.record, 3), goals: counts(profile.goals, 2), points: cleanPoints(profile.points) });
}
if (!isCasual(settings.profile.club)) settings.profile.club = 0;
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* not saved */ } };

// Clubs with your own names and kits.
const chants = new Chants(() => { if ($('menu').dataset.screen === 'clubs') drawClubs(); });
const customs = new Customs(() => { nameClubs(); if (running) changeKits(); else { drawScreen($('menu').dataset.screen); clearTimeout(demoSoon); demoSoon = setTimeout(() => { if (!running) startDemo(); }, 500); } net?.share(); });
customs.keepPeople((club, squad) => lookOf(club, squad, null));
let demoSoon = 0; // several changes in a row: the match behind the menu starts again once

// A season in each league, saved after every match; `league` is the one on show.
const LEAGUES_KEY = 'fg19.leagues.v1';
const seasons = {}; // by place in LEAGUES
let leagueAt = 0; // the big two are for careers now, but a season you had there can be finished
try {
  const saved = JSON.parse(localStorage.getItem(LEAGUES_KEY));
  if (saved) {
    LEAGUES.forEach((_, i) => { const l = saved.seasons?.[i]; if (isLeague(l) && CLUBS[l.club].league === i) seasons[i] = l; else if (l) putAside(LEAGUES_KEY); });
    if (LEAGUES[saved.at]) leagueAt = saved.at;
  } else { // from when there was one league
    const old = JSON.parse(localStorage.getItem('fg19.league.v1'));
    if (isLeague(old)) { seasons[0] = old; if (old.round > 0) leagueAt = 0; }
  }
} catch { putAside(LEAGUES_KEY); }
if (!seasons[leagueAt]) leagueAt = 0;
let league = seasons[leagueAt] || null;
const openLeagues = () => LEAGUE_ORDER.filter((i) => i === 0 || seasons[i]);
// Your careers, one in each of the big leagues; `career` is the one on show.
const CAREER_KEY = 'fg19.career.v1';
const careers = {}; // by place in LEAGUES
const careerPick = { league: CAREER_LEAGUES[0], club: LEAGUES[CAREER_LEAGUES[0]].clubs[0], legs: 2 };
let career = null, careerSeen = careerView();
/** What a career keeps for itself and shares with no other match: its game plan, the level you are choosing and how long a half is. Older ones start with what you had. */
function ownWays(c, from = {}) {
  // Its own from the start: the way the club plays, not a copy of the plan for other matches.
  const level = (k) => (['amateur', 'normal', 'pro', 'world'].includes(from.wish?.[k]) ? from.wish[k] : settings[k]);
  c.plan = Object.assign(defaultTactics(), cleanPlan(from.plan || CLUBS[c.l.club].plan), { takers: {} });
  c.split = 1;
  c.wish = { difficulty: level('difficulty'), keeper: level('keeper') };
  c.half = [120, 240, 360].includes(Number(from.half)) ? Number(from.half) : Number(settings.half);
  return c;
}
/** A career from the browser or a file, or null. */
const toCareer = (d) => { const c = readCareer(d); return c && ownWays(c, d); };
function openCareer(i) {
  career = careers[i] || null; careerSeen = careerView(); showFaces(career);
  Object.assign(careerPick, { league: i, club: career ? career.l.club : LEAGUES[i].clubs[0], legs: career ? career.l.legs : 2 });
}
try {
  const saved = JSON.parse(localStorage.getItem(CAREER_KEY));
  const casual = JSON.stringify(cleanPlan(settings.tactics)), same = (d) => !d.plan || JSON.stringify({ ...cleanPlan(d.plan), takers: null }) === JSON.stringify({ ...JSON.parse(casual), takers: null });
  // Careers from before they had a plan each: the one you played last keeps the shared one, the other gets its own.
  for (const i of CAREER_LEAGUES) { const d = saved?.all?.[i]; if (d && !d.split && same(d)) d.plan = i === saved.at ? settings.tactics : null; }
  for (const i of CAREER_LEAGUES) { const c = toCareer(saved?.all?.[i]); if (c && CLUBS[c.l.club].league === i) careers[i] = c; else if (saved?.all?.[i]) putAside(CAREER_KEY); }
  openCareer(CAREER_LEAGUES.includes(saved?.at) ? saved.at : CAREER_LEAGUES[0]);
} catch { putAside(CAREER_KEY); }
function saveCareer() {
  showFaces(career);
  if (career) careers[careerPick.league] = career; else delete careers[careerPick.league];
  try { localStorage.setItem(CAREER_KEY, JSON.stringify({ at: careerPick.league, all: careers })); } catch { /* not saved */ }
}
/** The positions of your formation in the career, in order. */
const myPlaces = () => slotsOf(career?.plan || settings.tactics).map((slot) => positionName({ role: slot.role, home: slot }));
function saveLeague() {
  if (league) seasons[leagueAt] = league; else delete seasons[leagueAt];
  try { localStorage.setItem(LEAGUES_KEY, JSON.stringify({ at: leagueAt, seasons })); } catch { /* not saved */ }
}

// The cups, one 11v11 and one in the cage, saved the same way. `cup` is the one you are looking at or playing.
const CUP_KEYS = { full: 'fg19.cup11.v1', cage: 'fg19.cup.v1' };
let cup = null, cupKind = 'full';
function openCup(kind) {
  cup = null; cupKind = kind;
  try { const c = JSON.parse(localStorage.getItem(CUP_KEYS[kind])); if (isCup(c)) cup = { ...c, kind }; } catch { /* none */ }
}
openCup(settings.cup === 'cage' ? 'cage' : 'full');
// Clubs you were already playing for before every club had a 99 player get theirs too.
{
  const before = Object.values(seasons).filter((l) => l.round > 0).map((l) => l.club);
  for (const key of Object.values(CUP_KEYS)) try { const c = JSON.parse(localStorage.getItem(key)); if (isCup(c) && c.round > 0) before.push(c.club); } catch { /* none */ }
  for (const id of before) if (!starsOf(id).length) { settings.stars[id] = [Math.floor(Math.random() * SQUAD_NUMBERS.length)]; saveSettings(); }
}
// What you won before there were medals.
if (!settings.profile.medals) {
  const { profile } = settings, had = profile.medals = {}, give = (key, place, n = 1) => { for (let i = 0; i < Math.min(n, 999); i++) addMedal(had, key, place); };
  for (const l of Object.values(seasons)) give(LEAGUE_KEYS[CLUBS[l.club].league], 1, l.titles);
  for (const c of Object.values(careers)) for (const { place } of c.past) give(LEAGUE_KEYS[CLUBS[c.l.club].league], place);
  for (const [kind, key] of Object.entries(CUP_KEYS)) try { const c = JSON.parse(localStorage.getItem(key)); if (isCup(c)) give(kind, 1, c.wins); } catch { /* none */ }
  saveSettings();
}
settings.profile.awards = { ...Object.fromEntries(Object.keys(AWARDS).map((k) => [k, 0])), ...settings.profile.awards };
let medal = null; // { key, place }: just won, for the full-time screen
let awarded = [], careerLine = ''; // prizes for your players, and how your career match went, for the same screen
/** One of yours won a prize of AWARDS. */
function giveAward(key) { settings.profile.awards[key]++; awarded.push(key); saveSettings(); }
/** What the career has to hand out after a match. */
function careerPrizes() { for (const { key, place } of career.won.splice(0)) if (place) giveMedal(key, place); else giveAward(key); }
/** The competition `key` is over and you came in at `place`. */
function giveMedal(key, place) { if (COMPETITIONS[key] && addMedal(settings.profile.medals, key, place)) { medal = { key, place }; saveSettings(); } }
const seasonMedal = (l) => { if (!finished(l)) return; giveMedal(LEAGUE_KEYS[CLUBS[l.club].league], position(l)); if (topScorers(l, 1)[0]?.club === l.club) giveAward('boot'); };
const cupMedal = () => giveMedal(cup.kind, cupPlace(cup));
function saveCup() { try { localStorage.setItem(CUP_KEYS[cupKind], JSON.stringify(cup)); } catch { /* not saved */ } }

// ------------------------------------------------------------------ renderer
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const everyone = () => [...views, ...[official, medic].filter((o) => o?.view).map((o) => o.view)];
people.shown = everyone; // whose feet touch the grass: see light.js
const FOV = 82; // first person, before zooming
// One scene per arena, built the first time it is needed.
const worlds = {};
let leagueGame = false; // the match being played counts for the league
let careerGame = false; // or for your career: then leagueGame is true too
let cupGame = false; // or for the cup
let refGame = null; // referee mode: it has the match in `demo`, and `running` stays off
let duel = null; // or is played with a friend: its rules, as in net/online.js
let net = null; // the connection to that friend, also before the match
/** Playing with a friend who is still there. */
const live = () => !!(duel && net);
/** Where you came from, and go back to. */
const origin = () => (duel ? 'online' : careerGame ? 'career' : leagueGame ? 'league' : cupGame ? 'cup' : 'home');
let tutorial = null;
const commentary = new Commentary($('commentary'), (team, text) => replay?.spoke(team, text)), marker = new Pointer($('hud')), tour = new Tour($('tour'), (page) => show(page), () => startTutorial());
const arenaFor = () => (refGame ? 'full' : duel ? duel.arena : cupGame ? cupKind : leagueGame || tutorial ? 'full' : settings.mode === 'cage' || (settings.mode === 'practice' && settings.practiceOn === 'cage') ? 'cage' : 'full');
// High, medium (saved as 'low', as it was once called), low ('round': balls and tubes) and ultra low ('ultra': boxes).
const blocky = () => ({ ultra: 'blocks', round: 'round' })[settings.graphics] || false;
function worldFor(arena) {
  setArena(arena);
  const clubs = nextClubs();
  return blocky() ? (worlds[`${arena} ${blocky()}`] ||= buildBlockWorld(clubs, blocky() === 'round')) : (worlds[arena] ||= buildWorld(renderer, clubs));
}
const portraits = new Portraits(renderer);
/** Pictures of a club's players, for their cards. */
const faceOf = (club) => (p) => portraits.html(p, club, blocky());
let world = worldFor(arenaFor());
let { scene } = world;
const hands = new Hands();
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 600);
camera.rotation.order = 'YXZ';
// Post-processing: bloom makes the floodlights and roof strips glow.
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);
const shade = new Shade(); shade.camera = camera;
composer.addPass(shade);
// Bloom draws over the picture it is given, and that can't be one with smooth edges (its samples are gone by then): give it a copy.
const plainCopy = new ShaderPass(CopyShader);
composer.addPass(plainCopy);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.5, 0.92);
composer.addPass(bloom);
const output = new OutputPass();
output.material.fragmentShader = output.material.fragmentShader.replace(/\}\s*$/, `gl_FragColor.rgb += ${GRAIN}; }`); // no bands in the sky
composer.addPass(output);
// Pixel mode: a tiny picture scaled up in hard squares, with few colours and a
// checker pattern between shades.
const retro = new ShaderPass({
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      vec2 q = mod(floor(gl_FragCoord.xy), 2.0);
      float checker = (abs(q.x - q.y) > 0.5 ? 0.25 : -0.25) + (q.y > 0.5 ? 0.125 : -0.125);
      gl_FragColor = vec4(floor(c * 15.0 + 0.5 + checker) / 15.0, 1.0);
    }`,
});
composer.addPass(retro);
const ascii = new AsciiPass();
composer.addPass(ascii);
const asciiMode = () => settings.ascii === 'on', pixelMode = () => settings.pixel === 'on' && !asciiMode(), shaders = () => settings.shaders === 'on';
/** Draw what the camera sees. */
function picture() {
  if (settings.graphics !== 'high' && !pixelMode() && !asciiMode() && !shaders()) { renderer.render(scene, camera); return; }
  composer.readBuffer = composer.renderTarget2; composer.writeBuffer = composer.renderTarget1; // the scene always goes into the one with smooth edges
  composer.render();
}
let samples = 4; // for smooth edges, where the canvas can't do it by itself
function applyQuality() {
  recallPace();
  const high = settings.graphics === 'high';
  bloom.enabled = high && !asciiMode();
  shade.enabled = shaders(); shade.sun = world.sun;
  retro.enabled = pixelMode(); ascii.enabled = asciiMode();
  shade.still = pixelMode() || asciiMode();
  // Smooth before shrinking to big pixels, or thin pitch lines break up. Only the target the scene is drawn in: see picture().
  const t = composer.renderTarget2;
  t.samples = pixelMode() || asciiMode() ? 4 : high && devicePixelRatio >= 2 ? 0 : samples;
  if (!shaders()) { t.depthTexture?.dispose(); t.depthTexture = null; } else t.depthTexture ||= new THREE.DepthTexture(t.width, t.height);
  t.dispose();
  plainCopy.enabled = bloom.enabled && !shaders() && t.samples > 0;
  document.body.classList.toggle('pixel', pixelMode() || asciiMode()); // menus and texts are the same in both
  if (document.body.classList.contains('ascii') !== asciiMode()) { document.body.classList.toggle('ascii', asciiMode()); asciiUI(asciiMode()); }
  world.setStands(shaders());
  const map = shaders() ? 4096 : high ? 2048 : settings.graphics === 'low' ? 1536 : 1024;
  world.sun.shadow.mapSize.set(map, map);
  world.setRich?.(high);
  if (world.sun.shadow.map) { world.sun.shadow.map.dispose(); world.sun.shadow.map = null; }
  resize();
}
// If the graphics card can't keep up, draw fewer pixels until it can.
let sharp = 1, tried = null, spell = { n: 0, t: 0 }, usual = 0, odd = 0;
// What it came to is kept for each kind of graphics, so that the next match, or visit, doesn't
// begin with finding out again. A new visit tries one step better: it may have been a bad day.
if (!settings.pace || typeof settings.pace !== 'object') settings.pace = {};
for (const was of Object.values(settings.pace)) if (was && typeof was === 'object') { if (was.sharp < 1) was.sharp /= 0.84; else was.samples = 4; }
const paceOf = () => `${settings.graphics}${shaders() ? ' shaders' : ''}`, screenSize = () => innerWidth * innerHeight * devicePixelRatio ** 2;
function recallPace() {
  const was = settings.pace[paceOf()], same = !!was && Math.abs(was.size / screenSize() - 1) < 0.2;
  sharp = same ? clamp(Number(was.sharp) || 1, 0.5, 1) : 1; samples = same && was.samples === 2 ? 2 : 4;
  tried = null; usual = odd = 0; spell = { n: 0, t: 0 };
}
function setPace(to) {
  ({ sharp, samples } = to);
  const t = composer.renderTarget2;
  if (t.samples && t.samples !== samples) { t.samples = samples; t.dispose(); }
  resize();
  settings.pace[paceOf()] = { sharp, samples, size: screenSize() }; saveSettings();
}
function keepUp(secs) {
  if (pixelMode() || asciiMode() || secs > 0.25 || match.time < 2) return; // the first seconds of a match are never like the rest
  if (usual && secs > 3 * usual && ++odd < 10) return; // a hiccup says nothing
  odd = 0;
  spell.n++; spell.t += secs;
  if (spell.n < 0) { spell.t = 0; return; } // just changed: let it settle
  if (spell.t < 1.5 || spell.n < 20) return;
  const took = spell.t / spell.n;
  spell = { n: -20, t: 0 }; usual = took;
  if (tried === 'no help') return;
  let before = { sharp, samples };
  if (tried && took > tried.took * 0.94) {
    if (!tried.edges) { setPace(tried); tried = 'no help'; return; } // not the pixels, then
    before = tried; // not the smooth edges, or not they alone
  }
  if (took < 1 / 48 || sharp < 0.6) return;
  // First edges a little less smooth, then fewer pixels.
  const edges = samples > 2 && composer.renderTarget2.samples > 2 && (settings.graphics === 'high' || shaders());
  tried = { ...before, took, edges };
  setPace(edges ? { sharp, samples: 2 } : { sharp: sharp * 0.84, samples });
}
/** How big a pixel or a letter is. Until you choose: what suits the screen, about 270 rows of pixels or 115 of letters. */
const pixelSize = () => clamp(Number(settings.pixelSize) || Math.round(innerHeight / 270), 2, 14), letterSize = () => clamp(Number(settings.asciiSize) || Math.max(7, Math.round(innerHeight / 115)), 6, 30);
function resize() {
  // One pixel-mode square is a whole number of screen pixels.
  const square = pixelSize();
  const ratio = pixelMode() ? 1 / square : asciiMode() ? Math.min(devicePixelRatio, 2) : (settings.graphics === 'high' ? Math.min(devicePixelRatio, 2) : 1) * sharp;
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  // Same whole-pixel size as the canvas.
  composer.setPixelRatio(1);
  if (asciiMode()) composer.setSize(...ascii.fit(canvas.width, canvas.height, Math.round(letterSize() * ratio))); // a few dots for each letter are enough
  else composer.setSize(canvas.width, canvas.height);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
matchMedia('(orientation: portrait) and (max-width: 600px)').addEventListener('change', (e) => { if (e.matches && input.touch && !paused && !live()) setPaused(true); }); // turned upright
setSize(settings.uiSize);
applyQuality();
document.fonts?.load('700 12px "JetBrains Mono"').then(() => { if (!asciiMode()) return; const { x, y } = ascii.uniforms.cell.value; ascii.letters(x, y, true); }).catch(() => { /* another font, then */ });
// Light mode plays by day, dark mode at night. Auto follows the device.
const prefersDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const dark = settings.theme === 'dark' || (settings.theme === 'auto' && prefersDark.matches);
  const was = document.documentElement.dataset.look;
  document.documentElement.dataset.look = dark ? 'dark' : 'light';
  if (was !== document.documentElement.dataset.look) asciiUI(asciiMode(), true);
  applyAir();
}
// The hour in the picture (0 day to 1 night). A match in the light theme starts in the afternoon and ends under floodlights.
const air = { hour: 0, seen: 0, fresh: 0, game: null }; // game: the match it is for, none in the menus, practice and the tutorial
function hourNow() {
  if (document.documentElement.dataset.look === 'dark') return 1;
  if (!air.game) return 0;
  const { half, clock, opts: { halfSeconds: long } } = air.game;
  return ramp(0.15, 1, ((half - 1) * long + Math.min(clock, long)) / (2 * long));
}
/** Show it. slowly: only a little has changed since the last time. */
function applyAir(slowly = false) {
  const hour = hourNow(), step = slowly && Math.abs(hour - air.hour) < 0.1;
  if (step && Math.abs(hour - air.hour) < 0.001) return;
  air.hour = hour;
  world.setAir(hour, step);
  const { night, sunUp } = world.air;
  shade.day = 1 - night; shade.sunUp = sunUp;
  bloom.threshold = 1.6 - 0.45 * night; // lamps glow, people don't
  bloom.strength = 0.06 + 0.26 * night;
}
/** Every frame: the evening comes a few small steps a second. */
function followAir(now, atOnce = false) {
  if (!atOnce && now - air.seen < 250) return;
  air.seen = now;
  air.game = running && match && !tutorial && !match.opts.practice ? match : null;
  applyAir(true);
  if (now - air.fresh > 60000 && (!running || match.state !== 'play') && world.freshen?.()) air.fresh = now;
}
prefersDark.addEventListener('change', applyTheme);
applyTheme();

/** Swap to the arena the current settings ask for (menu and kick-off only). */
function setVenue() {
  const next = worldFor(arenaFor());
  if (next === world) return;
  clearViews();
  world = next;
  scene = renderPass.scene = world.scene;
  if (running) world.setClubs?.(board().map((t) => t.club));
  applyQuality();
  applyTheme();
  if (running) makeViews(); else startDemo();
}
/** Player models for the current match, in the current graphics style. */
function makeViews() {
  clearViews();
  const m = running ? match : demo;
  views = m ? m.players.map((p) => newView(p, m)) : [];
  official = running && strict(match) && !match.opts.referee ? new Official(match, scene, blocky(), official?.m === match ? official.now : null) : null;
  medic = running && strict(match) && !match.opts.referee ? new Medic(match, scene, blocky(), medic?.m === match ? medic : null) : null;
}
const newView = (p, m) => new PlayerView(p, m.teams[p.team].club, scene, blocky());
const retired = []; // materials of players who are gone, disposed of a few pictures later: see PlayerView.drop
let retiredFor = 0;
function dropView(v) { retired.push(...v.drop()); retiredFor = 0; toLoad = []; }
function sweep() { if (retired.length && ++retiredFor > 3) for (const m of retired.splice(0)) m.dispose(); }
function clearViews() {
  hands.hide(); world.ballMesh.visible = true;
  views.forEach(dropView);
  for (const o of [official, medic]) if (o?.view) { dropView(o.view); o.view = null; }
  views = [];
}
/** Someone came on, swapped or was sent off: new faces and numbers. */
function squadChanged({ changed, gone }) {
  views = views.flatMap((v) => {
    if (v.p !== gone && !changed.includes(v.p)) return [v];
    dropView(v);
    return v.p === gone ? [] : [newView(v.p, match)];
  });
  statsOf = null;
  if (gone) { keepClips(true); replay = new Replay(match); goalAt = null; } // the old pictures had one more in them
}
/** The match that plays by itself behind the menus. */
let demo = null;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function startDemo() {
  if (refGame) return; // you are the referee of the one that is on
  const clubs = nextClubs();
  demo = new Match({ arena: arenaFor(), humanTeam: null, halfSeconds: 300, clubs, tactics: clubs.map((c) => c.plan), seed: (Math.random() * 1e9) | 0 });
  for (let i = 0; i < 8 / SIM_DT; i++) demo.update(SIM_DT); // skip the kick-off
  demo.events.length = demo.ball.events.length = 0;
  for (const o of [world.ring, world.landing, world.marker, world.meRing, world.aimDot, pathLine]) o.visible = false;
  world.setClubs?.(clubs);
  makeViews();
  camState.pos.copy(demoCamera());
}
/** Yours and theirs, from the Play page. */
function pickedClubs() {
  const mine = CLUBS[settings.home] ? settings.home : 0;
  return [CLUBS[mine], CLUBS[settings.away === mine || !CLUBS[settings.away] ? (mine + 1) % CLUBS.length : settings.away]];
}
function playAway() { return settings.mode === 'match' && settings.venue === 'away'; }
/** Home and away, as dressed for it: the next league match, or the one on the Play page. */
function nextClubs() {
  const f = league && fixture(league), [me, them] = pickedClubs();
  return f ? kits(CLUBS[f.home], CLUBS[f.away]) : playAway() ? kits(them, me) : kits(me, them);
}
/** Low by the touchline, with the ball right of centre so the title has room. */
function demoCamera() {
  const b = demo.ball.pos;
  return tmpV.set(b.x - 3, demo.cage ? 3.2 : 4.6, clamp(b.z + (demo.cage ? 9 : 15), -HALF_W, HALF_W + (demo.cage ? 1 : 3)));
}

const input = new Input(canvas);
/** A half is over: nothing to play until the next one starts, so the mouse is free. */
const whistled = () => !!match && (match.state === 'fulltime' || (match.state === 'halftime' && halfTimeOf !== match));
input.catching = () => (refGame ? refGame.wantsMouse : running && !paused && !whistled() && !replay?.on && viewMode === 'fps' && !input.locked && !input.touch);
const audio = new Audio();
const playlist = new Playlist(() => {
  if (playlist.now && playlist.now.id !== settings.song) { settings.song = playlist.now.id; saveSettings(); } // where to start next time
  drawPlaylist($('songs'), playlist); $('playlist-note').textContent = playlist.note; $('playlist').classList.toggle('empty', !playlist.songs.length);
});
playlist.last = settings.song;
/** The meme songs: a second playlist, with four songs that come with the game. */
const memeSongs = new Playlist(() => {
  if (memeSongs.now && memeSongs.now.id !== settings.memeSong) { settings.memeSong = memeSongs.now.id; saveSettings(); }
  drawPlaylist($('meme-songs-list'), memeSongs); $('meme-songs-note').textContent = memeSongs.note; $('meme-songs').classList.toggle('empty', !memeSongs.songs.length);
  $('meme-songs-back').hidden = !memeSongs.lacking;
}, 'memesongs', [['goofy', 'Goofy Attitude!'], ['clumsy', 'I am not clumsy!'], ['comedy', 'Comedy Funny Background Song'], ['cat', 'Catsong']]
  .map(([file, name], i) => ({ id: i + 1, name, file: audio.fetch(`songs/${file}`).then((d) => d && new Blob([d], { type: 'audio/mpeg' })) })));
memeSongs.last = settings.memeSong;
const drawMemes = () => { memesList($('memes-list'), memes); $('memes-note').textContent = memes.note; };
const memes = new Memes((clip) => audio.meme(clip), drawMemes, (f) => audio.fetch(f));
let quietUntil = 0; // no music until the half-time, full-time or VAR sound is over. Your own songs always play on
const joke = (e) => {
  const clip = settings.memes === 'on' && !(match.shootout && e.type === 'restart') && memes.event(e, match.pens || match.teams.map((t) => t.score));
  if (clip && (['var', 'fulltime'].includes(e.type) || e.text === 'HALF TIME')) quietUntil = performance.now() + 1000 * (clip.url ? clip.secs : clip.buffer.duration - (clip.at || 0)); // these have the stage to themselves
  if (clip && e.type !== 'var') replay?.heard(clip); // not the check itself: the replay of it follows at once. in the replay too, and so in what you record of it
};
const showTalk = () => { document.body.classList.toggle('no-talk', settings.commentary === 'off'); document.body.dataset.buttons = settings.touchSize; };
const showMemes = () => { fun.on = settings.memes === 'on'; if (document.body.classList.toggle('memes', settings.memes === 'on')) memes.wake(); };
// Sound needs a click or a key first; from then on there is music in the menus.
for (const type of ['pointerdown', 'pointerup', 'keydown']) addEventListener(type, () => { if (audio.on) return; audio.start(); applySettings(); }, true);
document.addEventListener('visibilitychange', () => { audio.sleep(document.hidden); playlist.sleep(document.hidden); memeSongs.sleep(document.hidden); });
document.addEventListener('click', (e) => { if (e.target.closest?.('button') && !e.target.closest('#hud')) audio.click(); }, true);
/** Your own songs or the meme songs where you want them. Else the game's tune in the menus and behind practice, samba in the cage, and at the stadium only the crowd. */
let varHush = false; // from a VAR check until play goes on: no meme song over its sound
function updateMusic() {
  if (!audio.music) return;
  const menus = !running || paused || (match.state === 'fulltime' && match.stateTime > 2.5);
  audio.music.chip = audio.nights.chip = pixelMode();
  const mine = playlist.some && settings[running || refGame ? 'matchMusic' : 'menuMusic'] === 'playlist', cage = running && match.cage;
  const jokes = memeSongs.some && !(running && tutorial) && !refGame && settings.memeMusic === 'on' && settings[running ? 'matchMusic' : 'menuMusic'] === 'meme';
  playlist.shuffle = settings.shuffle; playlist.repeat = settings.repeat;
  memeSongs.shuffle = settings.memeShuffle; memeSongs.repeat = settings.memeRepeat;
  const meme = (v) => memeSongs.setLevel(v * settings.memeSongVolume, audio.ctx, audio.master);
  playlist.setLevel(mine ? settings.playlistVolume * (menus && !refGame ? 0.9 : 0.6) : 0, audio.ctx, audio.master); // nothing stops these or turns them down
  if (refGame) { meme(0); audio.samba(0); audio.music.setLevel(0); audio.music.update(); return; } // else only the crowd
  const quiet = performance.now() < quietUntil || !!(intro?.on && intro.nights); // that walk-out has music of its own
  if (varHush && varFor <= 0 && match.state === 'play') varHush = false;
  meme(jokes && !varHush && !quiet ? (!running ? 0.9 : menus ? 0.3 : 0.6) : 0);
  audio.samba(quiet || mine || jokes || !cage ? 0 : settings.music * (menus ? 0.6 : 0.9));
  audio.music.setLevel(quiet || mine || jokes || cage ? 0 : settings.music * (menus ? 0.8 : match.opts.practice ? 0.3 : 0));
  audio.music.update();
}
let lastStep = 0;
const sliding = new Set();
/** Your own boots on the grass, and anyone sliding nearby. */
function footSounds() {
  const h = match.human;
  for (const p of match.players) {
    if (p.slide <= 0) sliding.delete(p);
    else {
      if (!sliding.has(p)) { sliding.add(p); audio.slide(heard(p.pos)); }
    }
  }
  if (!h) return;
  const n = Math.floor(h.animPhase / Math.PI), sp = h.vel.lenXZ();
  if (n !== lastStep && sp > 2 && h.onGround && h.slide <= 0) { audio.step(viewMode === 'fps' ? sp : 0); }
  lastStep = n;
}
initTouch(input, { pause: () => setPaused(true), tactics: () => toggleTactics(true), newBall: () => match?.newBall(), replay: () => watchReplay(), view: () => dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })), look: () => viewMode === 'fps' });

// ------------------------------------------------------------------- game
let official = null; // the referee you see: official.js
let medic = null; // who looks after the hurt ones: medic.js
let match = null, controller = null, views = [], viewMode = settings.view;
let running = false, paused = false;
let replay = null, goalAt = null, missAt = -1; // goalAt: { time, scorer } of a goal still to be shown again; missAt: the last shot that went wide
let varAt = null; // { time, player, line } of what the video referee is looking at
let statsOf = null; // whose numbers the player card shows
let bookingFor = 0, booked = null, varFor = 0; // seconds the card and the VAR banner stay up
let injuryFor = 0, injuries = []; // the same for an injury, and more that are waiting
const camState = { pos: new THREE.Vector3(0, 30, 60), look: new THREE.Vector3(), cut: true, rush: 0, dive: new THREE.Vector3(), tilt: 0 }; // cut: jump straight there next frame
const ballQuat = new THREE.Quaternion();

// ------------------------------------------------------- a match you left
const kept = new Kept();
for (const [slot, k] of Object.entries(kept.all)) { const c = slot.startsWith('career') && careers[slot.slice(6)]; if (c) sameNames(c, k.match); }
// Injuries used to be far too common. Once, everybody who still has one from then is fit again: in careers, leagues and matches you left.
try {
  if (!localStorage.getItem('fg19.healed')) {
    for (const c of Object.values(careers)) for (const p of [...Object.values(c.squads).flat(), ...c.free]) p.inj = 0;
    for (const l of Object.values(seasons)) l.out = {};
    for (const { match: { teams } } of Object.values(kept.all)) for (const t of teams) for (const p of [...t.players, ...t.bench, ...t.off]) {
      if (p.halved) { p.attrs = Object.fromEntries(Object.entries(p.attrs).map(([k, v]) => [k, Math.min(1, v * 2)])); p.stamina *= 2; }
      Object.assign(p, { hurt: null, hurtFor: 0, halved: false });
    }
    saveCareer(); saveLeague(); kept.save();
    localStorage.setItem('fg19.healed', '1');
  }
} catch { /* nothing can be saved here */ }
const LOCKED = 'Your team stays as it is until this match is over. Finish it or forfeit it, then you can make changes.';
/** What is being played, as a slot in there. */
const slotNow = () => (careerGame ? `career${careerPick.league}` : leagueGame ? `league${leagueAt}` : cupGame ? `cup-${cupKind}` : 'match');
const slotFor = (kind) => ({ career: `career${careerPick.league}`, cup: `cup-${cupKind}` })[kind] || (kind ? `league${leagueAt}` : 'match');
/** Which match of the career, league or cup is next: one that was left has to be that one. */
function stampOf(slot) {
  if (slot === 'match') return 'any';
  const n = Number(slot.slice(-1)), c = careers[n], l = seasons[n];
  if (slot.startsWith('career')) return c && nextMatch(c) ? `${c.seed}.${c.n}` : '';
  if (slot.startsWith('league')) return l && !finished(l) ? `${l.seed}.${l.season}.${l.round}` : '';
  let q = cup;
  if (slot !== `cup-${cupKind}`) try { q = JSON.parse(localStorage.getItem(CUP_KEYS[slot.slice(4)])); } catch { q = null; }
  return isCup(q) && !q.left && myTie(q) ? `${q.seed}.${q.number}.${q.round}` : '';
}
function keptIn(slot) {
  const k = kept.all[slot];
  if (k && k.stamp !== stampOf(slot)) { kept.drop(slot); return null; } // that match is over in some other way
  return k || null;
}
/** The one you left last, outside your career: [slot, it], or null. */
const lastKept = () => Object.keys(kept.all).filter((slot) => !slot.startsWith('career') && keptIn(slot)).map((slot) => [slot, kept.all[slot]]).sort((a, b) => b[1].at - a[1].at)[0] || null;
let keptAt = 0; // match time
let keepSoon = false; // something happened that you can't leave behind: a card, a goal, an injury, a change
/** Keep the match you are in. leaving: also in the middle of a goal or a VAR check, which are then settled at once. */
function keepMatch(leaving = false) {
  if (!running || beforeKickoff || duel || tutorial || !match || match.opts.practice || match.state === 'fulltime' || (!leaving && !plain(match))) return;
  const minute = match.minuteText, d = pack(match);
  if (!d) return;
  const { halfSeconds, difficulty, keeper, first, golden, before, var: looks, injuries, stars, out, banned, seed } = match.opts, slot = slotNow();
  kept.put(slot, { match: JSON.parse(JSON.stringify(d)), clubs: match.teams.map((t) => t.club.id), flip: boardFlip, stamp: stampOf(slot), at: Date.now(), minute, opts: { halfSeconds, difficulty, keeper, first, golden, before, var: looks, injuries, stars, out, banned, seed }, picked: slot === 'match' ? { mode: settings.mode, venue: settings.venue } : null });
}
addEventListener('pagehide', () => { keepMatch(true); if (running && !duel) { varAt = null; varFor = Math.min(varFor, 0.01); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) keepMatch(); });
/** Back to it. lose: only to give it up. */
function returnTo(slot, lose = false) {
  const k = keptIn(slot), n = Number(slot.slice(-1));
  if (!k) { show('home'); return; }
  let kind = false;
  if (slot.startsWith('career')) { openCareer(n); kind = 'career'; } else if (slot.startsWith('league')) { openLeague(n); kind = true; } else if (slot.startsWith('cup')) { chooseCup(slot.slice(4)); kind = 'cup'; } else {
    Object.assign(settings, k.picked, { home: k.clubs[0], away: k.clubs[1] });
    for (const key of ['mode', 'venue']) setOption(key, settings[key]);
    for (const id of ['home', 'away']) $(`club-${id}`).value = settings[id];
    nameClubs();
  }
  behindLoading(lose ? 'One moment' : 'Back to your match', () => { startMatch(kind, false, null, null, k); if (lose) forfeit(); });
}
/** Give the match up: 3-0 to them, or what it was if that is worse, and enough to lose both legs together. Cards and injuries count all the same. */
function forfeit() {
  const [us, them] = match.teams, [f, a] = match.opts.before || [0, 0], by = Math.max(3, f - a + 1);
  if (them.score - us.score < by) { us.score = 0; them.score = by; match.goals = []; for (const p of [...us.players, ...us.off, ...us.bench]) p.goals = 0; }
  if (replay.on) endReplay();
  match.drainEvents(); tidy();
  Object.assign(match, { forfeit: true, shootout: null, review: null, goalCheck: null, restart: null, state: 'fulltime', stateTime: 0 });
  match.emit('fulltime');
  paused = false; $('pause').classList.add('hidden'); input.unlock();
}
let count = 0; // seconds until a match you came back to goes on
/** 3, 2, 1. True while it is still counting. */
function counting(dt) {
  if (count <= 0) return false;
  const was = Math.ceil(count);
  count -= dt;
  const n = Math.max(0, Math.ceil(count));
  if (n !== was && n) audio.notes([76], 0.1, 0.12);
  write('count', n || '');
  if (!n) audio.whistle();
  return n > 0;
}
/** Where a Play button would be, for a match you left: the box to go on with it. hide: the buttons it stands in for. */
function showKept(el, slot, hide) {
  const k = keptIn(slot), old = [...el.querySelectorAll(hide)];
  if (!k || !old.length) return;
  old[0].insertAdjacentHTML('beforebegin', keptBox(slot, k));
  for (const b of old) b.hidden = true;
}
/** Giving up takes a second press. */
function sureForfeit(b, slot) {
  if (b.dataset.sure) return true;
  b.dataset.sure = 1; b.textContent = slot === 'match' ? 'Sure? Press again' : 'Sure? It counts as a loss';
  return false;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-kept], [data-forfeit]');
  if (!b) return;
  e.stopPropagation(); // the pages have listeners of their own
  if (b.dataset.kept) returnTo(b.dataset.kept); else if (sureForfeit(b, b.dataset.forfeit)) returnTo(b.dataset.forfeit, true);
}, true);

/** Pick your side and plan first, then kick off. Practice starts at once, and a match you left goes on. */
function prepareMatch(forLeague = false) {
  if ((forLeague || settings.mode !== 'practice') && keptIn(slotFor(forLeague))) { returnTo(slotFor(forLeague)); return; } // never a new one over it: finish it, or forfeit
  const practice = !forLeague && settings.mode === 'practice';
  behindLoading(practice ? 'Getting the practice pitch ready' : 'Getting the match ready', () => startMatch(forLeague, !practice));
}
/** lesson: who to practise against in the tutorial, 'keeper' or 'defenders', or 'goal' to be the keeper. back: a match you left (kept.js). */
function startMatch(forLeague = false, plan = false, lesson = null, friendly = null, back = null) {
  if (input.touch) wholeScreen();
  if (!friendly) leaveNet();
  duel = friendly?.rules || null;
  if (!lesson) { tutorial = null; marker.to(null); }
  tour.end();
  careerGame = forLeague === 'career' && !!career && !!nextMatch(career);
  const f = careerGame ? nextMatch(career) : forLeague === true && league ? fixture(league) : null;
  const tie = forLeague === 'cup' && cup ? myTie(cup) : null;
  leagueGame = !!f; cupGame = !!tie;
  const guest = !!duel && !duel.together && !net.host; // you play against the one whose game it is: they are at home
  const at = f || tie, us = careerGame ? career.l.club : f ? league.club : cup?.club;
  const [me, them] = at ? [CLUBS[us], CLUBS[at.home === us ? at.away : at.home]] : duel ? (guest ? [CLUBS[duel.away], CLUBS[duel.home]] : [CLUBS[duel.home], CLUBS[duel.away]]) : pickedClubs();
  const mode = f ? 'league' : duel ? (duel.arena === 'cage' ? 'cage' : 'match') : tie ? (cupKind === 'cage' ? 'cage' : 'league') : lesson ? 'practice' : settings.mode;
  boardFlip = at ? at.away === us : duel ? guest : !lesson && playAway();
  dress = () => (boardFlip ? kits(them, me).reverse() : kits(me, them));
  const clubs = dress();
  clearViews(); demo = null;
  setVenue();
  const opts = {
    arena: arenaFor(), golden: cupGame || !!f?.golden, before: f?.before || null, stars: duel || careerGame ? [] : starsOf(me.id), squads: careerGame ? matchSquads(career, myPlaces()) : null, practice: lesson || (mode === 'practice' ? settings.practiceVs : null), kicks: lesson ? 'pens' : settings.practiceKicks,
    var: mode === 'league' || settings.var === 'on', injuries: mode === 'league' || settings.injuries === 'on', // always in the league and the 11v11 cup
    ...(f && !careerGame && { out: Object.keys(league.out || {}).map(Number), banned: Object.keys(league.banned || {}).map(Number) }), halfSeconds: Number(careerGame ? career.half : arenaFor() === 'cage' ? settings.cageHalf : settings.half), ...(careerGame ? careerLevel() : { difficulty: settings.difficulty, keeper: settings.keeper }), humanTeam: 0, first: boardFlip ? 1 : 0, // the home side kicks off
    playerLock: settings.switching === 'off', autoSwitch: settings.switching === 'smart', position: settings.switching === 'off' ? settings.position : 'ST', spot: settings.spot, clubs, seed: (Math.random() * 1e9) | 0,
    tactics: [careerGame ? { ...career.plan, takers: { ...career.takers } } : { ...planFor(arenaFor() === 'cage') }, mode === 'match' || mode === 'league' ? clubs[1].plan : null],
  };
  if (duel) {
    const { arena, half: halfSeconds, difficulty, keeper, together } = duel, [a, b] = friendly.plans;
    Object.assign(opts, { position: settings.position, arena, halfSeconds, difficulty, keeper, var: duel.var, injuries: duel.injuries, friendTeam: together ? 0 : 1, tactics: guest ? [b, a] : [a, b || clubs[1].plan] });
  }
  if (back) Object.assign(opts, back.opts, { tactics: structuredClone(back.match.teams.map((t) => t.tactics)) }); // as it was: nothing from the menus
  prize = medal = ranked = null; awarded = []; careerLine = ''; keepSoon = false;
  match = duel && !net.host ? net.copy(opts) : new Match(opts);
  if (careerGame) match.prone = proneIn(career);
  if (back) unpack(match, structuredClone(back.match));
  running = true; syncCage(); calmDown(); // nobody still cheers for the last match
  world.setClubs?.(board().map((t) => t.club));
  makeViews();
  controller = new HumanController(match, input, settings);
  controller.auto = !lesson && settings.autoPlay === 'on';
  controller.onMove = (type, kick) => joke({ type, kick }); // charge and release: once each, however long you hold it
  controller.lets = settings.dives === 'auto' && !match.keeping; // you came to practise
  controller.onLets = (on) => { if (!match.keeping) setOption('dives', on ? 'auto' : 'me'); };
  controller.onAuto = (on) => { if (!tutorial) setOption('autoPlay', on ? 'on' : 'off'); };
  replay = new Replay(match); goalAt = varAt = null; statsOf = null; clips.clear(); toKeep = [];
  quietUntil = 0; varHush = false; tidy();
  viewMode = settings.view;
  nameBoard(); commentary.start(tutorial ? null : match, boardFlip);
  if (back) Object.assign(commentary, { began: true, half: match.half });
  $('lesson').classList.toggle('hidden', !tutorial);
  $('pause-lessons').classList.toggle('hidden', !tutorial);
  for (const b of document.querySelectorAll('#actions .learn')) b.classList.remove('learn');
  for (const p of match.teams[0].players) faceOf(match.teams[0].club)(p); // ready before you switch to them
  $('menu').classList.add('hidden');
  $('result').classList.add('hidden');
  $('hud').classList.remove('hidden');
  document.body.dataset.playing = mode;
  $('quit').textContent = duel ? (net?.matched ? 'Leave the match (counts as a loss)' : 'Leave the match') : match.opts.practice ? 'Quit to home' : 'Save and leave';
  $('forfeit').classList.toggle('hidden', !!duel || !!match.opts.practice);
  document.body.classList.toggle('pro', settings.switching === 'off');
  running = true; paused = false;
  audio.start(); applySettings();
  // The home end sings the way they do in its league.
  audio.terraces = [['english', 'spanish'], ['english'], ['spanish'], ['english'], ['spanish']][board()[0].club.league];
  audio.homeChants(match.opts.practice || match.cage ? [] : chants.of(board()[0].club.id).map((c) => () => hear(c.file).catch(() => null)));
  audio.fans = match.opts.practice ? 0 : match.cage ? 0.3 : 1;
  camState.cut = true;
  endIntro(false); // of a match you left
  const big = plan && !calm.matches && bigMatch();
  if (big) { intro = new Intro(match, board(), big, !!blocky(), careerGame && nextMatch(career).kind === 'euro'); scene.add(intro.stage); }
  followAir(performance.now(), true);
  warmUp();
  if (plan) { beforeKickoff = true; toggleTactics(true); return; }
  if (back) {
    controller.yaw = match.human.yaw; controller.pitch = -0.08;
    if (match.state !== 'halftime' && match.state !== 'goal') { count = 3; write('count', 3); audio.notes([76], 0.1, 0.12); }
  } else audio.whistle();
  if (viewMode === 'fps') input.lock();
}

// ------------------------------------------------------------ before a big match
let intro = null; // made with the match, and on from the moment you press Kick off
/** Is this one of those? What it is then, else ''. */
function bigMatch() {
  if (duel || tutorial || match.opts.practice) return '';
  const next = careerGame ? nextMatch(career) : null;
  if (next && next.kind !== 'league') { const round = roundName(next.b); if (next.kind === 'euro' || ['Semi-final', 'Final'].includes(round)) return `${cupName(career, next.kind)}: ${round.toLowerCase()}`; }
  if (careerGame && career.n === 1) return 'The first match of your career';
  if (cupGame) return cup.round < 2 || myTie(cup) === thirdTie(cup) ? '' : `${COMPETITIONS[cup.kind]}: ${cup.round === 2 ? 'semi-final' : 'final'}`;
  if (next ? next.kind !== 'league' : !leagueGame) return '';
  const l = next ? career.l : league, left = l.rounds.length - l.round;
  return left === 1 ? 'The last match of the season' : left === 2 ? 'The last match but one of the season' : '';
}
function startIntro() {
  intro.start(); shown.intro = '';
  document.body.classList.add('intro');
  $('intro-title').textContent = intro.title; $('intro-skip').textContent = input.touch ? 'Tap to skip' : 'Press any key to skip';
  hands.hide(); audio.cheer(); audio.react(0.8);
}
/** Over, skipped, or (`play` false) you left. The match begins as it would have without it. */
function endIntro(play = true) {
  if (!intro) return;
  const { pic } = intro;
  if (intro.nights) audio.hymn(0, 0, play ? 0.45 : 0.1);
  toLoad = toLoad.filter((t) => t !== pic);
  intro.free(); intro = null;
  document.body.classList.remove('intro');
  $('cut').style.opacity = 0;
  if (!play) return;
  input.releaseAll(); input.endFrame(); // the key that skipped it is not a kick
  camState.cut = true; world.ballMesh.visible = true;
  audio.whistle();
  if (viewMode === 'fps' && !input.locked) input.lock(true);
}
const skipIntro = () => { if (intro?.on && !paused && intro.t > 0.3) endIntro(); };
addEventListener('pointerup', skipIntro); // not the press: that would go on into the match
function introFrame(dt) {
  if (intro.nights) audio.hymn(intro.t, paused || playlist.level ? 0 : settings.music * 0.9); // not over your own songs
  if (!paused) {
    if (!intro.advance(dt)) { endIntro(); $('cut').style.opacity = 1; return; } // black for this picture: the match is drawn from the next one on
    audio.update(dt, 0.2);
    sceneTime += dt;
  }
  if (intro.stage.parent !== scene) scene.add(intro.stage); // other graphics since
  for (const o of [world.ring, world.landing, world.marker, world.meRing, world.aimDot, pathLine, varLine]) o.visible = false;
  feetCamOn = false;
  replay.read(replay.live);
  try {
    intro.place(); intro.look(camera);
    for (const v of views) { v.setFirstPerson(false); v.update(camera, false, null, sceneTime, 0); }
    official?.draw(null); medic?.draw(false);
    drawBall(match.ball, 1, 0); aimSun(0, intro.light);
  } finally { replay.write(replay.live); }
  $('cut').style.opacity = intro.dark;
  const { key, team, words } = intro.words, card = $('intro-card');
  if (!isNew('intro', key)) return;
  card.replaceChildren();
  for (const [i, t] of (team ? [team] : intro.teams).entries()) {
    if (i) { const v = document.createElement('i'); v.textContent = 'v'; card.append(v); }
    card.insertAdjacentHTML('beforeend', crest(t.club.id)); card.append(t.club.name);
  }
  if (words) { const s = document.createElement('small'); s.textContent = words; card.append(s); }
}

let toLoad = []; // pictures still to go to the graphics card: a few at a time, see loadSome
/** Have the shader programs and pictures of the match ready before it begins, or it stutters whenever something is seen for the first time. */
function warmUp() {
  if (blocky() !== 'blocks') hands.build();
  for (const v of views) if (v.p.team === 0) v.prepare();
  scene.add(hands.root, pathLine, varLine);
  const filmed = settings.graphics === 'high' || pixelMode() || asciiMode() || shaders(); // through the composer: other programs than straight to the screen
  if (filmed && settings.touchCam) { renderer.setRenderTarget(null); renderer.compile(scene, feetCam); }
  renderer.setRenderTarget(filmed ? composer.renderTarget2 : null);
  renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
  const all = new Set();
  scene.traverse((o) => { for (const m of [o.material].flat()) if (m) for (const k of ['map', 'normalMap', 'emissiveMap']) if (m[k]?.image && !m[k].isRenderTargetTexture) all.add(m[k]); });
  toLoad = [...all];
}
function loadSome(n) { while (n-- > 0 && toLoad.length) renderer.initTexture(toLoad.pop()); }

let dress = null; // what both sides of this match wear
function nameBoard() { board().forEach((t, i) => { const el = $(i ? 'sb-away' : 'sb-home'); el.textContent = t.club.short; el.style.setProperty('--c', mainColour(t.club)); $(i ? 'sc-away' : 'sc-home').innerHTML = crest(t.club.id); }); }
/** A friend's kit came in when the match was on already. */
function changeKits() {
  dress().forEach((club, i) => { match.teams[i].club = club; });
  world.setClubs?.(board().map((t) => t.club));
  clearViews(); makeViews(); nameBoard();
  if (tacticsOpen) redrawSheet();
  if (beforeKickoff) drawTie();
}

/** Lessons on the practice pitch; see tutorial.js. */
function startTutorial() {
  lessonsOpen = false;
  tutorial = new Tutorial({
    learned: settings.learned ||= [], save: saveSettings, menu: () => openLessons(true), point: (at) => marker.to(at),
    input, controllerOf: () => controller, matchOf: () => match, el: $('lesson'),
    touch: input.touch, solo: settings.switching === 'off', fps: settings.view === 'fps',
    stage: (kind) => startMatch(false, false, kind), tick: () => audio.notes([76, 81], 0.1, 0.12),
  });
  startMatch(false, false, 'keeper');
  // Carry on where you left off; a list to choose from if you have been here before.
  const fresh = tutorial.list.findIndex((l) => !settings.learned.includes(l.name));
  tutorial.go(Math.max(0, fresh));
  if (settings.learned.length) openLessons(true);
}
const learnToPlay = () => behindLoading('Getting the practice pitch ready', startTutorial);
/** Somebody new is asked once whether they would like the tutorial. */
function welcome() {
  if (!settings.welcome) return;
  const el = $('welcome'), done = (learn) => {
    if (!settings.welcome) return;
    delete settings.welcome; saveSettings();
    el.classList.add('hidden'); removeEventListener('keydown', key, true);
    if (learn) learnToPlay();
  };
  const key = (e) => { if (e.code === 'Escape') { e.stopPropagation(); done(false); } };
  el.classList.remove('hidden');
  addEventListener('keydown', key, true);
  $('welcome-yes').addEventListener('click', () => done(true)); $('welcome-no').addEventListener('click', () => done(false));
  $('welcome-yes').focus();
}
let lessonsOpen = false;
/** The list of lessons: the game waits and you have your mouse back. */
function openLessons(on) {
  if (!tutorial || replay.on) return;
  lessonsOpen = paused = on;
  input.releaseAll();
  $('lessons').classList.toggle('hidden', !on);
  $('pause').classList.add('hidden');
  if (!on) { if (viewMode === 'fps') input.lock(true); return; }
  audio.hush(); input.unlock();
  const [title, line, html] = tutorial.sheet();
  $('lessons').querySelector('h2').textContent = title;
  $('lessons').querySelector('.sub').textContent = line;
  $('lessons-list').innerHTML = html;
  $('ls-go').textContent = tutorial.finished ? 'Keep practising' : `Carry on: ${tutorial.lesson.name}`;
  $('ls-go').className = tutorial.finished ? 'secondary' : 'primary'; $('ls-tour').className = tutorial.finished ? 'primary' : 'secondary';
  $('lessons').querySelector('.panel').scrollTop = 0;
  $(tutorial.finished ? 'ls-tour' : 'ls-go').focus({ preventScroll: true });
}

/** Teams in scoreboard order: home side first. */
let boardFlip = false;
const board = () => (boardFlip ? [match.teams[1], match.teams[0]] : match.teams);
/** The crowd is mostly behind this side. */
const hosts = (team) => team === (boardFlip ? 1 : 0);
/** Goals over both legs, as the board has them, if this is a second one. */
const bothLegs = () => match.opts.before && board().map((t) => t.score + match.opts.before[t.id]).join(' - ');
const scoreLine = () => { const [a, b] = board(); return `${a.club.short} ${a.score} - ${b.score} ${b.club.short}${match.pens ? ` (${match.pens[a.id]} - ${match.pens[b.id]} pens)` : ''}`; };

function setPaused(on) {
  if (!running || (on && match.state === 'fulltime')) return;
  paused = on; pausedAt = performance.now();
  input.releaseAll();
  if (live()) {
    if (on) net.say('hold');
    else if (net.held) { paused = true; net.say('go'); return; } // once you both want to
  }
  $('pause').classList.toggle('hidden', !on);
  if (on) keepMatch();
  delete $('forfeit').dataset.sure; $('forfeit').textContent = 'Forfeit';
  drawWaiting();
  if (on) tutorial?.event({ type: 'pause' });
  if (on) { audio.hush(); input.unlock(); $('pause-settings').append($('settings-form')); syncSettings(); }
  else if (viewMode === 'fps') input.lock(true);
}
let pausedAt = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden && live() && running && !paused && !beforeKickoff) setPaused(true); });
/** Esc pauses and goes back. In first person the browser may use the same press to let go of the mouse, which pauses too: that is one press, not two. */
const escape = () => { if (!paused || performance.now() - pausedAt > 250) setPaused(!paused); };

input.onLockChange = (locked) => {
  if (refGame) { refGame.lockChanged(locked); return; }
  if (!locked && intro?.on && !paused && document.hasFocus() && performance.now() - input.lockedAt >= 400) { skipIntro(); return; } // Esc: the browser may keep that press to itself
  if (locked && (paused || tacticsOpen || whistled())) { input.unlock(); return; } // it came too late
  if (!locked && performance.now() - input.lockedAt < 400) return; // it never really had it
  if (!locked && running && viewMode === 'fps' && !paused && !tacticsOpen && !whistled()) setPaused(true);
};
let tacticsOpen = false, beforeKickoff = false;
let halfTimeOf = null; // the match whose half-time talk has been given
function tacticsTab(tab) {
  $('tactics').dataset.tab = tab;
  if (tab === 'settings') { $('game-settings').append($('settings-form')); syncSettings(); }
  for (const b of $('tactics-tabs').children) b.classList.toggle('on', b.dataset.tab === tab);
}
/** The changes made before kick-off, all in place at once and without a word. */
function kickOff() {
  beforeKickoff = false;
  if (careerGame) { fixLevel(match.opts); saveCareer(); }
  keepSoon = true; // it is there from the first second, whatever happens to the page
  for (const e of match.drainEvents()) if (e.type === 'squad') squadChanged(e);
  if (!duel || !net || net.host) match.setupKickoff(match.opts.first);
  if (intro && !duel) startIntro(); else audio.whistle();
}
const mySeat = () => ({ autoSwitch: settings.switching === 'smart', playerLock: settings.switching === 'off', position: settings.position, spot: settings.spot });
function applySwitching() {
  match.setSwitching(mySeat());
  document.body.classList.toggle('pro', settings.switching === 'off');
}
let redrawSheet = () => {}; // the open team sheet, after a change from elsewhere
/** Who plays whom, on the team sheet before kick-off. */
function drawTie() { $('tactics-score').innerHTML = `<span class="v">${board().map((t) => `${crest(t.club.id)}${t.club.name}`).join(' <i>v</i> ')}</span>${match.cage ? '' : ` at ${board()[0].club.ground.name}`}${match.opts.before ? `. First leg: ${board().map((t) => match.opts.before[t.id]).join(' - ')}` : ''}`; }
function toggleTactics(on) {
  if (!running || (on && match.state === 'fulltime')) return;
  if (live()) {
    if (!on && (beforeKickoff || match.state === 'halftime')) { net.say('ready'); return; } // it stays open until you both are
    if (on) net.say('hold');
    else if (net.held) { // back to the pause menu, until your friend is done too
      tacticsOpen = false; $('tactics').classList.add('hidden'); setPaused(false);
      if (paused) { $('pause').classList.remove('hidden'); $('pause-settings').append($('settings-form')); syncSettings(); drawWaiting(); }
      return;
    }
  }
  tacticsOpen = on;
  input.releaseAll();
  $('tactics').classList.toggle('hidden', !on);
  if (on) {
    paused = true;
    audio.hush();
    input.unlock();
    const interval = match.state === 'halftime';
    sheetAt = match.state;
    $('tactics-title').textContent = beforeKickoff ? 'Before kick-off' : interval ? 'Half time' : 'Tactics';
    if (beforeKickoff) drawTie();
    else $('tactics-score').textContent = `${scoreLine()}${interval ? '' : ` · ${match.minuteText}`}${match.opts.before ? ` · ${bothLegs()} over both legs` : ''}`;
    $('tactics-close').textContent = beforeKickoff ? 'Kick off' : interval ? 'Start the second half' : 'Back to the match';
    $('tactics-back').classList.toggle('hidden', !beforeKickoff);
    const team = match.teams[0], hurt = !beforeKickoff && team.subs && team.bench.length ? team.players.find((p) => p.hurt === 'injury') : null; // someone has to come off
    tacticsTab(hurt ? 'players' : 'plan');
    const plan = (patch) => {
      match.setTactics(0, patch);
      if (patch.formation && match.opts.playerLock) applySwitching(); // keep your position
      if (patch.formation || ('cageShape' in patch && 'press' in patch)) redraw(); // the second: a saved one was loaded
      if (!duel?.together || net?.host) {
        const { takers, ...rest } = patch;
        if (careerGame) { if (takers) career.takers = { ...takers }; Object.assign(career.plan, rest); saveCareer(); } // a plan of its own
        else { Object.assign(planFor(match.cage), patch); saveSettings(); }
      }
    };
    const form = () => renderTacticsForm($('game-tactics'), () => match.teams[0].tactics, plan, takersFrom(match.teams[0].players, match.teams[0].bench, match.cage || match.opts.practice), match.cage);
    const redraw = renderSquad($('game-pitch'), $('game-bench'), $('game-squad'), match, { hurt, face: faceOf(match.teams[0].club), onSwap: () => form(), onMove: (patch) => { plan(patch); form(); } });
    form();
    redrawSheet = () => { form(); redraw(); };
    drawWaiting();
    $('tactics').firstElementChild.scrollTop = 0;
    if (beforeKickoff || interval) $('tactics-close').focus({ preventScroll: true });
  } else {
    if (beforeKickoff) kickOff();
    else if (match.state === 'halftime') { halfTimeOf = match; match.stateTime = 9; } // straight on with it
    paused = false;
    tutorial?.event({ type: 'plan' });
    if (viewMode === 'fps') input.lock(true);
  }
}

addEventListener('keydown', (e) => {
  if (refGame) { refGame.key(e, keyOf(e)); return; }
  if (!running && tour.on && !/^(INPUT|SELECT)$/.test(e.target.tagName)) { tour.key(e.code); return; }
  if (!running) { if (e.code === 'Escape' && $('menu').dataset.screen !== 'home') show('home'); return; }
  const code = keyOf(e); // the game's own key for it
  if (input.catching() && !input.noLock && !tacticsOpen && /^(Key[WASD]|Arrow|Shift|Space)/.test(code)) input.lock(true); // back from a pause: moving takes the mouse again
  if ((e.code === 'Tab' || (code !== e.code && !e.ctrlKey && !e.metaKey)) && !paused && !tacticsOpen && !beforeKickoff && !replay.on && match.state !== 'fulltime') e.preventDefault(); // playing, it locks on to the ball; in menus it still moves between buttons
  if (e.repeat) return; // a key held down is one press
  if (match.state === 'fulltime' && !(replay.on && e.code !== 'Escape')) { if (e.code === 'Escape' && replay.on) endReplay(); return; }
  if (intro?.on && !paused) { if (!['Alt', 'Control', 'Meta', 'Shift'].includes(e.key)) { if (e.code === 'Tab') e.preventDefault(); skipIntro(); } return; }
  if (lessonsOpen) { if (e.code === 'Escape' || code === 'KeyM') openLessons(false); return; }
  if (beforeKickoff) { if (e.code === 'Escape' && !live()) show(origin()); return; }
  if (code === 'KeyT' && $('pause').classList.contains('hidden')) { toggleTactics(!tacticsOpen); return; }
  if (tacticsOpen) { if (e.code === 'Escape') toggleTactics(false); return; }
  if (replay.on) { // the match is standing still: only these keys mean anything
    if (code === 'KeyV') nextAngle();
    else if (code === 'KeyF' && !paused) filmReplay();
    else if ((code === 'KeyR' || ['Space', 'Enter'].includes(e.code)) && !paused && !e.repeat) endReplay();
    else if (code === 'KeyP') setPaused(!paused);
    else if (e.code === 'Escape') escape();
    return;
  }
  if (code === 'KeyR' && !paused && !e.repeat) { watchReplay(); return; }
  const digit = Number(/^(?:Digit|Numpad)([1-5])$/.exec(e.code)?.[1] || 0) - 1;
  if (digit >= 0 && !paused) match.setTactics(0, { mentality: MENTALITY[digit].key });
  if (e.code === 'Escape') { escape(); return; }
  if (code === 'KeyP') setPaused(!paused);
  if (code === 'KeyB' && !paused) match.newBall();
  if (code === 'KeyN' && !paused) tutorial?.skip();
  if (code === 'KeyM' && !paused) openLessons(true);
  if (code === 'KeyH') { $('controls-panel').classList.toggle('hidden'); tutorial?.event({ type: 'help' }); }
  if (code === 'KeyV' && !paused) {
    viewMode = viewMode === 'fps' ? 'broadcast' : 'fps';
    if (viewMode === 'fps') input.lock(); else input.unlock();
    camState.cut = true;
  }
});
// Scroll wheel zooms; each view remembers its own zoom.
const zoom = Object.assign({ fps: 1, broadcast: 1 }, settings.zoom);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!running || paused || replay.on) return;
  // Wheels report pixels, lines or pages.
  const step = clamp(e.deltaY * [1, 33, 400][e.deltaMode], -240, 240);
  zoom[viewMode] = clamp(zoom[viewMode] * Math.exp(-step * 0.0025), 0.75, 4);
  camState.cut = true;
  tutorial?.event({ type: 'zoom' });
  settings.zoom = zoom; saveSettings();
}, { passive: false });
canvas.addEventListener('click', () => { if (input.catching()) input.lock(); });

// -------------------------------------------------------------- menu UI
/** Leave the match (if any) and open a screen of the menu. */
function show(screen) {
  keepMatch(true);
  const fresh = running || !demo || !!refGame;
  refGame?.end(); refGame = null;
  if (duel || (net?.matched && screen !== 'online')) leaveNet(); // nobody is looked for behind your back
  running = paused = tacticsOpen = beforeKickoff = false;
  $('tactics').classList.add('hidden');
  audio.hush(); if (fresh) audio.noMemes(); quietUntil = 0;
  if (replay) replay.on = false;
  endIntro(false);
  for (const f of filming?.films || []) f.stop();
  filming = null;
  tidy();
  leagueGame = careerGame = cupGame = lessonsOpen = false; tutorial = duel = null; marker.to(null);
  syncCage();
  input.unlock();
  for (const id of ['hud', 'pause', 'result', 'lessons']) $(id).classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('menu').dataset.screen = screen;
  $('menu').scrollTop = 0;
  // Some pages are part of a bigger one: that one is lit at the top, and its row of pages is under it.
  const row = document.querySelector(`#menu .sub [data-go=${screen}]`)?.parentElement;
  for (const s of document.querySelectorAll('#menu .sub')) s.hidden = s !== row;
  for (const b of document.querySelectorAll('#menu nav button, #menu .sub button')) { if (b.dataset.go === screen || (row && !b.closest('.sub') && b.dataset.go === row.dataset.group)) { b.setAttribute('aria-current', 'page'); b.scrollIntoView({ inline: 'center', block: 'nearest' }); } else b.removeAttribute('aria-current'); }
  if (screen !== 'league') forgetFile();
  if (screen !== 'career') forgetCareerFile();
  if (careerSeen.fresh) openCareer(careerPick.league); // choosing a club for a new one is over
  chants.stop();
  if (screen === 'clubs') { customs.note = chants.note = ''; clubAt = CLUBS[settings.home] ? settings.home : 0; }
  drawScreen(screen);
  if (screen === 'clips') clipsScreen($('clips'));
  if (screen === 'settings') { $('menu').querySelector('[data-for=settings]').append($('settings-form')); syncSettings(); }
  tour.went(screen);
  if (fresh) { const before = world; clearViews(); demo = null; setVenue(); if (world === before) startDemo(); }
}
let canGet = false; // the game can be downloaded from here: see offerDownload
const BUILD = window.fg19build || ''; // which version this is, made by single.mjs
function syncGet() {
  $('get').hidden = !canGet || settings.downloaded === BUILD; // back again as soon as there is a newer one
  if (!$('get').disabled) $('get').textContent = settings.downloaded ? 'Download the new version' : 'Download the game';
  for (const b of document.querySelectorAll('.file-buttons [data-get]')) b.hidden = !canGet;
}
function drawHome() {
  syncGet();
  if (!career) { const other = CAREER_LEAGUES.find((i) => careers[i]); if (other) openCareer(other); }
  $('home-career').innerHTML = careerTile(career, careerFace, leftCareer());
  $('home-learn').hidden = !!(career || league || settings.learned?.length); // for who is new here
  // All of the career is in its own box. The rest of the page is for casual matches.
  [$('home-main').textContent, $('home-second').textContent] = homeLeague($('home-league'), league);
  const left = lastKept(); // a match you left comes before anything else
  delete $('home-second').dataset.sure;
  if (left) { $('home-main').textContent = `Carry on: ${keptLine(left[1])}`; $('home-second').textContent = 'Forfeit'; }
  $('home-second').hidden = !$('home-second').textContent;
}
/** The pages that show clubs. */
function drawScreen(screen) { ({ home: drawHome, play: drawPlay, ref: () => drawRefPage(false), career: drawCareer, league: drawLeague, cup: drawCup, online: drawOnline, plan: drawPlan, clubs: drawClubs })[screen]?.(); }
let starAt = null; // the 99 player being changed there
let clubAt = 0, sureAt = -1e9; // the club on the Clubs page; when "reset all" was first clicked
function drawClubs() {
  const at = document.activeElement?.id;
  const club = CLUBS[clubAt], names = squadNames(clubAt), place = new Map([...lineUp(planFor(false), club, false, starsOf(clubAt)).map((p) => [p.squad, positionName(p, false)]), ...benchOf(planFor(false), club, starsOf(clubAt)).map((p) => [p.squad, p.natural])]), stars = starsOf(clubAt).map((squad) => {
    const p = { squad, name: names[squad], at: place.get(squad), number: squadNumbers(clubAt)[squad], role: place.get(squad) === 'GK' ? 'GK' : 'MID' };
    return { ...p, face: portraits.html(p, club, blocky()) };
  }), on = stars.find((s) => s.squad === starAt) || stars.at(-1);
  const star = on && { ...on, look: lookOf(club, on.squad), figure: portraits.figure(on, club, blocky()), own: !!club.players?.[on.squad] };
  clubsScreen($('clubs-body'), { id: clubAt, customs, chants, stars, star, picture: portraits.wardrobe(CLUBS[clubAt], blocky()), sure: performance.now() - sureAt < 5000 });
  if (at?.startsWith('cl-')) $(at)?.focus();
}
/** The clubs' names, crests and all where you pick one. */
function nameClubs() {
  for (const o of document.querySelectorAll('#club-home option, #club-away option')) o.textContent = `${CLUBS[o.value].name} (${teamOverall(Number(o.value))})`;
  for (const id of ['club-home', 'club-away']) $(id).dispatchEvent(new Event('badge'));
}
function initClubs() {
  const el = $('clubs-body');
  let which = 'home';
  el.addEventListener('change', (e) => {
    const { edit } = e.target.dataset;
    if (e.target.id === 'cl-club') { clubAt = Number(e.target.value); customs.note = chants.note = ''; chants.stop(); drawClubs(); }
    else if (e.target.id === 'cl-chants') chants.add(clubAt, [...e.target.files]);
    else if (e.target.id === 'cl-file') { if (e.target.files[0]) customs.addKit(clubAt, which, e.target.files[0]); }
    else if (edit) customs.edit(clubAt, { [edit]: e.target.value });
    else if (e.target.dataset.star === 'number') customs.number(clubAt, starNow(), Math.round(e.target.value));
    else if (e.target.dataset.star) customs.editPlayer(clubAt, starNow(), { [e.target.dataset.star]: e.target.value });
  });
  const starNow = () => (starsOf(clubAt).includes(starAt) ? starAt : starsOf(clubAt).at(-1));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')?.dataset || {};
    if (b.starAt) { starAt = Number(b.starAt); drawClubs(); return; }
    if (b.starPick) customs.editPlayer(clubAt, starNow(), { [b.starPick]: Number(b.v) });
    if ('starReset' in b) customs.editPlayer(clubAt, starNow(), null);
    const { kit, drop, pattern, reset, listen, unsing, same } = e.target.dataset;
    if (e.target.id === 'cl-sing') $('cl-chants').click();
    if (listen) chants.listen(Number(listen), Math.min(1, settings.effects));
    if (unsing) chants.remove(chants.all.filter((c) => c.id === Number(unsing)));
    if (kit) { which = kit; $('cl-file').click(); }
    if (drop) customs.removeKit(clubAt, drop);
    if (pattern) customs.edit(clubAt, { pattern });
    if (same) customs.edit(clubAt, { [same]: null });
    if (reset === 'one') { chants.remove(chants.of(clubAt)); customs.reset([clubAt]); }
    if (reset === 'all') {
      if (performance.now() - sureAt < 5000) { sureAt = -1e9; chants.remove(chants.all); customs.reset(); } else { sureAt = performance.now(); drawClubs(); }
    }
  });
  // Pictures dropped on the page: onto a row for that, anywhere else for the home kit.
  const lit = (row) => { for (const r of document.querySelectorAll('.onto')) if (r !== row) r.classList.remove('onto'); row?.classList.add('onto'); };
  const rowAt = (t) => t.closest?.('[data-meme]') || (el.contains(t) ? t.closest('[data-onto]') || el.querySelector('[data-onto=home]') : null);
  addEventListener('dragover', (e) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    const row = rowAt(e.target);
    if (!row && e.target.closest?.('input[type=file]')) return;
    e.preventDefault(); // or the browser would open the picture in place of the game
    e.dataTransfer.dropEffect = row ? 'copy' : 'none';
    lit(row);
  });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) lit(null); });
  addEventListener('drop', (e) => {
    if (!e.dataTransfer.types.includes('Files') || e.target.closest?.('input[type=file]')) return;
    e.preventDefault();
    const row = rowAt(e.target), [file] = e.dataTransfer.files, sung = [...e.dataTransfer.files].filter((f) => /^audio\/|^video\/mp4/.test(f.type));
    lit(null);
    if (row?.dataset.meme) { memes.add(row.dataset.meme, [...e.dataTransfer.files]); return; }
    if (row && (sung.length || row.dataset.onto === 'chants')) { chants.add(clubAt, sung.length ? sung : [...e.dataTransfer.files]); return; }
    if (row && file) customs.addKit(clubAt, row.dataset.onto, file);
  });
  customs.load();
}
const pick = { club: 0, legs: 1 };
/** Show another league: the season you have there, or its clubs to pick from. */
function openLeague(i) {
  leagueAt = i;
  league = seasons[i] || null;
  pick.club = league ? league.club : CLUBS[settings.home]?.league === i ? settings.home : LEAGUES[i].clubs[0];
  pick.legs = league ? league.legs : 1;
}
openLeague(leagueAt);
let planCage = settings.mode === 'cage'; // which team the Game plan screen shows
function drawPlan() {
  const mine = planFor(planCage), plan = (patch) => { Object.assign(mine, patch); saveSettings(); drawPlan(); };
  const club = CLUBS[settings.home] || CLUBS[0];
  const stars = starsOf(club.id), subs = benchOf(mine, club, stars, planCage), left = Object.keys(kept.all).find((slot) => !slot.startsWith('career') && (slot === 'match' ? kept.all[slot].picked?.mode === 'cage' : slot === 'cup-cage') === planCage && keptIn(slot));
  $('plan-kept').innerHTML = left ? keptBox(left, kept.all[left], LOCKED) : '';
  $('menu-tactics').parentElement.inert = !!left;
  renderTacticsForm($('menu-tactics'), () => mine, plan, takersFrom(lineUp(mine, club, planCage, stars), subs, planCage), planCage);
  $('menu-tactics').classList.toggle('for-cage', planCage);
  for (const b of document.querySelectorAll('#plan-for button')) b.classList.toggle('on', (b.dataset.v === 'cage') === planCage);
  renderShape($('menu-pitch'), $('menu-bench'), mine, club, plan, faceOf(club), { cage: planCage, stars, subs });
}
const drawLeague = () => { leagueScreen($('league-body'), league, pick, openLeagues()); showKept($('league-body'), slotFor(true), '[data-do=play], [data-do=skip]'); };
/** Someone in a career, in the shirt of their club; without a club, in yours. */
const careerFace = (p, club) => faceOf(CLUBS[club ?? career.l.club])({ squad: p.id, number: p.k || 9, natural: p.p, name: p.n });
/** The Tactics page of a career: your own people on the pitch, and the plan they follow. */
function drawCareerPlan() {
  const club = CLUBS[career.l.club], mine = career.plan, slots = slotsOf(mine), { eleven, bench } = lineup(career, myPlaces());
  const card = (p, i) => ({ squad: p.id, number: p.k, name: p.n, natural: p.p, attrs: ratedAttrs(p.p, p.r, p.id), captain: p.id === career.takers.captain, ...(slots[i] && { role: slots[i].role, home: slots[i] }) }), people = eleven.map(card), subs = bench.map((p) => card(p));
  const plan = ({ takers, ...rest }) => {
    if (takers) career.takers = { ...takers };
    if (rest.formation) career.auto = true; // the best eleven for it
    Object.assign(mine, rest); saveCareer(); drawCareerPlan();
  };
  const trades = (a, b) => { careerSeen.note = trade(career, myPlaces(), a.squad, b.squad) || `${a.name} and ${b.name} have changed places.`; saveCareer(); drawCareer(); };
  renderTacticsForm($('career-plan'), () => ({ ...mine, takers: career.takers }), plan, takersFrom(people, subs, false));
  renderShape($('career-pitch'), $('career-bench'), mine, club, plan, faceOf(club), { people, subs, onTrade: trades });
}
/** The level of your career: chosen once a season, and fixed from its first kick-off. */
const careerLevel = () => career.level || career.wish;
const fixLevel = ({ difficulty, keeper }) => { career.level ||= { difficulty, keeper }; };
function drawCareer() {
  const at = document.activeElement?.closest?.('#career-body [data-id]')?.dataset.id;
  $('career-files').hidden = !!career && !careerSeen.fresh && careerSeen.tab !== 'club'; // tidy: on one page only
  if (career) Object.assign(careerSeen, career.wish, { half: career.half });
  careerScreen($('career-body'), career, careerSeen, careerPick, myPlaces(), careerFace);
  if ($('career-pitch')) drawCareerPlan();
  const left = !careerSeen.fresh && ['squad', 'tactics', 'deals'].includes(careerSeen.tab) && leftCareer();
  if (left) {
    $('career-body').querySelector('.ca-body')?.insertAdjacentHTML('afterbegin', keptBox(slotFor('career'), left, LOCKED));
    if ($('career-plan')) $('career-plan').parentElement.inert = true;
  }
  if (!careerSeen.fresh) showKept($('career-body'), slotFor('career'), '[data-act=play], [data-act=skip]');
  if (at) document.querySelector(`#career-body .pcard[data-id="${at}"]`)?.focus({ preventScroll: true });
}
/** Sit down with someone: the form starts at what they would like. */
function openTerms(id) { const t = talkOf(career, id); if (t) Object.assign(careerSeen, { wage: t.w, years: t.y, clause: 'normal' }); }
/** The career match you left. Until it is over the squad stays as it is: no way round a red card, or a bad start. */
const leftCareer = () => (career && !career.sacked && keptIn(slotFor('career'))) || null;
const SQUAD_ACTS = ['swap', 'captain', 'sale', 'release', 'bid', 'take', 'clause', 'sign', 'please', 'yes', 'ask'];
/** Everything you can press on the Career screen. */
function careerAct(act, id, el) {
  const see = careerSeen, say = (text) => { see.note = text; };
  say('');
  if (leftCareer()) {
    see.swap = null;
    if (SQUAD_ACTS.includes(act)) { drawCareer(); $('menu').scrollTop = 0; return; } // the box at the top says why
  }
  switch (act) {
    case 'fresh':
      if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = `Are you sure? It would replace your career at ${CLUBS[career.l.club].name}. Press again`; return; }
      see.fresh = true; careerPick.legs = 2; break;
    case 'back': see.fresh = false; careerPick.club = career.l.club; careerPick.legs = career.l.legs; break;
    case 'start':
      if (career && !career.sacked && !el.dataset.sure) { el.dataset.sure = 1; el.textContent = `Really replace your career at ${CLUBS[career.l.club].name}? Press again`; return; }
      career = ownWays(newCareer({ club: careerPick.club, legs: careerPick.legs, seed: newSeed() })); careerSeen = careerView(); break;
    case 'play': prepareMatch('career'); return;
    case 'skip': fixLevel(careerLevel()); playCareer(career, myPlaces(), null, Math.min(1, boostFor(career.level.difficulty, career.level.keeper))); careerPrizes(); break;
    case 'next': nextCareerSeason(career, { legs: careerPick.legs, seed: newSeed() }); break;
    case 'reset': // sacked
      career = null; careerSeen = careerView(); break;
    case 'pick':
      see.terms = null;
      if (see.swap && see.swap !== id) { say(trade(career, myPlaces(), see.swap, id)); see.swap = see.pick = null; } else { see.pick = see.pick === id ? null : id; see.swap = null; }
      break;
    case 'swap': see.swap = id; see.pick = null; break;
    case 'sale': say(forSale(career, id)); break;
    case 'captain': {
      const { captain, ...rest } = career.takers, who = find(career, id).p;
      career.takers = captain === id ? rest : { ...rest, captain: id };
      say(captain === id ? `${who.n} is not the captain any more.` : `${who.n} is the captain.`);
      break;
    }
    case 'wage': Object.assign(see, { tab: 'squad', pick: id, swap: null, terms: id }); openTerms(id); break;
    case 'terms': see.terms = see.terms === id ? null : id; if (see.terms) openTerms(id); break;
    case 'release':
      if (!el.dataset.sure) { el.dataset.sure = 1; el.textContent = 'Sure? Press again'; return; }
      say(release(career, id)); see.pick = null; break;
    case 'deal': {
      see.deal = see.deal === id ? null : id;
      const who = find(career, id);
      see.offer = who.club === null ? 0 : Math.round(valueOf(who.p) * 10) / 10; see.more = null;
      openTerms(id);
      break;
    }
    case 'bid': case 'take': case 'clause': {
      const t = talkOf(career, id), said = bid(career, id, act === 'clause' ? find(career, id).p.x : act === 'take' ? t?.ask : see.offer === '' ? NaN : Number(see.offer));
      say(said.text);
      if (said.agreed) openTerms(id);
      break;
    }
    case 'sign': case 'please': {
      const t = talkOf(career, id), years = Number(see.years), w = act === 'please' && t ? wageAsked(t, years, see.clause) : see.wage === '' ? NaN : Math.round(Number(see.wage)), said = offerTerms(career, id, { w, years, clause: see.clause });
      say(said.text);
      if (said.done) see.deal = see.terms = null;
      break;
    }
    case 'more': see.more = id; see.deal = null; see.asked = Math.round(career.offers.find((o) => o.id === id).fee * 12) / 10; break;
    case 'ask': say(askMore(career, id, see.asked === '' ? NaN : Number(see.asked))); see.more = null; break;
    case 'yes': case 'no': say(answer(career, id, act === 'yes')); see.deal = see.more = null; break;
    case 'upgrade': say(upgrade(career, id)); break;
    case 'press': say(tellPress(career, id)); break;
    case 'scout': say(sendScout(career, see.scoutFor)); break;
    default: return;
  }
  saveCareer(); drawCareer();
  if (['start', 'skip', 'next', 'reset', 'fresh', 'back'].includes(act)) $('menu').scrollTop = 0;
  if (act === 'wage') document.querySelector(`#career-body .pcard[data-id="${id}"]`)?.scrollIntoView({ block: 'center' });
}
function initCareer() {
  const el = $('career-body'), note = $('career-file-note'), load = $('career-load'), file = $('career-file');
  let waiting = null;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act], [data-set]');
    if (!b || b.disabled) return;
    const { act, id, set, to } = b.dataset;
    if (act) { careerAct(act, act === 'upgrade' ? id : Number(id), b); return; }
    careerSeen.note = '';
    if (set === 'league') { openCareer(Number(to)); saveCareer(); } else if (set === 'club') careerPick.club = Number(to); else if (set === 'legs') careerPick.legs = Number(to);
    else if (['difficulty', 'keeper', 'half'].includes(set)) { if (set === 'half') career.half = Number(to); else if (!career.level) career.wish[set] = to; saveCareer(); } else if (set === 'auto') {
      if (leftCareer()) { drawCareer(); $('menu').scrollTop = 0; return; }
      if (to === 'false' && career.auto) { const { eleven, bench } = matchTeam(); Object.assign(career, { eleven, bench, auto: false }); } else career.auto = to === 'true';
      saveCareer();
    } else if (set === 'focus') { career.focus = to; saveCareer(); } else {
      careerSeen[set] = set === 'page' ? Number(to) : to;
      if (set === 'tab') Object.assign(careerSeen, { page: 0, pick: null, swap: null, deal: null, terms: null, more: null, cupRound: null, euroRound: null });
      if (['line', 'sort', 'who'].includes(set)) Object.assign(careerSeen, { page: 0, deal: null });
    }
    drawCareer();
  });
  el.addEventListener('input', (e) => { const key = { 'ca-fee': 'offer', 'ca-wage': 'wage', 'ca-more': 'asked' }[e.target.id]; if (key) careerSeen[key] = e.target.value; });
  el.addEventListener('keydown', (e) => {
    const press = e.key === 'Enter' && { 'ca-fee': 'bid', 'ca-wage': 'sign', 'ca-more': 'ask' }[e.target.id];
    if (press) { e.preventDefault(); el.querySelector(`[data-act=${press}]`).click(); }
  });
  const say = (text) => { note.textContent = text; }, ask = (found) => { waiting = found; load.textContent = found ? 'Replace my careers' : 'Load from file'; };
  const take = (found) => {
    ask(null); Object.assign(careers, found);
    openCareer(found[careerPick.league] ? careerPick.league : Number(Object.keys(found)[0])); saveCareer(); drawCareer();
    say(`Loaded: ${Object.values(found).map((c) => `${CLUBS[c.l.club].name}, season ${c.l.season}`).join('; ')}.`);
  };
  $('career-save').addEventListener('click', () => {
    if (!Object.keys(careers).length) { say('There is nothing to save yet. Start a career first.'); return; }
    saveFile(new Blob([JSON.stringify({ game: 'FG 19', kind: 'careers', v: 1, all: careers })], { type: 'application/json' }), `fg19-careers-${new Date().toISOString().slice(0, 10)}.json`).then(() => say('Saved. Load the file here or in another browser to carry on.'), () => say('The file was not saved.'));
  });
  load.addEventListener('click', () => { if (waiting) take(waiting); else file.click(); });
  file.addEventListener('change', async () => {
    if (file.files[0]?.size > 5e6) { file.value = ''; say('That file is too big to be a career.'); return; }
    const text = await file.files[0]?.text(), found = {};
    file.value = '';
    if (!text) return;
    try { const { all } = JSON.parse(text); for (const i of CAREER_LEAGUES) { const c = toCareer(all?.[i]); if (c && CLUBS[c.l.club].league === i) found[i] = c; } } catch { /* not one of ours */ }
    if (!Object.keys(found).length) say('That file has no FG 19 career in it.');
    else if (Object.keys(found).some((i) => careers[i])) { ask(found); say('This will replace the career you have here. Press “Replace my careers” to go ahead.'); } else take(found);
  });
  return () => { if (waiting) { ask(null); say(''); } };
}
const matchTeam = () => { const { eleven, bench } = lineup(career, myPlaces()); return { eleven: eleven.map((p) => p.id), bench: bench.map((p) => p.id) }; };
/** Leagues to a JSON file and back. A season you already have is only replaced after a second press. */
function initLeagueFiles() {
  const note = $('league-file-note'), load = $('league-load'), file = $('league-file');
  let waiting = null;
  const say = (text) => { note.textContent = text; };
  const ask = (found) => { waiting = found; load.textContent = found ? 'Replace my seasons' : 'Load from file'; };
  const take = (found) => {
    ask(null);
    Object.assign(seasons, found);
    openLeague(found[leagueAt] ? leagueAt : Number(Object.keys(found)[0]));
    saveLeague(); drawLeague();
    say(`Loaded: ${Object.values(found).map((l) => `${CLUBS[l.club].name}, season ${l.season}`).join('; ')}.`);
  };
  $('league-save').addEventListener('click', () => {
    if (!Object.keys(seasons).length) { say('There is nothing to save yet. Start a season first.'); return; }
    saveFile(new Blob([leaguesToFile(seasons)], { type: 'application/json' }), `fg19-leagues-${new Date().toISOString().slice(0, 10)}.json`)
      .then(() => say('Saved. Load the file here or in another browser to carry on.'), () => say('The file was not saved.'));
  });
  load.addEventListener('click', () => { if (waiting) take(waiting); else file.click(); });
  file.addEventListener('change', async () => {
    if (file.files[0]?.size > 5e6) { file.value = ''; say('That file is too big to be a season.'); return; }
    const text = await file.files[0]?.text();
    file.value = '';
    if (!text) return;
    const found = leaguesFromFile(text), names = Object.keys(found).filter((i) => seasons[i]).map((i) => LEAGUES[i].name);
    if (!Object.keys(found).length) say('That file has no FG 19 league in it.');
    else if (names.length) { ask(found); say(`This will replace your season in ${names.join(' and ')}. Press “Replace my seasons” to go ahead, or leave this page to keep what you have.`); } else take(found);
  });
  return () => { if (waiting) { ask(null); say('Nothing was replaced.'); } };
}
// ------------------------------------------------------------ with a friend
let sheetAt = ''; // the state of play when the team sheet was opened
let netNote = '', netCode = '', wasHeld = false;
const friendIs = () => match.friend?.human || match.them;
const mine = () => ({ name: settings.profile.name, rank: rankOf(settings.profile.points), record: settings.profile.record, medals: allMedals(settings.profile.medals), club: settings.profile.club, plan: settings.tactics, cagePlan: settings.cageTactics, seat: mySeat() });
/** Your favourite club, and whom you'd play together. */
const onlineClubs = () => { const { club } = settings.profile, away = settings.online.away ?? settings.away; return { home: club, away: away !== club && isCasual(away) ? away : isCasual(club + 1) ? club + 1 : 0 }; };
const rulesNow = () => ({ ...settings.online, ...onlineClubs() });
/** Every club you have played for has a player who is 99 at everything, a random one. Win a cup or a league yourself and you get more. */
let prize = null; // { why, won: [players] }
function winPrize() {
  if (duel || careerGame || controller.auto || match.opts.practice || match.forfeit) return;
  const club = match.teams[0].club.id, first = !starsOf(club).length;
  const trophy = (cupGame && champion(cup) === cup.club && { full: 'FG Cup', cage: 'Rooftop Cup' }[cup.kind]) || (leagueGame && finished(league) && position(league) === 1 && LEAGUES[CLUBS[league.club].league].name);
  const left = notYet(match.teams[0], starsOf(club)), won = [];
  for (let n = Number(first) + (trophy ? starsFor(match.opts.difficulty, Math.random()) : 0); n > 0 && left.length; n--) won.push(...left.splice(Math.floor(Math.random() * left.length), 1));
  if (!won.length) return;
  settings.stars[club] = [...starsOf(club), ...won.map((p) => p.squad)]; saveSettings();
  prize = { why: trophy && won.length > Number(first) ? `You won the ${trophy}` : `You played for ${match.teams[0].club.name}`, won: won.map(({ name, number, squad, natural }) => ({ name, number, squad, natural, attrs: starAttrs() })) };
}
/** Full time online: it goes on your profile. */
function recordFriendly() {
  const [a, b] = match.teams.map((t) => t.score), { goals } = settings.profile;
  goals[0] += a; goals[1] += b;
  recordOnline(Math.sign(a - b), net);
}
let ranked = null; // { from, to }: your points before and after, for the full-time screen
/** 1: won, 0: drawn, -1: lost. Against a stranger it moves your rank too. */
function recordOnline(result, { matched, friend }) {
  const { profile } = settings, from = profile.points;
  profile.record[1 - result]++;
  if (matched) { profile.points = addPoints(from, result, friend?.rank); ranked = { from, to: profile.points }; }
  saveSettings();
}
function drawOnline() {
  if ($('menu').dataset.screen !== 'online' || running) return;
  onlineScreen($('online-body'), { net, me: settings.profile, position: settings.position, rules: settings.online, ...onlineClubs(), note: netNote, code: netCode });
}
/** Close whatever is over the match: it goes on. */
function goOn() {
  paused = tacticsOpen = false;
  for (const id of ['pause', 'tactics']) $(id).classList.add('hidden');
  input.releaseAll();
  if (viewMode === 'fps') input.lock(true);
}
/** What you are waiting for, in the pause menu, on the team sheet and at full time. */
function drawWaiting() {
  const on = live(), sheet = on && (beforeKickoff || (tacticsOpen && sheetAt === 'halftime')), soon = on && net.matched && beforeKickoff, club = on && match.teams[0].club;
  const line = !on ? '' : soon ? `${club.id === settings.profile.club ? '' : `You both picked the same club, so you play as ${club.name}. `}You play ${net.name}, ${RANKS[net.friend?.rank ?? 0].name}. ${net.ready[1 - net.me] ? `${net.name} is ready. ` : ''}The match starts in ${net.startsIn} s, or when you are both ready.` : sheet ? (net.ready[1 - net.me] ? `${net.name} is ready.` : 'The match starts when you are both ready.') : pauseLine(net);
  for (const id of ['pause-net', 'tactics-net']) $(id).textContent = line;
  const button = (id, waiting, text) => { const b = $(id); b.disabled = waiting; if (waiting) b.textContent = `Waiting for ${net.them}…`; else if (text) b.textContent = text; };
  button('resume', on && !!net.held?.ok[net.me], 'Resume');
  button('tactics-close', !!sheet && net.ready[net.me], beforeKickoff ? 'Kick off' : tacticsOpen && sheetAt === 'halftime' ? 'Start the second half' : 'Back to the match');
  button('again', on && net.again[net.me], on ? (net.again[1 - net.me] ? `Play again: ${net.them} wants to` : 'Play again') : duel ? 'Back to Online' : '');
  $('net-trouble').classList.toggle('hidden', !(on && net.trouble));
}
let looks = null; // how your clubs look, on the way to your friend, and theirs to you
function openNet() {
  leaveNet(); netNote = ''; wasHeld = false;
  net = new Online({
    share: (clubs) => { whoseLooks(); looks.offer(clubs); },
    file: (data) => looks.heard(data),
    me: mine,
    tick: () => { const el = $('on-time'); if (el) el.textContent = passed(net.looking); },
    start: (rules, plans) => { wasHeld = false; if (!net.matched) whoseLooks(); startMatch(false, true, null, { rules, plans }); return match; },
    kickOff: () => { kickOff(); goOn(); if (document.hidden) setPaused(true); }, // found while you were looking at something else
    held: () => {
      const on = !!net.held;
      if (on && !wasHeld && !paused) { if (replay.on) endReplay(); paused = true; input.releaseAll(); $('pause').classList.remove('hidden'); audio.hush(); input.unlock(); $('pause-settings').append($('settings-form')); syncSettings(); }
      if (!on && wasHeld) goOn();
      wasHeld = on;
    },
    changed: () => { drawOnline(); if (duel) drawWaiting(); },
    redraw: () => { if (tacticsOpen) redrawSheet(); },
    left: (why) => {
      const playing = !!duel && running, { host, name } = net, won = playing && net.walkover();
      if (won) recordOnline(1, net);
      net = null; netNote = why === 'service' && !navigator.onLine ? 'You are offline. Playing online needs the internet.' : (WHY[why] || WHY.lost).replace('NAME', () => name) + (won ? ` The win is yours: +${ranked.to - ranked.from} points.` : '');
      if (!playing) { returnLooks(); drawOnline(); return; }
      if (match.state === 'fulltime') { drawWaiting(); return; }
      if (!host) { show('online'); return; }
      match.dropFriend(); drawWaiting(); $('quit').textContent = 'Leave the match';
      toast(won ? `${name} is gone: the win is yours. The computer plays on for them` : `${name} is gone. The computer plays for them`, 3);
    },
  });
  looks = new Looks(net.link, customs, (club) => { if (duel && running) { if (match.teams.some((t) => t.club.id === club)) changeKits(); } else { nameClubs(); drawOnline(); } });
}
/** Your club looks your way and the friend's theirs. Together, both look the way they do for the one whose game it is. */
function whoseLooks() {
  const { host, versus } = net, mine = settings.profile.club;
  customs.settle((id) => host && (!versus || id === mine));
}
function returnLooks() { if (looks) looks.over = true; looks = null; if (customs.giveBack()) nameClubs(); }
addEventListener('pagehide', () => { leaveNet(); drawOnline(); }); // tell them, rather than let them wait
function leaveNet() {
  const n = net;
  if (n?.forfeits()) { recordOnline(-1, n); netNote = 'You left the match, so it counts as a loss.'; }
  net = null; n?.leave(); returnLooks();
}
function initOnline() {
  const el = $('online-body');
  const join = () => { netCode = ($('on-code').value || '').toUpperCase(); if (!netCode.trim()) { $('on-code').focus(); return; } openNet(); net.join(netCode); drawOnline(); };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { set, v, do: action } = b.dataset;
    if (set) {
      settings.online[set] = { true: true, false: false }[v] ?? (Number(v) || v);
      if (settings.online.arena === 'full' && settings.online.half < 120) settings.online.half = 120;
      saveSettings(); if (net?.host) net.setRules(rulesNow());
    }
    if (action === 'make') { openNet(); net.make(rulesNow()); }
    if (action === 'find') { openNet(); net.find(settings.online.arena); }
    if (action === 'join') { join(); return; }
    if (action === 'copy') { navigator.clipboard?.writeText(net.code).then(() => { b.textContent = 'Copied'; }, () => {}); return; }
    if (action === 'leave') { leaveNet(); netNote = ''; }
    if (action === 'start') { net.rules = rulesNow(); net.start(); return; }
    drawOnline();
  });
  el.addEventListener('input', (e) => { if (e.target.id === 'on-name') { settings.profile.name = e.target.value.replace(/[<>"&`]/g, '').trim(); saveSettings(); } });
  el.addEventListener('keydown', (e) => { if (e.code === 'Enter' && e.target.id === 'on-code') join(); });
  el.addEventListener('change', (e) => {
    const { club } = e.target.dataset;
    if (e.target.id === 'on-position') { settings.position = e.target.value; saveSettings(); drawPositions(); }
    if (!club) return;
    if (club === 'home') settings.profile.club = Number(e.target.value); else settings.online.away = Number(e.target.value);
    saveSettings();
    if (net?.host) net.setRules(rulesNow());
    net?.tellMe(); drawOnline();
  });
}
const cupPick = { club: 0, league: 0, open: false };
function drawCup() { cupScreen($('cup-body'), cupKind, cup, cupPick); showKept($('cup-body'), slotFor('cup'), '[data-do=play], [data-do=skip], [data-do=choose], [data-do=exit]'); }
/** The Play page has a match you left at the top. */
function drawPlay() {
  const k = settings.mode === 'practice' ? null : keptIn('match');
  $('play-kept').innerHTML = k ? keptBox('match', k, 'Finish this match or forfeit it to start a new one.') : '';
  $('start').hidden = !!k;
}
function chooseCup(kind) { openCup(kind); settings.cup = kind; saveSettings(); cupPick.open = false; }
function initCup() {
  cupPick.club = CLUBS[settings.home] ? settings.home : 0; cupPick.league = CLUBS[cupPick.club].league;
  $('cup-body').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { club, league: which, do: action, cup: kind } = b.dataset;
    if (kind) chooseCup(kind);
    if (which) { cupPick.league = Number(which); if (CLUBS[cupPick.club].league !== cupPick.league) cupPick.club = LEAGUES[cupPick.league].clubs[0]; }
    if (club) cupPick.club = Number(club);
    if (action === 'play') { prepareMatch('cup'); return; }
    if (action === 'choose') { cupPick.club = cup.club; cupPick.league = CLUBS[cup.club].league; }
    if (action === 'start') cup = cup ? nextCup({ ...cup, club: cupPick.club }, newSeed()) : newCup({ kind: cupKind, club: cupPick.club, seed: newSeed() });
    if (action === 'skip') { playCupRound(cup); cupMedal(); }
    if (action === 'exit') {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really exit? Press again'; return; }
      cup.left = true; // the cups you have won still count
    }
    if (action) cupPick.open = action === 'choose';
    if (action) { saveCup(); $('menu').scrollTop = 0; }
    drawCup();
  });
}
/** Full time in a cup match: it counts from here, even if you close the page. */
function recordCup() {
  const [a, b] = match.teams;
  playCupRound(cup, { for: a.score, against: b.score, pens: match.pens });
  cupMedal();
  saveCup();
}
const newSeed = () => (Math.random() * 1e9) | 0;
function startNextSeason() { league = nextSeason(league, newSeed(), pick.legs); saveLeague(); }
let forgetFile = () => {}, forgetCareerFile = () => {};
function initLeague() {
  forgetCareerFile = initCareer();
  forgetFile = initLeagueFiles();
  $('league-body').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const { club, legs, league: which, do: action } = b.dataset;
    if (which) { openLeague(Number(which)); saveLeague(); startDemo(); }
    if (club) pick.club = Number(club);
    if (legs) pick.legs = Number(legs);
    if (action === 'play') { prepareMatch(true); return; }
    if (action === 'start') { league = newLeague({ club: pick.club, legs: pick.legs, seed: newSeed() }); saveLeague(); }
    if (action === 'skip') { playRound(league); seasonMedal(league); saveLeague(); }
    if (action === 'next') startNextSeason();
    if (action === 'reset') {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Really start again? This table and its results will be deleted. Press again to confirm'; return; }
      league = null; saveLeague();
      if (leagueAt) { openLeague(0); saveLeague(); } // the big two are for careers
    }
    drawLeague();
    if (action) $('menu').scrollTop = 0;
  });
  for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => show(b.dataset.go));
  for (const b of document.querySelectorAll('[data-learn]')) b.addEventListener('click', learnToPlay);
  $('lesson').querySelector('.ls-skip').addEventListener('click', () => tutorial?.skip());
  $('lesson').querySelector('.ls-menu').addEventListener('click', () => openLessons(true));
  $('pause-lessons').addEventListener('click', () => openLessons(true));
  $('ls-go').addEventListener('click', () => openLessons(false));
  $('ls-play').addEventListener('click', () => show('play'));
  for (const b of document.querySelectorAll('[data-look-round]')) b.addEventListener('click', () => { if (running) show('home'); tour.start(); });
  $('ls-home').addEventListener('click', () => show('home'));
  $('lessons-list').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { openLessons(false); tutorial.go(Number(b.dataset.at)); } });
  for (const b of document.querySelectorAll('.home-modes [data-mode]')) {
    b.addEventListener('click', () => {
      if (b.dataset.cup) chooseCup(b.dataset.cup);
      if (['career', 'league', 'cup', 'online', 'ref'].includes(b.dataset.mode)) show(b.dataset.mode);
      else { document.querySelector(`[data-opt=mode] [data-v=${b.dataset.mode}]`).click(); show('play'); }
    });
  }
  $('home-main').addEventListener('click', () => {
    const left = lastKept();
    if (left) { returnTo(left[0]); return; }
    if (!league) show('play');
    else if (finished(league)) { startNextSeason(); show('league'); } else prepareMatch(true);
  });
  $('home-second').addEventListener('click', (e) => {
    const left = lastKept();
    if (left) { if (sureForfeit(e.currentTarget, left[0])) returnTo(left[0], true); return; }
    show('league');
  });
}
/** Full time in a career match: it counts from here, even if you close the page. */
function recordCareer() {
  const us = match.teams[0], there = [...us.players, ...us.off], all = [...there, ...us.bench], ids = (list) => list.map((p) => p.squad);
  const best = playerOfTheMatch(true);
  fixLevel(match.opts);
  careerLine = playCareer(career, myPlaces(), {
    for: us.score, against: match.teams[1].score, pens: match.pens, scorers: match.goals.filter((g) => g.index !== null).map((g) => g.index),
    played: ids(there), hurt: ids(all.filter((p) => p.hurt === 'injury')), red: ids(us.off.filter((p) => p.red === true)), best,
  }, boostFor(match.opts.difficulty, match.opts.keeper));
  careerPrizes();
  saveCareer();
}
function recordLeague() {
  const [me, them] = match.teams.map((t) => t.club.id);
  const { players, bench, off } = match.teams[0], places = (list) => list.map((p) => p.squad), before = [...match.opts.out, ...match.opts.banned];
  playRound(league, {
    hurt: places([...players, ...bench, ...off].filter((p) => p.hurt === 'injury' && !before.includes(p.squad))),
    red: places(off.filter((p) => p.red === true)),
    for: match.teams[0].score, against: match.teams[1].score,
    scorers: match.goals.filter((g) => g.index !== null).map((g) => ({ club: g.team ? them : me, index: g.index })),
  });
  seasonMedal(league);
  saveLeague();
}
/** In the cage, or with it picked in the menu: some settings don't apply. */
function syncCage() { document.body.classList.toggle('own-match', running && !leagueGame && !cupGame && !duel && !match.cage && !match.opts.practice); document.body.classList.toggle('cage', running ? match.cage : settings.mode === 'cage' || (settings.mode === 'practice' && settings.practiceOn === 'cage')); }
function syncMode() {
  document.body.dataset.mode = settings.mode;
  document.body.classList.toggle('keeping', settings.practiceVs === 'goal');
  syncCage();
  $('start').textContent = settings.mode === 'practice' ? 'Start practice' : 'Kick off';
}
/** The same option can appear in both the menu and the pause screen. */
function setOption(key, v) {
  settings[key] = { true: true, false: false }[v] ?? v; saveSettings();
  for (const o of document.querySelectorAll(`.seg[data-opt="${key}"] button`)) o.classList.toggle('on', o.dataset.v === v);
}
/** Your keys, everywhere they are written. */
function showKeys() {
  for (const el of document.querySelectorAll('[data-k]')) el.textContent = withKeys(el.dataset.k);
  for (const el of document.querySelectorAll('[data-bind]')) { el.textContent = keyName(el.dataset.bind, true); el.title = `${ACTIONS[el.dataset.bind]}: click to change`; el.classList.remove('waiting'); }
  $('keys-reset').hidden = !Object.keys(myKeys()).length;
}
/** The Controls page: click a key, then press the one you want. */
function initKeys() {
  let action = null;
  const say = (text) => { $('keys-note').textContent = text || 'Click a key to change it.'; };
  const stop = (text) => { action = null; showKeys(); say(text); };
  const take = (code, label) => {
    const said = bindKey(action, code, label);
    if (!said.ok) { say(said.text); return; } // and it goes on waiting
    settings.keys = myKeys(); saveSettings(); input.releaseAll(); stop(said.text);
  };
  const swallow = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  addEventListener('keydown', (e) => { if (!action) return; swallow(e); if (e.repeat) return; if (e.code === 'Escape') stop(''); else take(e.code, e.key); }, true);
  let after = 0; // the click that belongs to the button just pressed is no click on the page
  addEventListener('mousedown', (e) => { if (!action || !e.isTrusted) return; swallow(e); after = performance.now() + 400; take(`Mouse${e.button}`, ''); }, true);
  for (const type of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(type, (e) => { if (performance.now() < after) { swallow(e); if (type !== 'mouseup') after = 0; } }, true);
  document.querySelector('.sheet[data-for=controls]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-bind]');
    if (!b) return;
    showKeys(); action = b.dataset.bind; b.classList.add('waiting'); b.textContent = 'Press a key…'; say(`Press the key or mouse button for: ${ACTIONS[action].toLowerCase()}. Esc: leave it as it is.`);
  });
  $('keys-reset').addEventListener('click', () => { resetKeys(); delete settings.keys; saveSettings(); stop('All keys are back to how they were.'); });
  showKeys(); say('');
}
function initMenu() {
  readKeys(settings.keys); initKeys();
  for (const seg of document.querySelectorAll('.seg[data-opt]')) {
    const key = seg.dataset.opt;
    for (const b of seg.querySelectorAll('button')) {
      b.classList.toggle('on', String(settings[key]) === b.dataset.v);
      b.addEventListener('click', () => {
        setOption(key, b.dataset.v);
        if (key === 'dives' && running) controller.lets = settings.dives === 'auto';
        if (key === 'autoPlay' && running && !tutorial) controller.auto = settings.autoPlay === 'on';
        if (key === 'memes') showMemes();
        if (key === 'commentary') showTalk();
        if (key === 'touchSize') showTalk();
        if (key === 'theme') applyTheme();
        if (key === 'var' && running && !leagueGame && !cupGame && !duel) match.opts.var = settings.var === 'on';
        if (key === 'injuries' && running && !leagueGame && !cupGame && !duel) match.opts.injuries = settings.injuries === 'on';
        if (key === 'graphics') setVenue();
        if (key === 'pixel' && pixelMode() === false && settings.pixel === 'on') setOption('ascii', 'off'); // one or the other
        if (key === 'ascii' && asciiMode()) setOption('pixel', 'off');
        if (key === 'uiSize') { setSize(settings.uiSize); feetRect = null; }
        if (key === 'graphics' || key === 'pixel' || key === 'ascii' || key === 'shaders') { applyQuality(); applyTheme(); }
        if (key === 'switching') { document.body.classList.toggle('pro', settings.switching === 'off'); if (running) applySwitching(); drawPositions(); }
        if (key === 'mode' || key === 'practiceOn' || key === 'practiceVs') { syncMode(); drawPlay(); if (!running) setVenue(); }
        if (key === 'venue' && !running) startDemo();
      });
    }
  }
  const badges = [];
  for (const [id, key] of [['club-home', 'home'], ['club-away', 'away']]) {
    const sel = $(id);
    for (const g of LEAGUE_ORDER.map((i) => LEAGUES[i])) {
      const group = document.createElement('optgroup');
      group.label = g.name;
      group.append(...g.clubs.map((i) => new Option(`${CLUBS[i].name} (${teamOverall(i)})`, i)));
      sel.append(group);
    }
    sel.value = settings[key];
    const badge = () => { $(`pick-${key}`).innerHTML = crest(CLUBS[sel.value] ? sel.value : 0); };
    badge();
    badges.push(badge);
    sel.addEventListener('badge', badge);
    sel.addEventListener('change', () => {
      // Picking the club the other side has: they trade places.
      const other = key === 'home' ? 'away' : 'home', was = settings[key];
      settings[key] = Number(sel.value);
      if (Number(settings[other]) === settings[key]) { settings[other] = was; $(`club-${other}`).value = was; }
      for (const b of badges) b();
      saveSettings(); if (!running) startDemo();
    });
  }
  $('start').addEventListener('click', () => prepareMatch());
  syncMode();
  initLeague();
  initCup();
  initOnline();
  initClubs();
  for (const b of document.querySelectorAll('#plan-for button')) b.addEventListener('click', () => { planCage = b.dataset.v === 'cage'; drawPlan(); });
  for (const b of document.querySelectorAll('#tactics-tabs button')) {
    b.addEventListener('click', () => {
      if (b.dataset.tab === 'plan') redrawSheet(); // who can take set pieces may have changed
      tacticsTab(b.dataset.tab);
    });
  }
  $('tactics-back').addEventListener('click', () => show(origin()));
  $('tactics-close').addEventListener('click', () => toggleTactics(false));
  $('again').addEventListener('click', () => { if (live()) net.say('again'); else if (leagueGame || cupGame || duel) show(origin()); else prepareMatch(); });
  $('result-events').addEventListener('click', (e) => { const b = e.target.closest('[data-clip]'); if (b) watchClip(sheet[b.dataset.clip]); });
  $('result-home').addEventListener('click', () => show('home'));
  $('result-prize').addEventListener('click', (e) => {
    if (!e.target.dataset.prize) return;
    const club = match.teams[0].club.id, squad = Number(e.target.dataset.prize);
    show('clubs');
    clubAt = club; starAt = squad; drawClubs();
    document.querySelector('#clubs-body .stars')?.scrollIntoView({ block: 'center' });
  });
  $('resume').addEventListener('click', () => setPaused(false));
  $('pause-tactics').addEventListener('click', () => { $('pause').classList.add('hidden'); toggleTactics(true); });
  $('replay-angle').addEventListener('click', (e) => { e.currentTarget.blur(); nextAngle(); });
  $('replay-save').addEventListener('click', (e) => { e.currentTarget.blur(); filmReplay(); });
  $('replay').addEventListener('click', (e) => { if (replay?.on && !e.target.closest('#replay-angle, #replay-save')) endReplay(); });
  $('quit').addEventListener('click', () => show(origin()));
  $('forfeit').addEventListener('click', (e) => { if (sureForfeit(e.currentTarget, slotNow())) forfeit(); });
  const bind = (id, key, prop = 'value', conv = Number) => {
    const el = $(id);
    el.addEventListener('input', () => { settings[key] = conv(el[prop]); fillSliders(); saveSettings(); applySettings(); });
  };
  bind('sens', 'sensitivity'); bind('music', 'music'); bind('effects', 'effects'); bind('playlist-volume', 'playlistVolume'); bind('meme-volume', 'memeVolume'); bind('meme-song-volume', 'memeSongVolume');
  let sizing = 0; // once a picture is enough, however fast you drag
  for (const [id, key] of [['pixel-size', 'pixelSize'], ['ascii-size', 'asciiSize']]) $(id).addEventListener('input', (e) => { settings[key] = Number(e.target.value); showSizes(); saveSettings(); cancelAnimationFrame(sizing); sizing = requestAnimationFrame(resize); });
  addEventListener('resize', showSizes);
  $('songs-add').addEventListener('click', () => $('songs-file').click());
  $('songs-file').addEventListener('change', (e) => { playlist.add(e.target.files); e.target.value = ''; });
  $('meme-songs-add').addEventListener('click', () => $('meme-songs-file').click());
  $('meme-songs-file').addEventListener('change', (e) => { memeSongs.add(e.target.files); e.target.value = ''; });
  $('meme-songs-next').addEventListener('click', () => memeSongs.next());
  $('meme-songs-repeat').addEventListener('click', () => { settings.memeRepeat = !settings.memeRepeat; saveSettings(); syncSettings(); });
  $('meme-songs-back').addEventListener('click', () => { memeSongs.givenIn(true); memeSongs.changed(); });
  let moment = null;
  drawMemes(); showMemes(); showTalk();
  $('memes').addEventListener('click', (e) => {
    const { memeAdd, memePlay, memeDrop, memeLink, memeUse } = e.target.dataset;
    if (memeAdd) { moment = memeAdd; $('memes-file').click(); }
    if (memePlay) memes.listen(memePlay);
    if (memeDrop) memes.remove(Number(memeDrop));
    if (memeLink) { memes.linking = memes.linking?.moment === memeLink ? null : { moment: memeLink, text: '' }; memes.note = ''; drawMemes(); $('meme-link')?.focus(); }
    if (memeUse) memes.addLink(memeUse, $('meme-link').value);
  });
  $('memes').addEventListener('input', (e) => { if (e.target.id === 'meme-link') memes.linking.text = e.target.value; });
  $('memes').addEventListener('keydown', (e) => {
    if (e.target.id !== 'meme-link') return;
    e.stopPropagation(); // you are typing, not playing
    if (e.code === 'Enter' || e.code === 'NumpadEnter') memes.addLink(memes.linking.moment, e.target.value);
    if (e.code === 'Escape') { memes.linking = null; drawMemes(); }
  });
  $('memes-file').addEventListener('change', (e) => { memes.add(moment, [...e.target.files]); e.target.value = ''; });
  $('songs-next').addEventListener('click', () => playlist.next());
  $('songs-repeat').addEventListener('click', () => { settings.repeat = !settings.repeat; saveSettings(); syncSettings(); });
  $('settings-tabs').addEventListener('click', (e) => { const { part } = e.target.dataset; if (part) { settings.settingsTab = part; saveSettings(); syncTabs(); } });
}
const drawStats = (el, attrs) => { el.innerHTML = statRow(attrs); };
/** Your team on the pitch: click who you want to be, for playing one player only. */
function drawPositions() {
  if (settings.switching !== 'off') return;
  const cage = running ? match.cage : arenaFor() === 'cage';
  const club = running ? match.teams[0].club : CLUBS[settings.home] || CLUBS[0];
  const players = running ? match.teams[0].players : lineUp(planFor(cage), club, cage, starsOf(club.id));
  const mine = playerAt(players, settings.position, cage, settings.spot);
  if (mine) drawStats($('position-stats'), mine.attrs || (starsOf(club.id).includes(mine.squad) ? starAttrs() : null) || typicalAttrs(positionName(mine, cage), club));
  renderChoice($('positions'), players, {
    mine, cage, club, face: faceOf(club),
    onPick: (p, at) => {
      settings.position = at; settings.spot = p.index; saveSettings();
      if (running) { applySwitching(); setPaused(false); return; } // straight back to the match, as them
      drawPositions();
    },
  });
}
function syncTabs() {
  const parts = [...document.querySelectorAll('[data-part-of]')], on = parts.some((p) => p.dataset.partOf === settings.settingsTab) ? settings.settingsTab : 'game';
  for (const p of parts) p.hidden = p.dataset.partOf !== on;
  for (const b of $('settings-tabs').children) { b.classList.toggle('on', b.dataset.part === on); b.setAttribute('aria-selected', String(b.dataset.part === on)); }
}
function syncSettings() { syncTabs(); drawPositions();  $('sens').value = settings.sensitivity; $('music').value = settings.music; $('effects').value = settings.effects; $('playlist-volume').value = settings.playlistVolume; $('meme-volume').value = settings.memeVolume; $('meme-song-volume').value = settings.memeSongVolume; $('songs-repeat').setAttribute('aria-pressed', String(settings.repeat)); $('meme-songs-repeat').setAttribute('aria-pressed', String(settings.memeRepeat)); showSizes(); }
/** The sliders of pixel and ASCII mode. */
function showSizes() { for (const [id, size, unit] of [['pixel-size', pixelSize(), 'x'], ['ascii-size', letterSize(), '']]) { $(id).value = size; $(`${id}-is`).textContent = `${size}${unit}`; } fillSliders(); }
function fillSliders() { for (const el of [$('sens'), $('music'), $('effects'), $('playlist-volume'), $('meme-volume'), $('meme-song-volume'), $('pixel-size'), $('ascii-size')]) el.style.setProperty('--f', `${100 * (el.value - el.min) / (el.max - el.min)}%`); }
function applySettings() { audio.setVolume(settings.effects); audio.setJokes(settings.memeVolume); }
document.body.classList.toggle('pro', settings.switching === 'off');
initMenu();

// ---------------------------------------------------------------- events
let toastTimer = 0, toastNext = null; // toastNext: [text, dur], after the one that is on
/** Nothing of the last match stays on the screen: not in the menus, and not in the next one. */
function tidy() {
  count = 0; toastTimer = hintHold = bookingFor = varFor = injuryFor = 0; toastNext = null; injuries = []; varAt = null; feetCamOn = false;
  for (const id of ['toast', 'booking', 'injury', 'var']) $(id).classList.remove('show');
  $('var').classList.remove('done');
  for (const id of ['toast', 'hint', 'curl-ind', 'count']) $(id).textContent = '';
  for (const id of ['net-trouble', 'feetcam-frame', 'auto-on', 'powerbar']) $(id).classList.add('hidden');
  for (const k of ['feetcam', 'intro']) delete shown[k]; // they are looked at again
  $('cut').style.opacity = 0; varLine.visible = false;
  document.body.classList.remove('replaying');
}
function toast(text, dur = 1.6) {
  const el = $('toast');
  el.textContent = text; el.classList.add('show');
  toastTimer = dur; toastNext = null;
}
/** A comment on what just happened: in the replay of it you read it again. */
function comment(text, dur) { toast(text, dur); replay?.said(text, dur); }
/** How something at `pos` sounds from where you are: quieter further off, and to the left or right. */
function heard(pos) {
  tmpV.set(pos.x, 1, pos.z);
  const d = camera.position.distanceTo(tmpV);
  const side = tmpV.sub(camera.position).dot(tmpEar.set(1, 0, 0).applyQuaternion(camera.quaternion)) / (d + 5);
  return { vol: viewMode === 'fps' ? Math.max(0.12, 1 / (1 + (d / 17) ** 1.4)) : 0.8, pan: Math.max(-0.75, Math.min(0.75, side)) };
}
const tmpEar = new THREE.Vector3();
/** In your team. */
const friendly = (p) => p.team === 0;
/** Black and white for a moment. */
function sadness(secs) { document.body.classList.add('sad'); clearTimeout(sadness.over); sadness.over = setTimeout(() => document.body.classList.remove('sad'), secs * 1000); }
function handleEvents() {
  const events = match.drainEvents();
  if (live()) net.events(events);
  for (const e of events) {
    if (['card', 'goal', 'injury', 'squad', 'disallowed'].includes(e.type)) keepSoon = true;
    if (e.theirs && e.type !== 'squad' || (e.type === 'call' && !friendly(e.player))) continue; // your opponent’s own business
    tutorial?.event(e);
    joke(e); commentary.event(e);
    switch (e.type) {
      case 'kick': audio.kick(e.strength, heard(e.player.pos), e.kind !== 'throw'); break;
      case 'dribble': if (e.player === match.human) audio.tap(heard(e.player.pos)); break;
      case 'spill': audio.kick(3, heard(e.player.pos)); break;
      case 'ankles': audio.react(0.8); if (hosts(e.by.team)) audio.cheer(0.5); else audio.ooh(); comment(e.player === match.human ? pickShout(['They broke your ankles!'], 'broken') : `${pickShout(['ANKLES BROKEN!'], 'ankles')}${e.times > 1 ? ` ${e.times}x` : ''}`, 1.4); break;
      case 'catch': audio.glove(heard(match.ball.pos)); break;
      case 'touch': case 'deflect': audio.kick(Math.min(6, (e.strength || 4)), heard(match.ball.pos)); break;
      case 'tackle': audio.tackle(heard(e.player.pos)); audio.react(0.2); break;
      case 'whistle': audio.whistle(e.long); foulAt = match.time; break;
      case 'shot': audio.react(0.5); if (match.lastKick.volley) comment('VOLLEY!', 0.9); break;
      case 'miss':
        comment(missShout(e), 1.3); missAt = match.time;
        if (e.by < 1.5) cheer(hosts(e.player.team) ? 0 : 1, 0.25);
        if (!hosts(e.player.team)) audio.cheer(0.35); else if (e.by < 1.5) audio.ooh(); else audio.groan();
        break;
      case 'save': audio.glove(heard(match.ball.pos)); if (hosts(e.player.team)) audio.cheer(); else audio.ooh(); audio.react(0.4); comment(saveShout(e.caught, match.lastKick.speed), 1); break;
      case 'spot': { // a kick of the shoot-out
        const happy = hosts(e.team) === e.good, pens = match.pens, won = e.won && (pens[0] > pens[1] ? 0 : 1);
        if (e.won) { audio.goal(hosts(won)); cheer(hosts(won) ? 0 : 1); } else if (happy) audio.cheer(0.8); else if (e.good) audio.groan(); else audio.ooh();
        if (e.good || toastTimer < 0.3) toast(e.good ? 'GOAL!' : e.saved ? 'SAVED!' : 'MISSED!', 1.2); // or it says already how it was kept out
        if (e.saved && match.keeping?.run % 5 === 0) toastNext = [`${match.keeping.run} IN A ROW!`, 1.4];
        if (e.won) toastNext = [won === 0 ? 'YOU WIN ON PENALTIES!' : `${match.teams[won].club.short} WIN ON PENALTIES`, 3];
        break;
      }
      case 'goal': {
        audio.goal(hosts(e.team)); cheer(hosts(e.team) ? 0 : 1);
        if (fun.on && !friendly(e)) sadness(1.8); // all the colour goes out of the world
        const club = match.teams[e.team].club;
        goalAt = { time: match.time, scorer: e.scorer };
        toKeep.push({ of: match.goals.at(-1), time: match.time, focus: e.scorer, goal: true, about: e.scorer ? `Goal by ${e.scorer.name}` : 'Goal' });
        comment(goalShout(match, e), 3);
        $('hint').textContent = e.scorer ? `${club.name} — ${e.scorer.name} (${e.scorer.number})` : `Own goal${e.by ? ` by ${e.by.name} (${match.teams[1 - e.team].club.short})` : ''}: it counts for ${club.name}`;
        hintHold = 3;
        break;
      }
      case 'restart':
        if (e.kind === 'kickoff' && match.human) { controller.yaw = match.human.yaw; controller.pitch = -0.08; } // everyone is back in place
        if (e.kind === 'kickoff') toast(e.team === 0 ? 'Your kick-off' : `${match.teams[e.team].club.short} kick-off`, 1.6);
        else if (e.kind !== 'penalty') { if (toastTimer > 0.3 && missAt === match.time) toastNext = [e.text, 1.2]; else toast(e.text, 1.2); }
        if (e.kind === 'goalkick' && match.lastKick.kind === 'shot' && match.time - match.lastKick.time < 3) audio.ooh(); // just wide
        if (e.kind === 'freekick' || e.kind === 'penalty') official?.point(e);
        if (e.kind === 'freekick' && !hosts(e.team)) audio.boo();
        if (e.kind === 'corner' && hosts(e.team)) audio.cheer(0.4);
        if (e.kind === 'penalty') audio.react(1);
        break;
      case 'toast': toast(e.text, 2.2); if (e.text === 'HALF TIME') audio.applause(); break;
      case 'fulltime': {
        if (!duel) kept.drop(slotNow());
        audio.applause(6); audio.result(match.margin);
        if (careerGame) recordCareer(); else if (leagueGame) recordLeague();
        if (cupGame) recordCup();
        winPrize();
        if ((leagueGame || cupGame) && !controller.auto && playerOfTheMatch() && match.teams[0].players.concat(match.teams[0].off).some((p) => p.name === playerOfTheMatch())) { settings.profile.awards.motm++; saveSettings(); }
        if (live() && net.counts() && !duel.together) recordFriendly();
        const m = match;
        setTimeout(() => { if (running && match === m) showResult(); }, m.forfeit ? 400 : 2500);
        break;
      }
      case 'placed': // yours to take: you look the way it goes
        if (e.player === match.human && e.kind !== 'kickoff') { controller.yaw = e.yaw; controller.pitch = -0.08; }
        break;
      case 'switch': controller.takeOver(); if (match.state === 'play') startGlide(); break; // before this frame is drawn
      case 'reset': controller.yaw = match.human.yaw; controller.pitch = -0.08; break;
      case 'card': {
        notice(e); official?.book(e);
        toKeep.push({ of: match.cards.at(-1), time: foulAt, focus: match.players.find((p) => p.team === e.team && p.name === e.name), about: `${e.color === 'red' ? 'Red' : 'Yellow'} card for ${e.name}` });
        audio.notes(e.color === 'red' ? [64, 58] : [69, 66], 0.14, 0.14);
        if (hosts(e.team)) audio.boo(); else if (e.color === 'red') audio.react(1);
        break;
      }
      case 'medic': medic?.call(e); break;
      case 'injury':
        if (injuryFor > 0) injuries.push(e); else hurtNotice(e);
        statsOf = null; // not what they were
        audio.ooh();
        break;
      case 'squad':
        squadChanged(e);
        if (e.on) toast(`${match.teams[e.team].club.short}: ${e.on} on, ${e.off} off`, 1.8);
        break;
      case 'var':
        varAt = e; varFor = Infinity; varHush = true;
        $('var-text').textContent = pickShout(['Checking: '], 'check') + e.text.toLowerCase();
        $('var').classList.remove('done'); $('var').classList.add('show');
        audio.notes([76, 76, 81], 0.13, 0.14);
        break;
      case 'verdict':
        varAt = null; varFor = 3.2;
        $('var-text').textContent = e.text;
        $('var').classList.add('done');
        audio.notes(e.changed ? [81, 76, 72] : [76, 81], 0.13, 0.14);
        break;
      case 'disallowed': calmDown(); if (hosts(e.team)) audio.boo(); else audio.goal(true); break;
      case 'call': toast('“Here!”', 0.7); break;
      case 'tactics': toast(e.text, 1.4); break;
      case 'captain': { // after the news of who went off
        const m = match;
        setTimeout(() => { if (match === m) toast(`${m.teams[e.team].club.short}: ${e.name} is captain now`, 1.8); }, 1900);
        break;
      }
    }
  }
  for (const be of match.ball.events) {
    if (be.type === 'post') { audio.post(heard(match.ball.pos)); audio.ooh(); joke(be); commentary.event(be); comment(pickShout(['WOODWORK!'], 'post'), 1.2); }
    else if (be.type === 'net') audio.net(heard(match.ball.pos));
    else if (be.type === 'cage') audio.fence(be.strength, heard(match.ball.pos));
    else if (be.type === 'bounce' && be.strength > 2) audio.bounce(be.strength, heard(match.ball.pos));
  }
  match.ball.events.length = 0;
}

/** Goals count most, then assists; between equals, the winners' and then the earlier one. */
/** Their name, or with `who` their place in the squad (in a career: their id). */
function playerOfTheMatch(who = false) {
  const points = new Map(), lead = match.margin;
  const add = (team, name, n) => { const k = `${team}:${name}`; points.set(k, (points.get(k) || (lead && (lead > 0) === (team === 0) ? 0.5 : 0)) + n); };
  for (const g of match.goals) {
    if (g.index !== null) add(g.team, g.name, 2);
    if (g.assist) add(g.team, g.assist, 1);
  }
  const top = [...points].sort((x, y) => y[1] - x[1])[0];
  if (!who || !top) return top ? top[0].slice(2) : null;
  const team = match.teams[Number(top[0][0])];
  return [...team.players, ...team.off, ...team.bench].find((p) => p.name === top[0].slice(2))?.squad ?? null;
}
let sheet = []; // the goals and cards on the full-time screen, as listed
/** How it went, in the words of the memes. */
function sillyEnding() { const by = match.margin, list = ENDINGS[by >= 3 ? 0 : by > 0 ? 1 : by === 0 ? 2 : by > -3 ? 3 : 4]; return list[Math.floor(Math.random() * list.length)].replace(/^./, (c) => c.toLowerCase()); }
function showResult() {
  $('result').querySelector('h2').textContent = match.forfeit ? 'You gave up the match' : fun.on ? `Full time: ${sillyEnding()}` : 'Full time';
  keepClips(true);
  input.unlock();
  $('result-score').innerHTML = `${crest(board()[0].club.id)}<span>${scoreLine()}</span>${crest(board()[1].club.id)}`;
  const [a, b] = board().map((t) => match.stats[t.id]);
  const tot = a.possession + b.possession || 1;
  const rows = [
    ['Possession', `${Math.round(100 * a.possession / tot)}%`, `${Math.round(100 * b.possession / tot)}%`],
    ['Shots', a.shots, b.shots],
    ['On target', a.onTarget, b.onTarget],
    ['Passes', a.passes, b.passes],
    ['Fouls', a.fouls, b.fouls],
  ];
  // Who scored and who was booked, each side under its own name.
  const events = [...match.goals.map((g) => ({ ...g, goal: true, of: g })), ...match.cards.map((c) => ({ ...c, of: c }))].sort((x, y) => x.minute - y.minute);
  sheet = events.map((e) => e.of);
  // Those we have pictures of can be clicked to see them again.
  const line = (e) => { const tag = clips.has(e.of) ? 'button' : 'span'; return `<${tag}${tag === 'button' ? ` data-clip="${sheet.indexOf(e.of)}" title="Watch it again"` : ''}>${e.name || 'Goal'}${e.goal && e.index === null ? ' <small>own goal</small>' : e.assist ? ` <small>from ${e.assist}</small>` : ''}</${tag}>`; };
  $('result-hint').classList.toggle('hidden', !sheet.some((e) => clips.has(e)));
  $('result-events').innerHTML = !events.length ? '' : board().map((t) => `<ul>${events.filter((e) => e.team === t.id).map((e) => `<li><time>${e.when}</time>${e.goal ? '<i class="goal" title="Goal"></i>' : `<i class="bk ${e.color === 'red' ? 'red' : ''}" title="${e.color === 'red' ? 'Red' : 'Yellow'} card"></i>`}${line(e)}</li>`).join('')}</ul>`).join('');
  const best = playerOfTheMatch();
  $('result-best').innerHTML = best ? `Player of the match: <b>${best}</b>` : '';
  $('result-prize').innerHTML = (ranked ? rankChange(ranked) : '') + (medal ? medalLine(medal) : '') + awarded.map(awardLine).join('') + (!prize ? '' : `<h3>${prize.why}: ${prize.won.map((p) => p.name).join(' and ')} ${prize.won.length > 1 ? 'are' : 'is'} now 99 at everything!</h3><div class="won">${prize.won.map((p) => `<div><div class="bigcard">${bigCard(p, { at: p.natural, club: match.teams[0].club, face: faceOf(match.teams[0].club) })}</div><button data-prize="${p.squad}" class="secondary">Change their name and look</button></div>`).join('')}</div>`);
  $('result-stats').innerHTML = rows.map(([k, x, y]) => `<tr><td>${x}</td><td style="text-align:center">${k}</td><td style="text-align:right">${y}</td></tr>`).join('');
  const season = careerGame ? career.l : league;
  $('result-league').textContent = cupGame ? cupResult(cup) : !leagueGame ? '' : careerGame && career.sacked ? 'The board has sacked you.' : careerGame && !finished(season) ? careerLine : finished(season)
    ? `The season is over. You finished ${ordinal(position(season))}.` : `You’re ${ordinal(position(season))} after ${season.round} of ${season.rounds.length} rounds.`;
  $('again').textContent = careerGame ? 'Back to your career' : leagueGame ? 'See the table' : cupGame ? 'Back to the cup' : duel && !net ? 'Back to Online' : 'Play again';
  drawWaiting();
  $('result').classList.remove('hidden');
}

// ------------------------------------------------------------------ camera
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const tmpV3 = new THREE.Vector3();
// Broadcast view: what the mouse is pointing at. The goal mouth first, so you
// can pick a corner; otherwise the ground.
const ray = new THREE.Raycaster();
const cursorAt = new THREE.Vector3();
function cursorSpot() {
  if (!input.cursor || input.touch || !match.human) return null;
  camera.updateMatrixWorld();
  ray.setFromCamera(tmpV2.set((input.cursor.x / innerWidth) * 2 - 1, 1 - (input.cursor.y / innerHeight) * 2, 0), camera);
  const { origin: o, direction: d } = ray.ray;
  const gx = match.attackGoalX(match.human.team) * (controller.context === 'goal' ? -1 : 1); // in goal it is your own
  if (Math.abs(d.x) > 1e-4) {
    const t = (gx - o.x) / d.x, y = o.y + d.y * t, z = o.z + d.z * t;
    if (t > 0 && y > 0.05 && y < GOAL_H && Math.abs(z) < GOAL_W / 2) return cursorAt.set(gx, y, z);
  }
  if (d.y > -0.02) return null;
  const t = -o.y / d.y;
  return cursorAt.set(clamp(o.x + d.x * t, -HALF_L, HALF_L), 0, clamp(o.z + d.z * t, -HALF_W, HALF_W));
}
// From player to player: out of the old one, over the grass, in behind the new
// one (so you see who it is) and into their eyes. You are the new one from the
// start, only the picture catches up.
const glide = { t: 1, time: 0.3, k: 1, x: 0, y: 0, from: new THREE.Vector3(), who: null, at: new THREE.Vector3(), over: new THREE.Vector3(), mark: new THREE.Vector3() };
let drawnHuman = null; // who you were in the last picture
function startGlide() {
  if (!drawnHuman || drawnHuman === match.human) return;
  slowFor = 0;
  if (calm.matches) return;
  glide.who = drawnHuman; glide.at.set(drawnHuman.pos.x, drawnHuman.pos.y, drawnHuman.pos.z);
  glide.from.copy(camera.position); glide.x = camera.rotation.x; glide.y = camera.rotation.y;
  glide.mark.set(world.meRing.position.x, 0, world.meRing.position.z);
  glide.t = 0;
  glide.time = clamp(0.26 + drawnHuman.pos.distXZ(match.human.pos) * 0.006, 0.28, 0.45);
}
// The match slows down for a moment as you change players, so you can see where
// you are: how fast it goes now, 1 = normally. Your own controls don't slow down.
let slowFor = 9; // seconds since the switch
function pace(dt) {
  slowFor += dt;
  if (match.state !== 'play' || viewMode !== 'fps' || match.auto) slowFor = 9; // seen from the stand, or just watching, there is nothing to get used to
  const ease = (from, secs) => { const u = clamp((slowFor - from) / secs, 0, 1); return u * u * (3 - 2 * u); };
  // Slowest on the way there, still slow for a moment as you arrive, then off again.
  return 0.35 + 0.2 * ease(glide.time, 0.1) + 0.45 * ease(glide.time + 0.12, 0.2);
}
function stepGlide(dt) {
  if (match.state !== 'play') glide.t = 1;
  glide.t = Math.min(1, glide.t + dt / glide.time);
  const u = glide.t ** 0.8; // off at once, soft at both ends
  glide.k = u * u * (3 - 2 * u);
  drawnHuman = match.human;
}
const diveFeet = new THREE.Vector3(), diveHands = new THREE.Vector3();
function updateCamera(dt) {
  stepGlide(dt);
  const h = match.human;
  const fps = viewMode === 'fps' && h;
  // Zoom answers at once; only the slight widening at a sprint eases in.
  const rushing = fps && h.input.sprint && Math.hypot(h.vel.x, h.vel.z) > 6;
  camState.rush += ((rushing ? 7 : 0) - camState.rush) * Math.min(1, dt * 8);
  camera.fov = (fps ? FOV + camState.rush + 7 * Math.sin(Math.PI * glide.k) : 42) / zoom[viewMode];
  camera.updateProjectionMatrix();

  if (fps) {
    const sp = Math.hypot(h.vel.x, h.vel.z);
    const bob = Math.sin(h.animPhase * 2) * 0.035 * Math.min(1, sp / 7);
    const sway = Math.cos(h.animPhase) * 0.025 * Math.min(1, sp / 7);
    const f = dirFromYaw(controller.yaw);
    let y = h.pos.y + HEAD_H - 0.06 + bob;
    if (h.slide > 0) y -= 0.9;
    tmpV.set(h.pos.x + f.x * 0.12 - f.z * sway, y, h.pos.z + f.z * 0.12 + f.x * sway);
    // Diving in goal: your eyes go along with your body, and come back up with it.
    if (h.stretch(diveFeet, diveHands)) { camState.dive.copy(diveHands).sub(diveFeet).multiplyScalar(0.75).add(diveFeet).sub(tmpV); camState.dive.y = Math.max(camState.dive.y, 0.3 - y); camState.tilt = calm.matches ? 0 : -h.diveSide * 0.3 * Math.min(1, camState.dive.length()); }
    else { const k = Math.exp(-7 * dt); camState.dive.multiplyScalar(k); camState.tilt *= k; }
    tmpV.add(camState.dive);
    camera.position.copy(tmpV);
    camera.rotation.set(controller.pitch, -controller.yaw - Math.PI / 2, h.slide > 0 ? 0.15 : camState.tilt);
    if (glide.t < 1) {
      const { who, at, over, from, k } = glide, r = camera.rotation, turn = r.y - glide.y;
      // It leaves from someone who is still running.
      from.x += who.pos.x - at.x; from.z += who.pos.z - at.z; at.set(who.pos.x, who.pos.y, who.pos.z);
      const far = from.distanceTo(tmpV), back = Math.min(3, far * 0.3);
      over.set(tmpV.x - f.x * back, tmpV.y + Math.min(2, far * 0.12), tmpV.z - f.z * back);
      const a = (1 - k) ** 2, b = 2 * k * (1 - k), c = k * k;
      camera.position.set(from.x * a + over.x * b + tmpV.x * c, from.y * a + over.y * b + tmpV.y * c, from.z * a + over.z * b + tmpV.z * c);
      r.set(glide.x + (r.x - glide.x) * k - 0.5 * b * Math.min(0.3, far * 0.02), glide.y + (turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2) * k, r.z * k);
    }
  } else {
    const b = match.ball.pos;
    // Follows the ball; zooming in (one notch is enough) follows your player.
    const onMe = h ? clamp((zoom.broadcast - 1) / 0.3, 0, 1) : 0;
    const fx = b.x + ((h ? h.pos.x : 0) - b.x) * onMe;
    const tx = clamp(fx * 0.88, -HALF_L + 8, HALF_L - 8);
    if (match.cage) tmpV.set(fx * 0.5, 15, HALF_W + 13);
    else tmpV.set(tx, 19, HALF_W + 15 + b.z * 0.12);
    tmpV2.set(clamp(b.x * 0.95, -HALF_L, HALF_L), 0, b.z * 0.55);
    if (h) tmpV2.lerp(tmpV3.set(h.pos.x, 1, h.pos.z), onMe);
    camState.pos.lerp(tmpV, camState.cut ? 1 : Math.min(1, dt * 9));
    camState.look.lerp(tmpV2, camState.cut ? 1 : Math.min(1, dt * 11));
    camState.cut = false;
    camera.position.copy(camState.pos);
    camera.lookAt(camState.look);
  }
}

// A see-through line along the path of the kick you are charging.
// Drawn over everything, so nothing hides it.
const PATH_N = 40;
const pathLine = new THREE.Group();
const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#FF7A3D', transparent: true, opacity: 0.65, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
ribbon.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PATH_N * 6), 3));
ribbon.geometry.setIndex(Array.from({ length: PATH_N - 1 }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat());
ribbon.frustumCulled = false;
ribbon.renderOrder = 11;
pathLine.add(ribbon);
function drawPath(path) {
  pathLine.visible = path.length > 1;
  if (!pathLine.visible) return;
  if (pathLine.parent !== scene) scene.add(pathLine);
  const at = (i, out) => {
    const f = Math.max(0, Math.min(1, i / (PATH_N - 1))) * (path.length - 1), n = Math.min(path.length - 2, Math.floor(f)), k = f - n;
    const a = path[n], b = path[n + 1];
    return out.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
  };
  const pos = ribbon.geometry.attributes.position;
  // The same thickness on screen near and far, always facing the camera.
  const width = (p) => (camera.position.distanceTo(p) * Math.tan((camera.fov * Math.PI) / 360) * 2) / innerHeight;
  for (let i = 0; i < PATH_N; i++) {
    at(i + 1, tmpV2).sub(at(i - 1, tmpV));
    at(i, tmpV);
    tmpV2.cross(tmpV3.copy(camera.position).sub(tmpV)).normalize().multiplyScalar(width(tmpV) * 3);
    pos.setXYZ(2 * i, tmpV.x + tmpV2.x, tmpV.y + tmpV2.y, tmpV.z + tmpV2.z);
    pos.setXYZ(2 * i + 1, tmpV.x - tmpV2.x, tmpV.y - tmpV2.y, tmpV.z - tmpV2.z);
  }
  pos.needsUpdate = true;
}

// The offside line in a VAR replay.
const varLine = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 1), new THREE.MeshBasicMaterial({ color: '#D97757', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, fog: false }));
varLine.rotation.x = -Math.PI / 2;
function showLine(x) {
  varLine.visible = replay.on && x !== null && x !== undefined;
  if (!varLine.visible) return;
  if (varLine.parent !== scene) scene.add(varLine);
  varLine.scale.y = HALF_W * 2;
  varLine.position.set(x, 0.03, 0);
}

// ---------------------------------------------------------------- replay
const VIEW_NAMES = Object.keys(VIEWS), ANGLES = Object.values(VIEWS);
let angle = 0;
const replayCams = [0, 1].map(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), cut: true, at: 0 })); // for the first two
function nextAngle() {
  angle = (angle + 1) % ANGLES.length;
  $('replay-angle').firstChild.textContent = ANGLES[angle];
  for (const c of replayCams) c.cut = true;
  tutorial?.event({ type: 'angle' });
}
// Goals and cards, kept to be seen again from the full-time screen.
const clips = new Map(); // the goal or card: its pictures
const PARTY = 2.9; // seconds of celebrating before a goal is shown again
let toKeep = [], foulAt = 0; // { of, time, focus, about } still to be kept, a moment after it happened
function keepClips(now = false) {
  toKeep = toKeep.filter((k) => {
    const to = k.time + (k.goal ? PARTY - 0.1 : 0.9);
    if (!now && match.time < to) return true;
    const clip = replay.keep(k.time - 4.5, to);
    if (clip.frames.length > 40) clips.set(k.of, { ...k, ...clip });
    return false;
  });
}
/** From the score sheet at full time. */
function watchClip(of) {
  const clip = clips.get(of);
  if (!clip || replay.on) return;
  // Just who was on the pitch then, under their own names: some have been replaced or sent off since.
  const old = views;
  views = clip.players.map((p, i) => {
    const same = p.name === clip.who[i].name && old.find((v) => v.p === p);
    return same || newView(Object.assign(p, clip.who[i]), match);
  });
  for (const v of old) if (!views.includes(v)) dropView(v);
  replay = new Replay(match, clip);
  beginReplay({ from: clip.time - 4.5, to: clip.time + (clip.goal ? PARTY - 0.1 : 0.9), slowAt: clip.time - 0.9, party: clip.goal && clip.focus ? clip.time + 0.5 : Infinity, focus: clip.focus || clip.players[0], goal: clip.goal, about: clip.about, when: of.when });
  $('result').classList.toggle('hidden', replay.on);
}
function beginReplay(opts) {
  keepClips(true);
  if (replay.on || !replay.start({ ...opts, slowTo: opts.party })) return;
  replay.party = opts.party ?? Infinity;
  if (!opts.goal) tutorial?.event({ type: 'replay' });
  replay.during = match.state;
  replay.when = opts.when;
  replay.about = opts.about || 'Replay';
  input.releaseAll();
  controller.charge = controller.press = controller.buffered = null;
  controller.path.length = 0;
  controller.held = null;
  hands.hide(); world.ballMesh.visible = true;
  // Stay on one side of the pitch, the far one from the action, and behind the goal it heads for.
  replay.show(() => { replay.side = match.ball.pos.z > 0 ? -1 : 1; });
  // If it was you, their eyes are yours: exactly what you saw, every look and turn.
  // A goal for your side too, whoever got the last touch: after a set piece you have often moved on to someone else by then.
  replay.mine = replay.sawAs(opts.goal && (!opts.focus || opts.focus.team === match.human?.team) ? null : replay.focus);
  const last = replay.frameAt(replay.end).num;
  replay.goal = Math.sign(last[0]) || 1;
  replay.follow = replay.line = null;
  $('replay-angle').firstChild.textContent = ANGLES[angle];
  document.body.classList.add('replaying');
  for (const c of replayCams) c.cut = true;
  startFilm(); showFilming();
}
/** The last few seconds, whenever you like. */
function watchReplay() {
  if (!running || paused || match.state === 'fulltime') return;
  if (varAt) { varReplay(); return; }
  if (goalAt) { goalReplay(); return; }
  if (live()) return; // nobody waits for you
  beginReplay({ from: match.time - 6, to: match.time, slowAt: match.time - 2, focus: match.human });
}
/** What the video referee sees: the moment itself, with the offside line drawn in. */
function varReplay() {
  const { time, player, line } = varAt;
  varAt = null;
  if (!match.players.includes(player)) return;
  beginReplay({ from: time - 1.6, to: time + 0.6, slowAt: time - 0.5, focus: player });
  if (!replay.on) return;
  replay.follow = player;
  replay.line = line;
}
function goalReplay() {
  const { time, scorer } = goalAt;
  beginReplay({ from: time - 4, to: time + PARTY - 0.1, slowAt: time - 0.9, party: scorer ? time + 0.5 : Infinity, focus: scorer || match.human, goal: true, about: scorer ? `Goal by ${scorer.name}` : 'Goal' });
  goalAt = null;
}
let filming = null; // { films, clip, save }: every replay is filmed from every view as it runs, so keeping it never starts it again
const canFilm = () => !!videoType() && (!live() || match.state === 'fulltime'); // a match with a friend doesn't wait
function startFilm() {
  if (!canFilm()) return;
  const [a, b] = board();
  const clip = { title: `${a.club.name} ${a.score} - ${b.score} ${b.club.name}`, about: `${replay.about}${match.opts.practice ? '' : `, ${replay.when || match.minuteText}`}`, at: Date.now() };
  const films = [];
  try {
    while (films.length < ANGLES.length) films.push(new Film({ source: canvas, sound: audio.stream(), caption: match.opts.practice ? 'FG 19' : `${scoreLine()}   ${replay.about}`, sharp: pixelMode() || asciiMode(), font: getComputedStyle($('replay-word')).fontFamily }));
    filming = { films, clip, turn: 0 };
  } catch { for (const f of films) f.stop(); /* filmReplay tells */ }
}
/** Keep the replay that is running, every view of it. It plays on; again to change your mind. */
function filmReplay() {
  if (!replay.on) return;
  tutorial?.event({ type: 'film' });
  if (!filming) { $('replay').firstChild.textContent = canFilm() || !videoType() ? 'This browser can’t record video' : 'Save it from the score sheet at full time'; return; }
  filming.save = !filming.save;
  if (filming.save) allowed(); // asks, if it has to, while this is still your click
  showFilming();
}
function showFilming() {
  const save = !!filming?.save;
  $('replay-save').setAttribute('aria-pressed', String(save));
  $('replay').firstChild.textContent = save ? 'Saving it when it ends' : 'Replay';
}
async function finishFilm() {
  const { films, clip, save } = filming;
  filming = null;
  const blobs = await Promise.all(films.map((f) => f.stop()));
  if (!save) return;
  const made = blobs.map((blob, i) => ({ ...clip, blob, view: VIEW_NAMES[i] })).filter((c) => c.blob);
  if (!made.length) { toast('Couldn’t save the replay', 2); return; }
  const number = settings.recordings = await nextNumber(settings.recordings); saveSettings();
  let stays = true;
  for (const c of made) stays = await saveClip({ ...c, number }) && stays;
  toast(stays ? `Saved as Replay ${number}` : `Replay ${number} is kept until you close the page`, 1.8);
}
function endReplay() {
  replay.on = false;
  $('replay-word').classList.remove('show'); commentary.draw();
  if (filming) finishFilm();
  showFilming();
  input.releaseAll(); input.endFrame(); // the key that ended it is not a move
  document.body.classList.remove('replaying');
  toastTimer = Math.min(toastTimer, 0.01);
  if (match.state === 'fulltime') $('result').classList.remove('hidden'); // back to the score sheet
  if (live()) { if (match.state === 'goal') net.say('seen'); } else if (match.state === 'goal' || match.state === 'var') match.stateTime = 9; // seen it: straight to the kick-off
  camState.cut = true;
}
/** Put the camera where replay view `angle` has it. */
function replayCamera(angle) {
  const p = replay.focus, party = replay.time > replay.party, b = party ? p.pos : replay.follow ? replay.follow.pos : match.ball.pos; // party: it is in, now the scorer
  const edge = match.cage ? -0.4 : 1;
  let fov = 40;
  const eye = replay.mine && replay.eye;
  if (angle === 2 && eye) {
    camera.position.set(eye.x, eye.y, eye.z);
    camera.rotation.set(eye.rx, eye.ry, eye.rz);
    fov = eye.fov;
  } else if (angle === 2 && p) {
    camera.position.set(p.pos.x + Math.cos(p.yaw) * 0.12, p.pos.y + HEAD_H - 0.06 - (p.slide > 0 ? 0.9 : 0), p.pos.z + Math.sin(p.yaw) * 0.12);
    camera.rotation.set(-0.12, -p.yaw - Math.PI / 2, 0);
    fov = FOV;
  } else {
    if (angle === 1) tmpV.set(replay.goal * (HALF_L + (match.cage ? -0.4 : 9)), match.cage ? 3.7 : 6, // in the cage: over the bar, inside the fence
      b.z * 0.4);
    else tmpV.set(b.x - replay.goal * 5, party ? 2.4 : match.cage ? 6 : 4.5, clamp(b.z + replay.side * (party ? 9 : 15), -HALF_W - edge, HALF_W + edge));
    tmpV2.set(b.x, Math.max(party ? 1.1 : 0.8, b.y * 0.7), b.z);
    if (party && angle === 1) fov = 22;
    const c = replayCams[angle === 1 ? 1 : 0], dt = sceneTime - c.at;
    if (party !== c.party) { c.party = party; c.cut = true; }
    c.pos.lerp(tmpV, c.cut ? 1 : Math.min(1, dt * 5));
    c.look.lerp(tmpV2, c.cut ? 1 : Math.min(1, dt * 10));
    c.cut = false; c.at = sceneTime;
    camera.position.copy(c.pos);
    camera.lookAt(c.look);
  }
  camera.fov = fov;
  camera.updateProjectionMatrix();
}
const SILENCE = []; // the commentators are off
function replayFrame(dt) {
  if (!paused) {
    const skip = input.btnHit(0) || input.btnHit(2);
    if (skip || !replay.advance(dt)) { endReplay(); return; }
    audio.update(dt, 0.2);
    if (settings.memes === 'on') for (const clip of replay.due) audio.meme(clip);
  }
  const said = $('replay-word'), { word } = replay;
  said.classList.toggle('show', !!word); if (word) write('replay-word', word);
  const talk = settings.commentary === 'off' ? SILENCE : replay.talking;
  if (talk !== replay.drawn) { replay.drawn = talk; replay.cards = talk.map(({ team, text }) => ({ ...commentary.who(team), text })); commentary.draw(talk); }
  const step = paused ? 0 : dt * replay.speed;
  sceneTime += step;
  for (const o of [world.ring, world.landing, world.marker, world.meRing, world.aimDot, pathLine]) o.visible = false;
  feetCamOn = false;
  showLine(replay.line);
  const whistler = replay.referee;
  replay.show(() => {
    drawBall(match.ball, 1, step);
    const look = (angle) => {
      replayCamera(angle);
      const eye = replay.mine && replay.eye;
      for (const v of views) {
        v.setFirstPerson(angle === 2 && (eye ? v.p === eye.p || Math.hypot(v.p.pos.x - eye.x, v.p.pos.z - eye.z) < 0.6 : v.p === replay.focus));
        v.update(camera, false, match.ball.pos, sceneTime, 0);
      }
      official?.draw(whistler, camera, match.ball.pos, sceneTime); medic?.draw(false);
    };
    // The views you are not watching are filmed too: one of them each time, less often if the computer is slow.
    const f = filming;
    if (f && !paused) {
      f.pace = (f.pace ?? 1 / 60) * 0.9 + dt * 0.1; f.turn++;
      const others = ANGLES.map((_, i) => i).filter((i) => i !== angle), often = f.pace > 0.03 ? 3 : f.pace > 0.019 ? 2 : 1;
      for (const [n, i] of others.entries()) if (!f.films[i].begun || f.turn % (others.length * often) === n * often) {
        look(i); picture(); f.films[i].frame(replay.word, replay.cards);
        renderer.shadowMap.autoUpdate = false; // the same moment from elsewhere: the shadows are drawn once, until frame() is done
      }
    }
    look(angle);
  });
}

// --------------------------------------------------------------- render sync
let sceneTime = 0; // seconds of movement drawn so far; runs slow in slow motion
function drawBall(b, big, dt) {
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

  aimSun(b.pos.x * 0.8, b.pos.z * 0.6); // the shadows follow the action
}
const sunSide = [new THREE.Vector3(), new THREE.Vector3()], sunBack = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** Point the light that throws the shadows at this spot, in steps of whole shadow pixels, or the edges of all shadows would crawl. */
function aimSun(x, z) {
  const { sun } = world, at = sun.target.position, { camera: box, mapSize } = sun.shadow, dot = (box.right - box.left) / mapSize.x;
  sun.shadow.radius = clamp(0.05 / dot, 1, 2.2); // edges about 5 cm soft
  if (world.wide) at.set(0, 0, 0); else at.set(x, 0, z);
  sunBack.copy(world.lightFrom).normalize();
  sunSide[0].crossVectors(UP, sunBack).normalize(); sunSide[1].crossVectors(sunBack, sunSide[0]);
  for (const side of sunSide) { const d = at.dot(side); at.addScaledVector(side, Math.round(d / dot) * dot - d); }
  sun.position.copy(at).addScaledVector(world.lightFrom, 2.6);
}
function syncScene(dt) {
  const h = match.human;
  const fps = viewMode === 'fps';
  sceneTime += dt;
  for (const v of views) {
    const isMe = v.p === h;
    // Nobody's head is in the way as the picture leaves one player and reaches the other.
    v.setFirstPerson(fps && (glide.t < 1 ? (isMe || v.p === glide.who) && Math.hypot(v.p.pos.x - camera.position.x, v.p.pos.z - camera.position.z) < (isMe ? 0.9 : 1.5) : isMe), glide.t < 1 || h?.holding === 'over');
    const showLabel = !isMe && (!!v.p.hurt || (fps && v.p.team === h?.team)); // whoever is hurt, theirs too
    v.update(camera, showLabel, match.ball.pos, sceneTime, isMe && controller.charge ? Math.max(0.05, controller.power) : 0);
    v.setHighlight(v.p === controller.passCandidate);
  }
  if (official) { official.step(paused && !live() ? 0 : dt); official.draw(official.now, camera, match.ball.pos, sceneTime); replay.passed(official.now); }
  if (medic) { medic.step(paused && !live() ? 0 : dt); medic.draw(true, camera, match.ball.pos, sceneTime); }
  // A throw-in through your own eyes: your hands on the ball.
  const mine = fps && h?.holding === 'over';
  hands.update(world.ballMesh, blocky() === 'blocks', camera, mine, views.find((v) => v.p === h)?.skinColor ?? '#bb805a', dt);
  world.ballMesh.visible = !mine;
  // Looks smaller from the broadcast camera, still resting on the grass. Only
  // the picture: the ball in the sim (and so what counts as a touch) is the same.
  drawBall(match.ball, asciiMode() ? 1.3 : fps || pixelMode() ? 1 : 0.75, dt); // a letter is a big thing to be seen in
  if (match.human === controller.lastHuman) controller.refreshPath(); else controller.path.length = 0;
  drawPath(controller.path);
  // Pass-target ring
  const pc = controller.passCandidate;
  world.ring.visible = !!pc;
  if (pc) { world.ring.position.set(pc.pos.x, 0.02, pc.pos.z); world.ring.rotation.z += dt * 2; }
  // Controlled player marker (broadcast)
  world.marker.visible = !fps && !!h;
  world.marker.scale.setScalar(1.8);
  world.meRing.visible = (!fps || glide.t < 1) && !!h; // through your own eyes: only while you are on your way to them
  if (h) {
    // Shrinks in on the new player after a switch.
    tmpV.set(h.pos.x, 0, h.pos.z); if (!fps && glide.t < 1) tmpV.lerpVectors(glide.mark, tmpV, glide.k); // it slides over to them
    world.meRing.position.set(tmpV.x, 0.025, tmpV.z);
    world.meRing.scale.setScalar(1 + 3 * Math.max(0, 1 - (match.time - (match.lastSwitch ?? -9)) / 0.15));
  }
  if (h) world.marker.position.set(world.meRing.position.x, h.pos.y + 2.75 + Math.sin(performance.now() / 200) * 0.08, world.meRing.position.z);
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
const fall = { of: null, kick: null, touch: null, over: true, at: null, next: 0, x: 0, z: 0 }, falling = new Ball(); // the high ball that is on its way
/**
 * Where a ball in the air comes down, if it is worth running to: not your own
 * shots, nor one that is nearly there. Worked out in the steps the ball itself
 * takes, and only for the first time it lands, so that the spot stands still.
 */
function landing() {
  const b = match.ball, k = match.lastKick;
  if (match.state !== 'play' || b.owner || !['lob', 'clear', 'throw'].includes(k?.kind)) { fall.kick = null; return null; }
  if (fall.of !== match || fall.kick !== k.time || fall.touch !== b.lastTouch) Object.assign(fall, { of: match, kick: k.time, touch: b.lastTouch, over: false, at: null, next: 0 });
  if (b.pos.y < 1.2 && b.vel.y <= 0) fall.over = true;
  if (fall.over || b.pos.y < 1.2) return null;
  if (match.time >= fall.next) {
    fall.next = match.time + 0.25;
    for (const key of ['pos', 'prev', 'vel', 'spin']) falling[key].copy(b[key]);
    falling.grip = b.grip;
    let n = 0;
    while (n++ < 600 && !(falling.vel.y < 0 && falling.pos.y < 0.4)) falling.step(SIM_DT);
    falling.events.length = 0;
    const { x, z } = falling.pos;
    if (n > 600) fall.at = null; else if (!fall.at || Math.hypot(x - fall.x, z - fall.z) > 0.3) { fall.x = x; fall.z = z; fall.at = fall; }
  }
  return fall.at;
}
const feetCam = new THREE.PerspectiveCamera(55, 300 / 170, 0.05, 300);
let feetCamOn = false, feetRect = null; // where its frame is
addEventListener('resize', () => { feetRect = null; });
function updateFeetCam() {
  const h = match.human;
  feetCamOn = false;
  if (viewMode !== 'fps' || !h || h.holding || !settings.touchCam || tutorial?.lesson?.info) return;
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
const ACTION_LABEL = { shot: 'Hard', pass: 'Low', lob: 'Lofted', press: 'Pressure', slide: 'Slide', switch: 'Switch', call: 'Call', dive: 'Dive', lets: 'AI dives' };
const actionBtns = [...document.querySelectorAll('.act')];
/** How the hint names an action button: the key, or its label on touch. */
const key = (slot) => (input.touch ? ACTION_LABEL[controller.actions[slot]] : keyName(['Mouse0', 'Mouse2', 'KeyC'][slot]));
function updateActions(h) {
  if (!h) return;
  const up = match.flick?.p === h, flick = up || match.ball.owner === h ? 'Flick' : 'Jump';
  if ($('t-flick').textContent !== flick) $('t-flick').textContent = flick;
  $('t-skill').classList.toggle('hidden', match.ball.owner !== h || controller.auto);
  if (input.touch) {
    const bend = !controller.auto && (!tutorial || tutorial.finished || tutorial.lesson.name === 'Curve it') && (controller.context === 'attack' || !!controller.charge);
    $('t-curve').classList.toggle('hidden', !bend);
    if (!bend) input.curl = 0;
    if (isNew('curl', input.curl)) for (const b of $('t-curve').children) b.setAttribute('aria-pressed', String(Number(b.dataset.curl) === input.curl));
  }
  for (const el of actionBtns) {
    const slot = Number(el.dataset.slot);
    const c = controller.charge?.slot === slot ? controller.charge : null;
    const pressing = controller.press?.slot === slot;
    // While held, the button shows what it is doing, not the new context.
    const action = c ? c.action : pressing ? 'press' : controller.actions[slot];
    const label = up && action === 'shot' ? 'Volley' : action === 'lets' && controller.lets ? 'I dive' : ACTION_LABEL[action] || '';
    if (el.dataset.action !== String(action)) el.dataset.action = action;
    if (el.children[1].textContent !== label) el.children[1].textContent = label;
    el.classList.toggle('down', !!c || pressing || controller.slotDown(slot));
    el.classList.toggle('off', !action || (action === 'dive' && !!controller.lets) || (action === 'switch' && match.opts.playerLock));
    const fill = c ? controller.power : 0;
    if (isNew(slot, fill)) el.style.setProperty('--p', fill);
  }
}
/** A card, at the top of the screen. */
function notice(e) {
  booked = e; bookingFor = 3;
  $('booking').classList.toggle('red', e.color === 'red');
  $('bk-name').textContent = `${e.number} ${e.name}`;
  $('bk-text').textContent = e.second ? 'Second yellow: sent off' : e.color === 'red' ? pickShout(['Red card: sent off'], 'red') : pickShout(['Yellow card'], 'yellow');
  $('booking').classList.add('show');
}
/** Somebody is hurt: under the card, if there is one too. */
function hurtNotice(e) {
  injuryFor = 6;
  $('in-name').textContent = `${e.number} ${e.name}`;
  $('in-text').textContent = !e.bad ? 'Hurt: half as good for 40 seconds' : e.team !== 0 || !match.teams[0].subs || !match.teams[0].bench.length ? 'Injured: half as good' : input.touch ? 'Injured: half as good. Open Tactics to change them' : `Injured: half as good. Press ${keyName('KeyT', true)} to change them`;
  $('injury').classList.add('show');
}
/** Cards and the VAR banner: up for a moment, through replays too. */
function updateReferee(dt) {
  if (paused) return;
  if (!replay.on && bookingFor > 0 && (bookingFor -= dt) <= 0) $('booking').classList.remove('show');
  // An injury is there until you have had the time to read it: a VAR check of the tackle, with its replay over everything, doesn't count.
  if (!replay.on && match.state !== 'var' && injuryFor > 0 && (injuryFor -= dt) <= 0) { if (injuries.length) hurtNotice(injuries.shift()); else $('injury').classList.remove('show'); }
  if (varFor > 0 && (varFor -= dt) <= 0) $('var').classList.remove('show');
}
/** Only what is new goes to the page: the same words again can make the browser lay everything out once more. */
function write(id, text) { const el = $(id), t = String(text); if (el.textContent !== t) el.textContent = t; }
const shown = {};
/** Is it another value than the last time? For numbers that end up in a style. */
const isNew = (what, v) => shown[what] !== v && (shown[what] = v, true);
/** The shoot-out, kick by kick, under the score. */
function drawPens(teams) {
  const s = match.shootout, key = s ? s.kicks.map((k) => k.map(Number).join('')).join() + s.turn : '';
  if (!isNew('pens', key)) return;
  $('pens').classList.toggle('hidden', !s);
  if (!s) return;
  const from = Math.max(0, Math.max(...s.kicks.map((k) => k.length)) - EACH); // sudden death: the last ones
  $('pens').innerHTML = teams.map((t) => `<div${t.id === s.turn ? ' class="on"' : ''}><b>${t.club.short}</b>${Array.from({ length: EACH }, (_, i) => { const k = s.kicks[t.id][from + i]; return k === undefined ? '<i></i>' : k ? '<i class="in" title="Scored"></i>' : '<i class="out" title="Not scored">×</i>'; }).join('')}<em>${match.pens[t.id]}</em></div>`).join('');
}
const energy = { of: null, at: 0, low: false }; // what the energy bar shows: of whom, how much, and is it orange
function updateHUD(dt) {
  const [a, b] = board();
  write('sb-score', `${a.score} - ${b.score}${match.opts.before ? ` (${bothLegs()})` : ''}`);
  write('tactic-tag', `Plan: ${describe(match.teams[0].tactics, match.cage)}  ·  ${keyName('KeyT')} to change`);
  write('sb-clock', match.keeping ? `Saved ${match.keeping.saved} of ${match.keeping.saved + match.keeping.goals}` : match.opts.practice ? 'Practice' : match.state === 'halftime' ? 'HT' : match.state === 'fulltime' ? 'FT' : match.clockText);
  drawPens([a, b]);
  const h = match.human;
  const fps = viewMode === 'fps';
  if (document.body.dataset.view !== viewMode) document.body.dataset.view = viewMode;
  $('crosshair').classList.toggle('hidden', !fps);
  $('powerbar').classList.toggle('hidden', fps || !controller.charge);
  const pw = controller.power;
  if (isNew('power', pw)) { $('power-ring').style.strokeDashoffset = String(163.4 * (1 - pw)); $('powerfill').style.width = `${pw * 100}%`; $('crosshair').dataset.power = pw ? `[${'='.repeat(Math.round(pw * 10)).padEnd(10, ' ')}]` : ''; }
  $('crosshair').classList.toggle('hot', pw > 0.85 && controller.charge?.action === 'shot');
  $('crosshair').classList.toggle('reach', !!(h && match.canReach(h)));
  const { curl } = controller;
  write('curl-ind', [fps && controller.locked && 'locked on the ball', curl < 0 ? `${asciiMode() ? '<<' : '⟲'} curve left` : curl > 0 && `curve right ${asciiMode() ? '>>' : '⟳'}`].filter(Boolean).join('\n'));
  $('auto-on').classList.toggle('hidden', !controller.auto);
  if (isNew('auto', !!controller.auto)) $('t-auto').setAttribute('aria-pressed', String(!!controller.auto));
  if (isNew('lock', !!controller.locked)) $('t-lock').setAttribute('aria-pressed', String(!!controller.locked));
  // Your card shows a booking. Sent off yourself, you see that before your next player.
  const off = bookingFor > 0 && booked.mine && booked.color === 'red';
  $('pc-hurt').classList.toggle('hidden', off || !h?.hurt);
  const card = off ? 'bk red' : h?.yellow ? 'bk' : 'hidden';
  if ($('pc-card').className !== card) $('pc-card').className = card;
  $('player-card').classList.toggle('sent-off', off);
  if (off) {
    write('pc-num', booked.number); write('pc-name', booked.name); write('pc-pos', 'OFF');
    if (statsOf !== booked) { statsOf = booked; drawStats($('pc-stats'), booked.attrs); }
  } else if (h) {
    write('pc-num', h.number);
    write('pc-name', h.name);
    write('pc-pos', `${positionName(h, match.cage)}${h.captain ? ' (C)' : ''}`);
    if (statsOf !== h.attrs) { statsOf = h.attrs; drawStats($('pc-stats'), h.attrs); $('pc-face').innerHTML = faceOf(match.teams[h.team].club)(h); }
    if (isNew('bar', h.maxStamina)) $('stamina').style.width = `${(h.maxStamina / 1.3) * 100}%`; // a longer bar for those with more to give
    // Calm: it moves a percent at a time, and once orange it stays so until a good bit is back.
    const left = h.breath, same = energy.of === h, low = left < (same && energy.low ? 0.33 : 0.25);
    if (!same || Math.abs(left - energy.at) >= 0.01 || (left !== energy.at && (left === 0 || left === 1))) { energy.at = left; $('stamina-fill').style.transform = `scaleX(${left.toFixed(3)})`; }
    if (isNew('low', low)) $('stamina-fill').style.background = low ? '#D97757' : '#788C5D';
    energy.of = h; energy.low = low;
  }

  toastTimer -= dt;
  if (toastTimer <= 0) { if (toastNext) { const next = toastNext; toastNext = null; toast(...next); } else $('toast').classList.remove('show'); }

  updateActions(h);

  // Context hint
  hintHold -= dt;
  if (hintHold <= 0) {
    let hint = '';
    const r = match.restart;
    if (input.catching() && !input.noLock) hint = 'Click to look around with the mouse';
    else if (match.state === 'restart' && r && r.taker === h && !controller.charge) {
      const names = { throw: 'Throw-in', corner: 'Corner', goalkick: 'Goal kick', freekick: 'Free kick', penalty: 'Penalty', kickoff: 'Kick-off' };
      hint = `${names[r.type]} — ${r.type === 'throw' ? `${key(1)} or ${key(2)} to throw` : input.touch ? 'Hard, Low or Lofted' : `${key(0)} hard · ${key(1)} low · ${key(2)} lofted${SET_PIECES.includes(r.type) && !match.cage && !match.opts.practice && !match.shootout ? ' · T: change taker' : ''}`}`;
    } else if (controller.charge && !input.touch) {
      hint = `Q / E: curve · ${[0, 1, 2].filter((n) => n !== controller.charge.slot).map(key).join(' or ')}: cancel`;
    } else if (match.state === 'restart' && controller.context === 'goal') {
      hint = controller.auto ? 'Penalty against you…' : input.touch ? (controller.lets ? 'Your keeper dives alone' : 'Push the stick to a side, then Dive')
        : controller.lets ? `Your keeper dives alone · ${key(1)}: do it yourself` : `${fps ? 'Look to a side' : 'Point in your goal'}, or hold A or D · ${key(0)}: dive there · ${key(1)}: let the AI do it`;
    } else if (match.state === 'restart' && r && r.type === 'penalty' && r.taker.team !== h?.team) {
      hint = 'Penalty against you…';
    } else if (h && match.ball.owner === h && controller.passCandidate && !controller.charge) {
      hint = `${key(1)}: low to ${controller.passCandidate.number} · ${key(2)}: lofted`;
    } else if (h && match.ball.owner && match.ball.owner.team !== h.team && match.ball.owner.pos.distXZ(h.pos) < 2.2) {
      hint = `${key(0)}: tackle · ${key(1)}: slide`;
    } else if (match.opts.practice && !match.keeping && match.state === 'play' && h && match.ball.owner !== h) {
      hint = input.touch ? 'New ball brings one to your feet' : 'B: new ball at your feet';
    }
    write('hint', hint);
  }

  // The way to the ball: at the edge of the screen, or over the ball once it is in view.
  const arrow = $('ball-arrow');
  if (h && !h.holding) {
    const bp = match.ball.pos;
    tmpV.set(bp.x, bp.y, bp.z).project(camera);
    const behind = tmpV.z > 1;
    let nx = tmpV.x, ny = tmpV.y;
    if (behind) { nx = -nx; ny = -ny; }
    const off = behind || Math.abs(nx) > 0.95 || Math.abs(ny) > 0.95;
    arrow.classList.remove('hidden');
    if (!off) {
      tmpV.set(bp.x, bp.y + 0.3, bp.z).project(camera);
      arrow.style.transform = `translate(${(tmpV.x * 0.5 + 0.5) * innerWidth / hud.k}px, ${(0.5 - tmpV.y * 0.5) * innerHeight / hud.k - 18}px) rotate(180deg)`;
      write('ball-dist', '');
    } else {
      const ang = Math.atan2(ny, nx);
      const m = Math.max(Math.abs(nx), Math.abs(ny)) || 1;
      const ex = (nx / m) * 0.9, ey = (ny / m) * 0.9;
      arrow.style.transform = `translate(${(ex * 0.5 + 0.5) * innerWidth / hud.k}px, ${(-ey * 0.5 + 0.5) * innerHeight / hud.k}px) rotate(${Math.PI / 2 - ang}rad)`;
      $('ball-dist').style.transform = `translateX(-50%) rotate(${ang - Math.PI / 2}rad)`; // the arrow turns, the number stays upright
      write('ball-dist', `${Math.round(h.pos.distXZ(bp))}m`);
    }
  } else arrow.classList.add('hidden');

  // Which goal is whose: a tag over each, as long as it is in view.
  for (const [id, gx] of [['goal-mine', match.goalX(0)], ['goal-theirs', match.attackGoalX(0)]]) {
    const el = $(id);
    if (!settings.sides || match.shootout || ['goal', 'var', 'halftime', 'fulltime'].includes(match.state)) { el.classList.add('hidden'); continue; }
    tmpV.set(gx, GOAL_H + 0.9, 0);
    const far = camera.position.distanceTo(tmpV);
    tmpV.project(camera);
    const seen = tmpV.z < 1 && Math.abs(tmpV.x) < 0.98 && Math.abs(tmpV.y) < 0.98 && far > 7;
    el.classList.toggle('hidden', !seen);
    if (seen) el.style.transform = `translate(${(tmpV.x * 0.5 + 0.5) * innerWidth / hud.k}px, ${(-tmpV.y * 0.5 + 0.5) * innerHeight / hud.k}px) translate(-50%, -100%)`;
  }

  // The controls panel lists what the buttons do right now.
  if (h) {
    if (controlsPanel.dataset.ctx !== controller.context) controlsPanel.dataset.ctx = controller.context;
  }
  drawMinimap();
}
const controlsPanel = $('controls-panel');

const court = document.createElement('canvas'); // the lines and words of the map, which stay the same
/** The little map in letters: O and X for the teams, @ is you, + somebody hurt and * the ball. */
function letterMap(X, Z) {
  mm.textAlign = 'center'; mm.textBaseline = 'middle'; mm.lineJoin = 'round'; mm.strokeStyle = 'rgba(25,25,25,0.85)'; mm.lineWidth = 3;
  const put = (ch, { x, z }, colour, size) => { mm.font = `700 ${size}px "JetBrains Mono", monospace`; mm.strokeText(ch, X(x), Z(z)); mm.fillStyle = colour; mm.fillText(ch, X(x), Z(z)); };
  for (const p of match.players) { const { club } = match.teams[p.team], me = p === match.human; put(p.hurt ? '+' : me ? '@' : p.team ? 'X' : 'O', p.pos, p.hurt ? '#ff6b61' : me ? '#D97757' : p.role === 'GK' ? club.gk : club.shirt, me ? 16 : 12); }
  put('*', match.ball.pos, '#FAF9F5', 17);
}
let courtOf = '', mapAt = 0;
function drawMinimap() {
  const now = performance.now();
  if (now - mapAt < 25) return; // the dots move a third of a pixel per picture: every other one will do
  mapAt = now;
  const W = 240, H = 156, pad = 6;
  const sx = (W - pad * 2) / (HALF_L * 2), sz = (H - pad * 2) / (HALF_W * 2);
  // Always draw the human team attacking to the right.
  const flip = match.teams[0].attackDir;
  const X = (x) => pad + (x * flip + HALF_L) * sx;
  const Z = (z) => pad + (z * flip + HALF_W) * sz;
  const is = `${HALF_L} ${settings.sides} ${pixelMode()} ${asciiMode()}`;
  if (is !== courtOf) {
    courtOf = is; court.width = W; court.height = H;
    const g = court.getContext('2d');
    // Your half is always the left one: tinted, and named.
    if (settings.sides) {
      g.fillStyle = 'rgba(217,119,87,0.4)'; g.fillRect(pad, pad, W / 2 - pad, H - pad * 2);
      g.font = `700 11px ${pixelMode() || asciiMode() ? 'monospace' : 'sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = 'rgba(250,249,245,0.95)'; g.fillText('YOUR HALF', W * 0.27, H - 11); g.fillText('THEIR HALF', W * 0.73, H - 11);
    }
    g.strokeStyle = 'rgba(250,249,245,0.7)'; g.lineWidth = 1; g.setLineDash(asciiMode() ? [5, 3] : []);
    g.strokeRect(X(-HALF_L * flip), Z(-HALF_W * flip), HALF_L * 2 * sx, HALF_W * 2 * sz);
    g.beginPath(); g.moveTo(X(0), pad); g.lineTo(X(0), H - pad); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), CIRCLE_R * sx, 0, Math.PI * 2); g.stroke();
    for (const s of [-1, 1]) {
      const x0 = Math.min(X(s * HALF_L), X(s * (HALF_L - BOX_DEPTH)));
      g.strokeRect(x0, Z(-BOX_W / 2 * flip), BOX_DEPTH * sx, BOX_W * sz);
    }
  }
  mm.clearRect(0, 0, W, H);
  mm.drawImage(court, 0, 0);
  if (asciiMode()) { letterMap(X, Z); return; }
  for (const p of match.players) {
    const club = match.teams[p.team].club;
    if (p.hurt) { // a red cross on a white square
      const x = X(p.pos.x), z = Z(p.pos.z);
      mm.fillStyle = '#fff'; mm.fillRect(x - 5, z - 5, 10, 10); mm.fillStyle = '#d3222a'; mm.fillRect(x - 1.5, z - 4, 3, 8); mm.fillRect(x - 4, z - 1.5, 8, 3);
      if (p !== match.human) continue;
    }
    mm.fillStyle = p.role === 'GK' ? club.gk : club.shirt;
    const me = p === match.human;
    mm.beginPath(); mm.arc(X(p.pos.x), Z(p.pos.z), me ? 4.2 : 3.2, 0, Math.PI * 2); mm.fill();
    if (me) {
      mm.strokeStyle = '#D97757'; mm.lineWidth = 2.5; mm.stroke();
      // view cone
      const yaw = viewMode === 'fps' ? controller.yaw : p.yaw;
      const ang = Math.atan2(Math.sin(yaw) * flip, Math.cos(yaw) * flip);
      mm.fillStyle = 'rgba(217,119,87,0.35)';
      mm.beginPath(); mm.moveTo(X(p.pos.x), Z(p.pos.z));
      mm.arc(X(p.pos.x), Z(p.pos.z), 22, ang - 0.6, ang + 0.6); mm.closePath(); mm.fill();
    } else if (p === friendIs()) { mm.strokeStyle = '#fff'; mm.lineWidth = 2; mm.stroke(); } else { mm.strokeStyle = 'rgba(0,0,0,0.6)'; mm.lineWidth = 1; mm.stroke(); }
  }
  const b = match.ball.pos;
  mm.fillStyle = '#FAF9F5';
  mm.beginPath(); mm.arc(X(b.x), Z(b.z), 2.6, 0, Math.PI * 2); mm.fill();
}

// ----------------------------------------------------------------- loop
let last = performance.now();
let acc = 0, speed = 1;
const tension = () => Math.max(0, 1 - (HALF_L - Math.abs(match.ball.pos.x)) / (30 * SCALE));
/** What you do with the mouse, the keys and the stick. */
function steer(dt) {
  if (viewMode === 'fps' && !input.locked && !input.touch) { input.mouse.dx = 0; input.mouse.dy = 0; }
  controller.cursor = viewMode === 'fps' ? null : cursorSpot();
  controller.zoom = zoom[viewMode];
  controller.update(dt, viewMode === 'fps');
}
/** Things that come by themselves: replays, the half-time talk. */
function moments() {
  footSounds();
  if ((keepSoon || Math.abs(match.time - keptAt) > 15) && plain(match)) { keepSoon = false; keptAt = match.time; keepMatch(); } // and now and then, should the page crash
  if (input.locked && whistled()) input.unlock();
  // Goals are shown again once the players have celebrated for a moment.
  if (goalAt && match.state !== 'goal') goalAt = null;
  if (match.state === 'halftime' && match.stateTime > 1.5 && halfTimeOf !== match) { halfTimeOf = match; toggleTactics(true); }
  if (varAt && match.state !== 'var') varAt = null;
  else if (varAt && settings.replays && match.stateTime > 1.1) varReplay();
  if (goalAt && !match.opts.practice && match.time - goalAt.time > PARTY) {
    if (settings.replays) goalReplay();
    if (live() && !replay.on) { goalAt = null; net.say('seen'); }
  }
}
// The match moves in steps of its own, the screen hardly ever in the same ones: at
// 144 pictures a second some would have no step in them, and everybody would
// stand still for a moment. So everyone is drawn as far on as they get in the
// time since the last step, and then put back exactly where they were.
const stepAt = new Float64Array(3 * 64), exactAt = new Float64Array(3 * 64); // the ball first, then the players
let stepOf = null, stepCount = 0; // which match stepAt is about, and how many are in it
const spotOf = (m, i) => (i ? m.players[i - 1] : m.ball).pos;
/** Where everyone is, right before the last step of this picture. */
function noteStep(m) {
  stepOf = m; stepCount = m.players.length + 1;
  for (let i = 0; i < stepCount; i++) { const p = spotOf(m, i); stepAt[3 * i] = p.x; stepAt[3 * i + 1] = p.y; stepAt[3 * i + 2] = p.z; }
}
/** Run `draw` with everyone that little bit ahead. It must not ask predictBall: that keeps its answer for the match. */
function ahead(m, draw) {
  const n = m.players.length + 1, k = stepOf === m && stepCount === n ? acc / SIM_DT : 0;
  for (let i = 0; i < n; i++) { const p = spotOf(m, i); exactAt[3 * i] = p.x; exactAt[3 * i + 1] = p.y; exactAt[3 * i + 2] = p.z; }
  try {
    if (k > 0) for (let i = 0; i < n; i++) {
      const p = spotOf(m, i), x = p.x - stepAt[3 * i], y = p.y - stepAt[3 * i + 1], z = p.z - stepAt[3 * i + 2];
      if (Math.hypot(x, y, z) > 0.5) continue; // put in place, not moved
      p.x += x * k; p.z += z * k;
      if (!i || Math.abs(y) < 0.12) p.y = Math.max(i ? 0 : BALL_R, p.y + y * k); // online the host can put someone a little higher or lower: that is no movement
    }
    draw();
  } finally {
    for (let i = 0; i < n; i++) spotOf(m, i).set(exactAt[3 * i], exactAt[3 * i + 1], exactAt[3 * i + 2]);
  }
}
/** With a friend the match goes on for both of you, whatever you are looking at. */
function playOnline(dt) {
  const h = match.human;
  if (!paused && !replay.on) steer(dt);
  else if (h && !match.auto) { h.input.move.set(0, 0, 0); h.input.sprint = h.input.pressing = false; }
  speed = 1; slowFor = 9;
  net.before();
  if (net.frozen) acc = 0; else acc += dt;
  while (acc >= SIM_DT) { if (acc - SIM_DT < SIM_DT) noteStep(match); match.update(SIM_DT); if (!replay.on) replay.record(); acc -= SIM_DT; }
  if (!beforeKickoff) handleEvents();
  net.after();
  if (net.frozen) return;
  if (replay.on) { if (match.state !== replay.during) endReplay(); return; }
  if (tacticsOpen && sheetAt === 'halftime' && match.state !== 'halftime') goOn();
  keepClips();
  if (!paused) { moments(); audio.update(dt, tension()); }
}
// A page nobody looks at is drawn no more, but your friend is still playing.
let ticked = performance.now();
setInterval(() => {
  const now = performance.now(), dt = Math.min(1.5, (now - ticked) / 1000);
  ticked = now;
  if (document.hidden && live() && running) playOnline(dt);
}, 100);
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.1);
  if (running && !paused && !replay.on) keepUp((now - last) / 1000);
  last = now;
  if (live() && running) playOnline(dt);
  if (running && match && replay.on) replayFrame(dt);
  else if (running && match && intro?.on) introFrame(dt);
  else if (running && match) {
    if (!paused && !live() && !counting(dt)) {
      steer(dt);
      speed = pace(dt);
      acc += dt;
      while (acc >= SIM_DT) { if (acc - SIM_DT < SIM_DT) noteStep(match); match.update(SIM_DT * speed); replay.record(); acc -= SIM_DT; } // smaller steps when slow, not fewer: smooth
      handleEvents();
      keepClips();
      tutorial?.update(dt, viewMode === 'fps');
      moments();
      audio.update(dt, tension());
    }
    varLine.visible = false;
    // Set pieces: a quick blink as the ball and the taker are put in place.
    const settling = match.settling;
    $('cut').style.opacity = match.state === 'dead' ? Math.max(0, 1 - settling / 0.3) : match.state === 'restart' && !['kickoff', 'throw'].includes(match.restart.type) ? Math.max(0, 1 - match.stateTime / 0.3) : 0;
    // A high ball: where it comes down, to be there in time.
    const spot = landing(), me = match.human, mx = me?.pos.x, my = me?.pos.y, mz = me?.pos.z;
    world.landing.visible = !!spot;
    if (spot) { // bigger further off, or the line gets too thin to be drawn whole
      world.landing.position.set(spot.x, 0.04, spot.z);
      world.landing.scale.setScalar(viewMode === 'fps' ? clamp(Math.hypot(spot.x - camera.position.x, spot.z - camera.position.z) * 0.06, 1, 3) : 1);
    }
    ahead(match, () => {
      updateCamera(dt);
      const { position: at, rotation: r } = camera;
      match.eye = viewMode === 'fps' && me ? { p: me, x: at.x - (me.pos.x - mx), y: at.y - (me.pos.y - my), z: at.z - (me.pos.z - mz), rx: r.x, ry: r.y, rz: r.z, fov: camera.fov } : null; // for the replay
      syncScene(paused ? dt : dt * speed);
      updateFeetCam();
    });
    updateHUD(dt); if (!paused) commentary.update(dt);
  } else if (refGame && demo) refFrame(dt);
  else if (demo) {
    if (demo.state === 'fulltime') startDemo();
    if (!calm.matches) {
      acc += dt;
      while (acc >= SIM_DT) { if (acc - SIM_DT < SIM_DT) noteStep(demo); demo.update(SIM_DT); acc -= SIM_DT; }
    }
    demo.events.length = demo.ball.events.length = 0;
    ahead(demo, () => {
      camState.pos.lerp(demoCamera(), Math.min(1, dt * 1.6));
      camera.position.copy(camState.pos);
      camera.lookAt(camState.pos.x - 1.5, 1.4, camState.pos.z - 15);
      if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); }
      sceneTime += dt;
      for (const v of views) { v.setFirstPerson(false); v.update(camera, false, demo.ball.pos, sceneTime, 0); }
      drawBall(demo.ball, 1, dt);
    });
  }
  updateMusic();
  fun.wait = !!match && match.state === 'var' && !replay?.on;
  if (running && match) updateReferee(dt);
  input.endFrame();
  world.skyTime.value = now / 1000;
  followAir(now);
  liven(paused ? 0 : dt, running ? Math.min(1.5, audio.excite) : 0); world.liven?.(); // the crowd
  wearDown(running ? match : demo, paused || replay?.on ? 0 : dt); // the pitch and the kits
  portraits.work(running && !paused ? 1 : 3);
  loadSome(paused ? 3 : 1);
  picture();
  renderer.shadowMap.autoUpdate = true;
  sweep();
  if (filming && replay.on) { if (paused) for (const f of filming.films) f.hold(); else filming.films[angle].frame(replay.word, replay.cards); }
  if (tutorial && input.touch) feetCamOn = false; // the lesson is there
  const small = running && feetCamOn && !paused && !tacticsOpen && !whistled(); // not beside a panel
  if (isNew('feetcam', small)) { $('feetcam-frame').classList.toggle('hidden', !small); feetRect = null; }
  if (small) {
    const me = views.find((v) => v.p === match.human);
    const armless = me && !me.upper.visible;
    if (me) me.setFirstPerson(false);
    // Fill the frame, wherever the stylesheet puts it (GL counts y from the bottom).
    const r = feetRect ||= $('feetcam-frame').getBoundingClientRect(); // asked once: it makes the browser lay the page out
    // Who is far away and the fans can't be made out in it.
    const away = [...(world.extras || []), ...everyone().filter((v) => v.root.position.distanceTo(feetCam.position) > 30).map((v) => v.root)].filter((o) => o.visible);
    for (const o of away) o.visible = false;
    const x = r.left, y = innerHeight - r.bottom, w = r.width, hh = r.height;
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, w, hh);
    renderer.setViewport(x, y, w, hh);
    renderer.shadowMap.autoUpdate = false;
    const ratio = renderer.getPixelRatio();
    if (asciiMode()) ascii.inset(renderer, scene, feetCam, x * ratio, y * ratio, w * ratio, hh * ratio); else renderer.render(scene, feetCam);
    renderer.shadowMap.autoUpdate = true;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, innerWidth, innerHeight);
    for (const o of away) o.visible = true;
    if (me) me.setFirstPerson(true, armless);
  }
}

// ------------------------------------------------------------ referee mode
let refPair = null; // the two clubs you'd be refereeing
function drawRefPage(fresh) {
  if (!refPair || fresh) { const { clubs } = LEAGUES[Math.random() < 0.5 ? 1 : 2], i = Math.floor(Math.random() * clubs.length); refPair = [clubs[i], clubs[(i + 1 + Math.floor(Math.random() * (clubs.length - 1))) % clubs.length]]; }
  $('ref-clubs').innerHTML = refPair.map((id, i) => `<div>${crest(id)}<b>${CLUBS[id].name}</b><small>${i ? 'Away' : 'Home'}</small></div>`).join('<span>v</span>');
  $('ref-best').textContent = settings.refs?.games ? `Matches: ${settings.refs.games}. Your best mark: ${settings.refs.best ?? 'none yet'}.` : '';
}
function startReferee() {
  tour.end(); tidy();
  audio.start(); applySettings();
  const clubs = kits(CLUBS[refPair[0]], CLUBS[refPair[1]]);
  const m = new Match({ arena: 'full', humanTeam: null, referee: true, injuries: true, halfSeconds: Number(settings.half), clubs, tactics: clubs.map((c) => c.plan), seed: newSeed() });
  refGame?.end();
  refGame = new RefGame({ match: m, input, settings, audio, heard, el: $('ref'), fov: FOV,
    over: (mark) => { const was = settings.refs || { games: 0, best: null }; settings.refs = { games: was.games + 1, best: mark === null ? was.best : Math.max(was.best ?? 0, mark) }; saveSettings(); return settings.refs.best; },
    again: () => { drawRefPage(true); startReferee(); }, leave: () => show('ref'), redraw: makeViews, goal: (team) => cheer(team, 1) });
  setVenue();
  demo = m; acc = 0;
  for (const o of [world.ring, world.landing, world.marker, world.meRing, world.aimDot, pathLine]) o.visible = false;
  world.setClubs?.(clubs); makeViews();
  $('menu').classList.add('hidden');
  audio.fans = 1; audio.whistle();
  refGame.catchMouse();
}
function refFrame(dt) {
  if (!refGame.still) {
    acc += dt;
    while (acc >= SIM_DT) { if (acc - SIM_DT < SIM_DT) noteStep(demo); demo.update(SIM_DT); acc -= SIM_DT; }
    refGame.update(dt);
    audio.update(dt, 0.3);
    if (!refGame) return; // left just now
  }
  ahead(demo, () => {
    refGame.look(camera, dt);
    if (!refGame.still) sceneTime += dt;
    for (const v of views) {
      const far = Math.hypot(v.p.pos.x - camera.position.x, v.p.pos.z - camera.position.z);
      v.setFirstPerson(false); v.update(camera, !refGame.tv && far > 6 && far < 32, demo.ball.pos, sceneTime, 0); // up close their number is on their back
      v.setHighlight(false); // writes the tag: without it, it is an empty white box
    }
    drawBall(demo.ball, 1, refGame.still ? 0 : dt);
  });
}
document.addEventListener('visibilitychange', () => { if (document.hidden) refGame?.pause(true); });
$('ref-go').addEventListener('click', () => behindLoading('Getting the match ready', startReferee));
$('ref-other').addEventListener('click', () => drawRefPage(true));
requestAnimationFrame(frame);

// Hooks for automated testing / debugging.
window.__touchline = { get match() { return match; }, get controller() { return controller; }, input, startMatch, show, get league() { return league; }, get demo() { return demo; }, get tutorial() { return tutorial; }, get net() { return net; }, get replay() { return replay; }, settings, setView: (v) => { viewMode = v; } };
if (new URLSearchParams(location.search).has('autostart')) startMatch(); else { show('home'); welcome(); }
requestAnimationFrame(() => requestAnimationFrame(loaded)); // the first picture is there

// The packed game (single.mjs) is one file for the website, the artifact and your own disk.
if (window.fg19copy && location.protocol !== 'file:') {
  // The website is this one file. It used to keep an offline copy of itself (sw.js): browsers that still have one let it go, or they might show an old game.
  if (window === top) navigator.serviceWorker?.getRegistrations?.().then((all) => { for (const r of all) if (new URL(r.scope).pathname === new URL('./', location.href).pathname) r.unregister(); }).catch(() => {});
  offerDownload();
}
/** Buttons that save this very page as a file: on the home page until you have it, and always on the Controls page. */
async function offerDownload() {
  if (/^(localhost|127\.|\[::1\])/.test(location.hostname)) return; // it is on your computer already
  const downloads = await window.claude?.use?.('downloads').catch(() => null); // in an artifact only Claude can save files
  if (!downloads && window !== top) return;
  canGet = true; syncGet();
  for (const btn of document.querySelectorAll('[data-get]')) {
    const text = btn.textContent;
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'Packing…';
      try {
        const data = await gameFolder(window.fg19copy(), (await allClips()).map((c) => ({ name: `${folderName(c)}/${fileName(c)}`, blob: c.blob })));
        await saveFile(data, 'FG 19.zip');
        settings.downloaded = BUILD || true; saveSettings();
        btn.textContent = 'Downloaded'; setTimeout(() => { btn.textContent = text; syncGet(); }, 2500);
      } catch { btn.textContent = 'Download was cancelled. Try again'; }
      btn.disabled = false;
    });
  }
}
