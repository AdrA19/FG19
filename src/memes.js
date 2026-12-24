// Meme sounds: your own sound files, or links to them, for moments in a match.
// Kept in this browser (IndexedDB); a moment with several plays one of them.
import { hear } from './chants.js';

export const MOMENTS = {
  charge: 'Hard kick: charging', release: 'Hard kick: letting go', chargelow: 'Low kick: charging', releaselow: 'Low kick: letting go', chargeloft: 'Lofted kick: charging', releaseloft: 'Lofted kick: letting go',
  tackle: 'You win a standing tackle', slide: 'Your slide tackle lands', tackled: 'You get tackled', slid: 'You get slide tackled',
  goal: 'You score', conceded: 'They score', owngoal: 'Own goal', miss: 'You miss', theirmiss: 'They miss',
  save: 'Your keeper saves', saved: 'Their keeper saves', post: 'Post or bar', ankles: 'You break ankles', broken: 'Your ankles get broken',
  foul: 'Free kick', penalty: 'Penalty', yellow: 'Yellow card', red: 'Red card', injury: 'Injury', var: 'VAR check', disallowed: 'Goal disallowed',
  halftime: 'Half time', win: 'You win', draw: 'Draw', loss: 'You lose',
};
/** What comes with the game (sounds/memes), until you add your own for that moment: file and name. */
const BUILT_IN = {
  charge: ['charge', 'Gun reload'], release: ['release', 'Pump shotgun'], chargelow: ['charge', 'Gun reload'], releaselow: ['releaselow', 'AR shot'], chargeloft: ['charge', 'Gun reload'], releaseloft: ['releaseloft', 'Heavy sniper'],
  tackle: ['tackle', 'Punch'], slide: ['slide', 'Death sound'], tackled: ['tackle', 'Punch'], slid: ['slide', 'Death sound'],
  goal: ['goal', 'Faaah'], conceded: ['conceded', 'Undertaker’s bell'], owngoal: ['owngoal', 'Long brain fart'], miss: ['miss', 'Bark and fart'], theirmiss: ['theirmiss', 'Bark and fart 2'],
  save: ['theirmiss', 'Bark and fart 2'], saved: ['miss', 'Bark and fart'], post: ['post', 'Metal pipe'], ankles: ['ankles', 'Bone crack'], broken: ['ankles', 'Bone crack'],
  foul: ['foul', 'Money'], penalty: ['foul', 'Money'], yellow: ['yellow', 'Vine boom 2'], red: ['red', 'Vine boom'], injury: ['injury', 'Anime ahh'], var: ['var', 'Oh hell nah man'], disallowed: ['disallowed', 'Yes yes yes, no no no'],
  halftime: ['halftime', 'Huss huss phonk'], win: ['halftime', 'Huss huss phonk'], draw: ['draw', 'Gop gop gop'], loss: ['loss', 'Chicken on a tree'],
};
const LONGEST = 20, BIGGEST = 5e6; // seconds that are played; bytes

/** Which moment an event of the match is, or null. You are team 0. */
export function momentOf(e, score = [0, 0]) {
  const mine = (p) => p?.team === 0;
  switch (e.type) {
    case 'goal': return e.own ? 'owngoal' : e.team === 0 ? 'goal' : 'conceded';
    case 'spot': return e.good ? (e.team === 0 ? 'goal' : 'conceded') : e.saved ? null : e.team === 0 ? 'miss' : 'theirmiss'; // in a shoot-out
    case 'miss': return mine(e.player) ? 'miss' : 'theirmiss';
    case 'save': return mine(e.player) ? 'save' : 'saved';
    case 'tackle': return !e.from || e.from.team === e.player.team ? null : e.by && mine(e.player) ? (e.slide ? 'slide' : 'tackle') : e.off && mine(e.from) ? (e.slide ? 'slid' : 'tackled') : null;
    case 'slid': return e.off && mine(e.from) ? 'slid' : e.by && mine(e.player) ? 'slide' : null; // the player, not the ball
    case 'ankles': return mine(e.by) ? 'ankles' : 'broken';
    case 'restart': return e.kind === 'freekick' ? 'foul' : e.kind === 'penalty' ? 'penalty' : null;
    case 'card': return e.color === 'red' ? 'red' : 'yellow';
    case 'toast': return e.text === 'HALF TIME' ? 'halftime' : null;
    case 'fulltime': return score[0] > score[1] ? 'win' : score[0] < score[1] ? 'loss' : 'draw';
    case 'charge': case 'release': return e.type + ({ pass: 'low', lob: 'loft' }[e.kick] ?? '');
    case 'post': case 'injury': case 'var': case 'disallowed': return e.type;
    default: return null;
  }
}

const open = () => new Promise((ok, no) => {
  const r = indexedDB.open('fg19-memes', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('memes', { keyPath: 'id' });
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, run) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('memes', mode), q = run(tx.objectStore('memes'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}
const ready = (file) => hear(file, { longest: LONGEST, shortest: 0.08, loud: 0.2 });

/** Where the sound of a pasted link is, or null. A myinstants page nearly always names its file after itself. */
export function soundLink(text) {
  let url;
  try { url = new URL(/^[a-z]+:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`); } catch { return null; }
  if (url.protocol !== 'https:' || !url.hostname.includes('.')) return null;
  const page = /(^|\.)myinstants\.com$/.test(url.hostname) && /\/instant\/([\w-]+)/.exec(url.pathname);
  return page ? { url: `https://www.myinstants.com/media/sounds/${page[1].replace(/-\d+$/, '')}.mp3`, page: true } : { url: url.href, page: false };
}
const called = (url) => {
  let s = new URL(url).pathname.split('/').pop();
  try { s = decodeURIComponent(s); } catch { /* as it is, then */ }
  return s.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ').trim().slice(0, 60) || 'Sound from a link';
};
/** A sound that stays where it is: most sites let others play theirs, but not copy them. */
const streamed = (url) => { const tag = new Audio(); tag.preload = 'auto'; tag.src = url; return { url, tag, secs: LONGEST }; };
const loads = ({ tag }) => new Promise((ok, no) => {
  const t = setTimeout(() => no(new Error('too slow')), 12000), end = (f) => () => { clearTimeout(t); f(); };
  tag.addEventListener('loadeddata', end(ok), { once: true }); tag.addEventListener('error', end(() => no(new Error('no sound'))), { once: true });
});

export class Memes {
  /** play: sounds a clip; changed: called when there are others; fetch: a file of the game's. */
  constructor(play, changed, fetch) {
    Object.assign(this, { play, changed, all: [], built: [], note: '', linking: null, fetch }); // all: { id, moment, name, file or url, clip }; linking: { moment, text } being typed in
    for (const [moment, [, name]] of Object.entries(BUILT_IN)) {
      const k = { id: `built-${moment}`, moment, name, built: true };
      this.built.push(k);
    }
  }
  /** Get the sounds, once memes are on. Yours one after the other, since a long file takes a lot of memory to open. Nobody hears of the sites you have links to before that. */
  wake() {
    if (this.awake) return;
    this.awake = true;
    for (const k of this.built) this.fetch(`memes/${BUILT_IN[k.moment][0]}`).then((data) => ready({ arrayBuffer: async () => data })).then((clip) => { k.clip = clip; }).catch(() => { /* this one stays silent */ });
    store('readonly', (s) => s.getAll()).then(async (kept) => {
      const good = [];
      for (const k of kept) {
        if (!Object.hasOwn(MOMENTS, k.moment)) continue;
        k.clip = k.url ? streamed(k.url) : await ready(k.file).catch(() => null);
        if (k.clip) good.push(k);
      }
      this.all = [...good, ...this.all];
      if (this.all.length) this.changed();
    }).catch(() => { /* nothing kept here */ });
  }
  of(moment) { const own = this.all.filter((k) => k.moment === moment); return own.length ? own : this.built.filter((k) => k.moment === moment); }

  nextId(more = []) { return Math.max(Date.now(), ...[...this.all, ...more].map((k) => k.id + 1)); }
  async add(moment, files) {
    this.note = '';
    const bad = [], fresh = [];
    for (const file of files) {
      try {
        if (file.size > BIGGEST) throw new Error('too big');
        const clip = await ready(file);
        fresh.push({ id: this.nextId(fresh), moment, name: file.name.replace(/\.\w+$/, ''), file, clip });
      } catch { bad.push(file.name); }
    }
    this.all.push(...fresh);
    if (bad.length) this.note = `Couldn’t use ${bad.join(', ')}. It has to be a sound file with something to hear, up to 5 MB.`;
    try { if (fresh.length) await store('readwrite', (s) => { for (const { id, name, file } of fresh) s.put({ id, moment, name, file }); }); } catch { this.note = 'This browser couldn’t keep the sounds, so they will be gone when you close the game.'; }
    this.changed();
  }
  /** A link to a sound. It is copied where the site allows it, otherwise it is played from there each time. */
  async addLink(moment, text) {
    const link = soundLink(text);
    this.linking = { moment, text };
    this.note = link ? 'Getting the sound…' : 'That isn’t a link. It should start with https://';
    this.changed();
    if (!link) return;
    const k = { id: this.nextId(), moment, name: called(link.url) };
    try {
      const got = await fetch(link.url, { credentials: 'omit', signal: AbortSignal.timeout(12000) });
      if (Number(got.headers.get('content-length')) > BIGGEST) { got.body?.cancel(); throw new Error('no use'); }
      const file = await got.blob();
      if (!got.ok || file.size > BIGGEST) throw new Error('no use');
      k.clip = await ready(file); k.file = file;
    } catch {
      k.clip = streamed(link.url); k.url = link.url;
      try { await loads(k.clip); } catch {
        this.note = link.page ? 'Couldn’t find the sound of that page. On the page, right-click “Download MP3”, copy that link and paste it here.' : 'Couldn’t play that link. It has to go straight to a sound, like one ending in .mp3.';
        this.changed();
        return;
      }
    }
    this.all.push(k);
    if (this.linking?.text === text) this.linking = null;
    this.note = link.page ? 'Added. Not the right sound? Remove it, then right-click “Download MP3” on that page, copy that link and paste it here.' : 'Added.';
    const { clip, ...kept } = k;
    try { await store('readwrite', (s) => { s.put(kept); }); } catch { this.note = 'This browser couldn’t keep the link, so it will be gone when you close the game.'; }
    this.changed();
    this.play(clip);
  }
  async remove(id) {
    this.all = this.all.filter((k) => k.id !== id); this.note = '';
    this.changed();
    try { await store('readwrite', (s) => s.delete(id)); } catch { /* it wasn't kept either */ }
  }
  listen(id) { const k = [...this.all, ...this.built].find((q) => String(q.id) === id); if (k?.clip) this.play(k.clip); }
  /** Something happened in the match. The clip it plays, or null. */
  event(e, score) {
    const moment = momentOf(e, score), works = (k) => k.moment === moment && k.clip && !k.clip.tag?.error;
    let list = this.all.filter(works);
    if (!list.length) list = this.built.filter(works); // also when your link is dead
    if (!list.length) return null;
    const { clip } = list[Math.floor(Math.random() * list.length)];
    this.play(clip);
    return clip;
  }
}

const plain = (s) => s.replace(/[<>&"]/g, ' '), quoted = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export function memesList(el, memes) {
  el.innerHTML = Object.entries(MOMENTS).map(([k, name]) => `<li data-meme="${k}"><span>${name}</span><button class="secondary" data-meme-add="${k}" aria-label="Add a sound file: ${name}">File</button><button class="secondary" data-meme-link="${k}" aria-label="Add a link to a sound: ${name}">Link</button>${memes.linking?.moment === k ? `<div><input id="meme-link" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="Paste a link to a sound" aria-label="Link to a sound: ${name}" value="${quoted(memes.linking.text)}"><button class="secondary" data-meme-use="${k}">Add</button></div>` : ''}${memes.of(k).map((m) => `<div><i>${plain(m.name)}</i><button class="secondary" data-meme-play="${m.id}">Play</button>${m.built ? '' : `<button class="secondary" data-meme-drop="${m.id}">Remove</button>`}</div>`).join('')}</li>`).join('');
}
