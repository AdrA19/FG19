// Meme sounds: your own sound files for moments in a match. Kept in this
// browser (IndexedDB); a moment with several plays one of them.
import { hear } from './chants.js';

export const MOMENTS = {
  charge: 'You charge a shot', release: 'You let the shot go', tackle: 'You win a standing tackle', slide: 'You slide', tackled: 'You get tackled', slid: 'You get slide tackled',
  goal: 'You score', conceded: 'They score', owngoal: 'Own goal', miss: 'You miss', theirmiss: 'They miss',
  save: 'Your keeper saves', saved: 'Their keeper saves', post: 'Post or bar', ankles: 'You break ankles', broken: 'Your ankles get broken',
  foul: 'Free kick', penalty: 'Penalty', yellow: 'Yellow card', red: 'Red card', injury: 'Injury', var: 'VAR check', disallowed: 'Goal disallowed',
  halftime: 'Half time', win: 'You win', draw: 'Draw', loss: 'You lose',
};
/** What comes with the game (sounds/memes), until you add your own for that moment: file and name. */
const BUILT_IN = {
  charge: ['charge', 'Gun reload'], release: ['release', 'Pump shotgun'], miss: ['miss', 'Bark and fart'], tackle: ['tackle', 'Punch'], slide: ['slide', 'Death sound'], tackled: ['tackle', 'Punch'], slid: ['slide', 'Death sound'], goal: ['goal', 'Faaah'], ankles: ['ankles', 'Bone crack'], broken: ['ankles', 'Bone crack'],
  conceded: ['conceded', 'Bruh'], owngoal: ['owngoal', 'SpongeBob fail'], theirmiss: ['theirmiss', 'Ha-ha!'], save: ['save', 'Nope'], saved: ['miss', 'Bark and fart'], post: ['post', 'Metal pipe'], foul: ['foul', 'Oof'], penalty: ['penalty', 'Dun dun dun'], yellow: ['yellow', 'Windows error'], red: ['red', 'Vine boom'], injury: ['injury', 'Minecraft hurt'], var: ['var', 'Emergency meeting'], disallowed: ['disallowed', 'Wrong buzzer'], halftime: ['halftime', 'Air horn'], win: ['win', 'Mission passed'], draw: ['draw', 'Crickets'], loss: ['loss', 'Wasted'],
};
const LONGEST = 15, BIGGEST = 20e6; // seconds that are played; bytes

/** Which moment an event of the match is, or null. You are team 0. */
export function momentOf(e, score = [0, 0]) {
  const mine = (p) => p?.team === 0;
  switch (e.type) {
    case 'goal': return e.own ? 'owngoal' : e.team === 0 ? 'goal' : 'conceded';
    case 'miss': return mine(e.player) ? 'miss' : 'theirmiss';
    case 'save': return mine(e.player) ? 'save' : 'saved';
    case 'tackle': return !e.from || e.from.team === e.player.team ? null : e.by && mine(e.player) ? 'tackle' : e.off && mine(e.from) ? (e.slide ? 'slid' : 'tackled') : null;
    case 'slid': return e.off && mine(e.from) ? 'slid' : null; // got you, not the ball
    case 'ankles': return mine(e.by) ? 'ankles' : 'broken';
    case 'restart': return e.kind === 'freekick' ? 'foul' : e.kind === 'penalty' ? 'penalty' : null;
    case 'card': return e.color === 'red' ? 'red' : 'yellow';
    case 'toast': return e.text === 'HALF TIME' ? 'halftime' : null;
    case 'fulltime': return score[0] > score[1] ? 'win' : score[0] < score[1] ? 'loss' : 'draw';
    case 'charge': case 'release': case 'slide': case 'post': case 'injury': case 'var': case 'disallowed': return e.type;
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

export class Memes {
  /** play: sounds a clip; changed: called when there are others; fetch: a file of the game's. */
  constructor(play, changed, fetch) {
    Object.assign(this, { play, changed, all: [], built: [], note: '', until: 0 }); // all: { id, moment, name, file, clip }
    for (const [moment, [file, name]] of Object.entries(BUILT_IN)) {
      const k = { id: `built-${moment}`, moment, name, built: true };
      this.built.push(k);
      fetch(`memes/${file}`).then((data) => ready({ arrayBuffer: async () => data })).then((clip) => { k.clip = clip; }).catch(() => { /* this one stays silent */ });
    }
    this.ready = store('readonly', (s) => s.getAll()).then(async (kept) => {
      const good = kept.filter((k) => Object.hasOwn(MOMENTS, k.moment));
      await Promise.all(good.map(async (k) => { k.clip = await ready(k.file).catch(() => null); }));
      this.all = [...good.filter((k) => k.clip), ...this.all];
      if (this.all.length) changed();
    }).catch(() => { /* nothing kept here */ });
  }
  of(moment) { const own = this.all.filter((k) => k.moment === moment); return own.length ? own : this.built.filter((k) => k.moment === moment); }

  async add(moment, files) {
    this.note = '';
    const bad = [], fresh = [];
    for (const file of files) {
      try {
        if (file.size > BIGGEST) throw new Error('too big');
        const clip = await ready(file);
        fresh.push({ id: Math.max(Date.now(), ...[...this.all, ...fresh].map((k) => k.id + 1)), moment, name: file.name.replace(/\.\w+$/, ''), file, clip });
      } catch { bad.push(file.name); }
    }
    this.all.push(...fresh);
    if (bad.length) this.note = `Couldn’t use ${bad.join(', ')}. It has to be a sound file with something to hear, up to 20 MB.`;
    try { if (fresh.length) await store('readwrite', (s) => { for (const { id, name, file } of fresh) s.put({ id, moment, name, file }); }); } catch { this.note = 'This browser couldn’t keep the sounds, so they will be gone when you close the game.'; }
    this.changed();
  }
  async remove(id) {
    this.all = this.all.filter((k) => k.id !== id); this.note = '';
    this.changed();
    try { await store('readwrite', (s) => s.delete(id)); } catch { /* it wasn't kept either */ }
  }
  listen(id) { const k = [...this.all, ...this.built].find((q) => String(q.id) === id); if (k?.clip) this.play(k.clip); }
  /** Something happened in the match. The clip it plays, or null. */
  event(e, score) {
    if (e.type === 'tackle' && e.slide && e.by && e.player.team === 0 && this.of('slide').length) return null; // the slide has a sound of its own
    const moment = momentOf(e, score), list = this.of(moment).filter((k) => k.clip), now = performance.now();
    if (!list.length || (moment === 'foul' && now < this.until)) return null; // what led to the free kick is still to be heard
    const { clip } = list[Math.floor(Math.random() * list.length)];
    this.until = now + clip.buffer.duration * 1000;
    this.play(clip);
    return clip;
  }
}

const plain = (s) => s.replace(/[<>&"]/g, ' ');
export function memesList(el, memes) {
  el.innerHTML = Object.entries(MOMENTS).map(([k, name]) => `<li data-meme="${k}"><span>${name}</span><button class="secondary" data-meme-add="${k}" aria-label="Add a sound: ${name}">Add</button>${memes.of(k).map((m) => `<div><i>${plain(m.name)}</i><button class="secondary" data-meme-play="${m.id}">Play</button>${m.built ? '' : `<button class="secondary" data-meme-drop="${m.id}">Remove</button>`}</div>`).join('')}</li>`).join('');
}
