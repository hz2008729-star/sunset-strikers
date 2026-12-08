// The game's rules and state, with no drawing and no browser in it: two teams of five, the ball,
// kick-offs, goals, saves, stamina, the clock and the full-time whistle. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react (sounds, commentary)
// without the world knowing about screens or sound. Nothing here allocates after createWorld.
import {
  BALL, DIFFICULTY, GOAL_DEPTH, GOAL_MOUTH, MATCH_LENGTH, PITCH, PITCH_CENTRE,
  PLAYER, STEP, TEAMS,
} from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_SAVE = 2;
export const EVENT_SHOT = 4;
export const EVENT_PASS = 8;
export const EVENT_OUT = 16;
export const EVENT_KICKOFF = 32;
export const EVENT_FULLTIME = 64;
export const EVENT_POST = 128;

const TEAM_HOME = 0;
const TEAM_AWAY = 1;

/** Formation anchors as fractions of the pitch (home attacks right; away mirrors them). */
const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.5 },
  { role: 'DF', x: 0.22, y: 0.26 },
  { role: 'DF', x: 0.22, y: 0.74 },
  { role: 'FW', x: 0.42, y: 0.34 },
  { role: 'FW', x: 0.42, y: 0.66 },
];

const CONFETTI_COLORS = ['#ffc93c', '#ff7a1a', '#ffffff', '#1f8fff', '#ff5a4e', '#7dff9e'];

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random, difficultyKey) {
  let difficulty = DIFFICULTY[difficultyKey] ?? DIFFICULTY.pro;

  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      const spot = FORMATION[index];
      players.push({
        team, role: spot.role, num: index + 1,
        anchorX: spot.x, anchorY: spot.y,
        x: 0, y: 0, vx: 0, vy: 0, faceX: team === TEAM_HOME ? 1 : -1, faceY: 0,
        stamina: PLAYER.staminaMax, shield: 0, pressTime: 0, runPhase: random() * 6,
        sprinting: false, controlled: false, diving: false, diveError: 0, saveCooldown: 0,
      });
    }
  }

  const ball = { x: 0, y: 0, vx: 0, vy: 0, z: 0, owner: -1, lastTouch: TEAM_HOME, passTarget: -1, passFrom: -1, passedAt: 0, trail: [], angle: 0, spin: 0 };
  for (let index = 0; index < BALL.trailLength; index += 1) ball.trail.push({ x: 0, y: 0 });

  const state = {
    players, ball,
    score: [0, 0],
    clock: MATCH_LENGTH,
    phase: 'countdown', // countdown | play | goal | out | over
    phaseTime: 0,
    kickoffTeam: TEAM_HOME,
    difficultyKey: difficultyKey ?? 'pro',
    controlledIndex: 3,
    charge: 0,
    commentary: { text: '', color: '#ffffff', ttl: 0 },
    confetti: [],
    shake: 0,
    goalBanner: 0,
    goalTeam: -1,
    crowdWave: 0,
    outTeam: -1,
    stats: { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], saves: [0, 0], possession: [0, 0] },
    elapsed: 0,
    switchTimer: 0,
    // The opponents' lagged picture of the ball (their reaction time lives here), and the
    // shooter's current aim offset from the goal centre, for the renderer's aim guide.
    lagX: PITCH_CENTRE.x,
    lagY: PITCH_CENTRE.y,
    aimOffsetY: 0,
    // Presentation choices from the title screen: which clubs are playing (indices into
    // TEAMS), a one-off match or the cup, and the sky. The cup bookkeeping itself lives
    // with the caller; the world only carries it so the renderer can show it.
    teams: [0, 1],
    mode: 'match',
    venue: 'sunset',
    cupInfo: null,
    lateNote: false,
  };

  function teamShort(team) {
    return TEAMS[state.teams[team]].short;
  }

  function teamName(team) {
    return TEAMS[state.teams[team]].name;
  }

  /** Pick the two clubs. The away club is never the home club. */
  function setTeams(homeIndex, awayIndex) {
    if (TEAMS[homeIndex]) state.teams[0] = homeIndex;
    if (TEAMS[awayIndex] && awayIndex !== state.teams[0]) state.teams[1] = awayIndex;
  }

  function setCommentary(text, color, ttl) {
    state.commentary.text = text;
    state.commentary.color = color ?? '#ffffff';
    state.commentary.ttl = ttl ?? 2.4;
  }

  function placePlayers(kickoffTeam) {
    for (const player of players) {
      const attackingRight = player.team === TEAM_HOME;
      const fx = attackingRight ? player.anchorX : 1 - player.anchorX;
      player.x = PITCH.x + fx * PITCH.width;
      player.y = PITCH.y + player.anchorY * PITCH.height;
      player.vx = 0;
      player.vy = 0;
      player.faceX = attackingRight ? 1 : -1;
      player.faceY = 0;
      player.shield = 0;
      player.pressTime = 0;
      player.stamina = PLAYER.staminaMax;
    }
    // The kick-off forward stands on the ball at the centre spot, shielded long enough
    // to play out rather than lose it at once.
    const forward = players[kickoffTeam * 5 + 3];
    forward.x = PITCH_CENTRE.x + (kickoffTeam === TEAM_HOME ? -26 : 26);
    forward.y = PITCH_CENTRE.y;
    forward.shield = 1.0;
    ball.x = PITCH_CENTRE.x;
    ball.y = PITCH_CENTRE.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.owner = kickoffTeam * 5 + 3;
    ball.lastTouch = kickoffTeam;
    ball.passTarget = -1;
    ball.spin = 0;
    state.lagX = ball.x;
    state.lagY = ball.y;
    for (const point of ball.trail) {
      point.x = ball.x;
      point.y = ball.y;
    }
  }

  function reset() {
    state.score = [0, 0];
    state.clock = MATCH_LENGTH;
    state.phase = 'countdown';
    state.phaseTime = 0;
    state.kickoffTeam = TEAM_HOME;
    state.stats = { shots: [0, 0], onTarget: [0, 0], passes: [0, 0], saves: [0, 0], possession: [0, 0] };
    state.confetti = [];
    state.shake = 0;
    state.goalBanner = 0;
    state.goalTeam = -1;
    state.crowdWave = 0;
    state.charge = 0;
    state.elapsed = 0;
    state.commentary = { text: '', color: '#ffffff', ttl: 0 };
    state.lateNote = false;
    placePlayers(TEAM_HOME);
    state.controlledIndex = 3;
    players[3].controlled = true;
    setCommentary(`Kick-off! ${teamName(TEAM_HOME)} start us off.`, '#ffc93c', 3);
  }

  function setDifficulty(key) {
    if (DIFFICULTY[key]) {
      difficulty = DIFFICULTY[key];
      state.difficultyKey = key;
    }
  }

  function teamOf(playerIndex) {
    return players[playerIndex].team;
  }

  function goalLineX(team) {
    return team === TEAM_HOME ? PITCH.x + PITCH.width : PITCH.x;
  }

  function ownGoalX(player) {
    return player.team === TEAM_HOME ? PITCH.x : PITCH.x + PITCH.width;
  }

  function attackDirection(player) {
    return player.team === TEAM_HOME ? 1 : -1;
  }

  function nearestPlayerToBall(team, excludeIndex) {
    let best = -1;
    let bestDistance = Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (team !== -1 && player.team !== team) continue;
      if (index === excludeIndex) continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = index;
      }
    }
    return best;
  }

  /** Pick the best team-mate to receive a pass aimed at (tx, ty). */
  function chooseReceiver(fromIndex, tx, ty) {
    const from = players[fromIndex];
    const aimX = tx - from.x;
    const aimY = ty - from.y;
    const aimLength = Math.hypot(aimX, aimY) || 1;
    let best = -1;
    let bestScore = -Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const mate = players[index];
      if (mate.team !== from.team || index === fromIndex) continue;
      const dx = mate.x - from.x;
      const dy = mate.y - from.y;
      const length = Math.hypot(dx, dy) || 1;
      const alignment = (dx * aimX + dy * aimY) / (length * aimLength);
      // No hard cut-off: a pass backwards to an open team-mate is still a pass, it just
      // scores lower than one up the pitch.
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team === from.team) continue;
        nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
      }
      const score = alignment * 2 + Math.min(nearestFoe, 260) / 260 - length / 1400;
      if (score > bestScore) {
        bestScore = score;
        best = index;
      }
    }
    return best;
  }

  function moveToward(player, tx, ty, speed, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const length = Math.hypot(dx, dy);
    if (length < 2) {
      player.vx = 0;
      player.vy = 0;
      return;
    }
    const nx = dx / length;
    const ny = dy / length;
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.faceX = nx;
    player.faceY = ny;
    player.runPhase += (speed * dt) / 14;
  }

  function clampToPitch(player) {
    player.x = clamp(player.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  }

  /** Bodies cannot share a spot: push overlapping players apart so no two ever merge. */
  function separatePlayers() {
    const min = PLAYER.radius * 2;
    for (let a = 0; a < players.length; a += 1) {
      for (let b = a + 1; b < players.length; b += 1) {
        const pa = players[a];
        const pb = players[b];
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const d = Math.hypot(dx, dy);
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        pa.x -= nx * push;
        pa.y -= ny * push;
        pb.x += nx * push;
        pb.y += ny * push;
      }
    }
    for (const player of players) clampToPitch(player);
  }

  function startCountdown(kickoffTeam) {
    state.kickoffTeam = kickoffTeam;
    state.phase = 'countdown';
    state.phaseTime = 0;
    state.charge = 0;
    placePlayers(kickoffTeam);
  }

  function doGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.phase = 'goal';
    state.phaseTime = 0;
    state.goalTeam = scoringTeam;
    state.goalBanner = 3.0;
    state.shake = 24;
    state.crowdWave = 1;
    state.charge = 0;
    ball.owner = -1;
    ball.passTarget = -1;
    const name = teamShort(scoringTeam);
    // The same goal is a bigger story late on: an equaliser, or a winner with the clock
    // almost gone, gets the commentary it deserves. First blood and a two-goal cushion
    // get their own lines too, and a quarter of ordinary goals pick out the corner.
    const other = scoringTeam === TEAM_HOME ? TEAM_AWAY : TEAM_HOME;
    const lead = state.score[scoringTeam] - state.score[other];
    if (state.score[scoringTeam] === state.score[other]) {
      setCommentary(`LEVEL! ${name} find the equaliser!`, '#ffc93c', 2.6);
    } else if (state.clock < 30 && lead === 1) {
      setCommentary(`LATE DRAMA! ${name} strike at the death!`, '#ff5a4e', 2.6);
    } else if (state.score[scoringTeam] === 1 && state.score[other] === 0) {
      setCommentary(`BREAKTHROUGH! ${name} open the scoring!`, '#ffc93c', 2.6);
    } else if (lead >= 3) {
      setCommentary(`${name} are running away with it!`, '#ffc93c', 2.6);
    } else if (lead === 2) {
      setCommentary(`${name} double their lead!`, '#ffc93c', 2.6);
    } else if (random() < 0.3) {
      setCommentary(`TOP BINS! ${name} pick out the corner!`, '#ffc93c', 2.6);
    } else {
      setCommentary(`GOAL! ${name} find the net!`, '#ffc93c', 2.6);
    }
    // Confetti bursts from above the goal that was just scored in — three waves, each
    // wider and slower than the last, so the celebration hangs in the air longer.
    const gx = goalLineX(scoringTeam);
    state.confetti = [];
    for (let index = 0; index < 230; index += 1) {
      const wave = index >= 160 ? 2 : index >= 90 ? 1 : 0;
      state.confetti.push({
        x: gx + (random() - 0.5) * (wave === 2 ? 720 : wave === 1 ? 560 : 320),
        y: PITCH.y + random() * (wave === 2 ? 260 : wave === 1 ? 200 : 120),
        vx: (random() - 0.5) * 160,
        vy: 40 + random() * 160,
        color: CONFETTI_COLORS[Math.floor(random() * CONFETTI_COLORS.length)],
        size: 4 + random() * 5,
        life: (wave === 2 ? 2.6 : wave === 1 ? 2.1 : 1.6) + random() * 1.2,
        spin: (random() - 0.5) * 9,
        angle: random() * Math.PI * 2,
      });
    }
  }

  function doOutOfPlay() {
    state.phase = 'out';
    state.phaseTime = 0;
    state.charge = 0;
    state.outTeam = ball.lastTouch === TEAM_HOME ? TEAM_AWAY : TEAM_HOME;
    const name = teamShort(state.outTeam);
    setCommentary(`Out of play — ${name} ball.`, '#a9c2b2', 1.6);
  }

  function resumeAfterOut() {
    // Restart from a spot just inside the pitch, given to the team that did not touch it last.
    const spotX = clamp(ball.x, PITCH.x + 90, PITCH.x + PITCH.width - 90);
    const spotY = clamp(ball.y, PITCH.y + 90, PITCH.y + PITCH.height - 90);
    const receiver = nearestPlayerToBall(state.outTeam, -1);
    const player = players[receiver];
    player.x = spotX;
    player.y = spotY;
    ball.x = spotX;
    ball.y = spotY;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.owner = receiver;
    ball.lastTouch = state.outTeam;
    ball.passTarget = -1;
    state.phase = 'play';
  }

  function shoot(fromIndex, power, aimX, aimY) {
    const player = players[fromIndex];
    const team = player.team;
    const length = Math.hypot(aimX, aimY) || 1;
    const speed = BALL.shotMinSpeed + (BALL.shotMaxSpeed - BALL.shotMinSpeed) * power;
    ball.vx = (aimX / length) * speed;
    ball.vy = (aimY / length) * speed;
    // A near-full-power strike is driven low and hard; a softer one floats a little.
    ball.z = power >= 0.92 ? 0.22 : 0.35 + 0.55 * power;
    // Side-spin from how far across the goal the shot is aimed: the ball bends in flight.
    ball.spin = clamp(aimY / length, -1, 1) * 2.4;
    ball.owner = -1;
    ball.lastTouch = team;
    ball.passTarget = -1;
    state.stats.shots[team] += 1;
    // On target if the shot's line meets the goal line inside the mouth.
    const gx = goalLineX(team);
    const travel = (gx - ball.x) / ball.vx;
    if (travel > 0) {
      const yAtLine = ball.y + ball.vy * travel;
      if (Math.abs(yAtLine - PITCH_CENTRE.y) < GOAL_MOUTH / 2) state.stats.onTarget[team] += 1;
    }
    state.charge = 0;
    return EVENT_SHOT;
  }

  function pass(fromIndex, tx, ty) {
    const from = players[fromIndex];
    const receiverIndex = chooseReceiver(fromIndex, tx, ty);
    if (receiverIndex < 0) return 0;
    const receiver = players[receiverIndex];
    // Lead the receiver by the pass's real time of flight (two quick estimates), and pace
    // the ball to the distance, so a runner is played in front, not behind.
    const rawDistance = Math.hypot(receiver.x - ball.x, receiver.y - ball.y);
    let speed = clamp(rawDistance * 2.4, BALL.passMinSpeed, BALL.passMaxSpeed);
    let leadX = receiver.x;
    let leadY = receiver.y;
    for (let pass = 0; pass < 2; pass += 1) {
      const flight = Math.hypot(leadX - ball.x, leadY - ball.y) / speed;
      leadX = receiver.x + receiver.vx * flight * 0.92;
      leadY = receiver.y + receiver.vy * flight * 0.92;
    }
    const dx = leadX - ball.x;
    const dy = leadY - ball.y;
    const length = Math.hypot(dx, dy) || 1;
    speed = clamp(length * 2.4, BALL.passMinSpeed, BALL.passMaxSpeed);
    ball.vx = (dx / length) * speed;
    ball.vy = (dy / length) * speed;
    // AI passes are imperfect, the opponents' much more so on Amateur: rotate the ball's
    // line by a seeded error. The player you control passes exactly where you aimed.
    // A through ball played into space ahead of a runner is weighted, not sprayed: the
    // error is halved when the pass travels clearly up the pitch.
    if (fromIndex !== state.controlledIndex) {
      const forward = (receiver.x - from.x) * attackDirection(from) > 120;
      const errScale = forward ? 0.55 : 1;
      const error = (from.team === TEAM_AWAY ? 0.10 * difficulty.err : 0.035) * (random() - 0.5) * 2 * errScale;
      const cos = Math.cos(error);
      const sin = Math.sin(error);
      const vx = ball.vx * cos - ball.vy * sin;
      ball.vy = ball.vx * sin + ball.vy * cos;
      ball.vx = vx;
    }
    ball.z = 0;
    ball.spin = 0;
    ball.owner = -1;
    ball.lastTouch = from.team;
    ball.passTarget = receiverIndex;
    ball.passFrom = fromIndex;
    ball.passedAt = state.elapsed;
    state.stats.passes[from.team] += 1;
    return EVENT_PASS;
  }

  /** AI steering for one outfield player; the goalkeeper gets its own logic below. */
  function aiOutfield(player, index, dt, skill) {
    const team = player.team;
    const hasBall = ball.owner >= 0 && players[ball.owner].team === team;
    const iHaveBall = ball.owner === index;
    const ballFree = ball.owner < 0;
    const goalX = goalLineX(team);
    const speed = PLAYER.speed * (team === TEAM_AWAY ? difficulty.oppSpeed : 1);
    // The opponents steer by a lagged picture of the ball: their reaction time, per difficulty.
    // Your own team-mates always see the ball as it is.
    const bx = team === TEAM_AWAY ? state.lagX : ball.x;
    const by = team === TEAM_AWAY ? state.lagY : ball.y;

    // A pass is coming to me: run onto where it will be, don't wait where I stand.
    if (ballFree && ball.passTarget === index) {
      const flight = clamp(distance(player.x, player.y, ball.x, ball.y) / BALL.passSpeed, 0, 0.55);
      moveToward(player, ball.x + ball.vx * flight * 0.85, ball.y + ball.vy * flight * 0.85, speed * 1.03, dt);
      return { action: 'none' };
    }

    if (iHaveBall) {
      const distGoal = distance(ball.x, ball.y, goalX, PITCH_CENTRE.y);
      // Pressed means a foe is right on the carrier (not the carrier's own tackle timer).
      let nearestFoeDistance = Infinity;
      for (const foe of players) {
        if (foe.team === team) continue;
        nearestFoeDistance = Math.min(nearestFoeDistance, distance(foe.x, foe.y, ball.x, ball.y));
      }
      const pressed = nearestFoeDistance < 34;
      // Shoot when close and roughly in front of goal; a central run gets a longer range.
      // Far shots are a waste of a good move, so the trigger is much keener close in and
      // lazy from distance — and the shot goes for a corner, not at the keeper. The far
      // corner (away from where the keeper stands) is the pick most of the time.
      const central = Math.abs(ball.y - PITCH_CENTRE.y) < 120;
      const range = central ? PLAYER.shootRange + 25 : PLAYER.shootRange;
      if (distGoal < range && Math.abs(ball.y - PITCH_CENTRE.y) < 240) {
        const closeFactor = distGoal < 190 ? 1.5 : distGoal < 280 ? 1.0 : 0.45;
        const chance = (team === TEAM_AWAY ? 1.4 : 1.05) * difficulty.shoot * dt * closeFactor;
        if (random() < chance) {
          const keeper = players[team === TEAM_HOME ? 5 : 0];
          const farY = keeper.y >= PITCH_CENTRE.y
            ? PITCH_CENTRE.y - GOAL_MOUTH / 2 + 16 : PITCH_CENTRE.y + GOAL_MOUTH / 2 - 16;
          const nearY = PITCH_CENTRE.y + (keeper.y >= PITCH_CENTRE.y ? GOAL_MOUTH / 2 - 16 : -(GOAL_MOUTH / 2 - 16));
          const cornerY = random() < 0.78 ? farY : nearY;
          const error = (random() - 0.5) * (team === TEAM_AWAY ? 84 / difficulty.shoot : 46);
          const power = 0.55 + random() * 0.4;
          return { action: 'shoot', power, ax: goalX - ball.x, ay: cornerY + error - ball.y };
        }
      }
      if (pressed && random() < 5 * dt) {
        const mate = chooseReceiver(index, goalX, PITCH_CENTRE.y + (random() - 0.5) * 200);
        if (mate >= 0) return { action: 'pass', tx: players[mate].x, ty: players[mate].y };
      }
      // Unpressed and out of range, a carrier still moves the ball on when a team-mate is
      // clearly ahead of him in space — pass-and-move instead of one man dribbling the
      // whole pitch, which keeps attacks varied and the passing numbers honest. Your own
      // team-mates move it on readier than the opposition, so the home side plays the
      // passing game the full-time panel shows instead of one man dribbling every attack.
      if (!pressed && distGoal > range && random() < (team === TEAM_HOME ? 1.9 : 1.25) * dt) {
        const mate = chooseReceiver(index, goalX, PITCH_CENTRE.y);
        if (mate >= 0 && (players[mate].x - ball.x) * attackDirection(player) > 70) {
          return { action: 'pass', tx: players[mate].x, ty: players[mate].y };
        }
      }
      // Dribble toward goal, jinking side to side; a burst of pace shakes a tight marker.
      const weave = Math.sin(state.elapsed * 2.1 + index * 1.7) * 110;
      const burst = nearestFoeDistance < 40 ? 1.12 : 1;
      moveToward(player, goalX - attackDirection(player) * 40, PITCH_CENTRE.y * 0.35 + ball.y * 0.65 + weave * 0.7, PLAYER.dribbleSpeed * burst * (team === TEAM_AWAY ? difficulty.oppSpeed : 1), dt);
      return { action: 'none' };
    }

    if (hasBall || ballFree) {
      // Rank my team-mates by distance to the ball: nearest goes to it, second covers
      // behind it, the rest take up support spots that stretch the pitch.
      let rank = 0;
      for (let other = 0; other < players.length; other += 1) {
        const mate = players[other];
        if (mate.team !== team || mate.role === 'GK' || other === index) continue;
        if (distance(mate.x, mate.y, bx, by) < distance(player.x, player.y, bx, by)) rank += 1;
      }
      if (ballFree && rank === 0) {
        moveToward(player, bx + ball.vx * 0.12, by + ball.vy * 0.12, speed, dt);
        return { action: 'none' };
      }
      if (ballFree && rank === 1) {
        // Cover: halfway between the loose ball and our own goal, so a lost race isn't fatal.
        const gx = ownGoalX(player);
        moveToward(player, bx + (gx - bx) * 0.3, by + (PITCH_CENTRE.y - by) * 0.25, speed * 0.9, dt);
        return { action: 'none' };
      }
      const shiftX = (bx - player.x) * 0.22;
      const shiftY = (by - player.y) * 0.22;
      let anchorX = PITCH.x + (team === TEAM_HOME ? player.anchorX : 1 - player.anchorX) * PITCH.width + shiftX;
      let anchorY = PITCH.y + player.anchorY * PITCH.height + shiftY;
      if (hasBall) {
        // Attacking support: forwards push up with the move and spread wider than their
        // anchor, so the carrier always has a lane ahead and a lane wide.
        const dir = attackDirection(player);
        const progress = team === TEAM_HOME
          ? (ball.x - PITCH.x) / PITCH.width
          : 1 - (ball.x - PITCH.x) / PITCH.width;
        const carrier = ball.owner >= 0 ? players[ball.owner] : null;
        const ballWide = Math.abs(ball.y - PITCH_CENTRE.y) > 130;
        if (player.role === 'FW') {
          anchorX += dir * (40 + progress * 115);
          anchorY += (player.anchorY - 0.5) * PITCH.height * 0.3;
          // The far-side forward makes the run in behind once the move is advanced.
          const otherForward = players[team * 5 + (index === team * 5 + 3 ? 4 : 3)];
          if (progress > 0.45 && distance(player.x, player.y, ball.x, ball.y) > distance(otherForward.x, otherForward.y, ball.x, ball.y)) {
            anchorX += dir * 75;
          }
          // Cutback: the carrier has taken it to the byline, so the spare forward drifts
          // to the penalty spot for the pull-back instead of queuing at the far post.
          if (progress > 0.72 && ballWide && carrier && carrier !== player) {
            anchorX = goalLineX(team) - dir * 108;
            anchorY = PITCH_CENTRE.y + (player.anchorY - 0.5) * 70;
          }
        } else if (player.role === 'DF') {
          anchorX += dir * progress * 45;
          // Overlap: the carrier is a forward hugging the touchline on my side, so I
          // run past him on the outside and give him the one-two down the flank.
          if (progress > 0.35 && ballWide && carrier && carrier.role === 'FW'
            && Math.sign(ball.y - PITCH_CENTRE.y) === Math.sign(player.anchorY - 0.5)) {
            anchorX += dir * 70;
            anchorY += Math.sign(ball.y - PITCH_CENTRE.y) * 55;
          }
        }
        // Don't queue on a team-mate's spot: slide sideways off anyone close to my target.
        for (const mate of players) {
          if (mate.team !== team || mate === player) continue;
          if (distance(anchorX, anchorY, mate.x, mate.y) < 58) {
            anchorY += anchorY < PITCH_CENTRE.y ? -46 : 46;
          }
        }
      }
      moveToward(player, anchorX, anchorY, speed * (player.role === 'FW' && hasBall ? 0.95 : 0.85), dt);
      return { action: 'none' };
    }

    // Opponents have it, in layers: the closest press the carrier (two on Legend), the next
    // sits in the carrier's most likely passing lane, the rest drop goal-side and track a man
    // with a tightness set by the difficulty. The controlled home player presses by hand, so
    // the home AI sends one fewer body forward than the count says.
    const carrier = players[ball.owner];
    const pressers = team === TEAM_AWAY ? difficulty.pressers : 1;
    const marking = team === TEAM_AWAY ? difficulty.marking : 0.6;
    let rank = 0;
    for (let other = 0; other < players.length; other += 1) {
      const mate = players[other];
      if (mate.team !== team || mate.role === 'GK') continue;
      if (distance(mate.x, mate.y, carrier.x, carrier.y) < distance(player.x, player.y, carrier.x, carrier.y)) rank += 1;
    }
    if (rank < pressers) {
      moveToward(player, carrier.x + carrier.vx * 0.1, carrier.y + carrier.vy * 0.1, speed * (0.96 + difficulty.press * 0.05), dt);
    } else if (rank === pressers) {
      // Lane cutter: stand most of the way toward the carrier's best passing option.
      const receiverIndex = chooseReceiver(ball.owner, goalLineX(carrier.team), PITCH_CENTRE.y);
      if (receiverIndex >= 0) {
        const receiver = players[receiverIndex];
        moveToward(player, carrier.x + (receiver.x - carrier.x) * 0.55, carrier.y + (receiver.y - carrier.y) * 0.55, speed * 0.92, dt);
      } else {
        moveToward(player, carrier.x + (ownGoalX(player) - carrier.x) * 0.25, carrier.y, speed * 0.88, dt);
      }
    } else {
      const gx = ownGoalX(player);
      let anchorX = player.x + (gx - player.x) * 0.12 + (bx - player.x) * 0.1;
      let anchorY = PITCH.y + player.anchorY * PITCH.height + (by - player.y) * 0.12;
      // Marking: shade my spot toward the nearest opponent, tighter on higher difficulties.
      let nearestFoe = null;
      let nearestFoeDistance = Infinity;
      for (const foe of players) {
        if (foe.team === team || foe.role === 'GK') continue;
        const d = distance(player.x, player.y, foe.x, foe.y);
        if (d < nearestFoeDistance) {
          nearestFoeDistance = d;
          nearestFoe = foe;
        }
      }
      if (nearestFoe) {
        anchorX += (nearestFoe.x - anchorX) * marking * 0.3;
        anchorY += (nearestFoe.y - anchorY) * marking * 0.3;
      }
      moveToward(player, anchorX, anchorY, speed * 0.85, dt);
    }
    return { action: 'none' };
  }

  function aiGoalkeeper(player, dt) {
    const team = player.team;
    const gx = ownGoalX(player);
    const ballDistance = distance(player.x, player.y, ball.x, ball.y);
    // Positioning judgement: with the ball far away the keeper steps off the line and
    // tracks it more boldly; with the ball close he retreats to the line and stays set.
    // A touch further off the line than before, so a keeper is set to claim a cross
    // instead of watching it sail over him — but still line-bound when it is close.
    const advance = clamp((ballDistance - 260) / 900, 0, 1) * 26;
    const lineX = gx + (team === TEAM_HOME ? 30 + advance : -(30 + advance));
    const track = 0.34 + clamp((ballDistance - 200) / 700, 0, 1) * 0.2;
    const ballComing = ball.owner < 0 && ball.vx !== 0
      && ((team === TEAM_HOME && ball.vx < -80) || (team === TEAM_AWAY && ball.vx > 80));
    if (ballComing) {
      // Where does the shot cross our line? Dive for it — but commit to one spot, with an
      // error, so a well-placed shot to the corner beats the dive. The reaction window and
      // the error both scale with the keeper rating: an Amateur keeper commits late and
      // guesses worse, a Legend keeper is already moving as the shot is struck.
      const travel = (gx - ball.x) / ball.vx;
      const window = team === TEAM_AWAY ? 0.34 + 0.38 * difficulty.keeper : 0.78;
      if (travel > 0 && travel < window) {
        const yAtLine = ball.y + ball.vy * travel;
        if (Math.abs(yAtLine - PITCH_CENTRE.y) < GOAL_MOUTH / 2 + 60) {
          if (!player.diving) {
            player.diving = true;
            const errorAmp = team === TEAM_AWAY ? 125 - 50 * difficulty.keeper : 42;
            player.diveError = (random() - 0.5) * errorAmp;
          }
          const keeperFactor = team === TEAM_AWAY ? difficulty.keeper : 1;
          moveToward(player, gx + (team === TEAM_HOME ? 30 : -30), yAtLine + player.diveError, PLAYER.goalkeeperSpeed * 1.55 * keeperFactor, dt);
          return;
        }
      }
    }
    player.diving = false;
    // A loose ball trickling into the box with nobody closer is the keeper's to claim:
    // he comes off his line and smothers it instead of watching it roll past the post.
    if (ball.owner < 0 && ball.passTarget < 0) {
      const ballSpeed = Math.hypot(ball.vx, ball.vy);
      const inBox = Math.abs(ball.x - gx) < 185 && Math.abs(ball.y - PITCH_CENTRE.y) < 185;
      if (inBox && ballSpeed < 300) {
        let keeperNearest = true;
        for (const other of players) {
          if (other === player) continue;
          if (distance(other.x, other.y, ball.x, ball.y) < ballDistance - 12) {
            keeperNearest = false;
            break;
          }
        }
        if (keeperNearest) {
          moveToward(player, ball.x, ball.y, PLAYER.goalkeeperSpeed * 1.25, dt);
          return;
        }
      }
    }
    // Guard the line, tracking the ball only a little: a keeper glued to the ball's line
    // would cover every corner.
    const guardY = clamp(PITCH_CENTRE.y + (ball.y - PITCH_CENTRE.y) * track, PITCH_CENTRE.y - GOAL_MOUTH / 2 - 40, PITCH_CENTRE.y + GOAL_MOUTH / 2 + 40);
    moveToward(player, lineX, guardY, PLAYER.goalkeeperSpeed, dt);
  }

  function stepBall(dt) {
    if (ball.owner >= 0) {
      const owner = players[ball.owner];
      // The ball sits a touch further ahead at pace, and glides to its spot instead of
      // snapping around the carrier when he turns — no more sticky, teleporting dribbles.
      const ownerSpeed = Math.hypot(owner.vx, owner.vy);
      const ahead = PLAYER.radius + BALL.radius + 3 + Math.min(6, ownerSpeed * 0.014);
      const targetX = owner.x + owner.faceX * ahead;
      const targetY = owner.y + owner.faceY * ahead;
      const glide = 1 - Math.exp(-22 * dt);
      ball.x += (targetX - ball.x) * glide;
      ball.y += (targetY - ball.y) * glide;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.z = Math.max(0, ball.z - dt * 1.4);
      ball.angle += (ownerSpeed / BALL.radius) * dt * 0.5;
      ball.spin = 0;
    } else {
      // Side-spin bends a free ball (the Magnus effect), fading as the ball slows.
      const flightSpeed = Math.hypot(ball.vx, ball.vy);
      if (flightSpeed > 60 && ball.spin !== 0) {
        const bend = ball.spin * 110;
        const perpX = -ball.vy / flightSpeed;
        const perpY = ball.vx / flightSpeed;
        ball.vx += perpX * bend * dt;
        ball.vy += perpY * bend * dt;
      }
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const damp = Math.exp(-BALL.friction * dt);
      ball.vx *= damp;
      ball.vy *= damp;
      ball.spin *= Math.exp(-1.1 * dt);
      ball.angle += (Math.hypot(ball.vx, ball.vy) / BALL.radius) * dt * 0.9 + ball.spin * dt * 3;
      ball.z = Math.max(0, ball.z - dt * 1.1);
      if (Math.hypot(ball.vx, ball.vy) < 8) {
        ball.vx = 0;
        ball.vy = 0;
        ball.spin = 0;
      }
    }
    ball.trail.pop();
    ball.trail.unshift({ x: ball.x, y: ball.y });
  }

  /** Who should the player be driving? The carrier when we have it; the best interceptor
   *  for a loose ball; the man who can get goal-side first when defending. A stickiness
   *  bonus keeps control from flickering between two equally good candidates. */
  function pickControlled() {
    if (ball.owner >= 0 && players[ball.owner].team === TEAM_HOME) return ball.owner;
    let best = -1;
    let bestScore = Infinity;
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (player.team !== TEAM_HOME || player.role === 'GK') continue;
      let targetX = ball.x;
      let targetY = ball.y;
      if (ball.owner < 0) {
        // Loose ball: judge by who reaches its path first, not who is nearest now.
        const flight = clamp(distance(player.x, player.y, ball.x, ball.y) / PLAYER.speed, 0, 0.8);
        targetX = ball.x + ball.vx * flight * 0.7;
        targetY = ball.y + ball.vy * flight * 0.7;
      } else {
        // Defending: favour the man who can step in goal-side of the carrier.
        targetX = ball.x + (PITCH.x - ball.x) * 0.18;
        targetY = ball.y + (PITCH_CENTRE.y - ball.y) * 0.1;
      }
      let score = distance(player.x, player.y, targetX, targetY);
      if (index === state.controlledIndex) score *= 0.72;
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    }
    return best;
  }

  function stepPlay(dt, control) {
    let events = 0;
    state.elapsed += dt;
    state.clock -= dt;
    // The opponents' picture of the ball catches up at their reaction rate.
    const lagRate = clamp(dt / Math.max(0.06, difficulty.reaction), 0, 1);
    state.lagX += (ball.x - state.lagX) * lagRate;
    state.lagY += (ball.y - state.lagY) * lagRate;
    if (state.clock <= 0) {
      state.clock = 0;
      state.phase = 'over';
      state.phaseTime = 0;
      setCommentary('Full time!', '#ffc93c', 4);
      return EVENT_FULLTIME;
    }
    // One beat of tension as the clock runs down on a game that is still alive.
    if (!state.lateNote && state.clock < 30 && state.clock > 0) {
      state.lateNote = true;
      if (state.score[0] === state.score[1]) setCommentary('Thirty seconds left — one goal wins it!', '#ff5a4e', 2.6);
      else if (Math.abs(state.score[0] - state.score[1]) === 1) setCommentary('Thirty seconds left — the lead is one goal!', '#ffc93c', 2.6);
    }

    // Auto-switch control to the home player who should be on the ball (see pickControlled).
    // Possession changing hands switches at once; routine re-picks are throttled. The new
    // man's velocity is left exactly as it was — a switch never kills his run.
    state.switchTimer -= dt;
    const ownerTeam = ball.owner >= 0 ? players[ball.owner].team : -1;
    if (state.switchTimer <= 0 || (ownerTeam === TEAM_HOME && ball.owner !== state.controlledIndex)) {
      const next = pickControlled();
      if (next >= 0 && next !== state.controlledIndex) {
        players[state.controlledIndex].controlled = false;
        state.controlledIndex = next;
        players[next].controlled = true;
      }
      state.switchTimer = 0.3;
    }

    const controlled = players[state.controlledIndex];

    // The controlled player: keyboard / mouse input from the caller. He moves by velocity
    // with real acceleration, so turns sweep instead of snapping, a fresh switch keeps the
    // momentum he had, and letting go of the keys glides him to a stop over a few frames
    // rather than freezing him mid-stride.
    if (control) {
      const sprinting = control.sprint && controlled.stamina > 1
        && (control.moveX !== 0 || control.moveY !== 0 || control.clickMove);
      let speed = PLAYER.speed;
      if (ball.owner === state.controlledIndex) speed = PLAYER.dribbleSpeed;
      if (sprinting) speed = PLAYER.sprintSpeed;
      if (state.charge > 0) speed *= PLAYER.chargeSlowdown;
      controlled.sprinting = sprinting;
      if (sprinting) controlled.stamina = Math.max(0, controlled.stamina - PLAYER.sprintDrain * dt);
      else controlled.stamina = Math.min(PLAYER.staminaMax, controlled.stamina + PLAYER.staminaRegen * dt);

      let targetVx = 0;
      let targetVy = 0;
      if (control.moveX !== 0 || control.moveY !== 0) {
        const length = Math.hypot(control.moveX, control.moveY);
        targetVx = (control.moveX / length) * speed;
        targetVy = (control.moveY / length) * speed;
        controlled.faceX = control.moveX / length;
        controlled.faceY = control.moveY / length;
      } else if (control.clickMove) {
        const dx = control.clickMove.x - controlled.x;
        const dy = control.clickMove.y - controlled.y;
        const length = Math.hypot(dx, dy);
        if (length > 7) {
          targetVx = (dx / length) * speed;
          targetVy = (dy / length) * speed;
          controlled.faceX = dx / length;
          controlled.faceY = dy / length;
        }
      }
      const accel = (ball.owner === state.controlledIndex ? PLAYER.dribbleAccel : PLAYER.accel) * dt;
      const dvx = targetVx - controlled.vx;
      const dvy = targetVy - controlled.vy;
      const dvLength = Math.hypot(dvx, dvy);
      if (dvLength > accel && dvLength > 0) {
        controlled.vx += (dvx / dvLength) * accel;
        controlled.vy += (dvy / dvLength) * accel;
      } else {
        controlled.vx = targetVx;
        controlled.vy = targetVy;
      }
      controlled.x += controlled.vx * dt;
      controlled.y += controlled.vy * dt;
      const actualSpeed = Math.hypot(controlled.vx, controlled.vy);
      if (actualSpeed > 20) controlled.runPhase += (actualSpeed * dt) / 14;

      // Charging a shot, then letting go.
      if (ball.owner === state.controlledIndex) {
        if (control.charge) state.charge = Math.min(1, state.charge + dt / PLAYER.chargeTime);
        if (control.shoot) {
          const aimX = control.shoot.ax;
          const aimY = control.shoot.ay;
          events |= shoot(state.controlledIndex, control.shoot.power, aimX, aimY);
        } else if (control.pass) {
          events |= pass(state.controlledIndex, control.pass.tx, control.pass.ty);
        }
      } else {
        state.charge = 0;
      }
    }

    // Everyone else plays by AI.
    for (let index = 0; index < players.length; index += 1) {
      const player = players[index];
      if (index === state.controlledIndex) continue;
      if (player.role === 'GK') {
        aiGoalkeeper(player, dt);
        continue;
      }
      const decision = aiOutfield(player, index, dt, 1);
      if (decision.action === 'shoot') events |= shoot(index, decision.power, decision.ax, decision.ay);
      else if (decision.action === 'pass') events |= pass(index, decision.tx, decision.ty);
    }

    // Stamina recovers for AI players too; save cooldowns tick down.
    for (const player of players) {
      if (!player.sprinting) player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
      if (player.shield > 0) player.shield -= dt;
      if (player.saveCooldown > 0) player.saveCooldown -= dt;
    }

    stepBall(dt);

    // Possession, steals and saves.
    if (ball.owner < 0) {
      const speed = Math.hypot(ball.vx, ball.vy);
      const receiver = ball.passTarget >= 0 ? players[ball.passTarget] : null;
      // A pass that died before reaching its receiver is up for anyone.
      if (receiver && speed < 40 && distance(receiver.x, receiver.y, ball.x, ball.y) > 80) {
        ball.passTarget = -1;
      }
      let caught = -1;
      // The intended receiver traps the ball out of a wider pocket than anyone else — the
      // pass visibly snaps to his feet instead of dying a step short of him.
      const receiverNear = receiver && distance(receiver.x, receiver.y, ball.x, ball.y) < BALL.captureRadius + 22 && ball.z < 0.6;
      if (receiverNear) {
        // The intended receiver wins a contested ball.
        caught = ball.passTarget;
      } else if (speed < 620 && ball.z < 0.45) {
        // Anyone close can take a loose ball — including an interceptor stepping into a
        // pass. Only the passer is barred, for a beat after the pass, so they cannot
        // catch their own pass back the moment it leaves their foot.
        const exclude = ball.passTarget >= 0 && state.elapsed - ball.passedAt < 0.3 ? ball.passFrom : -1;
        caught = nearestPlayerToBall(-1, exclude);
        if (caught >= 0 && distance(players[caught].x, players[caught].y, ball.x, ball.y) > BALL.captureRadius) caught = -1;
      }
      // The goalkeeper parries a fast ball aimed at the goal — once per shot, not a wall:
      // a short recovery after each parry, and a smaller reach.
      if (caught < 0 && speed > 300) {
        for (let index = 0; index < players.length; index += 1) {
          const player = players[index];
          if (player.role !== 'GK' || player.saveCooldown > 0) continue;
          const d = distance(player.x, player.y, ball.x, ball.y);
          if (d < BALL.captureRadius + 10 && ball.z < 0.85) {
            const away = ball.x < PITCH_CENTRE.x ? 1 : -1;
            ball.vx = away * (380 + random() * 200);
            ball.vy = (random() - 0.5) * 380 + (ball.y < PITCH_CENTRE.y ? -60 : 60);
            ball.z = 0.3;
            ball.lastTouch = player.team;
            ball.passTarget = -1;
            // A short recovery so one shot cannot count twice — not a window to score through.
            player.saveCooldown = 0.35;
            state.stats.saves[player.team] += 1;
            state.shake = Math.max(state.shake, 5);
            setCommentary('What a save!', '#7dff9e', 2);
            events |= EVENT_SAVE;
            break;
          }
        }
      } else if (caught >= 0) {
        ball.owner = caught;
        ball.passTarget = -1;
        ball.lastTouch = players[caught].team;
        players[caught].shield = PLAYER.shieldTime;
        players[caught].pressTime = 0;
      }
    } else {
      const carrier = players[ball.owner];
      if (carrier.team === TEAM_HOME) state.stats.possession[TEAM_HOME] += dt;
      else state.stats.possession[TEAM_AWAY] += dt;
      // Opponents pressing the carrier can win it back.
      if (carrier.shield <= 0) {
        for (let index = 0; index < players.length; index += 1) {
          const foe = players[index];
          if (foe.team === carrier.team || foe.role === 'GK') continue;
          if (distance(foe.x, foe.y, ball.x, ball.y) < PLAYER.radius + BALL.radius + 8) {
            foe.pressTime += dt;
            if (foe.pressTime > PLAYER.tackleTime) {
              ball.owner = index;
              ball.lastTouch = foe.team;
              foe.shield = PLAYER.shieldTime;
              foe.pressTime = 0;
              carrier.pressTime = 0;
              ball.vx = foe.vx * 0.6;
              ball.vy = foe.vy * 0.6;
              setCommentary('Won back!', '#a9c2b2', 1.2);
              break;
            }
          } else {
            foe.pressTime = Math.max(0, foe.pressTime - dt * 2);
          }
        }
      }
    }

    // The woodwork: a free ball clipping the post's band bounces back into play with a
    // clang instead of passing through the frame or counting as a goal.
    if (state.phase === 'play' && ball.owner < 0) {
      const mouthHalf = GOAL_MOUTH / 2;
      const dyGoal = Math.abs(ball.y - PITCH_CENTRE.y);
      const atLeftPost = ball.x - BALL.radius < PITCH.x && ball.vx < 0;
      const atRightPost = ball.x + BALL.radius > PITCH.x + PITCH.width && ball.vx > 0;
      if ((atLeftPost || atRightPost) && dyGoal > mouthHalf - 3 && dyGoal < mouthHalf + 11) {
        ball.x = atLeftPost ? PITCH.x + BALL.radius + 1 : PITCH.x + PITCH.width - BALL.radius - 1;
        ball.vx = -ball.vx * 0.5;
        ball.vy = ball.vy * 0.6 + (ball.y < PITCH_CENTRE.y ? -70 : 70);
        ball.spin *= -0.5;
        state.shake = Math.max(state.shake, 5);
        setCommentary('Off the woodwork!', '#ffc93c', 1.8);
        events |= EVENT_POST;
      }
    }

    // Goals and out of play.
    if (state.phase === 'play') {
      const mouthHalf = GOAL_MOUTH / 2;
      if (ball.x - BALL.radius < PITCH.x && Math.abs(ball.y - PITCH_CENTRE.y) < mouthHalf) {
        doGoal(TEAM_AWAY);
        return events | EVENT_GOAL;
      }
      if (ball.x + BALL.radius > PITCH.x + PITCH.width && Math.abs(ball.y - PITCH_CENTRE.y) < mouthHalf) {
        doGoal(TEAM_HOME);
        return events | EVENT_GOAL;
      }
      if (ball.x < PITCH.x - GOAL_DEPTH || ball.x > PITCH.x + PITCH.width + GOAL_DEPTH
        || ball.y < PITCH.y - 4 || ball.y > PITCH.y + PITCH.height + 4) {
        doOutOfPlay();
        return events | EVENT_OUT;
      }
    }

    for (const player of players) clampToPitch(player);
    separatePlayers();
    return events;
  }

  function stepConfetti(dt) {
    for (let index = state.confetti.length - 1; index >= 0; index -= 1) {
      const piece = state.confetti[index];
      piece.life -= dt;
      piece.x += piece.vx * dt;
      piece.y += piece.vy * dt;
      piece.vy += 130 * dt;
      piece.angle += piece.spin * dt;
      if (piece.life <= 0) state.confetti.splice(index, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    if (state.goalBanner > 0) state.goalBanner -= dt;
    if (state.crowdWave > 0) state.crowdWave = Math.max(0, state.crowdWave - dt * 0.45);
    if (state.commentary.ttl > 0) state.commentary.ttl -= dt;
  }

  /**
   * One fixed step. `control` drives the controlled home player (null while a menu is up).
   * Returns bit flags of what happened.
   */
  function step(dt, control) {
    state.phaseTime += dt;
    stepConfetti(dt);
    if (state.phase === 'countdown') {
      if (state.phaseTime >= 1.8) {
        state.phase = 'play';
        state.phaseTime = 0;
        return EVENT_KICKOFF;
      }
      return 0;
    }
    if (state.phase === 'goal') {
      stepBall(dt);
      if (state.phaseTime >= 2.6) {
        const conceding = state.goalTeam === TEAM_HOME ? TEAM_AWAY : TEAM_HOME;
        startCountdown(conceding);
        setCommentary('Kick-off after the goal.', '#a9c2b2', 2);
      }
      return 0;
    }
    if (state.phase === 'out') {
      if (state.phaseTime >= 1.0) resumeAfterOut();
      return 0;
    }
    if (state.phase === 'over') return 0;
    return stepPlay(dt, control);
  }

  reset();
  return {
    state, reset, step, setDifficulty, setTeams, chooseReceiver,
    goalLineX, attackDirection, nearestPlayerToBall, random,
  };
}
