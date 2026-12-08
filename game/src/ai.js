// The autopilot: plays the controlled home player the way a decent human would, so the
// screenshot scenes and the ?demo=1 self-play mode show a real match. It only reads the
// world's state and returns the same control object a keyboard player would produce.
import { BALL, GOAL_MOUTH, PITCH, PITCH_CENTRE, PLAYER } from './config.js';

export function createAutopilot(world) {
  let chargeHeld = 0;
  let charging = false;
  let lastOwner = -1;
  let ownedTime = 0;
  let passDecided = false;
  let willPass = false;

  function controlFor(dt) {
    const state = world.state;
    const me = state.players[state.controlledIndex];
    const ball = state.ball;
    const control = { moveX: 0, moveY: 0, sprint: false, charge: false, shoot: null, pass: null, clickMove: null };
    if (state.phase !== 'play') return control;

    const iHaveBall = ball.owner === state.controlledIndex;
    if (iHaveBall && ball.owner !== lastOwner) {
      ownedTime = 0;
      passDecided = false;
      willPass = false;
    }
    if (iHaveBall) ownedTime += dt;
    lastOwner = ball.owner;
    const homeHasBall = ball.owner >= 0 && state.players[ball.owner].team === 0;

    if (iHaveBall) {
      const goalX = PITCH.x + PITCH.width;
      const distGoal = Math.hypot(goalX - ball.x, PITCH_CENTRE.y - ball.y);
      const pressed = me.pressTime > 0.1;
      const inRange = distGoal < PLAYER.shootRange + 40 && Math.abs(ball.y - PITCH_CENTRE.y) < 250;

      // Only shoot after building the move a little. Once per spell on the ball, decide
      // whether to slip a pass instead — a roll every frame would pass the ball away.
      // The pass is the default more than half the time now: a solo dribble to a shot
      // every spell is what made the full-time panel read 7 passes against 101.
      if (inRange && ownedTime > 0.7) {
        if (!passDecided) {
          passDecided = true;
          const mate = world.chooseReceiver(state.controlledIndex, goalX, PITCH_CENTRE.y);
          willPass = mate >= 0 && world.random() < 0.45;
          if (willPass) {
            control.pass = { tx: state.players[mate].x, ty: state.players[mate].y };
            charging = false;
            chargeHeld = 0;
            return control;
          }
        }
        chargeHeld += dt;
        control.charge = true;
        const cornerY = PITCH_CENTRE.y + (ball.y < PITCH_CENTRE.y ? GOAL_MOUTH / 2 - 18 : -(GOAL_MOUTH / 2 - 18));
        // A little aim error: not every finish is perfect, some whistle past the post.
        const aimY = cornerY + (world.random() - 0.5) * 56;
        if (chargeHeld > 0.55) {
          control.shoot = { power: Math.min(1, chargeHeld / PLAYER.chargeTime), ax: goalX - ball.x, ay: aimY - ball.y };
          control.charge = false;
          charging = false;
          chargeHeld = 0;
        }
        return control;
      }
      charging = false;
      chargeHeld = 0;
      if (pressed) {
        const mate = world.chooseReceiver(state.controlledIndex, goalX, PITCH_CENTRE.y);
        if (mate >= 0) {
          control.pass = { tx: state.players[mate].x, ty: state.players[mate].y };
          return control;
        }
      }
      // Dribble up the pitch, steering around the nearest opponent.
      let targetY = PITCH_CENTRE.y * 0.3 + ball.y * 0.7;
      let nearestFoe = null;
      let nearestDistance = Infinity;
      for (const player of state.players) {
        if (player.team !== 1) continue;
        const d = Math.hypot(player.x - ball.x, player.y - ball.y);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearestFoe = player;
        }
      }
      if (nearestFoe && nearestDistance < 110) {
        targetY = ball.y + (ball.y < nearestFoe.y ? -90 : 90);
      }
      const dx = goalX - 30 - me.x;
      const dy = targetY - me.y;
      const length = Math.hypot(dx, dy) || 1;
      control.moveX = dx / length;
      control.moveY = dy / length;
      // Sprint with the ball unless the tank is nearly empty; the world gates it on stamina.
      control.sprint = me.stamina > 20;
      return control;
    }

    // Chase the ball: cut off where it is going, not where it is.
    const targetX = ball.x + ball.vx * 0.18;
    const targetY = ball.y + ball.vy * 0.18;
    const dx = targetX - me.x;
    const dy = targetY - me.y;
    const length = Math.hypot(dx, dy) || 1;
    if (length > 8) {
      control.moveX = dx / length;
      control.moveY = dy / length;
      control.sprint = length > 120 && (homeHasBall || ball.owner < 0);
    }
    return control;
  }

  return { controlFor };
}
