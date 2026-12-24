// What is shouted and said with the meme sounds on, next to the usual words of
// shouts.js and lines.js. In the commentary: {p} the player, {q} the other one, {t}
// their own side, {o} the opponents, {s} the score, {n} a number.
export const SHOUTS = {
  goal: ['ABSOLUTE CINEMA!', 'COOKED!', 'TOO EASY!', 'LET THEM COOK!', 'EMOTIONAL DAMAGE!', 'CERTIFIED BANGER!', 'KEEPER.EXE STOPPED', 'SHEEESH!', 'RENT FREE IN THE NET!', 'BIG W!'],
  far: ['FROM ANOTHER POSTCODE!', 'SENT FROM MY COUCH!', 'NASA IS TRACKING IT!'],
  corner: ['TOP BINS, NO CAP!', 'DUSTED THE CORNER!'],
  header: ['BIG BRAIN GOAL!', 'USED THEIR HEAD!'],
  volley: ['ANIME GOAL!', 'FINAL BOSS VOLLEY!'],
  freekick: ['WALL? WHAT WALL?', 'AIMBOT!'],
  penalty: ['FREE GOAL DAY!', 'EASY MONEY!'],
  hattrick: ['THREE? LEAVE SOME!', 'HAT-TRICK! CALL THE POLICE!'],
  own: ['WRONG GOAL, CHIEF', 'TASK FAILED SUCCESSFULLY', 'DOUBLE AGENT!'],
  close: ['SO CLOSE, SO COOKED', 'PAIN.', 'THE POST BLINKED FIRST', 'ALMOST CONTENT'],
  wide: ['SKILL ISSUE', 'BRUH.', 'LAG?', 'AIM ASSIST OFF', 'WHO GAVE THEM BOOTS?'],
  far_off: ['BALL LEFT THE CHAT', 'HIT A PIGEON', 'THAT’S A FIELD GOAL', 'HOUSTON, WE HAVE A BALL', 'SOMEBODY’S WINDOW IS GONE'],
  save: ['NOT TODAY!', 'ACCESS DENIED!', 'NOPE!', 'GET THAT OUT OF HERE!', 'CAT REFLEXES!'],
  held: ['YOINK!', 'MINE NOW', 'THANKS FOR THE BALL'],
  post: ['BONK!', 'POST: 1, YOU: 0', 'METAL PIPE MOMENT'],
  ankles: ['ANKLES: DELETED!', 'SENT TO THE SHOP!', 'LEGS LEFT THE CHAT!', 'CALL AN AMBULANCE!', 'ANKLES ON BACKORDER!'],
  broken: ['YOU GOT COOKED', 'YOUR ANKLES RESIGNED', 'FLOOR INSPECTION', 'YOU FELL FOR IT'],
  yellow: ['Yellow card. This isn’t wrestling', 'Yellow card. Naughty corner', 'Yellow card. Calm down, champ'],
  red: ['Red card: sent off. Straight to jail', 'Red card: sent off. Touch grass elsewhere', 'Red card: sent off. Game over'],
  check: ['Zooming in 400%: ', 'Asking a friend: ', 'Loading: ', 'Hold my coffee: '],
};
/** After the match, by how it went: won big, won, level, lost, lost big. */
export const ENDINGS = [['They got cooked', 'Total domination'], ['Big W', 'Too easy'], ['Mid', 'Nobody won, everybody lost'], ['Skill issue', 'Big L'], ['Emotional damage', 'Absolutely cooked']];

export const SILLY_LINES = {
  start: {
    good: ['Chat, is this real? It’s {t} against {o}!', '{t} woke up and chose violence.', 'Loading {o}’s defence… not found.', 'Main character energy from {t} today.'],
    bad: ['{o} downloaded football this morning.', 'I bet my sandwich on {t}. It’s a good sandwich.', 'My cat could manage {o}.', 'No thoughts, only {t}.'],
  },
  goal: {
    good: ['{p} said “watch this”, and it worked!', '{p} is not human. Check for batteries!', 'Delete the other team! {s}!', '{p} pressed all the buttons at once! {s}!', 'That keeper has been uninstalled!', '{p} ate and left no crumbs!', 'Somebody clip that! {s}!', 'NPC defending, main character finishing. {p}!'],
    bad: ['Our defence is on airplane mode. {s}.', 'The keeper dived into last week.', 'I’ve seen better defending from traffic cones.', 'Ctrl + Z. Ctrl + Z!', 'We got jump-scared by {p}.', 'I’m telling everyone it was lag.', 'Defenders were buffering. {s}.', 'I want to speak to the manager. Ours.'],
  },
  own: { good: ['A gift! And it isn’t even my birthday!', 'Our best striker plays for them!'], bad: ['Right idea. Wrong goal.', 'One job. One. And a direction.'] },
  miss: {
    good: ['That ball has its own postcode now.', 'A pilot just waved at it.', '{p} aimed at the moon, and it’s close.', 'Somebody’s dog has a new ball.'],
    bad: ['It’s the boots. It’s always the boots.', 'The wind did that. What wind? Shh.', '{p} was aiming for the snack bar. Bullseye.', 'We don’t talk about that one.'],
  },
  close: { good: ['My soul left and came back.', 'The post is on our payroll.'], bad: ['One more push-up and that’s in.', 'The goal moved. I saw it.'] },
  post: { good: ['BONK. Lovely sound.', 'The post wants a pay rise.'], bad: ['Who put that there?!', 'Sue the post.'] },
  save: { good: ['{q} has eight arms. I counted.', 'Octopus mode for {q}!', '{q} said “nope”.', 'Return to sender!'], bad: ['Is {q} allowed to be that wide?', 'Check {q}’s gloves for magnets.', 'Turn {q} off, please.', 'Boss fight. Again.'] },
  shot: { good: ['{p} chose chaos!', '{p} sends it!'], bad: ['Duck!', 'Oh no no no no.'] },
  tackle: { good: ['Yoink! Thank you, {q}.', '{p} took the ball and the lunch money.'], bad: ['{q} got pickpocketed.', 'Somebody help {q}. Emotionally.'] },
  slide: { good: ['{p} mowed the lawn and won the ball!', 'Lawnmower {p} strikes again!'], bad: ['That slide needs a licence.', '{q} just met the floor.'] },
  ankles: {
    good: ['{q} went to buy milk and never came back!', '{p} sent {q} to the shadow realm!', 'Lost: two ankles. Owner: {q}.', '{q} is now part of the pitch!'],
    bad: ['{q} is testing the grass. Very thorough.', 'Get up, {q}. People are filming.', '{q} tripped over the Wi-Fi.', 'Somebody unfold {q}.'],
  },
  dance: { good: ['{n} in a row! {p} is running a dance school!', 'That’s {n}! Leave some ankles for the others!'], bad: ['{n} of us on the floor. It’s a sleepover.', 'We’re out of ankles.'] },
  yellow: { good: ['Yellow! That’s going in the family album.', 'Naughty step for {q}.'], bad: ['That was only a hug!', 'Football is a contact sport. So is hugging.'] },
  red: { good: ['Straight to jail!', '{q} gets an early shower. And a long think.'], bad: ['Banned from the server.', 'See you next season, {q}.'] },
  penalty: { good: ['Free real estate!', 'I would like to thank the referee.'], bad: ['Scripted! I’ve read the script!', 'The ref has lost the glasses again.'] },
  offside: { good: ['Parked in our kitchen, that one.', 'Offside by a haircut.'], bad: ['Offside by an eyelash!', 'Not offside. Early. Punctual!'] },
  var: { good: ['Get the good telescope.', 'Plot twist incoming.'], bad: ['Oh great, a movie.', 'They’re watching cat videos in there.'] },
  disallowed: { good: ['Task failed successfully!', 'Refund approved!'], bad: ['Give it back! It was ours!', 'They deleted our goal. From the cloud.'] },
  half_up: { good: ['{s}. Screenshot that.', 'Half time, full vibes.'], bad: ['Half time. I’m eating my feelings.', 'Have we tried turning them off and on?'] },
  half_level: { good: ['Level. Mid. Snacks.', 'Part two had better have a budget.'], bad: ['I blinked for 45 minutes and missed nothing.', 'Level. The pies are winning.'] },
  full_up: { good: ['GG! {s}! No rematch!', '{o} got cooked, plated and served. {s}.', 'W. Massive W.'], bad: ['We didn’t lose. We ran out of time.', '{s}. I’m muting everybody.', 'L. I’ll be in the car.'] },
  full_level: { good: ['{s}. A tie. Like the one I never wear.', 'Everybody gets a medal. A small one.'], bad: ['{s}. Mid against mid.', 'Two hours of my life. Gone.'] },
  hold: { good: ['Pass, pass, pass. It’s a screensaver!', '{t} have the ball on a subscription.'], bad: ['Can we have a turn? Please?', 'I’ve learned to knit since we last had it.'] },
  level: { good: ['{t} are cooking. Slowly. On a low heat.', 'Something will happen. Any year now.'], bad: ['My phone is at 3%, and so is our attack.', 'I’ve named all the corner flags.'] },
  lead: { good: ['Winning is my cardio.', 'I’m not saying we’re the best. The score is.'], bad: ['It’s fine. Everything is fine. {s}.', 'Phase one of the plan: lose a bit.'] },
  attack: { good: ['Here comes trouble! Hello, trouble!', '{p} is speedrunning this!'], bad: ['Doors! Close the doors!', 'Why is nobody guarding {p}? HELLO?'] },
  tired: { good: ['{q} is running on fumes and biscuits.', '{q} needs a nap.'], bad: ['Battery low: {q}.', 'Somebody plug {q} in.'] },
};
