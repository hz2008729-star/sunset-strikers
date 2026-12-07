// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot. ?demo=1 plays
// the match with the autopilot driving your player (with ?ff=N to fast-forward it), for testing.
import { BEST_KEY, PITCH, PITCH_CENTRE, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICKOFF, EVENT_PASS, EVENT_POST, EVENT_SAVE, EVENT_SHOT } from './world.js';
import { createAutopilot } from './ai.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const demo = params.get('demo') === '1';
const fastForward = Math.max(1, Math.min(20, Number.parseInt(params.get('ff') ?? '1', 10) || 1));
const difficultyParam = params.get('difficulty');
const difficulty = ['amateur', 'pro', 'legend'].includes(difficultyParam) ? difficultyParam : 'pro';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), difficulty);
const renderer = createRenderer(canvas);
const audio = createAudio();
const autopilot = createAutopilot(world);

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the last result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Exposed for automated checks: the staged world, read-only from outside.
  window.__shotWorld = world;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { hover: null, best: scene.best || readBest() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotReady = true;
      window.__shotInfo = { screen: scene.screen, score: [...world.state.score], phase: world.state.phase, clock: world.state.clock };
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let clickMoveTarget = null;
  let lastPitchClick = null;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.resume();
    audio.click();
    world.reset();
    clickMoveTarget = null;
    lastPitchClick = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Ember FC against Tide FC, two minutes.');
  }

  function toMenu() {
    audio.click();
    world.reset();
    screen = SCREEN_TITLE;
    announce('Sunset Strikers. Pick a difficulty and kick off.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = `Last result: Ember FC ${world.state.score[0]} — ${world.state.score[1]} Tide FC`;
    best = result;
    saveBest(result);
    announce(`Full time. Ember FC ${world.state.score[0]}, Tide FC ${world.state.score[1]}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_SHOT) audio.kick(0.7);
    if (events & EVENT_PASS) audio.pass();
    if (events & EVENT_POST) audio.post();
    if (events & EVENT_SAVE) audio.kick(0.3);
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(1);
      announce(`Goal! Ember FC ${world.state.score[0]}, Tide FC ${world.state.score[1]}.`);
    }
    if (events & EVENT_KICKOFF) audio.whistle(1);
    if (events & EVENT_FULLTIME) {
      audio.whistle(3);
      endGame();
    }
  }

  function buildControl() {
    if (demo) return autopilot.controlFor(STEP);
    const move = input.moveVector();
    const state = world.state;
    const controlled = state.players[state.controlledIndex];
    const hasBall = state.ball.owner === state.controlledIndex;
    if (move.x !== 0 || move.y !== 0) clickMoveTarget = null;
    // While a shot charges, publish the aim the release will use, so the renderer can
    // draw the shooter's guide line live instead of leaving the player guessing.
    state.aimOffsetY = hasBall && input.shootHeld() ? move.y * 130 : 0;

    const control = {
      moveX: move.x, moveY: move.y,
      sprint: input.sprintHeld(),
      charge: input.shootHeld() && hasBall,
      shoot: null, pass: null,
      clickMove: clickMoveTarget,
    };
    const release = input.takeShootRelease();
    if (release && hasBall) {
      const goalX = controlled.team === 0 ? PITCH.x + PITCH.width : PITCH.x;
      const aimX = goalX - state.ball.x;
      const aimY = PITCH_CENTRE.y + move.y * 130 - state.ball.y;
      control.shoot = { power: Math.max(0.35, release.power), ax: aimX, ay: aimY };
    }
    if (input.takePass() && hasBall) {
      if (lastPitchClick && performance.now() - lastPitchClick.at < 1200) {
        control.pass = { tx: lastPitchClick.x, ty: lastPitchClick.y };
      } else {
        control.pass = { tx: controlled.x + controlled.faceX * 320, ty: controlled.y + controlled.faceY * 320 };
      }
    }
    return control;
  }

  function handleClicks() {
    const clicks = input.takeClicks();
    if (clicks.length === 0) return;
    audio.resume();
    const buttons = renderer.layoutFor(screen, world.state);
    for (const click of clicks) {
      const point = renderer.toLogical(click.x, click.y);
      let hit = null;
      for (const button of buttons) {
        if (point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h) {
          hit = button;
          break;
        }
      }
      if (hit) {
        if (hit.id.startsWith('difficulty:')) {
          world.setDifficulty(hit.id.split(':')[1]);
          audio.click();
        } else if (hit.id === 'start' || hit.id === 'again') startGame();
        else if (hit.id === 'pause') {
          if (screen === SCREEN_PLAY) {
            screen = SCREEN_PAUSED;
            announce('Paused.');
          }
        } else if (hit.id === 'resume') {
          screen = SCREEN_PLAY;
          announce('Playing.');
        } else if (hit.id === 'menu') toMenu();
        continue;
      }
      // A click on the pitch: pass toward it if we have the ball, else run there.
      if (screen === SCREEN_PLAY && point.y > 54) {
        lastPitchClick = { x: point.x, y: point.y, at: performance.now() };
        if (world.state.ball.owner === world.state.controlledIndex) {
          // The pass itself fires on the next frame's control via lastPitchClick; also nudge now.
          clickMoveTarget = null;
        } else {
          clickMoveTarget = { x: point.x, y: point.y };
        }
      }
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function stepWorld() {
    if (screen !== SCREEN_PLAY) return;
    const events = world.step(STEP, buildControl());
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        stepWorld();
        accumulator -= STEP;
        if (screen !== SCREEN_PLAY) {
          accumulator = 0;
          break;
        }
      }
      if (demo && screen === SCREEN_PLAY) {
        for (let index = 1; index < fastForward; index += 1) stepWorld();
      }
    } else {
      accumulator = 0;
      // The title screen idles the world behind its panel; a finished match restarts.
      if (screen === SCREEN_TITLE) {
        if (world.state.phase === 'over') world.reset();
        else world.step(STEP, null);
      }
    }
    const pointer = input.pointer();
    const hover = pointer.x >= 0 ? renderer.toLogical(pointer.x, pointer.y) : null;
    renderer.draw(world.state, screen, { hover, best });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // For automated testing: the live world, screen and score, read-only from outside.
  window.__match = {
    world,
    screen: () => screen,
    score: () => [...world.state.score],
    phase: () => world.state.phase,
    clock: () => world.state.clock,
    start: startGame,
  };

  if (demo) {
    announce('Demo match: the autopilot is playing.');
    startGame();
  } else {
    announce('Sunset Strikers. Pick a difficulty and kick off.');
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
