// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Striped
// grass, marked lines, goals with nets, players with shadows and running legs, a ball with a
// trail, confetti, a scoreboard bar, and the title / pause / full-time panels. Buttons are laid
// out here and reported back, so the caller can hit-test clicks against the same rectangles.
import {
  AWAY, BALL, DIFFICULTY, DIFFICULTY_ORDER, FIELD, GOAL_DEPTH, GOAL_MOUTH, HOME, PITCH, PITCH_CENTRE,
  PLAYER, PALETTE, FONT,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** The pause button sits bottom-right, clear of the scoreboard. */
const PAUSE_BUTTON = { id: 'pause', x: FIELD.width - 118, y: FIELD.height - 46, w: 72, h: 36 };

function mulberry32(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

const CROWD_COLORS = ['#e8dcc8', '#d8b48a', '#9ec7e8', '#e89aa0', '#b8d8a8', '#f2e6b8', '#c9a8e8'];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let lastScore = [0, 0];
  let scorePop = 0;

  // A deterministic crowd in the stands, drawn once per frame from this fixed list.
  const crowd = [];
  {
    const random = mulberry32(20261208);
    for (let index = 0; index < 520; index += 1) {
      const side = Math.floor(random() * 4);
      let x;
      let y;
      if (side === 0) {
        x = 8 + random() * (FIELD.width - 16);
        y = 6 + random() * 46;
      } else if (side === 1) {
        x = 8 + random() * (FIELD.width - 16);
        y = FIELD.height - 52 + random() * 46;
      } else if (side === 2) {
        x = 6 + random() * 44;
        y = 60 + random() * (FIELD.height - 120);
      } else {
        x = FIELD.width - 50 + random() * 44;
        y = 60 + random() * (FIELD.height - 120);
      }
      crowd.push({ x, y, r: 2 + random() * 2.4, color: CROWD_COLORS[Math.floor(random() * CROWD_COLORS.length)] });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight ?? ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ?? ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function textWithShadow(value, x, y, size, color, align, weight) {
    context.save();
    context.shadowColor = 'rgba(0,0,0,0.55)';
    context.shadowBlur = 6;
    context.shadowOffsetY = 2;
    text(value, x, y, size, color, align, weight);
    context.restore();
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawStands() {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const person of crowd) {
      context.fillStyle = person.color;
      context.beginPath();
      context.arc(person.x, person.y, person.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    const stripeWidth = PITCH.width / stripes;
    for (let index = 0; index < stripes; index += 1) {
      context.fillStyle = index % 2 === 0 ? PALETTE.stripeA : PALETTE.stripeB;
      context.fillRect(PITCH.x + index * stripeWidth, PITCH.y, stripeWidth + 1, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH_CENTRE.x, PITCH.y);
    context.lineTo(PITCH_CENTRE.x, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 82, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal areas and spots, both ends.
    for (const side of [0, 1]) {
      const left = side === 0;
      const boxW = 150;
      const areaW = 62;
      const boxH = 320;
      const areaH = 190;
      const bx = left ? PITCH.x : PITCH.x + PITCH.width - boxW;
      const ax = left ? PITCH.x : PITCH.x + PITCH.width - areaW;
      context.strokeRect(bx, PITCH_CENTRE.y - boxH / 2, boxW, boxH);
      context.strokeRect(ax, PITCH_CENTRE.y - areaH / 2, areaW, areaH);
      const spotX = left ? PITCH.x + 108 : PITCH.x + PITCH.width - 108;
      context.beginPath();
      context.arc(spotX, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
      context.fill();
      // Penalty arc.
      context.beginPath();
      context.arc(spotX, PITCH_CENTRE.y, 62, left ? -Math.PI / 3 : Math.PI * 2 / 3, left ? Math.PI / 3 : Math.PI * 4 / 3);
      context.stroke();
      // Corner arcs.
      for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
        const cx = left ? PITCH.x : PITCH.x + PITCH.width;
        context.beginPath();
        context.arc(cx, cy, 14, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Goals: white frames with nets, outside the pitch at each end.
    for (const side of [0, 1]) {
      const left = side === 0;
      const gx = left ? PITCH.x - GOAL_DEPTH : PITCH.x + PITCH.width;
      const gy = PITCH_CENTRE.y - GOAL_MOUTH / 2;
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(gx, gy, GOAL_DEPTH, GOAL_MOUTH);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let index = 0; index <= 4; index += 1) {
        const y = gy + (index * GOAL_MOUTH) / 4;
        context.beginPath();
        context.moveTo(gx, y);
        context.lineTo(gx + GOAL_DEPTH, y);
        context.stroke();
      }
      for (let index = 0; index <= 2; index += 1) {
        const x = gx + (index * GOAL_DEPTH) / 2;
        context.beginPath();
        context.moveTo(x, gy);
        context.lineTo(x, gy + GOAL_MOUTH);
        context.stroke();
      }
      context.strokeStyle = PALETTE.goalFrame;
      context.lineWidth = 4;
      context.strokeRect(gx, gy, GOAL_DEPTH, GOAL_MOUTH);
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z * 26;
    // Trail, oldest faintest.
    for (let index = ball.trail.length - 1; index >= 1; index -= 1) {
      const point = ball.trail[index];
      const alpha = 0.16 * (1 - index / ball.trail.length);
      context.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      context.beginPath();
      context.arc(point.x, point.y - lift * (index / ball.trail.length), BALL.radius * 0.7, 0, Math.PI * 2);
      context.fill();
    }
    // Shadow stays on the grass; the ball rises above it when shot.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 6, BALL.radius * 0.9, BALL.radius * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.35)';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = PALETTE.ballMark;
    context.beginPath();
    context.arc(ball.x, ball.y - lift, 2.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 3.4, ball.y - lift - 2.4, 1.5, 0, Math.PI * 2);
    context.arc(ball.x + 3.4, ball.y - lift + 2.2, 1.5, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlayer(player, state) {
    const moving = Math.hypot(player.vx, player.vy) > 20;
    const team = player.team === 0 ? HOME : AWAY;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(player.x + 2, player.y + 7, PLAYER.radius * 0.95, PLAYER.radius * 0.5, 0, 0, Math.PI * 2);
    context.fill();
    // Running legs: two dots swinging across the facing direction.
    if (moving) {
      const swing = Math.sin(player.runPhase) * 6;
      const px = -player.faceY;
      const py = player.faceX;
      context.fillStyle = team.shorts;
      context.beginPath();
      context.arc(player.x + px * swing - player.faceX * 4, player.y + py * swing - player.faceY * 4, 4, 0, Math.PI * 2);
      context.arc(player.x - px * swing - player.faceX * 4, player.y - py * swing - player.faceY * 4, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Body.
    context.fillStyle = team.shirt;
    context.beginPath();
    context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = team.trim;
    context.lineWidth = 2;
    context.stroke();
    // Facing tick.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(player.x + player.faceX * 6, player.y + player.faceY * 6);
    context.lineTo(player.x + player.faceX * (PLAYER.radius + 3), player.y + player.faceY * (PLAYER.radius + 3));
    context.stroke();
    // Shirt number.
    text(String(player.num), player.x, player.y + 4, 12, '#ffffff', 'center', '700');
    // Goalkeeper wears gloves: a white ring.
    if (player.role === 'GK') {
      context.strokeStyle = 'rgba(255,255,255,0.9)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius + 3.5, 0, Math.PI * 2);
      context.stroke();
    }
    if (player.controlled) {
      // The player you are driving: a gold ring, a marker and the stamina bar.
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.moveTo(player.x, player.y - PLAYER.radius - 14);
      context.lineTo(player.x - 6, player.y - PLAYER.radius - 24);
      context.lineTo(player.x + 6, player.y - PLAYER.radius - 24);
      context.closePath();
      context.fill();
      const barW = 40;
      const barX = player.x - barW / 2;
      const barY = player.y + PLAYER.radius + 9;
      context.fillStyle = 'rgba(0,0,0,0.55)';
      context.fillRect(barX, barY, barW, 5);
      context.fillStyle = player.stamina > 30 ? '#7dff9e' : '#ff5a4e';
      context.fillRect(barX, barY, barW * (player.stamina / PLAYER.staminaMax), 5);
      // Shot power while charging.
      if (state.charge > 0) {
        const powerW = 52;
        context.fillStyle = 'rgba(0,0,0,0.6)';
        context.fillRect(player.x - powerW / 2, barY + 9, powerW, 7);
        context.fillStyle = state.charge > 0.66 ? '#ff5a4e' : PALETTE.accent;
        context.fillRect(player.x - powerW / 2, barY + 9, powerW * state.charge, 7);
        text('POWER', player.x, barY + 28, 10, PALETTE.accent, 'center', '700');
      }
    }
  }

  function drawConfetti(state) {
    for (const piece of state.confetti) {
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.angle);
      context.globalAlpha = clamp(piece.life, 0, 1);
      context.fillStyle = piece.color;
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
      context.restore();
    }
    context.globalAlpha = 1;
  }

  function clockText(seconds) {
    const total = Math.max(0, Math.ceil(seconds));
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return `${minutes}:${String(secs).padStart(2, '0')}`;
  }

  function drawHud(state, screen, ui) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, 54);
    context.fillStyle = 'rgba(255,255,255,0.08)';
    context.fillRect(0, 54, FIELD.width, 2);
    // Home side.
    context.fillStyle = HOME.shirt;
    context.beginPath();
    context.arc(34, 27, 11, 0, Math.PI * 2);
    context.fill();
    text(HOME.short, 52, 35, 24, PALETTE.hudText, 'left', '800');
    const pop = 1 + scorePop * 0.35;
    context.save();
    context.translate(196, 30);
    context.scale(pop, pop);
    text(String(state.score[0]), 0, 8, 34, PALETTE.hudText, 'center', '800');
    context.restore();
    // Away side.
    text(String(state.score[1]), FIELD.width - 196, 38, 34, PALETTE.hudText, 'center', '800');
    text(AWAY.short, FIELD.width - 52, 35, 24, PALETTE.hudText, 'right', '800');
    context.fillStyle = AWAY.shirt;
    context.beginPath();
    context.arc(FIELD.width - 34, 27, 11, 0, Math.PI * 2);
    context.fill();
    // Clock and phase in the middle.
    const phaseLabel = state.phase === 'over' ? 'FULL TIME' : state.phase === 'goal' ? 'GOAL!' : DIFFICULTY[state.difficultyKey].label.toUpperCase();
    text(clockText(state.clock), FIELD.width / 2, 33, 30, PALETTE.hudText, 'center', '800');
    text(phaseLabel, FIELD.width / 2, 49, 11, PALETTE.hudMuted, 'center', '700');
    // Pause button, bottom right (only while a match is running or paused).
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      const pause = PAUSE_BUTTON;
      const hoverPause = ui.hover && ui.hover.x >= pause.x && ui.hover.x <= pause.x + pause.w && ui.hover.y >= pause.y && ui.hover.y <= pause.y + pause.h;
      context.fillStyle = hoverPause ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.12)';
      roundRect(pause.x, pause.y, pause.w, pause.h, 8);
      context.fill();
      text(screen === SCREEN_PAUSED ? '▶ RESUME' : '❚❚ PAUSE', pause.x + pause.w / 2, pause.y + 24, 13, PALETTE.hudText, 'center', '700');
    }
    // Controls hint, bottom left — only while playing, the title has its own.
    if (screen === SCREEN_PLAY) {
      text('WASD move · SPACE shoot (hold to charge) · X pass · SHIFT sprint · P pause', 16, FIELD.height - 12, 13, 'rgba(244,247,242,0.75)', 'left');
    }
    // Floating commentary under the bar (not over the full-time panel).
    if (state.commentary.ttl > 0 && screen !== SCREEN_OVER) {
      context.globalAlpha = clamp(state.commentary.ttl, 0, 1);
      textWithShadow(state.commentary.text, FIELD.width / 2, 92, 24, state.commentary.color, 'center', '800');
      context.globalAlpha = 1;
    }
    return { pause: PAUSE_BUTTON };
  }

  function drawButton(button, hover) {
    const isHover = hover && hover.x >= button.x && hover.x <= button.x + button.w && hover.y >= button.y && hover.y <= button.y + button.h;
    context.fillStyle = button.primary ? (isHover ? '#ffb52e' : PALETTE.accent) : (isHover ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.1)');
    roundRect(button.x, button.y, button.w, button.h, 10);
    context.fill();
    if (button.active) {
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 3;
      roundRect(button.x, button.y, button.w, button.h, 10);
      context.stroke();
    }
    text(button.label, button.x + button.w / 2, button.y + button.h / 2 + 8, button.font ?? 22, button.primary ? '#1a1200' : PALETTE.text, 'center', '800');
  }

  function drawPanel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 16);
    context.stroke();
  }

  /** Buttons for the current screen, in logical coordinates, for click hit-testing. */
  function layoutFor(screen, state) {
    const buttons = [];
    if (screen === SCREEN_TITLE) {
      const bw = 180;
      const bh = 56;
      const gap = 20;
      const total = bw * 3 + gap * 2;
      const startX = (FIELD.width - total) / 2;
      DIFFICULTY_ORDER.forEach((key, index) => {
        buttons.push({
          id: `difficulty:${key}`, label: DIFFICULTY[key].label.toUpperCase(), x: startX + index * (bw + gap), y: 428, w: bw, h: bh,
          active: state.difficultyKey === key,
        });
      });
      buttons.push({ id: 'start', label: '▶  KICK OFF', x: (FIELD.width - 320) / 2, y: 516, w: 320, h: 66, primary: true, font: 26 });
    } else if (screen === SCREEN_PLAY) {
      buttons.push({ ...PAUSE_BUTTON });
    } else if (screen === SCREEN_PAUSED) {
      buttons.push({ id: 'resume', label: '▶  RESUME', x: (FIELD.width - 300) / 2, y: 400, w: 300, h: 60, primary: true });
      buttons.push({ id: 'menu', label: 'QUIT TO MENU', x: (FIELD.width - 300) / 2, y: 474, w: 300, h: 60 });
    } else if (screen === SCREEN_OVER) {
      buttons.push({ id: 'again', label: '↻  PLAY AGAIN', x: (FIELD.width - 320) / 2, y: 520, w: 320, h: 64, primary: true, font: 24 });
      buttons.push({ id: 'menu', label: 'CHANGE DIFFICULTY', x: (FIELD.width - 320) / 2, y: 596, w: 320, h: 48, font: 17 });
    }
    return buttons;
  }

  function drawTitle(state, ui) {
    context.fillStyle = 'rgba(6, 16, 11, 0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    textWithShadow('SUNSET STRIKERS', FIELD.width / 2, 168, 72, '#ffffff', 'center', '900');
    textWithShadow('5 v 5  ·  two minutes  ·  one golden hour', FIELD.width / 2, 208, 24, PALETTE.accent, 'center', '700');
    text('Ember FC  vs  Tide FC — first to the final whistle wins the Sunset Cup.', FIELD.width / 2, 258, 20, PALETTE.text, 'center');
    text('Pick a difficulty', FIELD.width / 2, 408, 18, PALETTE.muted, 'center', '700');
    for (const button of layoutFor(SCREEN_TITLE, state)) drawButton(button, ui.hover);
    text('Move WASD / arrows · hold SPACE to charge a shot · X or J to pass · SHIFT to sprint', FIELD.width / 2, 636, 16, PALETTE.muted, 'center');
    text('Click a team-mate\'s direction to pass that way · P pauses', FIELD.width / 2, 662, 16, PALETTE.muted, 'center');
    if (ui.best) text(ui.best, FIELD.width / 2, 700, 15, PALETTE.accent, 'center', '700');
  }

  function drawCountdown(state) {
    if (state.phase !== 'countdown') return;
    const value = 3 - Math.floor(state.phaseTime / 0.6);
    const label = value > 0 ? String(value) : 'GO!';
    const scale = 1 + (0.6 - (state.phaseTime % 0.6)) * 0.25;
    context.save();
    context.translate(FIELD.width / 2, FIELD.height / 2 - 20);
    context.scale(scale, scale);
    textWithShadow(label, 0, 40, 110, '#ffffff', 'center', '900');
    context.restore();
    text('Get ready…', FIELD.width / 2, FIELD.height / 2 + 90, 22, PALETTE.accent, 'center', '700');
  }

  function drawGoalBanner(state) {
    if (state.goalBanner <= 0 || state.goalTeam < 0) return;
    const team = state.goalTeam === 0 ? HOME : AWAY;
    const pop = 1 + Math.max(0, state.goalBanner - 2.2) * 0.4;
    context.save();
    context.translate(FIELD.width / 2, 210);
    context.scale(pop, pop);
    textWithShadow('GOAL!', 0, 30, 96, team.shirt, 'center', '900');
    context.restore();
    text(`${team.name} score — ${state.score[0]} : ${state.score[1]}`, FIELD.width / 2, 268, 28, '#ffffff', 'center', '800');
  }

  function drawPaused(state, ui) {
    context.fillStyle = 'rgba(6, 16, 11, 0.6)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel((FIELD.width - 560) / 2, 180, 560, 360);
    text('PAUSED', FIELD.width / 2, 262, 52, PALETTE.text, 'center', '900');
    text(`${HOME.short} ${state.score[0]} — ${state.score[1]} ${AWAY.short}   ·   ${clockText(state.clock)} left`, FIELD.width / 2, 312, 20, PALETTE.muted, 'center');
    text('Take a breath. The crowd is waiting.', FIELD.width / 2, 352, 18, PALETTE.muted, 'center');
    for (const button of layoutFor(SCREEN_PAUSED, state)) drawButton(button, ui.hover);
  }

  function drawOver(state, ui) {
    context.fillStyle = 'rgba(6, 16, 11, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const won = state.score[0] > state.score[1];
    const draw = state.score[0] === state.score[1];
    const title = won ? 'EMBER WIN THE CUP!' : draw ? 'IT ENDS ALL SQUARE' : 'TIDE TAKE THE CUP';
    const panelW = 640;
    const panelX = (FIELD.width - panelW) / 2;
    drawPanel(panelX, 96, panelW, 400);
    text('FULL TIME', FIELD.width / 2, 152, 20, PALETTE.accent, 'center', '800');
    textWithShadow(title, FIELD.width / 2, 210, 40, '#ffffff', 'center', '900');
    text(`${HOME.name}  ${state.score[0]}  —  ${state.score[1]}  ${AWAY.name}`, FIELD.width / 2, 262, 30, PALETTE.text, 'center', '800');
    const stats = state.stats;
    const possessionTotal = Math.max(1, stats.possession[0] + stats.possession[1]);
    const rows = [
      ['Shots', stats.shots[0], stats.shots[1]],
      ['On target', stats.onTarget[0], stats.onTarget[1]],
      ['Passes', stats.passes[0], stats.passes[1]],
      ['Saves', stats.saves[0], stats.saves[1]],
      ['Possession', `${Math.round((stats.possession[0] / possessionTotal) * 100)}%`, `${Math.round((stats.possession[1] / possessionTotal) * 100)}%`],
    ];
    let y = 316;
    for (const row of rows) {
      text(String(row[1]), FIELD.width / 2 - 150, y, 20, HOME.shirt, 'center', '800');
      text(row[0], FIELD.width / 2, y, 20, PALETTE.text, 'center');
      text(String(row[2]), FIELD.width / 2 + 150, y, 20, AWAY.shirt, 'center', '800');
      y += 32;
    }
    for (const button of layoutFor(SCREEN_OVER, state)) drawButton(button, ui.hover);
  }

  /** Paint one frame: the stadium, the pitch, the players and ball, then the HUD and panels. */
  function draw(state, screen, ui) {
    if (state.score[0] !== lastScore[0] || state.score[1] !== lastScore[1]) {
      lastScore = [...state.score];
      scorePop = 1;
    }
    if (scorePop > 0) scorePop = Math.max(0, scorePop - 0.03);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawStands();
    drawPitch();
    // The player you control is drawn last, on top of any marker standing on them.
    for (const player of state.players) if (!player.controlled) drawPlayer(player, state);
    for (const player of state.players) if (player.controlled) drawPlayer(player, state);
    drawBall(state);
    drawConfetti(state);
    // HUD and overlays are drawn without the shake, so text stays readable.
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHud(state, screen, ui);
    if (screen === SCREEN_TITLE) drawTitle(state, ui);
    else if (screen === SCREEN_PLAY) {
      drawCountdown(state);
      drawGoalBanner(state);
    } else if (screen === SCREEN_PAUSED) drawPaused(state, ui);
    else if (screen === SCREEN_OVER) drawOver(state, ui);
  }

  /** Convert a client-pixel point to logical playfield coordinates. */
  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = canvas.width / rect.width;
    return {
      x: (clientX * ratio - view.x) / view.scale,
      y: (clientY * ratio - view.y) / view.scale,
    };
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, layoutFor, toLogical };
}
