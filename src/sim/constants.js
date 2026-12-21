// Real-world football dimensions in metres. x runs along the pitch length,
// z across its width, y is up.
//
// The pitch depends on the arena. These are live bindings: setArena() changes
// them and every module that imports them sees the new values.
const ARENAS = {
  full: {
    L: 105, W: 68, goalW: 7.32, goalH: 2.44, goalDepth: 2.2, boxDepth: 16.5, boxW: 40.32, circle: 9.15, pen: 11,
    wall: 9.15, boards: [5, 4], run: [4, 3], scale: 1, shoot: 1,
  },
  // Small court inside a mesh cage: the ball never goes out of play.
  cage: {
    L: 40, W: 24, goalW: 4, goalH: 2.2, goalDepth: 1.2, boxDepth: 6, boxW: 11, circle: 3, pen: 7,
    wall: 3, boards: [0, 0], run: [-0.4, -0.4], scale: 0.38, shoot: 0.58,
  },
};
export let ARENA, HALF_L, HALF_W, GOAL_W, GOAL_H, GOAL_DEPTH, BOX_DEPTH, BOX_W, CIRCLE_R, PEN_SPOT;
export let FK_DIST; // how far opponents stand from a free kick
export let BOARD_X, BOARD_Z; // walls: the ball bounces off them
export let RUN_X, RUN_Z; // how far players can go
export let SCALE; // AI distances are tuned for the full pitch and scaled by this
export let SHOOT_SCALE; // same, for shooting range
export function setArena(name = 'full') {
  const a = ARENAS[name];
  ARENA = name;
  HALF_L = a.L / 2; HALF_W = a.W / 2;
  GOAL_W = a.goalW; GOAL_H = a.goalH; GOAL_DEPTH = a.goalDepth;
  BOX_DEPTH = a.boxDepth; BOX_W = a.boxW; CIRCLE_R = a.circle; PEN_SPOT = a.pen; FK_DIST = a.wall;
  BOARD_X = HALF_L + a.boards[0]; BOARD_Z = HALF_W + a.boards[1];
  RUN_X = HALF_L + a.run[0]; RUN_Z = HALF_W + a.run[1];
  SCALE = a.scale; SHOOT_SCALE = a.shoot;
}
setArena('full');
export const POST_R = 0.06;
export const SIX_DEPTH = 5.5;
export const SIX_W = 18.32;
export const CAGE_H = 5; // height of the cage's roof net

export const G = 9.81;
export const BALL_R = 0.14; // a little larger than life, so it reads well on screen
export const BALL_MASS = 0.43;
// Quadratic air drag coefficient: 0.5 * rho * Cd * A / m
export const BALL_DRAG = 0.5 * 1.2 * 0.25 * Math.PI * 0.11 * 0.11 / BALL_MASS; // real ball size: flight stays true
// Magnus acceleration = MAGNUS * (spin x velocity)
export const BALL_MAGNUS = 0.0035;
export const BALL_RESTITUTION = 0.58;
export const BALL_ROLL_DECEL = 1.1; // m/s^2 rolling resistance on grass
export const POST_RESTITUTION = 0.72;

export const PLAYER_R = 0.38;
export const HEAD_H = 1.72;
export const JOG_SPEED = 5.4;
export const SPRINT_SPEED = 8.1;
export const DRIBBLE_FACTOR = 0.92;

export const SIM_DT = 1 / 120;
