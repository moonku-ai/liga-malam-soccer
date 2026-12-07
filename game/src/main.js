// Liga Malam — boot + mesin layar: menu → susunan pemain → laga ⇄ jeda →
// turun minum → full time → (turnamen: laga berikut / trofi) / adu penalti.
// ?seed=N menetapkan laga. ?shot=play|attack|goal|end (+&seed=N) menggelar scene
// itu, melukisnya dua kali, lalu menyetel window.__shotReady untuk screenshot.
import { VIEW, STEP, TEAMS, DIFFS, FORMATION_NAMES, BEST_KEY, SAVE_KEY } from './config.js';
import { createRandom, clamp } from './random.js';
import { createWorld, EVENT_GOAL, EVENT_SHOT, EVENT_SAVE, EVENT_FOUL, EVENT_HALF, EVENT_FULL, EVENT_POST, EVENT_CORNER, EVENT_WHISTLE, EVENT_SUB, EVENT_PENALTY } from './world.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_STATS } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_MENU, SCREEN_LINEUP, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_HALF, SCREEN_FULL, SCREEN_PENALTY, SCREEN_CEREMONY } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

const ui = {
  menuIndex: 0,
  mode: 'tournament',
  homeIdx: 0,
  oppIdx: 1,
  diff: 'pro',
  formation: '2-3-1',
  bracket: [],
  roundIdx: 0,
  topScorer: [],
  muted: false,
  get teamName() { return TEAMS[this.homeIdx].name; },
  get oppName() { return TEAMS[this.oppIdx].name; },
  get diffLabel() { return DIFFS[this.diff].label; },
};

let world = null;
let screen = SCREEN_MENU;
let time = 0;
let lastGoalCount = 0;

function announce(msg) { status.textContent = msg; }

function loadSave() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : { bestRound: '', wins: 0 };
  } catch { return { bestRound: '', wins: 0 }; }
}
function storeSave(s) {
  try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* penyimpanan boleh mati */ }
}
const save = loadSave();

function buildBracket() {
  // 8 tim, tim kita di slot 0; sisanya diacak oleh seed — lawan QF/SF/F berurutan.
  const rnd = createRandom(seed ^ 0x5f3a);
  const others = TEAMS.map((_, i) => i).filter((i) => i !== ui.homeIdx);
  for (let i = others.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const t = others[i]; others[i] = others[j]; others[j] = t;
  }
  ui.bracket = [ui.homeIdx, ...others];
  ui.roundIdx = 0;
  ui.topScorer = [];
}

function roundLabel() {
  if (ui.mode !== 'tournament') return ui.mode === 'penalties' ? 'Adu Penalti' : 'Laga Cepat';
  return ['Perempat Final', 'Semifinal', 'Final'][ui.roundIdx] || 'Final';
}

function currentOpponent() {
  if (ui.mode === 'tournament') return ui.bracket[1 + ui.roundIdx * 2] ?? ui.bracket[1];
  return ui.oppIdx;
}

function startMatch() {
  const opp = currentOpponent();
  world = createWorld(createRandom(seed + ui.roundIdx * 101 + (ui.mode === 'tournament' ? 7 : 0)), {
    homeIdx: ui.homeIdx,
    awayIdx: opp,
    diff: ui.diff,
    mode: ui.mode === 'penalties' ? 'penalties' : ui.mode,
    formation: ui.formation,
    rain: true,
    roundLabel: roundLabel(),
  });
  lastGoalCount = 0;
  screen = SCREEN_LINEUP;
  announce('Susunan pemain ' + TEAMS[ui.homeIdx].name + ' melawan ' + TEAMS[opp].name + '.');
}

function beginPlay() {
  screen = SCREEN_PLAY;
  audio.unlock();
  audio.startAmbience();
  announce('Laga dimulai. ' + roundLabel() + '.');
}

function collectTopScorer() {
  const map = new Map();
  for (const s of ui.topScorer) map.set(s.name, { ...s });
  for (let t = 0; t < 2; t += 1) {
    for (const p of world.state.teams[t].players) {
      if (p.goals <= 0) continue;
      const key = p.name;
      const cur = map.get(key) || { name: p.name, team: world.state.teams[t].info.short, goals: 0 };
      cur.goals += p.goals;
      map.set(key, cur);
    }
  }
  ui.topScorer = [...map.values()].sort((a, b) => b.goals - a.goals).slice(0, 5);
}

function handleMatchEnd() {
  collectTopScorer();
  save.wins += world.state.score[0] > world.state.score[1] ? 1 : 0;
  if (ui.mode === 'tournament' && world.state.score[0] > world.state.score[1]) {
    save.bestRound = roundLabel();
    storeSave(save);
  }
  announce('Full time: ' + world.state.score[0] + '-' + world.state.score[1] + '.');
}

function nextAfterFulltime() {
  if (ui.mode === 'tournament' && world.state.score[0] > world.state.score[1]) {
    if (ui.roundIdx >= 2) { screen = SCREEN_CEREMONY; audio.cheer(true); return; }
    ui.roundIdx += 1;
    startMatch();
    return;
  }
  if (ui.mode === 'tournament' && world.state.score[0] === world.state.score[1] && world.state.pens && world.state.pens.done) {
    // Seri setelah penalti: pemenang penalti menentukan.
    if (world.state.pens.winner === 0) {
      if (ui.roundIdx >= 2) { screen = SCREEN_CEREMONY; audio.cheer(true); return; }
      ui.roundIdx += 1;
      startMatch();
      return;
    }
  }
  screen = SCREEN_MENU;
}

function playEventSounds(ev) {
  if (ev & EVENT_GOAL) {
    audio.cheer(true);
    audio.whistle(false);
    renderer.spawnConfetti(world.state.ball.x, 120, 90);
  }
  if (ev & EVENT_SHOT) audio.kick(0.8);
  if (ev & EVENT_SAVE) audio.save();
  if (ev & EVENT_FOUL) audio.whistle(false);
  if (ev & EVENT_HALF) audio.whistle(true);
  if (ev & EVENT_FULL) { audio.whistle(true); handleMatchEnd(); }
  if (ev & EVENT_POST) audio.post();
  if (ev & EVENT_CORNER) audio.click();
  if (ev & EVENT_SUB) audio.click();
  if (ev & EVENT_PENALTY) audio.cheer(false);
}

// ---- navigasi menu (keyboard + klik) ----
let menuCooldown = 0;
function menuKeys(dt) {
  menuCooldown -= dt;
  const acts = input.takeActions();
  const mv = input.move();
  if (menuCooldown > 0) return;
  if (mv.y < 0) { ui.menuIndex = (ui.menuIndex + 2) % 3; menuCooldown = 0.18; audio.click(); }
  else if (mv.y > 0) { ui.menuIndex = (ui.menuIndex + 1) % 3; menuCooldown = 0.18; audio.click(); }
  else if (mv.x !== 0) {
    if (mv.x > 0) { ui.homeIdx = (ui.homeIdx + 1) % TEAMS.length; }
    else { ui.homeIdx = (ui.homeIdx + TEAMS.length - 1) % TEAMS.length; }
    ui.oppIdx = (ui.homeIdx + 1) % TEAMS.length;
    menuCooldown = 0.18;
    audio.click();
  }
  if (acts & ACTION_CONFIRM) {
    audio.unlock();
    ui.mode = ['tournament', 'quick', 'penalties'][ui.menuIndex];
    if (ui.mode === 'tournament') buildBracket();
    startMatch();
  }
}

canvas.addEventListener('pointerdown', (event) => {
  if (screen !== SCREEN_MENU) return;
  const r = canvas.getBoundingClientRect();
  const x = (event.clientX - r.left) * (VIEW.width / r.width);
  const y = (event.clientY - r.top) * (VIEW.height / r.height);
  for (let i = 0; i < 3; i += 1) {
    const cy = 150 + i * 74;
    if (x > 190 && x < 1090 && y > cy && y < cy + 62) {
      ui.menuIndex = i;
      ui.mode = ['tournament', 'quick', 'penalties'][i];
      if (ui.mode === 'tournament') buildBracket();
      audio.unlock();
      startMatch();
      return;
    }
  }
});

function runShot(name) {
  const w = createWorld(createRandom(seed), {
    homeIdx: 0, awayIdx: 1, diff: 'pro', mode: 'tournament', formation: '2-3-1', rain: true, roundLabel: 'Semifinal',
  });
  const scene = stageShot(name, w);
  world = w;
  if (name === 'end') collectTopScorer();
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui, 5, 1 / 60);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

let menuWorld = null;
function runGame() {
  buildBracket();
  menuWorld = createMenuWorld();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    time += dt;

    if (screen === SCREEN_MENU) {
      menuKeys(dt);
    } else if (screen === SCREEN_LINEUP) {
      const acts = input.takeActions();
      const mv = input.move();
      if (mv.x !== 0 && menuCooldown <= 0) {
        const idx = FORMATION_NAMES.indexOf(ui.formation);
        ui.formation = FORMATION_NAMES[(idx + (mv.x > 0 ? 1 : FORMATION_NAMES.length - 1)) % FORMATION_NAMES.length];
        if (world) world.state.formation = ui.formation;
        menuCooldown = 0.2;
        audio.click();
      }
      menuCooldown -= dt;
      if (acts & ACTION_CONFIRM) {
        if (ui.mode === 'penalties') { world.startPenalties(); screen = SCREEN_PENALTY; }
        else beginPlay();
      }
      if (acts & ACTION_PAUSE) screen = SCREEN_MENU;
    } else if (screen === SCREEN_PLAY) {
      accumulator += dt;
      if (input.peekActions() & ACTION_PAUSE) {
        input.takeActions();
        screen = SCREEN_PAUSED;
        accumulator = 0;
        announce('Jeda.');
      } else {
        while (accumulator >= STEP) {
          const ev = world.step(STEP, input, false);
          playEventSounds(ev);
          if (world.state.phase === 'halftime') { screen = SCREEN_HALF; accumulator = 0; break; }
          if (world.state.phase === 'fulltime') { screen = SCREEN_FULL; accumulator = 0; break; }
          if (world.state.phase === 'penalty') { screen = SCREEN_PENALTY; accumulator = 0; break; }
          accumulator -= STEP;
        }
        if (screen === SCREEN_PLAY) audio.setCrowd(world.state.crowd);
      }
      if (world.state.score[0] + world.state.score[1] > lastGoalCount) {
        lastGoalCount = world.state.score[0] + world.state.score[1];
      }
    } else if (screen === SCREEN_PAUSED) {
      const acts = input.takeActions();
      if (acts & (ACTION_PAUSE | ACTION_CONFIRM)) { screen = SCREEN_PLAY; announce('Lanjut.'); }
    } else if (screen === SCREEN_HALF) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const ev = world.step(STEP, input, false);
        playEventSounds(ev);
        if (world.state.phase === 'kickoff' || world.state.phase === 'play') { screen = SCREEN_PLAY; accumulator = 0; break; }
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_FULL) {
      const acts = input.takeActions();
      if (acts & ACTION_CONFIRM) nextAfterFulltime();
    } else if (screen === SCREEN_PENALTY) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const ev = world.step(STEP, input, false);
        playEventSounds(ev);
        if (world.state.phase === 'fulltime') { screen = SCREEN_FULL; break; }
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_CEREMONY) {
      const acts = input.takeActions();
      if (acts & ACTION_CONFIRM) screen = SCREEN_MENU;
    }

    if (screen !== SCREEN_MENU && world) {
      renderer.draw(world.state, screen, ui, time, dt);
    } else if (screen === SCREEN_MENU) {
      renderer.draw((world || menuWorld).state, SCREEN_MENU, ui, time, dt);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda (tab disembunyikan).');
    }
  });

  announce('Liga Malam. Pilih mode dan tekan Enter.');
  requestAnimationFrame(frame);
}

function createMenuWorld() {
  const w = createWorld(createRandom(seed), { homeIdx: 0, awayIdx: 1, diff: 'pro', mode: 'quick' });
  return w;
}

if (shot) runShot(shot);
else runGame();
