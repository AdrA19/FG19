# FG 19 — First-Person Football

An original football game (11-a-side, 5-a-side cage and practice) for the browser, built around a **first-person mode**: you see the match through your player's eyes, aim with a crosshair that is always on screen, and control one player at a time: you are always the player closest to the ball, or stay with one player in the position you like. A classic broadcast camera is there too.

This is the `source` branch: what the game is made from. The `main` branch holds only the finished game, one `index.html`, and is what **GitHub Pages** serves.

## Play

- **Online:** https://adra19.github.io/FG19/
- **Offline:** take `index.html` from the `main` branch and open it. The whole game is in that one file.
- **From the source files:** `npm start`, then open http://localhost:8000/game.html.

## Controls

These are the keys it comes with. Change any of them on the *Controls* page: click a key, then press the key or mouse button you want.

| Key | Action |
| --- | --- |
| Mouse | First person: look and aim (click the game to lock the mouse). Broadcast: the cursor is your aim. Shots, passes and lofted balls go where you point; point at the goal to pick a corner, or at a teammate to pass to them (it is played ahead of them if they are running). Aim just past a post or over the bar and it still goes in under it |
| W A S D | Move (strafe in first person) |
| Scroll wheel | Zoom in and out (each view keeps its own zoom). In broadcast view it zooms in on your player |
| Shift | Sprint (drains stamina; sprinting in the cage takes three times as much; energy comes back one and a half times as fast as sprinting takes it; run out and you jog until a bit of the bar is back, then sprint on by yourself if you still hold it; all of the bar always comes back; tackles cost energy too, a slide the most. Sprinting tires defenders most, then midfielders, and strikers and wingers least; tackles tire strikers and wingers most, and tackles take little in the cage) |
| X | Close control / shield |
| Q / E (hold) | Curve the next kick left / right: it swings out and bends back to where you aim. The line shows it |
| Space | With the ball: flick it up, then kick before it lands for a volley (press again on its way down to keep it up). Without it: jump, for headers |
| F | With the ball, a skill move, by where you steer: on its own a step-over (a cut right after it works better), with W a rainbow flick (over whoever is in front), with A or D a roulette (your body stays in front of the ball), with S a drag-back (you stop dead and whoever comes running at you runs past). No luck in any of them, and they work online |
| 1 – 5 | Quick mentality: park the bus, defensive, balanced, attacking, all-out attack (also on the number pad). If they don't work while you sprint, your keyboard can't take that many keys at once: set *Settings > Sprint* to *Press once* |
| T | Tactics panel (pauses the match) |
| G | Auto play: the computer plays for you. Move or kick and it switches off, or press it again. Also in Settings; left on, it is on in your next match too |
| Tab | First person: lock your view on to the ball, press again to unlock. Move the mouse and you look somewhere else for as long as you like; stop, and your eyes go back to the ball. With it at your feet, or while you line up a kick, the lock leaves you alone |
| V | Toggle first person / broadcast camera |
| R | Replay the last few seconds. Goals are replayed by themselves (can be turned off in settings). During a replay, F saves it with every view once it ends (it plays on), V changes the view and R, Space or a click skips it |
| H | Show / hide the controls panel (it lists what the buttons do in your situation) |
| Esc / P | Pause, and back to the match (settings: sensitivity, invert Y, graphics, shaders, pixel mode and pixel size, touch cam, goal replays, music, effects, your playlist) |

**The three action buttons change with the situation** (they're shown on screen, next to the minimap):

| Button | You have the ball | A teammate has it | Opponents have it |
| --- | --- | --- | --- |
| Left click / J | **Hard**: shot where you aim, volley or header | First-time shot | **Pressure**: hold to close down the ball and tackle (add Shift to sprint), and your teammates press with you; tap next to the carrier to tackle at once |
| Right click / K | **Low**: ground pass to the ringed teammate | **Switch** to the teammate on the ball. Playing One player: **Call** for the ball | **Slide** tackle |
| Middle click / C / L | **Lofted**: pass or cross | First-time lofted ball | **Switch** player |

While you hold Pressure two team-mates go with you (one in the cage). Who goes depends on your position: as a forward or midfielder you call midfielders, as a defender the centre backs and the defensive midfielder. One gets in front of the player on the ball, one closes the open side. If there is a third of those, they wait behind them, and all the others mark, so there is nobody to pass to. Every team-mate right there with you makes the tackle easier.

A ball in the air belongs to nobody, so the buttons are the ones for defending: hold Pressure to run to where it comes down. When it drops right by you they are for kicking again, for a volley or a header.

While you hold a kick, an orange line shows where the ball will go (it goes exactly there). Press either of the other two buttons to cancel it.

**Every position has its strengths** (pace, shot, pass, curl, dribble, control, defend and stamina, shown on the player card; the numbers are highest at the best clubs and drop with a club's rating, except a striker's pace, which is 98 everywhere; defend also decides how fast someone is back up after a tackle; curl is how much a curved kick bends; control is how close the ball stays, how sharply they can turn before they lose it and how hard they are to tackle; stamina is how long the energy bar is). The best position at something has 99: wingers at pace, dribble and curl, strikers at shot, attacking midfielders at control, centre-backs at defend, central midfielders at pass and stamina. Better clubs have better numbers.

**Your own clubs:** the *Clubs* page changes any club's name, short name, logo, team colours, kit colours and pattern, or gives it home, away and goalkeeper kits from files (the flat 512 x 512 kit sheets of Dream League Soccer, old or new layout); drag them onto the page or pick them. *Add chants* there gives a club sound files its fans sing when it plays at home. Reset one club or all of them there. It all stays in your browser, and a friend you play online sees your club the way you made it.

**Keepers:** they come for loose balls in their box and go down at your feet for the ball when you get close: a cut or a skill move at that moment takes you round them. The better they are, the more they stop from close by. When a keeper picks the ball up, the other team walks off, as at a free kick, and can't come close until the ball is gone.

**99 players:** after your first match for a club, a random player of it is 99 at everything, for good. In the cage they come straight into your five. Win the final of either cup, or finish first in a league season, and you get more, by the opponent level of that last match: one on Normal, one on Pro (two with a 25% chance), two on World class, none on Amateur (not on Auto play). You can change the name, skin, face, hair, eyes and boots of these players on the Clubs page or straight from the full-time screen.

**Skill, not luck:** nothing you do is decided by dice. A tackle works if you are close to the ball, in front of them and a good enough defender; close control, a roulette or your back to them keeps the ball. A slide that reaches the ball always knocks it away, whoever makes it; better defenders reach further. A cut or a skill move at the right moment skips a slide. Keepers are beaten by pace, by shooting early, by corners, by curl and by running one way and shooting the other. Cards and injuries depend on how fast and from where you go in. The computer's players still choose for themselves what to try, and their own kicks can stray.

**Dodges:** cut sharply at speed right in front of a defender, or the keeper, and you can break their ankles: they stumble and end up on the grass. It is all skill, no luck: you have to turn at least 30°, and the sharper you turn, the closer you are and the faster you came, the better. A defender who has just lunged for the ball and missed, or is running along with your feint, is off balance and falls far more easily. On the full pitch keepers are steadier: they only fall for a very good cut, close by and at speed, and a step-over first helps. In the cage they fall as easily as anyone. It is the same whichever player you are. Break several before your team loses the ball and they are counted: 2x, 3x and so on. Opponents try it on you too, more often at higher levels: they run at you, then cut the way you are not going. Running right at them, or a tackle that misses, is when it works; stand your ground and it seldom does. If they were running one way and have to turn right back, they slip and their ankles always go. It only works on players in front of you, never on someone behind. With someone pressing you, spin and go round them: get to their other side with the ball and their ankles always go.

**Player switching** is *Smart* by default: you are always the player closest to the ball, and a teammate who gets it is you at once. Pick someone else with the Switch button and they stay yours for a moment (press again for the next best; in broadcast view, point at a teammate to pick them). Choose *Manual* (only the button) or *One player* in Settings or on the pause screen. With *One player* your team appears on a pitch: click the player you want to be. You can then call for the ball.

Kicks are hold-and-release: longer = harder. A button keeps the meaning it had when you pressed it.

**On a phone or tablet** (landscape): the left thumb moves; past the ring you sprint, and only a little way out keeps the ball closer. Drag on the right to look, or drag from a kick button while you hold it, to aim. The bent arrows curve your next kick. The icons at the top are ball lock, Auto play, camera, replay, tactics and pause. *Settings > Button size* makes the buttons smaller or larger. Android goes full screen by itself.

## Modes

- **Commentators**: two fans comment on the match in writing at the side of the screen, one for the home club and one for the away club, and neither can hide it. They have about 700 lines (`src/lines.js`), and also talk about the woodwork, comebacks, hat-tricks, who has the ball and the last minutes. Settings turns them off.
- **Tutorial**, in two parts. First about 50 short lessons on the practice pitch: what is on the screen, getting around, on the ball, kicking, defending, set pieces, being the goalkeeper, your team, the match and replays. Each one waits until you have done it (N skips it); rules and modes are short texts to read (N goes on). M opens the list of lessons, where you can pick any of them or leave. It remembers which ones you have done. Then a tour of the menus: it opens every page, puts a frame around what it talks about and says what it is for, and you can try things on the way (→ and ← go on and back, Esc ends it). It is at the end of the lessons and on the Controls page. Somebody who opens the game for the first time is asked whether they want to play it.
- **Career**: run a small club in the Premier Division or the Liga Primera and play its matches. Every career starts with an equally weak squad (rated about 60) and 20 million, and nobody in the league is above 80. There is a summer and a winter transfer window: haggle with the club over the fee and with the player over wage, length and buyout clause (each has only so much patience), ask for more when somebody wants a player of yours, pay buyout clauses (other clubs can pay yours, and trade with each other), sell your own players, sign free agents. Each win raises how good a player you can sign. You choose your level once a season, and it is fixed from the first kick-off. It multiplies how fast your players get better, how soon better players will join and what you earn, but never what things cost (0.6x on Amateur, 1x on Normal, 1.4x on Pro, 2x on World class; for the last two the opponent keeper has to be on Pro or World class; a skipped match counts as Normal at most). The 20 you start with are special: all of them can reach 99, they grow quicker and for longer than others, no club can take them with a buyout clause, and after every season they gain up to about 5 more (times your level), the better the results the more. Sold ones lose that. Players have ages, potential, contracts, wages and injuries, and get better by playing and training. You can upgrade the stadium, training ground and youth academy, and the board sacks you if you fall too far short. The last three go down to a second division of 12 clubs, and its first three come up. In the season there is a knockout cup for both divisions, and European Nights for the first four: 16 clubs, six matches each in one table, then the first eight play quarter-finals and semi-finals at home and away, up to a single final. The goals of both legs count together (during the second one they stand in brackets behind the score), and if that is level there is a penalty shoot-out. Before each of these matches the teams walk out to its own music (unless your playlist is on). The Tactics page has your own players on the pitch (drag them to move or swap them), the formation and a whole game plan. A career keeps that plan, its level and its half length to itself: Team in the top bar is only for casual matches, and your 99 players and the names and looks you gave them stay out of careers. On the home page everything of a career is in its own box, also when you left a match of it. The Finance page predicts what you will earn and spend this season and the profit or loss (from your results so far, the strength of both teams and the matches left; no guesses about cups or transfers), with a pie chart for each. It also shows the bank, your spending budget (the bank minus four rounds of wages, or eight when the board is unhappy), the wage budget (new players only fit if their wage does), what came in and went out this season and last, and everybody’s wages. Players have moods: leave good ones out and they ask to leave. Scouts find young talents, the press asks questions after matches, and every season has a golden boot and a player of the season. Seasons go on for as long as you like. The rules are in `src/sim/career.js`, the questions in `src/sim/press.js`. Every player shows how good they could get and how injury prone they are: some get hurt by lighter tackles and stay out longer.
- **FG League** (casual): pick one of its 8 clubs and play everyone once, or home and away. Every club has its own ground, colours and way of playing. The other results, the table and the top scorers are worked out after each round and saved in your browser. You can skip a match and just take a result, and carry on season after season. *Save to file* on the League page writes your seasons to a JSON file, and *Load from file* brings them back, in any browser.
- **Match 11v11** on the full pitch, with offside, throw-ins, corners and penalties.
- **Cage 5v5** on a small fenced court on a city rooftop. The ball never goes out: play it off the walls. Street rules: no offside, free kicks, penalties, VAR or injuries.
- **FG Cup**: 16 clubs from all the leagues, drawn at random, knock each other out over 11v11 matches with league rules, VAR and injuries. If it is level at full time, there is a penalty shoot-out. Cards and injuries don't carry over. The losers of the semi-finals play for third place. Saved after every match, next to the Rooftop Cup.
- **Rooftop Cup**: 16 clubs from all the leagues, drawn at random, knock each other out in the cage. Same rules as Cage 5v5; if it is level at full time, there is a penalty shoot-out. It has a match for third place too. Saved after every match.
- **Small screens**: the match screen is laid out for 1040 x 720 (760 x 360 with touch); with less room all of it gets smaller together (`src/scale.js`), and so do the cards on the team sheet.
- **Leaving a match** keeps it (`src/kept.js`): score, clock, positions, cards, injuries and changes. When you come back it counts 3, 2, 1 and goes on. Closing the page keeps it too. The only way out is to forfeit: 3-0 to the others, or the real score if that is worse, and cards and injuries still count. There is one for each career, league and cup, and one for single matches; not online or in practice.
- **Big matches** (cup semi-finals and finals, the last two rounds of a season, your first career match) open with both teams walking out of the tunnel and lining up. Any key or a tap skips it (`src/intro.js`). Not online, and not with "reduce motion" on.
- **Referee**: two computer teams play, and you walk the pitch with the whistle. Click or `Space` to blow, then choose: free kick, penalty or offside, with or without a card. You are marked on every decision, on what you miss and on good advantages (`src/refmode.js`).
- **Practice** on the full pitch or in the cage, with no clock. Face just a keeper, or a keeper and defenders, or be the goalkeeper yourself (`src/sim/keeping.js`): penalties, shots from further out or both keep coming, and it counts what you save. A fresh ball comes back to you when it goes out, and **B** (or *New ball* on touch) gives you one at any time.

## Online

**Find an opponent** pairs you with someone else who is looking for a game, 11v11 or in the cage, one against one, and starts by itself. They get your player name, club and game plan, not your custom kits or names.

Or play with one friend, each on your own device: open **Online**, press *Get a code* and give them the five letters; they type them in and press *Join*. Play **against each other** (each has a team, with computer teammates) or **together** in one team against the computer, on the full pitch or in the cage.

- **Ranks**: winning matches from *Find an opponent* moves you up: Bronze, Silver, Gold, Platinum, Diamond, Legend. You look among people of about your rank for the first 10 seconds, then among everybody. Leaving a match early counts as a loss. The rank is kept in your own browser, as there is no server (`src/ranks.js`).
- **Medals**: finish first, second or third in the Premier Division, the Liga Primera, the FG League or either cup and you get a gold, silver or bronze medal on your profile (`src/medals.js`).
- **Your profile** on that page has your name, favourite club and position (whom you start as), and your results against friends. Your friend sees your name and results. It is kept in your browser.
- **Your own kits** go with you: each of you plays in the name, logo, colours and kits you gave your club on the *Clubs* page, and both of you see them. Playing together, both clubs look the way they do for whoever made the game.
- Both press *Kick off*, and *Start the second half* at half time (after a minute it starts by itself).
- Pausing or opening the tactics stops the match for both, and it goes on once both press *Resume*. Against each other there are 40 seconds of pause time per match in total; when they are used up the match goes on.
- If your friend leaves your game, the computer plays on for them. If the one who made the game leaves, the match is over.
- The two devices talk directly to each other (WebRTC), so each can see the other's internet address. The free public [PeerJS](https://peerjs.com) server only brings them together, and its relay helps when two networks don't let them connect directly. If that service is down, you can't join.

## Saved replays

The big comments (“VOLLEY!”, “ANKLES BROKEN!”) and what the two commentators said show again in replays and are in the saved videos. Press **Save** (F) while a replay runs and it goes to the *Replays* page when it ends: Replay 1, Replay 2 and so on, kept in this browser. Each one is a folder: open it to watch the side view, the one behind the goal and the player's eyes, and download all of them as one ZIP or each one by itself (`FG-19 replay 1 view-side`, `view-goal`, `view-eye`). The files are MP4 in Chrome, Edge and Safari, WebM in browsers that can't record MP4. In Chrome and Edge you can also choose a folder on your computer there, and every replay goes straight into it, in a folder of its own.

*Download the game* on the website saves `FG 19.zip`. Once you have it the button leaves the home page, and it is back as soon as there is a newer version. It unpacks to a folder `FG 19` with the game (`FG19.html`) and a folder `recordings` with the replays you have saved so far, each in its own folder.

## Graphics

In Settings and on the pause screen:

- **High**: glowing lights, sharp shadows and a soft reflection of the sky. **Medium**: faster, without the glow.
- **Shaders** (on or off, with any of these): by day the stands and their roofs throw shadows on the pitch, with sunbeams, soft shade under players and in corners, and deeper colours. They need a graphics card and are off until you turn them on.
- If the graphics card can't keep up, the game draws fewer pixels by itself until it can.
- **Pitch and shirts**: on medium and high slides leave marks, grass gets trodden where most is played, and shirts get muddy when you slide, dive or fall.
- **Crowd**: the fans of whoever scores jump up, with flags and scarves, smoke from flares after a goal (medium and high), and the away fans in a corner of their own.
- **Time of day**: in the light theme a match starts in the afternoon and goes on into the evening, when the floodlights come on. The dark theme is night from the start.
- If your computer can't keep up, the game first smooths edges a little less and then draws fewer pixels, and remembers that for each graphics level.
- **Low (circles)**: simple round people, a round crowd and plain colours, with simple shadows, for slower computers. Kits from a file show on the players here and in ultra low (blocks) too.
- **Ultra low (blocks)**: the whole game is built from plain coloured boxes, for slow computers and phones.
- **Pixel mode**: big square pixels and fewer colours. **Pixel size**, a slider while it is on, sets how big: 2x to 14x, at first what suits your screen. It works with any of the four. Text switches from Source Serif 4 to JetBrains Mono.
- **ASCII mode**: everything written in letters, in colour: the match (`src/render/ascii.js`), badges, shirts, faces and icons (`src/asciiUI.js`), the little map, the tactics pitch, the pie charts and the loading screen. **Letter size**, a slider while it is on, sets how big: smaller ones show more. It takes the place of pixel mode while it is on.
- **Interface size**: menus, texts and buttons from 75% to 150%. Bigger only as far as everything still fits (`src/scale.js`).

## Ball control

The ball sticks to your feet until you kick it or get tackled. **X** keeps it extra tight.

The **touch cam** (a small over-the-shoulder view) pops up when the ball is at your feet but out of your first-person view.

## Light and dark

**Light** mode is an ivory interface, and matches go from a sunny afternoon into the evening; **dark** mode is a slate interface, and every match is at night under floodlights. Pick one in Settings or on the pause screen; **Auto** follows your device.

## Game plan & tactics

Set before kick-off under Team > Game plan (a career has its own, on its Tactics page), or mid-match with **T** (or quick mentality keys **1–5**). Your AI teammates follow it. Save tactics under a name at the top of that page and load them anywhere: in matches, leagues, cups and careers (who takes set pieces is not part of it; cage tactics have a list of their own).

- **Formation:** 4-3-3, 4-4-2, 4-2-3-1, 3-5-2, 5-3-2 (changes roles and positions live)
- **Mentality:** how high the whole block sits, how often players make runs, how keen they are to shoot from range
- **Build-up:** Possession (short and patient), Balanced, Direct (long balls in behind), Counter (break fast after winning it back). It also decides how teammates move and look: Possession players face the ball and come short for it, Direct and Counter players look up the pitch and run in behind
- **Pressing:** stand off, mid block, or high press (with a second presser cutting off the pass)
- **Defensive line** and **width**, and whether wide players cross
- **Captain** (11v11): wears the yellow armband and leads the team out. Team-mates within 15 metres get their energy back a quarter faster. On Automatic it is one of the midfielders, or a centre back in 5-3-2. If the captain goes off, the best player left takes over. In a career a happy captain lifts everybody’s mood after each match, most after a season at the club; one who wants to leave drags it down.
- **Penalties against you**: you are the goalkeeper. Look to a side (or point in your goal in broadcast view) and left-click to dive there; `A`/`D` step along the line to your left and right, and with one of them held you dive to that side. The kicker turns to their corner just before the kick, later on harder levels. Right-click lets your keeper do it alone, and it stays that way until you change it (also in Settings). With touch: push the stick to a side and press Dive.
- **Shoot-outs** (cup matches level at full time): five kicks each, by turns at the same goal, then one each until one side is ahead. Your penalty taker goes first, then the best shots. The dots under the score show every kick.
- **Penalty, free kick and corner takers** (11v11): anyone but the keeper, or Automatic. You can still change it while the ball is waiting to be kicked. Free kicks in your own half go to whoever is near

The AI opponent changes its own plan when it's losing or protecting a lead late on.

## Cards, VAR, injuries and the bench

Fouls can bring yellow and red cards (two yellows are a red), far more often when someone gets hurt; the card shows on the player card. A referee runs along with play, comes over to show the card and points the way of free kicks and penalties (only to be seen: the ball never hits them). A half never ends while an attack is on: close to goal, on a break, after a shot or before a corner the referee waits to see what comes of it. VAR looks again at possible penalties, red cards, tight offsides, and offsides or fouls on the way to a goal, and play waits as long after a check as before any set piece. An arrow always points to the ball, also when it is out of view. A very hard challenge or worn-out legs can hurt someone, and after each injury in a match the next one takes a harder hit: both halve all their stats, a knock for 40 seconds and an injury until you change them, and an injury also costs them the next league match. After the 40 seconds the medic runs on, sees to them in a quiet moment, and they are fit again. A red cross shows who is hurt, on both teams. A red card costs two. VAR and injuries can be turned off on the Play screen (or while paused) for normal matches; the league always has both. The Tactics panel opens before every match, at half time and with **T**: it shows your team on a pitch, each in their position. Drag a player anywhere to change where they play (it stays for your next matches; **Reset positions** or a formation button undoes it). The Game plan screen has your 11v11 team and your cage five. Pick two players, or drop one on another, to swap them, and make up to five substitutions; the subs stand next to the pitch, there, on the Game plan screen and on the Tactics page of a career. If you leave a match, your team stays locked until you finish or forfeit it: no swaps, transfers or new tactics in between. In the cage there are no cards and changes are unlimited.

With a mouse, passes, lobs and shots go exactly where you point, and the line shows the ball's real path. At full time you see who scored, who set it up and who was booked; click a name to watch it again.

After a foul, or when the ball goes behind, play runs on for a moment before the ball is put down. **Labels on the goals and halves** in Settings turns the tags over the goals and the names on the minimap off. There are four difficulties: Amateur, Normal, Pro and World class. **Opponent keeper** has the same four levels of its own, apart from the rest of their team.

## Sound and music

**Meme sounds** in Settings: turn them on and the match looks sillier (`src/fun.js`: other celebrations, falls, shouts and commentary, dancing during VAR checks; how it plays stays the same), and hard, low and lofted kicks (charging and letting go, each its own), goals, misses, saves, tackles, broken ankles, the post, cards, VAR, a win and more each have a sound, and you can give any of them your own files or links to sounds (a direct link, or a myinstants page). Most sites only let the game play a linked sound, not copy it: those need internet and aren't in recordings. Yours are kept in your browser and never sent anywhere. Replays and recordings have the meme sounds too. Whoever scores celebrates, in 16 ways: a knee slide, a backflip, a spin in the air, a dance, the robot, press-ups, a bow and more, a different one each time. Their team runs to them, the other one holds its head, and the replay shows it from close by. Goals, volleys, saves and misses each have their shout across the screen, and in first person the match slows down for a moment when you change players. The home crowd sings English songs in the Premier Division, Spanish ones in Liga Primera and both in the FG League. The cage has a samba. Music, effects, your playlist and the meme sounds each have a slider. **Your playlist** in Settings plays your own MP3, M4A and MP4 files in the menus, in matches or both, shuffled or one song on repeat, starting with the one you heard last; drag a song by its handle to change the order; they are kept in your browser and never sent anywhere.

**Meme songs** are a second playlist, under *Settings, Memes*, with the same list, shuffle, repeat and order, and a switch to turn them off. They play behind your matches; *Settings, Sound* chooses what plays in matches (meme songs, your playlist or only the stadium) and in the menus, and how loud. Your own take the place of the game's four, and a button puts those back. The four that come with the game are CC0, from OpenGameArt: see `sounds/README.md`.

## Under the hood

- `src/sim/` is the whole match as plain JavaScript with no rendering, so it runs headless in Node:
  - `ball.js`: gravity, quadratic drag, Magnus effect (curl, dip, float), bounce/spin interaction, posts and crossbar, nets, advertising boards; a trajectory solver so the ball goes where the crosshair points
  - `player.js`: acceleration/braking, turning, sprint and stamina, jumps, slides, keeper dives
  - `match.js`: dribbling, first touch, tackles and fouls, keeper saves, offside, throw-ins, corners, goal kicks, free kicks, penalties, halves
  - `shootout.js`: the penalty shoot-out, in matches and for ties nobody plays
  - `squads.js`: the players of the big leagues and the two below them (December 2026), their names, hair and skin; `squadsBefore.js`: the ones before, for careers that began with them
  - `teams.js`: the clubs, one line each, their grounds, their home and away kits, and who changes when the colours are alike
  - `league.js`: fixtures, results, table and scorers for a season; `headlines.js`: what the papers write about it
  - `places.js`: who plays where in each formation
  - `ai.js` / `tactics.js`: team shape, pressing, passing choices, runs, goalkeeping, set pieces, game plans
- `src/net/`: playing online. The match runs in the browser of the one who made the game (`host.js`); the friend's browser shows a copy (`guest.js`) in which their own player moves at once and the rest follows. `link.js` connects the two.
- `src/loadingScene.js`, `src/loading.js`: the loading screen, while the page comes in and before matches: its picture and tips, and when it shows
- `src/keys.js`: your own keys, turned into the ones the game knows
- `src/render/`: Three.js stadium, players and animation. `src/controller.js`: first-person and broadcast controls.
- `sounds/`: recordings of real crowds and the game's own ball, boot, net and whistle sounds; [sounds/README.md](sounds/README.md) has the sources and licences. `src/audio.js` plays them from where they happen on the pitch.
- `vendor/`: Three.js r188 and its post-processing add-ons (bloom), MIT licensed, vendored so the game needs no CDN.
- `index.html`: the whole game packed into one file. It is the website, and also runs when you download it and open it, no server or connection needed. Don't edit it: change `game.html` (the page), `style.css` or `src/`, then `npm run single` makes it again (`single.mjs`; the tests fail if it is an old one). While you work, `npm start` and open `/game.html` to play straight from the source files.

```bash
npm test   # runs full AI-vs-AI matches and the tactics checks headlessly
```

## Deploying to GitHub Pages

GitHub Pages serves the root of `main`. Work here, on `source`, then put the result on `main`:

```bash
npm run single && npm test
git worktree add ../site main
cp index.html ../site/ && cp README.main.md ../site/README.md   # a checkout of main: then commit and push there
```

Never merge `main` into this branch or this branch into `main`: `main` has none of these files. The `Tests` workflow runs `npm test` on every push here.
