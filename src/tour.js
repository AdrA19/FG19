// The second half of the tutorial: a tour of the menus. It opens every page,
// points at what is there and says what it is for. The pages stay as they are,
// so everything can be tried on the way.

import { hud } from './scale.js';

/** A frame around something on the screen; it stays on it however the page moves. */
export class Pointer {
  constructor(parent) { this.el = document.createElement('div'); this.el.className = 'pointer'; this.el.hidden = true; parent.append(this.el); }
  /** What `at` shows (selectors, the best one first), or null if none of it is on the screen. */
  static find(at) { return at.split(', ').flatMap((s) => [...document.querySelectorAll(s)]).find((e) => e.getClientRects().length) || null; }
  to(at) {
    this.at = at;
    if (!at) { this.el.hidden = true; return; }
    if (this.running) return;
    this.running = true;
    const follow = () => {
      if (!this.at) { this.running = false; return; }
      const r = Pointer.find(this.at)?.getBoundingClientRect(), s = this.el.style;
      this.el.hidden = !r?.width;
      if (r) {
        const x = Math.max(3, r.left - 6), y = Math.max(3, r.top - 6), k = this.el.parentElement.id === 'hud' ? hud.k : 1;
        s.left = `${x / k}px`; s.top = `${y / k}px`; s.width = `${(Math.min(innerWidth - 3, r.right + 6) - x) / k}px`; s.height = `${(Math.min(innerHeight - 3, r.bottom + 6) - y) / k}px`;
      }
      requestAnimationFrame(follow);
    };
    follow();
  }
}

/** [page, what to point at, name, text, only if it is there] */
export const STOPS = [
  ['home', '#menu nav', 'The pages', 'All the pages are up here. Play, Team and Settings have a few more under them. This tour opens them one by one. Try anything you see on the way, then press Next.'],
  ['home', '.cta', 'Carry on playing', 'The orange button is the quickest way in: a match, or the next one of your season. Your career has its own box below.'],
  ['home', '.home-modes', 'Ways to play', 'Career is the big one: run a club and take it to the title. Casual is everything else: a quick league, two cups, playing online, single matches, the cage, being the referee and practice.'],
  ['home', '#get', 'Take it with you', 'This downloads the whole game as one file. It works without the internet. Once you have it the button goes away, and it comes back when there is a newer version.', true],
  ['career', '#career-body', 'Career', 'Pick a club in the Premier Division or the Liga Primera, buy and sell players, and play every match yourself. You always start with an equally weak squad and the same money, but that first team can get to 99. The more you win, the better the players who will join. You have one career in each league. New career replaces only the one you are looking at, and asks if you are sure.'],
  ['career', '#career-body .ca-tabs [data-to=home]', 'Overview', 'Your next match, the news, what the board wants and your level. You choose it once a season, before the first match. On a harder one your players get better faster, stars join sooner and you earn more. Sometimes the press asks you something: your answer changes how the board and the players feel. If the board loses its patience, you’re sacked.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=squad]', 'Squad', 'Click a player to swap them, sell them or talk about a new contract. Don’t leave good ones out for long: unhappy players play worse and ask to leave. A low buyout clause means another club can take them. The stars show how good someone could get, the crosses how easily they get hurt. Make someone captain: a happy one who has been there a while cheers up the rest.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=tactics]', 'Tactics', 'Each career has tactics of its own, apart from the other one and from all other matches. Choose your formation and how the team plays. Drag players about on the pitch, and choose your captain and who takes penalties, free kicks and corners.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=deals]', 'Transfers', 'Buying takes two steps: agree a price with the club, then a contract with the player. Look at the crosses first: some players get hurt easily. Offer less than they ask, but not far too little, or they lose patience. Pay the buyout clause and the club can’t say no. Windows are open in summer and winter, free agents can always join, and a scout finds young talents.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=money]', 'Finance', 'Your spending budget, your wage budget, what you will probably earn and spend this season, and what everyone earns. Click a name to talk about a new contract.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=club]', 'Club', 'Make the stadium, the training ground and the youth academy better, and choose who trains hardest.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=table]', 'Table', 'With everyone’s last five results: the ringed one is the latest. The last three go down to the second division, and its first three come up. Every season there is a golden boot and a player of the season.', '#home-career .ct-players'],
  ['career', '#career-body .ca-tabs [data-to=cups]', 'Cups', 'Everybody plays the national cup during the season. Lose once and you’re out; if it is level, there is a penalty shoot-out. Click a round to see its matches. Finish in the first four and you play European Nights next season: six matches in a table, then ties at home and away.', '#home-career .ct-players'],
  ['play', '[data-for=play] [data-opt=mode]', 'Single matches', 'Match is 11v11 with all the rules. Cage is 5v5 on a rooftop: the ball never goes out, so play it off the walls, and there are no offsides, free kicks or injuries. Practice has no clock: shoot, take on defenders, or be the goalkeeper.'],
  ['play', '.row:has(> .pick #club-home)', 'Choose your club', 'The clubs have their players of December 2026. The number next to a club is how good it is overall. Better clubs have quicker, stronger players. Under it you choose who you play, and home or away.'],
  ['play', '[data-for=play] .row:has([data-opt=difficulty])', 'How hard it is', 'There are two levels: one for the opponents and one for their goalkeeper. Start on Amateur, and go up when you win easily.'],
  ['play', '[data-for=play] .row:has([data-opt=keeper]) + .note', 'The big prize', 'Every club you play for gets a random player who is 99 at everything. Win a casual cup or the FG League and you get more: one on Normal, one or two on Pro, two on World class. You can give them a name and a look of your own. They don’t play in careers.'],
  ['play', '#start', 'Kick off', 'First you see your line-up and your tactics. Change what you like, then start the match. If you leave in the middle, the match waits for you, and your team stays locked until you finish or forfeit it.'],
  ['ref', '[data-for=ref] h2', 'Referee', 'Two computer teams play and you have the whistle. Give fouls, penalties, offsides and cards, let good attacks go on, and get a mark out of 10.'],
  ['league', '#league-body', 'League', 'The FG League is a casual season with 8 clubs. The table, top scorers, injuries and red cards carry on after every match. The first three get a medal.'],
  ['league', '.row:has(> .file-buttons #league-save)', 'Keep your season', 'Your seasons stay in this browser. Save them to a file to have a copy, or to carry on somewhere else.'],
  ['cup', '#cup-body', 'Cups', 'The FG Cup is 11v11 and the Rooftop Cup is in the cage. 16 clubs, one match a round, and if you lose you’re out. Lose the semi-final and you play for third place. If it is level at the end, there is a penalty shoot-out.'],
  ['online', '#online-body [data-do=make], #online-body', 'Play online', 'Press Find an opponent to play someone new: the match starts by itself when someone else is looking too. For a friend, press Get a code and send them the five letters. Your friend types them in under Join a friend. Play against each other or together. You each have 40 seconds of pause.'],
  ['online', '#online-body .row:has(> #on-name)', 'Your profile', 'Your name, rank, favourite club and position. The people you play see them. Your online results are counted here, and so are the medals you win for coming first, second or third in a league or a cup.', true],
  ['online', '#online-body .rank-line', 'Ranks', 'Win matches against people you find with Find an opponent and you climb from Bronze to Legend. Leaving a match early counts as a loss.', true],
  ['clubs', '#clubs-body .row:has(> #cl-name)', 'Make a club yours', 'Choose any club, then change its name, logo and colours. It looks that way everywhere, and for friends you play online.'],
  ['clubs', '#clubs-body [data-onto=home]', 'Kits', 'Every club comes with its kits, and the visitors change when the colours are too alike. Drop in a kit picture here for a home, away or goalkeeper kit of your own, or pick the colours yourself at the bottom of the page.'],
  ['clubs', '#clubs-body [data-onto=chants]', 'Chants', 'Add songs of your own and your fans sing them at home.'],
  ['clubs', '#clubs-body h3', '99 players', 'Every club you have played for has one, and more if you win a casual cup or the FG League. Change their name, skin, face, hair, eyes and boots. They are for casual matches, not careers.'],
  ['plan', '#menu-pitch', 'Your line-up', 'Drag a card to move that player, or onto another card to swap them. The cards show what each one is good at. Your subs are next to the pitch.'],
  ['plan', '#menu-tactics', 'How your team plays', 'Formation, attacking or defending, passing style, pressing, your captain, and who takes your penalties, free kicks and corners. 11v11 and the cage each keep their own plan, and so does your career, on its own Tactics page.'],
  ['plan', '#menu-tactics .saved-plans', 'Save your tactics', 'Type a name and press Save. Pick it here later and press Load. The same list is on your career’s Tactics page and in the middle of a match.'],
  ['clips', '[data-for=clips]', 'Replays', 'Replays you save in a match are here, each with all its views. Watch them and download them all together or one by one.'],
  ['settings', '#settings-form .row:has([data-opt=view])', 'View', 'First person looks through your player’s eyes. Broadcast is the view from the stand, like on TV.'],
  ['settings', '#settings-form .row:has([data-opt=switching])', 'Who you play as', 'Smart makes you whoever is closest to the ball. Manual only changes when you press Switch. With One player you keep one position all match and call for the ball.'],
  ['settings', '#settings-form .row:has([data-opt=sprint])', 'Sprint', 'Hold the sprint key, or press it once. Pick “Press once” if 1 to 5 don’t work while you sprint.', true],
  ['settings', '#settings-form .row:has([data-opt=theme])', 'Theme', 'Light: you play from the afternoon into the evening. Dark: always at night, under floodlights. Auto does what your device does.'],
  ['settings', '#settings-form .row:has([data-opt=pixel])', 'Pixel mode', 'Everything in big squares, like an old game. Turn it on and a slider shows up for how big they are.'],
  ['settings', '#settings-form .row:has([data-opt=ascii])', 'ASCII mode', 'Everything written in coloured letters: the match, the badges, the faces and the map. Turn it on and a slider shows up for the size of the letters: small ones show more. It and pixel mode take turns: one turns the other off.'],
  ['settings', '#settings-form .row:has([data-opt=uiSize])', 'Interface size', 'Menus, texts and buttons too small, or too big? Change them here. They only grow as far as everything still fits.'],
  ['settings', '#settings-form .row:has([data-opt=graphics])', 'If the game is slow', 'Go down to Medium, Low or Ultra low, and turn the shaders off. The game also draws a little less by itself when it can’t keep up.'],
  ['settings', '#settings-form .row:has(#music)', 'Sound', 'Music, effects, your playlist, the meme songs and the meme sounds each have their own slider. Below them you choose what plays in the menus and in matches: meme songs, your playlist or only the stadium.'],
  ['settings', '#settings-form .row:has([data-opt=commentary])', 'Commentators', 'Two fans comment on every match at the side of the screen, one for each club, and in replays too. Here you turn them off.'],
  ['settings', '#settings-form .row:has([data-opt=memes])', 'Meme sounds', 'Funny sounds on goals, misses, tackles, broken ankles and more, with silly shouts, dances and falls to go with them. The match itself plays the same. Turn them on and you can put your own sound on every moment.'],
  ['settings', '#meme-songs', 'Meme songs', 'A second playlist, for behind your matches. You can turn it off here. Click a song to put it on, drag to change the order, and add your own: they take the place of the game’s four.'],
  ['settings', '#playlist', 'Your playlist', 'Add your own songs and hear them in the menus, in matches or both. Drag to change the order, or repeat one. A song fades out before the next one comes in, and nothing in the game stops them.'],
  ['controls', '[data-for=controls] table', 'Your own keys', 'All the buttons are listed here. On a keyboard, click one, then press the key or mouse button you want. If it was taken, the two swap. The tutorial and this tour are here too.'],
  ['home', '.modes', 'You’re ready', 'That is the whole game. A match on Amateur is a good start. Have fun!'],
];

/** The ones for something that is hidden don't count. (What is not there at all comes when its page opens.) */
/** A selector instead of true: only when that is there, on whatever page. */
const here = ([, at, , , maybe]) => {
  if (typeof maybe === 'string') return !!document.querySelector(maybe);
  const e = maybe && document.querySelector(at);
  return !e || (getComputedStyle(e).display !== 'none' && !e.hidden);
};
export class Tour {
  /** show(page): open a page of the menu; lessons(): the part on the pitch. */
  constructor(el, show, lessons) {
    Object.assign(this, { el, show, at: -1 });
    this.pointer = new Pointer(el);
    el.addEventListener('click', (e) => {
      const { tour } = e.target.closest('button')?.dataset || {};
      if (tour === 'next') this.step(1);
      if (tour === 'back') this.step(-1);
      if (tour === 'end') this.end();
      if (tour === 'play') { this.end(); show('play'); }
      if (tour === 'lessons') { this.end(); lessons(); }
    });
  }
  get on() { return this.at >= 0; }
  start() { this.go(0); }
  end() { this.at = -1; document.body.classList.remove('touring'); this.pointer.to(null); this.el.hidden = true; }

  step(by) {
    let to = this.at + by;
    for (; to > 0 && to < STOPS.length - 1; to += by) {
      const [page, at, , , maybe] = STOPS[to];
      if (!maybe) break;
      this.open(page, to);
      if (Pointer.find(at)) break;
    }
    if (to >= STOPS.length) this.end(); else this.go(Math.max(0, to));
  }
  open(page, at) {
    this.at = at;
    if (document.getElementById('menu').dataset.screen !== page) this.show(page);
    const part = document.querySelector(STOPS[at][1])?.closest('[data-part-of]')?.dataset.partOf; // the right tab of the settings
    if (part) document.querySelector(`#settings-tabs [data-part=${part}]`).click();
  }
  go(to) {
    const [page, at, name, text] = STOPS[to], last = to === STOPS.length - 1;
    this.open(page, to);
    this.el.hidden = false; document.body.classList.add('touring');
    this.el.querySelector('small').textContent = `Tour of the menus · ${1 + STOPS.slice(0, to).filter(here).length} of ${STOPS.filter(here).length}`;
    this.el.querySelector('b').textContent = name;
    this.el.querySelector('p').textContent = text;
    this.el.querySelector('nav').innerHTML = last ? '<button data-tour="play" class="go">Play a match</button><button data-tour="lessons">Practise the lessons</button><button data-tour="end">Close</button>'
      : `<button data-tour="next" class="go">Next</button>${to ? '<button data-tour="back">Back</button>' : ''}<button data-tour="end">End the tour</button>`;
    this.pointer.to(at);
    document.body.style.setProperty('--tour', `${innerHeight - this.el.querySelector('div').getBoundingClientRect().top + 12}px`);
    this.see(Pointer.find(at));
    this.el.querySelector('.go').focus({ preventScroll: true });
  }
  /** Bring it into view between the pages at the top and this card at the bottom. */
  see(what) {
    const menu = document.getElementById('menu'), r = what?.getBoundingClientRect();
    if (!r) return;
    const top = 84, card = this.el.querySelector('div').getBoundingClientRect(), room = (card.left > innerWidth / 2 ? innerHeight : card.top) - top;
    menu.scrollTop += (r.top - top - Math.max(0, (room - r.height) / 2)) / hud.menu;
  }
  /** Another page was opened: by you, so go on from there. */
  went(page) {
    if (!this.on || STOPS[this.at][0] === page) return;
    const to = STOPS.findIndex(([p]) => p === page);
    if (to >= 0) this.go(to); else this.end();
  }
  key(code) {
    if (code === 'Escape') this.end();
    else if (code === 'ArrowRight') this.step(1);
    else if (code === 'ArrowLeft') this.step(-1);
  }
}
