// Referee mode: two computer teams play and you walk the pitch with the whistle.
// Nothing is given unless you give it. The match knows what really happened
// (m.incident, see sim/referee.js), and you are marked on every decision.
import { withKeys } from './keys.js';
import { HALF_L, HALF_W, HEAD_H } from './sim/constants.js';
import { refCall } from './sim/referee.js';
import { crest } from './crest.js';

const WAIT = 5; // seconds to blow for something
const CALLS = { foul: 'Free kick', penalty: 'Penalty', offside: 'Offside' }, CARDS = { none: 'No card', yellow: 'Yellow card', red: 'Red card' };
const WAS = { foul: 'a foul', penalty: 'a foul in the box: a penalty', offside: 'offside', none: 'nothing: fair play' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** What the mark is worth, 0 to 10. */
const verdict = (mark) => (mark >= 9 ? 'World Cup final next!' : mark >= 7.5 ? 'A fine match from you.' : mark >= 6 ? 'Good enough, with a few mistakes.' : mark >= 4 ? 'The coaches want a word with you.' : 'You need police to get home.');

export class RefGame {
  /** el: where it is drawn; over(mark): kept once the match is done; again(), leave(): the buttons at the end. */
  constructor({ match, input, settings, audio, heard, el, fov, over, again, leave, redraw, goal }) {
    Object.assign(this, { match, input, settings, audio, heard, el, fov, over, again, leave, redraw, goal });
    this.x = -6; this.z = 12; this.yaw = -0.8; this.pitch = -0.12; this.step = 0;
    this.tv = input.touch || settings.view === 'broadcast'; this.at = null;
    this.card = 'none'; this.asking = this.paused = this.done = false; this.log = []; this.seen = null; this.sayFor = 0; this.shown = '';
    el.innerHTML = `<div class="ref-top">${crest(match.teams[0].club.id)}<b></b>${crest(match.teams[1].club.id)}<span class="ref-mark"></span></div><p class="ref-say" role="status"></p><p class="ref-flag">The linesman’s flag is up</p><i class="ref-dot"></i>
      <button class="ref-blow primary">Whistle</button><p class="ref-help"></p><div class="ref-panel panel"></div>`;
    this.$ = (s) => el.querySelector(s);
    el.classList.remove('hidden');
    // A button works as you press it, not when you let go. The click that follows is for keys, which have no press.
    const press = (e) => {
      const b = e.target.closest?.('button');
      if (!b || (e.type === 'pointerdown' ? e.button : performance.now() - (this.pressedAt ?? -1e9) < 600)) return;
      if (e.type === 'pointerdown') { this.pressedAt = performance.now(); e.preventDefault(); }
      if (b.classList.contains('ref-blow')) this.blow(); else if (b.dataset.ref) this.act(b.dataset.ref);
    };
    el.onpointerdown = el.onclick = press;
    this.say(`${input.touch ? 'Tap Whistle' : 'Click or press Space'} when you see a foul or an offside. You have ${WAIT} seconds.`, 6);
    this.help();
  }

  help() {
    this.el.classList.toggle('free', this.tv); // then there is a button for it too
    this.$('.ref-help').textContent = this.input.touch ? '' : `${this.tv ? '' : withKeys('{KeyW} {KeyA} {KeyS} {KeyD} to walk, {ShiftLeft} to run, mouse to look. ', true)}${withKeys('{Mouse0} or {Space}: whistle. {KeyV}: ', true)}${this.tv ? 'walk the pitch' : 'view from the stand'}. Esc: pause.`;
  }
  say(text, secs = 3, how = '') { const p = this.$('.ref-say'); p.textContent = text; p.className = `ref-say ${how}`; this.sayFor = secs; }
  get still() { return this.asking || this.paused || this.done; }
  /** Would a click on the pitch catch the mouse? */
  get wantsMouse() { return !this.still && !this.tv && !this.input.locked && !this.input.touch; }
  /** again: it was let go a moment ago, when browsers may say no once. */
  catchMouse(again = false) { if (!this.tv) this.input.lock(again); }
  lockChanged(locked) {
    const now = performance.now(), held = this.caught ? now - this.caught : 0;
    this.caught = locked ? now : 0;
    if (locked && (this.still || this.tv)) this.input.unlock(); // it came too late
    // Only when you really had it. After a pause browsers may give it late and take it back at once: that is not you asking for another pause.
    else if (!locked && !this.still && !this.tv && held > 400) this.pause(true);
  }

  // ------------------------------------------------------------ decisions
  blow() {
    if (this.still) return;
    if (!['play', 'goal'].includes(this.match.state)) { this.say('Play has stopped already.', 1.5); return; }
    this.asking = true; this.card = 'none'; this.audio.whistle(); this.input.unlock(); this.input.releaseAll(); this.ask();
  }
  ask() {
    const key = (k) => (this.input.touch ? '' : ` <kbd>${k}</kbd>`);
    this.$('.ref-panel').innerHTML = `<h2>Your decision</h2><h3>Card</h3><div class="seg">${Object.entries(CARDS).map(([k, t], i) => `<button data-ref="card-${k}"${this.card === k ? ' class="on"' : ''}>${t}${key('NYR'[i])}</button>`).join('')}</div>
      <h3>What was it?</h3><div class="ref-calls">${Object.entries(CALLS).map(([k, t], i) => `<button class="primary" data-ref="${k}">${t}${key(i + 1)}</button>`).join('')}<button class="secondary" data-ref="on">Play on${key(4)}</button></div>`;
    this.el.classList.add('asking');
  }
  act(what) {
    if (what.startsWith('card-')) { // the buttons stay where they are, so that the next press can't miss
      this.card = what.slice(5);
      for (const b of this.el.querySelectorAll('[data-ref^="card-"]')) b.classList.toggle('on', b.dataset.ref === what);
      return;
    }
    if (what === 'again') this.again(); else if (what === 'leave') this.leave(); else if (what === 'resume') this.pause(false); else if (what === 'on') this.close(); else if (CALLS[what]) this.give(what);
  }
  close() { this.asking = false; this.el.classList.remove('asking'); this.input.releaseAll(); this.catchMouse(true); }
  give(said) {
    const card = said === 'offside' || this.card === 'none' ? null : this.card, { truth, needs, by } = refCall(this.match, said, card);
    this.seen = null;
    const fouls = (k) => k === 'foul' || k === 'penalty', right = said === truth, half = !right && fouls(said) && fouls(truth);
    let got = right ? 1 : half ? 0.5 : 0, of = 1, was = WAS[truth];
    if (fouls(truth) && fouls(said) && (needs || card)) { of += 0.5; if (needs === card) got += 0.5; was += needs ? `, and a ${needs} card` : ', and no card'; }
    this.note(`${CALLS[said]}${card ? `, ${card} card` : ''}`, was, got, of);
    this.say(got === of ? 'Good decision!' : right || half ? `Nearly. It was ${was}.` : `Wrong. It was ${was}.`, 4, got === of ? 'good' : right || half ? '' : 'bad');
    if (got < of * 0.5) this.audio.boo(); else if (card === 'red' || said === 'penalty') this.audio.react(1);
    if (card && by) this.audio.notes(card === 'red' ? [64, 58] : [69, 66], 0.14, 0.14);
    this.close();
  }
  note(said, was, got, of) { this.log.push({ when: this.match.minuteText, said, was, got, of }); }
  get mark() { const of = this.log.reduce((s, d) => s + d.of, 0); return of ? Math.round(this.log.reduce((s, d) => s + d.got, 0) / of * 100) / 10 : null; }
  /** Something you did not blow for: fine if it did no harm, else a mistake. */
  settle(i) {
    const team = this.match.ball.owner?.team ?? this.match.lastOwnerTeam, scored = this.match.state !== 'play' && this.match.goals.at(-1)?.when === this.match.minuteText;
    const fine = i.kind === 'offside' ? team !== i.on.team && !scored : team === i.on.team;
    if (this.match.incident === i) this.match.incident = null;
    this.seen = null;
    const was = i.kind === 'offside' ? 'offside' : WAS[i.box ? 'penalty' : 'foul'];
    this.note(fine ? 'Play on' : 'Nothing', fine ? `${was}, but it did no harm` : was, fine ? 1 : 0, 1);
    this.say(fine ? (i.kind === 'offside' ? 'Offside, but they lost the ball anyway. Well left.' : 'Good advantage!') : `You missed ${was.startsWith('a ') ? was : `an ${was}`}.`, 3, fine ? 'good' : 'bad');
  }

  // ------------------------------------------------------------- the match
  pause(on) {
    if (this.asking || this.done) return;
    this.paused = on; this.pausedAt = performance.now(); this.input.releaseAll();
    if (on) { this.input.unlock(); this.audio.hush(); this.$('.ref-panel').innerHTML = '<h2>Paused</h2><button class="primary" data-ref="resume">Carry on</button><button class="secondary" data-ref="leave">Leave the match</button>'; } else this.catchMouse(true);
    this.el.classList.toggle('asking', on);
    if (on) this.$('.ref-panel button').focus({ preventScroll: true });
  }
  /** code: the game's own key for the one pressed. */
  key(e, code) {
    if (e.repeat) return;
    if (this.asking) {
      const pick = { Digit1: 'foul', Digit2: 'penalty', Digit3: 'offside', Digit4: 'on', Escape: 'on', KeyN: 'card-none', KeyY: 'card-yellow', KeyR: 'card-red' }[e.code];
      if (pick) { e.preventDefault(); this.act(pick); }
    } else if (this.done) { if (e.code === 'Escape') this.leave(); } else if (e.code === 'Escape' || code === 'KeyP') { if (!this.paused || performance.now() - this.pausedAt > 250) this.pause(!this.paused); } // losing the mouse and Esc are one press
    else if (this.paused) { if (['Enter', 'Space', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); this.pause(false); } }
    else if (code === 'Space') this.blow();
    else if (code === 'KeyV' && !this.input.touch) { this.input.noLock = false; this.view(!this.tv); }
  }
  /** tv: from the stand, with the mouse free; else on the pitch. */
  view(tv) { this.tv = tv; this.at = null; this.help(); if (tv) this.input.unlock(); else this.catchMouse(); }
  /** After the match has moved on by dt: what happened, and where you are. */
  update(dt) {
    const m = this.match, { input } = this;
    if (!this.tv) {
      const s = this.settings.sensitivity * 0.0022;
      if (input.locked) { this.yaw += input.mouse.dx * s; this.pitch = clamp(this.pitch - input.mouse.dy * s * (this.settings.invertY ? -1 : 1), -1.2, 1); }
      const f = (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0) - (input.down('KeyS') || input.down('ArrowDown') ? 1 : 0), r = (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0) - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0), l = Math.hypot(f, r);
      if (l) {
        const go = (input.down('ShiftLeft') || input.down('ShiftRight') ? 8.5 : 5) * dt / l, c = Math.cos(this.yaw), n = Math.sin(this.yaw);
        this.x = clamp(this.x + (c * f - n * r) * go, -HALF_L - 2, HALF_L + 2); this.z = clamp(this.z + (n * f + c * r) * go, -HALF_W - 2, HALF_W + 2);
        this.step += go * l * 1.6;
      }
      if (input.noLock) { this.view(true); this.say('This page can’t catch the mouse, so you watch from the stand.', 4); } // no way to look around
    }
    if (input.btnHit(0)) { this.blow(); return; } // the click that catches the mouse never gets here
    for (const e of m.drainEvents()) this.event(e);
    for (const b of m.ball.events) if (b.type === 'post') { this.audio.post(this.heard(m.ball.pos)); this.audio.ooh(); } else if (b.type === 'net') this.audio.net(this.heard(m.ball.pos));
    m.ball.events.length = 0;
    if (this.seen && m.incident !== this.seen) this.settle(this.seen); // and now there is something else
    this.seen = m.incident || null;
    if (this.seen && m.state !== 'goal' && (m.state !== 'play' || m.time - this.seen.time > WAIT)) this.settle(this.seen);
    if ((this.sayFor -= dt) <= 0 && this.sayFor > -1) { this.sayFor = -1; this.$('.ref-say').textContent = ''; }
    this.draw();
  }
  event(e) {
    const { audio, match: m } = this, at = e.player ? this.heard(e.player.pos) : null;
    if (e.type === 'kick') audio.kick(e.strength, at, e.kind !== 'throw');
    else if (e.type === 'tackle') { audio.tackle(at); audio.react(0.2); } else if (e.type === 'shot') audio.react(0.5);
    else if (e.type === 'save') { audio.glove(this.heard(m.ball.pos)); audio.ooh(); } else if (e.type === 'miss') audio.groan();
    else if (e.type === 'whistle') audio.whistle(e.long);
    else if (e.type === 'goal') { audio.goal(e.team === 0); this.goal(e.team); this.say(`Goal for ${m.teams[e.team].club.name}! Was it a fair one?`, 3.5); } else if (e.type === 'toast') this.say(e.text === 'HALF TIME' ? 'Half time' : e.text, 2);
    else if (e.type === 'squad') this.redraw();
    else if (e.type === 'fulltime') this.finish();
  }
  finish() {
    if (this.seen) this.settle(this.seen);
    this.done = true; this.input.unlock(); this.audio.applause(6);
    const { mark } = this, [a, b] = this.match.teams, best = this.over(mark);
    this.$('.ref-panel').innerHTML = `<h2>Full time: ${a.club.short} ${a.score} - ${b.score} ${b.club.short}</h2><p class="ref-big">${mark === null ? 'No decisions' : `${mark} out of 10`}</p><p class="note">${mark === null ? 'There was nothing to give.' : verdict(mark)}${best === null ? '' : ` Your best: ${best}.`}</p>
      <ul class="lg-list">${this.log.map((d) => `<li><span><small>${d.when}</small> ${d.said}<br><small>It was ${d.was}</small></span><span class="${d.got === d.of ? 'good' : d.got ? '' : 'bad'}">${d.got === d.of ? 'Right' : d.got ? 'Half right' : 'Wrong'}</span></li>`).join('')}</ul>
      <button class="primary" data-ref="again">Another match</button><button class="secondary" data-ref="leave">Back</button>`;
    this.el.classList.add('asking', 'over');
  }
  draw() {
    const m = this.match, [a, b] = m.teams, { mark } = this, text = `${a.club.short} ${a.score} - ${b.score} ${b.club.short}  ${m.state === 'halftime' ? 'HT' : m.clockText}`, all = `${text}|${mark}`;
    if (all !== this.shown) { this.shown = all; this.$('.ref-top b').textContent = text; this.$('.ref-mark').textContent = mark === null ? '' : `You: ${mark}`; }
    this.$('.ref-flag').classList.toggle('up', !!this.seen?.flag && !this.still);
    this.$('.ref-dot').classList.toggle('hidden', this.tv);
    const loose = this.wantsMouse; // the browser let go of it, or said no for a moment
    if (loose !== this.loose) { this.loose = loose; if (loose) this.$('.ref-help').textContent = 'Click on the pitch to look around and use the whistle. Space works too.'; else this.help(); }
  }
  /** Put the camera where you are. */
  look(camera, dt) {
    if (this.tv) {
      const b = this.match.ball.pos, to = [clamp(b.x * 0.88, -HALF_L + 8, HALF_L - 8), 19, HALF_W + 15 + b.z * 0.12], k = this.at ? Math.min(1, dt * 6) : 1;
      this.at = this.at ? this.at.map((v, i) => v + (to[i] - v) * k) : to;
      camera.position.set(...this.at); camera.lookAt(clamp(b.x * 0.95, -HALF_L, HALF_L), 0, b.z * 0.55);
    } else {
      camera.position.set(this.x, HEAD_H - 0.06 + Math.sin(this.step) * 0.025, this.z);
      camera.rotation.set(this.pitch, -this.yaw - Math.PI / 2, 0);
    }
    const fov = this.tv ? 42 : this.fov;
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  end() { this.done = true; this.el.classList.remove('asking', 'over'); this.el.classList.add('hidden'); this.el.onclick = this.el.onpointerdown = null; this.el.innerHTML = ''; }
}
