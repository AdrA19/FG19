// Real-world football dimensions in metres. x runs along the pitch length,
// z across its width, y is up.
export const PITCH_L = 105;
export const PITCH_W = 68;
export const HALF_L = PITCH_L / 2;
export const HALF_W = PITCH_W / 2;
export const GOAL_W = 7.32;
export const GOAL_H = 2.44;
export const GOAL_DEPTH = 2.2;
export const POST_R = 0.06;
export const BOX_DEPTH = 16.5;
export const BOX_W = 40.32;
export const SIX_DEPTH = 5.5;
export const SIX_W = 18.32;
export const CIRCLE_R = 9.15;
export const PEN_SPOT = 11;
// Advertising boards: the ball bounces off them, so it never rolls away forever.
export const BOARD_X = HALF_L + 5;
export const BOARD_Z = HALF_W + 4;

export const G = 9.81;
export const BALL_R = 0.11;
export const BALL_MASS = 0.43;
// Quadratic air drag coefficient: 0.5 * rho * Cd * A / m
export const BALL_DRAG = 0.5 * 1.2 * 0.25 * Math.PI * BALL_R * BALL_R / BALL_MASS;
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
