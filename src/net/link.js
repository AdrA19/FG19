// The connection between two browsers. A short code finds the other one: both
// ask the public PeerJS server, which passes on who wants to talk to whom.
// After that they talk directly (WebRTC) and the server is let go.
const SERVER = () => window.fg19signal || 'wss://0.peerjs.com/peerjs';
const ICE = [
  { urls: 'stun:stun.l.google.com:19302' },
  // Passes everything on when two networks won't let their devices talk directly. The PeerJS library's own defaults.
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // none that look alike
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => LETTERS[v % LETTERS.length]).join('');
export const cleanCode = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

// What the other side sends is only ever data, and never markup.
const LONG = 2e5; // characters: more than anything a match has to say
const parse = (text) => JSON.parse(text.length > LONG ? '' : text, (k, v) => (k === '__proto__' ? undefined : typeof v === 'string' ? v.replace(/[<>"&`]/g, '').slice(0, 200) : v));

/**
 * on: { code(code), open(), message(object), fast(ArrayBuffer | object), file(ArrayBuffer | object), close(why) }.
 * why: 'service' (can't reach the server), 'code' (nobody there), 'full',
 * 'blocked' (the two can't reach each other), 'left'.
 */
export class Link {
  constructor(on) { this.on = on; this.waiting = []; }

  make(tries = 3) {
    this.hosting = true;
    const code = random(5);
    this.signal(`fg19-${code}`, () => this.on.code(code), () => { if (tries > 1) this.make(tries - 1); else this.fail('service'); });
  }
  join(code) {
    this.to = `fg19-${code}`; this.talk = `dc_${random(10)}`;
    this.signal(`${this.to}-${random(8)}`, () => this.call(), () => this.fail('service'));
  }

  /** A place where strangers meet: the first one there waits, whoever finds it taken goes in. `hosting` says which you are. */
  meet(place) {
    this.brief = this.hosting = true;
    this.signal(place, () => this.on.code(place), () => {
      this.hosting = false; this.to = place; this.talk = `dc_${random(10)}`;
      this.signal(`${place}-${random(8)}`, () => this.call().catch(() => this.fail('blocked')), () => this.fail('service'));
    });
  }

  /** Say hello to the server under a name. */
  signal(id, ready, taken) {
    let ws;
    try { ws = this.ws = new WebSocket(`${SERVER()}?key=peerjs&id=${id}&token=${random(12)}&version=1.5.5`); } catch { setTimeout(() => this.fail('service')); return; }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail('service'), 10000);
    clearInterval(this.beat);
    this.beat = setInterval(() => this.tell({ type: 'HEARTBEAT' }), 5000);
    ws.onclose = ws.onerror = () => { if (ws === this.ws && !this.up) this.fail('service'); };
    ws.onmessage = ({ data }) => {
      let m; try { m = JSON.parse(data); } catch { return; }
      if (ws !== this.ws) return;
      if (m.type === 'OPEN') { clearTimeout(this.timer); ready(); }
      else if (m.type === 'ID-TAKEN') { this.ws = null; ws.close(); taken(); }
      else if (m.type === 'ERROR') this.fail('service');
      else if (m.type === 'EXPIRE' && !this.hosting) this.fail('code');
      // Gone before you got through. (Once connected they are done with the server, which looks the same.)
      else if (m.type === 'EXPIRE' || m.type === 'LEAVE') { if (m.src === this.to && this.pc && !this.up && this.pc.connectionState !== 'connected') { if (this.hosting) this.again(); else this.fail('code'); } }
      else this.heard(m).catch(() => { if (!this.hosting) this.fail('blocked'); else this.again(); });
    };
  }
  /** Everything that goes to the other one looks as it does from the PeerJS library: the server hangs up on anything else. */
  pass(type, payload, dst = this.to, connectionId = this.talk) { this.tell({ type, dst, payload: { ...payload, type: 'data', connectionId } }); }
  tell(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }

  peer() {
    const pc = this.pc = new RTCPeerConnection({ iceServers: ICE });
    this.waiting = [];
    pc.onicecandidate = ({ candidate }) => { if (candidate && pc === this.pc) this.pass('CANDIDATE', { candidate }); };
    pc.onconnectionstatechange = () => {
      if (pc !== this.pc || pc.connectionState !== 'failed') return;
      if (this.up) this.fail('left'); else if (this.hosting) this.again(); else this.fail('blocked');
    };
    // One for what must arrive, in order; one for what is old news a moment later; one for big things, so that nothing waits for them.
    this.sure = pc.createDataChannel('sure', { negotiated: true, id: 0 });
    this.quick = pc.createDataChannel('quick', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
    this.files = pc.createDataChannel('files', { negotiated: true, id: 2 });
    const early = []; // said before both lines were open
    this.quick.binaryType = this.files.binaryType = 'arraybuffer';
    this.files.onmessage = ({ data }) => { if (typeof data !== 'string') { this.on.file?.(data); return; } let m; try { m = parse(data); } catch { return; } this.on.file?.(m); };
    for (const c of [this.sure, this.quick]) c.onopen = () => {
      if (this.up || pc !== this.pc || this.sure.readyState !== 'open' || this.quick.readyState !== 'open') return;
      this.up = true;
      clearTimeout(this.timer); clearInterval(this.beat);
      this.ws?.close(); this.ws = null;
      this.on.open();
      for (const m of early.splice(0)) this.on.message(m);
    };
    this.sure.onclose = () => { if (this.up && pc === this.pc) this.fail('left'); };
    this.sure.onmessage = ({ data }) => { let m; try { m = parse(data); } catch { return; } if (!m || typeof m !== 'object' || pc !== this.pc) return; if (this.up) this.on.message(m); else if (early.length < 50) early.push(m); };
    this.quick.onmessage = ({ data }) => { if (typeof data !== 'string') { this.on.fast(data); return; } let m; try { m = parse(data); } catch { return; } this.on.fast(m); };
    return pc;
  }
  /** They didn't make it after all: wait for the next one. */
  again() { const pc = this.pc; this.pc = this.to = null; pc?.close(); clearTimeout(this.timer); }

  async call() {
    const pc = this.peer();
    this.timer = setTimeout(() => this.fail(this.brief ? 'code' : 'blocked'), this.brief ? 6000 : 25000); // a stranger answers at once, or isn't there
    await pc.setLocalDescription(await pc.createOffer());
    this.pass('OFFER', { sdp: { type: 'offer', sdp: pc.localDescription.sdp }, label: this.talk, reliable: true, serialization: 'raw', browser: 'chrome' });
  }
  async heard({ type, src, payload }) {
    if (!payload) return;
    if (type === 'OFFER' && this.hosting) {
      if (this.pc) { this.pass('CANDIDATE', { candidate: { candidate: 'full', sdpMid: '0' } }, src, String(payload.connectionId)); return; } // someone is coming in already
      this.to = src; this.talk = String(payload.connectionId);
      const pc = this.peer();
      this.timer = setTimeout(() => { if (!this.up) this.again(); }, this.brief ? 15000 : 25000);
      await pc.setRemoteDescription({ type: 'offer', sdp: payload.sdp.sdp });
      await this.candidates();
      if (pc !== this.pc) return; // gone again
      await pc.setLocalDescription(await pc.createAnswer());
      if (pc !== this.pc) return;
      this.pass('ANSWER', { sdp: { type: 'answer', sdp: pc.localDescription.sdp }, browser: 'chrome' });
    } else if (src !== this.to || !this.pc) return;
    else if (type === 'ANSWER') { if (this.brief && !this.up) { clearTimeout(this.timer); this.timer = setTimeout(() => this.fail('blocked'), 15000); } await this.pc.setRemoteDescription({ type: 'answer', sdp: payload.sdp.sdp }); await this.candidates(); }
    else if (type === 'CANDIDATE' && payload.candidate?.candidate === 'full') this.fail('full');
    else if (type === 'CANDIDATE') { this.waiting.push(payload.candidate); await this.candidates(); }
  }
  /** Ways to reach them can come before the rest does. */
  async candidates() {
    if (!this.pc?.remoteDescription) return;
    for (const c of this.waiting.splice(0)) await this.pc.addIceCandidate(c).catch(() => { /* another one will do */ });
  }

  send(m) { if (this.sure?.readyState === 'open') this.sure.send(JSON.stringify(m)); }
  sendFast(data) { if (this.quick?.readyState === 'open' && this.quick.bufferedAmount < 30000) this.quick.send(data instanceof ArrayBuffer ? data : JSON.stringify(data)); }

  /** A piece of something big; it is done when there is room for the next. */
  async sendFile(data) {
    const c = this.files;
    for (let i = 0; i < 1500 && !this.done && (c?.readyState === 'connecting' || c?.bufferedAmount > 200000); i++) await new Promise((ok) => { setTimeout(ok, 20); });
    if (c?.readyState !== 'open') throw new Error('gone');
    c.send(data);
  }

  fail(why) { if (this.done) return; this.close(); this.on.close(why); }
  close() {
    this.done = true;
    clearTimeout(this.timer); clearInterval(this.beat);
    if (this.pc && !this.up) this.pass('LEAVE', {}); // so that they don't wait for you
    const { ws, pc } = this;
    this.ws = this.pc = null;
    ws?.close();
    if (pc) setTimeout(() => pc.close(), 200); // the goodbye still has to get out
  }
}
