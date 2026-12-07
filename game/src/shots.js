// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from
// a fresh world, steered by the autopilot, so the frame is what a real match looks like and the
// same seed always gives the same frame. The start scene shows the title over a formed-up pitch;
// play stops mid-match with the ball live; end plays a whole match to the full-time whistle.
import { STEP, TEAMS } from './config.js';
import { createAutopilot } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 34;
const END_LIMIT_SECONDS = 900;

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the last-result line for the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Pose the kick-off: step through the countdown only, so the teams stand in formation,
    // the ball sits on the centre spot and the clock still reads 2:00.
    for (let index = 0; index < START_SECONDS / STEP && world.state.phase === 'countdown'; index += 1) {
      world.step(STEP, null);
    }
    return { screen: SCREEN_TITLE, best: '' };
  }
  const autopilot = createAutopilot(world);
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS + 12;
  let steps = 0;
  for (let index = 0; index < limit / STEP; index += 1) {
    const control = world.state.phase === 'play' ? autopilot.controlFor(STEP) : null;
    world.step(STEP, control);
    steps += 1;
    if (world.state.phase === 'over') break;
    // The play scene wants the ball live in open play, not a kick-off countdown: keep going
    // a little past the mark until play resumes.
    if (name === 'play' && steps * STEP > PLAY_SECONDS && world.state.phase === 'play') break;
  }
  if (name === 'end' && world.state.phase !== 'over') {
    // A match that somehow ran long is finished by hand, so the end scene always shows a result.
    world.state.clock = 0;
    world.state.phase = 'over';
    world.state.phaseTime = 0;
  }
  const over = world.state.phase === 'over';
  const best = over
    ? `Last result: ${TEAMS[world.state.teams[0]].name} ${world.state.score[0]} — ${world.state.score[1]} ${TEAMS[world.state.teams[1]].name}`
    : '';
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best };
}
