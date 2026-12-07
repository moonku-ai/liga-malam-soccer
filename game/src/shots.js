// Scene screenshot di balik ?shot=play|attack|goal|end. Setiap scene memainkan aturan
// asli maju dari dunia baru dengan autopilot (kedua tim bot), jadi frame-nya adalah
// momen laga yang nyata dan seed yang sama selalu memberi frame yang sama.
import { STEP } from './config.js';
import { EVENT_GOAL } from './world.js';
import { SCREEN_MENU, SCREEN_PLAY, SCREEN_FULL } from './render.js';

const PLAY_SECONDS = 26;
const ATTACK_LIMIT = 60;
const GOAL_LIMIT = 150;
const END_LIMIT = 400;

export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'attack' && name !== 'goal' && name !== 'end') {
    return { screen: SCREEN_MENU };
  }
  if (name === 'end') {
    let steps = 0;
    while (world.state.phase !== 'fulltime' && steps < END_LIMIT / STEP) {
      world.step(STEP, null, true);
      steps += 1;
    }
    return { screen: SCREEN_FULL };
  }
  const limit = name === 'goal' ? GOAL_LIMIT : name === 'attack' ? ATTACK_LIMIT : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    const ev = world.step(STEP, null, true);
    if (name === 'goal' && (ev & EVENT_GOAL)) {
      // Biarkan selebrasi berjalan 0,5 detik supaya overlay GOOOL! membesar penuh.
      for (let j = 0; j < 30; j += 1) world.step(STEP, null, true);
      break;
    }
    if (name === 'attack') {
      const b = world.state.ball;
      const inThird = b.x > 900 && (b.owner === null || b.owner.home);
      const shotRecently = world.state.stats[0].shots > 0 && world.state.time > 8;
      if (inThird && shotRecently) break;
    }
  }
  return { screen: SCREEN_PLAY };
}
