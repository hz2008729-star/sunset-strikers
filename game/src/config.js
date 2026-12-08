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
  /** A pass is paced to its distance: short passes stay gentle, long ones are driven. */
  passMinSpeed: 470,
  passMaxSpeed: 730,
  shotMinSpeed: 430,
  shotMaxSpeed: 980,
  /** Free-ball slowdown, per second (exponential). */
  friction: 1.5,
  captureRadius: 22,
  trailLength: 14,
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
  /** While charging a shot the carrier slows to this fraction of normal pace. */
  chargeSlowdown: 0.72,
  /** Acceleration of the player-controlled runner (px/s^2): turns are quick but not instant. */
  accel: 2100,
  dribbleAccel: 1500,
  /** Distance from goal inside which the AI starts thinking about shooting. */
  shootRange: 330,
};

/** The four original clubs. `pattern` is how the trim colour is worn over the shirt:
 *  a diagonal sash, horizontal hoops, vertical stripes, or plain. `gk` is the keeper's
 *  distinct shirt, so a diving keeper never blends into his own back line. */
export const TEAMS = [
  { name: 'Ember FC', short: 'EMBER', shirt: '#ff7a1a', trim: '#fff3e0', shorts: '#7a2d00', pattern: 'sash', gk: '#f2e33c' },
  { name: 'Tide FC', short: 'TIDE', shirt: '#1f8fff', trim: '#dff1ff', shorts: '#0b2f5e', pattern: 'hoops', gk: '#ff6ec7' },
  { name: 'Comet FC', short: 'COMET', shirt: '#7b2ff7', trim: '#ffe95c', shorts: '#2a0a4a', pattern: 'stripes', gk: '#3ce88a' },
  { name: 'Grove FC', short: 'GROVE', shirt: '#f5f2ea', trim: '#0e7a4f', shorts: '#0e7a4f', pattern: 'stripes', gk: '#ff8a3c' },
];
export const HOME = TEAMS[0];
export const AWAY = TEAMS[1];

/** Title-screen settings the player can cycle: a one-off match or the three-round cup,
 *  and the sky the match is played under (render-only, the rules never change). */
export const MODES = ['match', 'cup'];
export const VENUES = ['sunset', 'night', 'rain'];
export const VENUE_LABEL = { sunset: 'GOLDEN HOUR', night: 'FLOODLIT NIGHT', rain: 'RAINY NIGHT' };
export const CUP_ROUNDS = ['QUARTER-FINAL', 'SEMI-FINAL', 'THE FINAL'];

export const DIFFICULTY = {
  // Beyond raw pace: `reaction` is how stale the opponents' picture of the ball is (seconds of
  // tracking lag), `err` scales their pass inaccuracy, `pressers` how many opponents close the
  // carrier down at once, and `marking` how tightly the rest cut passing lanes and track men.
  amateur: { label: 'Amateur', oppSpeed: 0.86, press: 0.55, keeper: 0.55, shoot: 0.55, pressers: 1, reaction: 0.26, err: 1.5, marking: 0.3 },
  pro: { label: 'Pro', oppSpeed: 1.02, press: 1.0, keeper: 1.0, shoot: 1.0, pressers: 1, reaction: 0.13, err: 1.0, marking: 0.6 },
  legend: { label: 'Legend', oppSpeed: 1.1, press: 1.25, keeper: 1.22, shoot: 1.15, pressers: 2, reaction: 0.09, err: 0.7, marking: 0.9 },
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
