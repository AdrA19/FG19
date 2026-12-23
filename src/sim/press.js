// Press talks in a career: a short question after some matches. What you say
// moves the board, the players, the one it is about, or how you are seen.
// when: 'won', 'drew', 'lost' or 'any'; about: needs one of your players.
// a: [what you can say, what it does, what comes of it].
export const PRESS = [
  { when: 'won', q: (x) => `A fine win over ${x.foe}. Can you win the league?`, a: [
    ['Yes. We are good enough.', { team: 4, board: 3 }, 'The players like that. Now the board expects it too.'],
    ['One match at a time.', { team: 1, board: 1 }, 'A safe answer. Nobody minds.'],
    ['No, we were lucky today.', { team: -4, board: -2 }, 'The players wanted to hear something else.']] },
  { when: 'won', about: true, q: (x) => `${x.star} was excellent. How good can they become?`, a: [
    ['The best in the league.', { star: 12, team: -1 }, 'They are delighted. One or two others are jealous.'],
    ['The whole team did it.', { team: 3, star: -2 }, 'The team likes that.'],
    ['They still have a lot to learn.', { star: -8 }, 'They did not enjoy reading that.']] },
  { when: 'lost', q: (x) => `You lost to ${x.foe}. Whose fault was it?`, a: [
    ['Mine. I picked the team.', { team: 5, board: -2 }, 'The players respect that. The board raises an eyebrow.'],
    ['The players were not good enough.', { team: -7, board: 2 }, 'It is very quiet in the dressing room.'],
    ['The referee’s.', { rep: -0.2, team: 2 }, 'The players agree. The papers laugh.']] },
  { when: 'lost', q: () => 'Are you worried about your job?', a: [
    ['Not at all. We will turn this round.', { board: 3, team: 2 }, 'The board likes your confidence.'],
    ['Every manager should be.', { board: -1 }, 'An honest answer.'],
    ['Ask the board.', { board: -5 }, 'The board reads the papers as well.']] },
  { when: 'drew', q: (x) => `A point against ${x.foe}. Happy with that?`, a: [
    ['Yes, a good point.', { team: 2, board: -1 }, 'The players nod. The board wanted more.'],
    ['No, we should have won.', { team: -2, board: 3 }, 'The board likes to hear that.'],
    ['Ask me in May.', {}, 'Nobody is any wiser.']] },
  { when: 'any', about: true, bench: true, q: (x) => `${x.star} hardly plays. Is there a place for them?`, a: [
    ['Their time will come.', { star: 14 }, 'They feel better about it.'],
    ['They have to earn it.', { star: -4, team: 2 }, 'The ones who play agree.'],
    ['They can leave if they want.', { star: -20, board: 1 }, 'That will not make them happier.']] },
  { when: 'any', q: () => 'Will there be new signings?', a: [
    ['Yes, big ones.', { rep: 0.3, team: -2 }, 'People are talking about your club. Some players fear for their place.'],
    ['I believe in this squad.', { team: 5 }, 'The squad is pleased.'],
    ['Only if the money is right.', { board: 3 }, 'The board likes a careful manager.']] },
  { when: 'any', q: () => 'What do you say to the fans?', a: [
    ['You are the best in the country.', { rep: 0.2, team: 2 }, 'They sing your name.'],
    ['Be patient with us.', { board: 1 }, 'Most of them will be.'],
    ['Sing louder!', { team: 3, rep: -0.1 }, 'Some do.']] },
];
