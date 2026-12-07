// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. Goals sit on its left and right edges. */
export const PITCH = { x: 70, y: 70, width: 1140, height: 580 };
export const PITCH_CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };
/** Goal mouth height, centred on the pitch's middle line. */
export const GOAL_MOUTH = 170;
export const GOAL_DEPTH = 26;

export const STEP = 1 / 60;

/** A match lasts two minutes of playing time (the clock pauses for kick-offs and goals). */
export const MATCH_LENGTH = 120;

export const BALL = {
  radius: 7,
  /** Pixels a pass travels a second at release; a shot goes faster with charge. */
  passSpeed: 560,
  shotMinSpeed: 430,
  shotMaxSpeed: 980,
  /** Free-ball slowdown, per second (exponential). */
  friction: 1.5,
  captureRadius: 22,
  trailLength: 10,
};

export const PLAYER = {
  radius: 13,
  speed: 235,
  sprintSpeed: 312,
  goalkeeperSpeed: 252,
  dribbleSpeed: 232,
  sprintDrain: 34,
  staminaRegen: 22,
  staminaMax: 100,
  /** Seconds a carrier keeps the ball safe right after receiving it. */
  shieldTime: 0.35,
  /** Seconds an opponent must stay tight on the carrier to win the ball. */
  tackleTime: 0.5,
  /** How long holding Space takes to reach a full-power shot. */
  chargeTime: 0.9,
  /** Distance from goal inside which the AI starts thinking about shooting. */
  shootRange: 330,
};

export const HOME = { name: 'Ember FC', short: 'EMBER', shirt: '#ff7a1a', trim: '#fff3e0', shorts: '#7a2d00' };
export const AWAY = { name: 'Tide FC', short: 'TIDE', shirt: '#1f8fff', trim: '#dff1ff', shorts: '#0b2f5e' };

export const DIFFICULTY = {
  amateur: { label: 'Amateur', oppSpeed: 0.82, press: 0.55, keeper: 0.55, shoot: 0.55 },
  pro: { label: 'Pro', oppSpeed: 1.0, press: 1.0, keeper: 1.0, shoot: 1.0 },
  legend: { label: 'Legend', oppSpeed: 1.16, press: 1.35, keeper: 1.3, shoot: 1.25 },
};
export const DIFFICULTY_ORDER = ['amateur', 'pro', 'legend'];

export const PALETTE = {
  backdrop: '#0a1a12',
  stand: '#12291c',
  stripeA: '#2f9e4f',
  stripeB: '#2a8f47',
  line: 'rgba(255,255,255,0.92)',
  goalFrame: '#f5f5f5',
  goalNet: 'rgba(255,255,255,0.35)',
  ball: '#ffffff',
  ballMark: '#1c1c1c',
  hud: 'rgba(8, 20, 14, 0.88)',
  hudText: '#f4f7f2',
  hudMuted: '#a9c2b2',
  accent: '#ffc93c',
  panel: 'rgba(10, 26, 18, 0.94)',
  panelEdge: '#2f9e4f',
  text: '#f4f7f2',
  muted: '#a9c2b2',
  danger: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.last-result';
