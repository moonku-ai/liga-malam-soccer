// Liga Malam — simulasi laga 7v7. Tanpa DOM: bisa dijalankan headless oleh test-balance.
// Semua acak dari random seed (deterministik). Satu langkah = STEP detik.
import { FIELD, BALL_R, PLAYER_R, HALF_SECONDS, ET_SECONDS, CLOCK_RATE, DIFFS, FORMATIONS, TACTICS, TEAMS, FIRST, LAST } from './config.js';
import { createRandom, clamp, dist } from './random.js';

export const EVENT_GOAL = 1;
export const EVENT_SHOT = 2;
export const EVENT_SAVE = 4;
export const EVENT_FOUL = 8;
export const EVENT_HALF = 16;
export const EVENT_FULL = 32;
export const EVENT_POST = 64;
export const EVENT_CORNER = 128;
export const EVENT_WHISTLE = 256;
export const EVENT_SUB = 512;
export const EVENT_PENALTY = 1024;

const GOAL_TOP = FIELD.y + (FIELD.h - FIELD.goalH) / 2;
const GOAL_BOT = GOAL_TOP + FIELD.goalH;

const COMMENT_GOAL = ['GOOOL! {p} membobol gawang {t}!', 'GOOOL! Tendangan {p} tak terbendung!', 'GOOOL! Stadion meledak! {p} mencetak gol!', 'GOOOL! {p} menaklukkan kiper {t}!'];
const COMMENT_SAVE = ['Penyelamatan gemilang kiper {t}!', 'Kiper {t} terbang menepis bola!', 'Tendangan keras dimentahkan kiper {t}!'];
const COMMENT_SHOT = ['Tembakan {p} melesat!', '{p} melepas tembakan dari luar kotak!', 'Peluang emas untuk {t}!'];
const COMMENT_PASS = ['Umpan terobosan {p} membelah pertahanan!', '{p} mengalirkan bola dengan tenang.'];
const COMMENT_FOUL = ['Pelanggaran! Wasit meniup peluit.', 'Tekel keras {p} — tendangan bebas untuk {t}.'];
const COMMENT_FLAVOR = [
  'Lampu sorot menyala terang di atas Stadion Malam.',
  'Suporter menyanyikan yel-yel di tribun utara.',
  'Hujan rintik membasahi rumput malam ini.',
  'Pelatih berteriak dari pinggir lapangan.',
  'Bola bergulir cepat di rumput yang basah.',
  'Suasana malam makin panas di tribun.',
];

function pick(rnd, arr) { return arr[Math.floor(rnd() * arr.length)]; }
function fill(template, vars) { let s = template; for (const k in vars) s = s.split('{' + k + '}').join(vars[k]); return s; }

function makeName(rnd) {
  return pick(rnd, FIRST) + ' ' + pick(rnd, LAST);
}

function makeSquad(rnd, teamIdx) {
  // 7 starter + 3 cadangan. Atribut 55..92, kiper lebih kuat di refleks (sht rendah).
  const squad = [];
  for (let i = 0; i < 10; i += 1) {
    const spd = 58 + Math.floor(rnd() * 30);
    const sht = i === 0 ? 30 + Math.floor(rnd() * 15) : 55 + Math.floor(rnd() * 35);
    const sta = 60 + Math.floor(rnd() * 32);
    squad.push({ name: makeName(rnd), spd, sht, sta, team: teamIdx });
  }
  return squad;
}

export function createWorld(random, opts) {
  const rnd = random || createRandom(1);
  const options = opts || {};
  const diffKey = options.diff || 'pro';
  const rain = options.rain !== false;

  const state = {
    seed: options.seed || 1,
    diff: diffKey,
    rain,
    homeIdx: options.homeIdx || 0,
    awayIdx: options.awayIdx === undefined ? 1 : options.awayIdx,
    formation: options.formation || '2-3-1',
    mode: options.mode || 'quick', // quick | tournament | penalties
    roundLabel: options.roundLabel || 'Laga Cepat',
    teams: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: 0 },
    clock: { minute: 0, half: 1, et: false },
    score: [0, 0],
    phase: 'kickoff', // kickoff|play|throwin|corner|freekick|goalkick|goal|halftime|fulltime|penalty|ceremony
    phaseT: 0,
    setPiece: null, // {kind, team, x, y, aimX, aimY}
    stats: [null, null],
    events: [],
    ticker: '',
    tickerT: 0,
    crowd: 0.45,
    possession: [0, 0],
    tactic: 'seimbang',
    controlled: 6, // index pemain home yang dikendalikan (default penyerang)
    subUsed: 0,
    pens: null, // {kicks:[], home:0, away:0, turn:0, kicker:0, phase:'aim'|'done'}
    motm: null,
    topScorer: options.topScorer || null,
    time: 0,
    goalFlash: 0,
    scorer: null,
    lastPass: null, // {player, time} — operan terakhir, untuk hitung assist
    shotsLog: [],
    kickoffTeam: 0,
    debug: { saveTry: 0, saveOk: 0, goalShot: 0, goalDribble: 0, postHits: 0 },
  };

  function freshStats() {
    return { shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, tacklesWon: 0, fouls: 0, corners: 0, xg: 0, saves: 0, poss: 0 };
  }

  function buildTeams() {
    state.teams = [];
    for (let t = 0; t < 2; t += 1) {
      const teamIdx = t === 0 ? state.homeIdx : state.awayIdx;
      const info = TEAMS[teamIdx];
      const squad = makeSquad(rnd, teamIdx);
      const players = [];
      for (let i = 0; i < 7; i += 1) {
        const s = squad[i];
        players.push({
          idx: i, name: s.name, spd: s.spd, sht: s.sht, sta: s.sta,
          x: 0, y: 0, vx: 0, vy: 0, stamina: 100, home: t === 0,
          role: i, slideT: 0, tackleCd: 0, diveT: 0, diveX: 0, diveY: 0,
          goals: 0, assists: 0, shots: 0, passes: 0, tackles: 0, saves: 0,
          rating: 6.0, facing: t === 0 ? 0 : Math.PI, stagger: 0,
        });
      }
      state.teams.push({
        info, players, bench: squad.slice(7),
        tactic: 'seimbang', formation: state.formation,
      });
    }
    state.stats = [freshStats(), freshStats()];
  }

  function formationPos(team, idx, ballX, ballY) {
    const f = FORMATIONS[team.formation] || FORMATIONS['2-3-1'];
    const rel = f[idx];
    const tac = TACTICS[team.tactic];
    // Geser formasi mengikuti bola + taktik (menyerang = maju, bertahan = mundur).
    const shiftX = (ballX - (FIELD.x + FIELD.w / 2)) / FIELD.w * 0.16 + tac.push;
    const shiftY = (ballY - (FIELD.y + FIELD.h / 2)) / FIELD.h * 0.08;
    let px = rel[0] + shiftX;
    let py = rel[1] + shiftY;
    if (!team.players[idx].home) px = 1 - px;
    px = clamp(px, 0.04, 0.96);
    py = clamp(py, 0.08, 0.92);
    return { x: FIELD.x + px * FIELD.w, y: FIELD.y + py * FIELD.h };
  }

  function placeKickoff() {
    for (let t = 0; t < 2; t += 1) {
      const team = state.teams[t];
      for (let i = 0; i < 7; i += 1) {
        const p = team.players[i];
        const pos = formationPos(team, i, FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h / 2);
        p.x = pos.x; p.y = pos.y; p.vx = 0; p.vy = 0; p.slideT = 0; p.diveT = 0; p.stagger = 0;
      }
    }
    state.ball.x = FIELD.x + FIELD.w / 2;
    state.ball.y = FIELD.y + FIELD.h / 2;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.vz = 0;
    state.ball.owner = null;
    state.ball.lastTouch = 0;
  }

  function logEvent(text) {
    state.events.push({ minute: Math.floor(state.clock.minute), half: state.clock.half, text });
    if (state.events.length > 40) state.events.shift();
  }

  function setTicker(text) { state.ticker = text; state.tickerT = 6; }

  function teamName(t) { return state.teams[t].info.short; }

  function xgFor(x, y, attackingRight) {
    const gx = attackingRight ? FIELD.x + FIELD.w : FIELD.x;
    const d = dist(x, y, gx, FIELD.y + FIELD.h / 2);
    const angle = Math.abs(Math.atan2(Math.abs(y - (FIELD.y + FIELD.h / 2)), Math.abs(gx - x)));
    const base = clamp(0.22 - d / 1600, 0.01, 0.2);
    return clamp(base * (0.55 + angle * 0.5), 0.02, 0.92);
  }

  function reset() {
    state.clock = { minute: 0, half: 1, et: false };
    state.score = [0, 0];
    state.phase = 'kickoff';
    state.phaseT = 0;
    state.setPiece = null;
    state.events = [];
    state.ticker = 'Selamat malam dari Stadion Malam! Laga segera dimulai.';
    state.tickerT = 6;
    state.crowd = 0.45;
    state.possession = [0, 0];
    state.tactic = 'seimbang';
    state.controlled = 6;
    state.subUsed = 0;
    state.pens = null;
    state.motm = null;
    state.time = 0;
    state.goalFlash = 0;
    state.scorer = null;
    buildTeams();
    placeKickoff();
  }

  // ---- bola & pemain ----
  function nearestPlayer(x, y, team, maxD) {
    let best = null, bd = maxD === undefined ? 1e9 : maxD;
    const ps = state.teams[team].players;
    for (let i = 0; i < ps.length; i += 1) {
      const d = dist(x, y, ps[i].x, ps[i].y);
      if (d < bd) { bd = d; best = ps[i]; }
    }
    return best;
  }

  function ballFree() { return state.ball.owner === null; }

  function giveBall(p) {
    // Tembakan berakhir saat bola ditangkap — shotBy basi tidak boleh dipakai lagi.
    state.ball.shotBy = null;
    state.ball.owner = p;
    state.ball.lastTouch = p.home ? 0 : 1;
    state.ball.vx = 0; state.ball.vy = 0;
  }

  function releaseBall(vx, vy, vz) {
    state.ball.owner = null;
    // Tembakan sebelumnya berakhir: shotBy basi tidak boleh jadi "penembak" gol/save berikutnya.
    state.ball.shotBy = null;
    state.ball.shotCounted = false;
    state.ball.savedChecked = false;
    state.ball.vx = vx; state.ball.vy = vy; state.ball.vz = vz || 0;
  }

  function passBall(from, target, through) {
    const st = state.stats[from.home ? 0 : 1];
    st.passes += 1; from.passes += 1;
    let tx = target.x, ty = target.y;
    if (through) { tx += target.vx * 0.5 + (from.home ? 90 : -90); ty += target.vy * 0.4; }
    const d = dist(from.x, from.y, tx, ty);
    const speed = clamp(260 + d * 1.1, 300, 620);
    const err = (rnd() - 0.5) * teamDiff(from.home ? 0 : 1).aiPassErr * 60;
    const ang = Math.atan2(ty - from.y, tx - from.x);
    releaseBall(Math.cos(ang) * speed, Math.sin(ang) * speed + err, 0);
    state.ball.passTarget = target;
    state.ball.passFrom = from;
    state.lastPass = { player: from, time: state.time };
  }

  function shootBall(from, aimX, aimY, chip) {
    const attackingRight = from.home;
    const gx = attackingRight ? FIELD.x + FIELD.w : FIELD.x;
    const gy = FIELD.y + FIELD.h / 2 + (aimY !== undefined ? (aimY - (FIELD.y + FIELD.h / 2)) * 0.6 : (rnd() - 0.5) * 70);
    const d = dist(from.x, from.y, gx, gy);
    const st = state.stats[from.home ? 0 : 1];
    st.shots += 1; from.shots += 1;
    const xg = xgFor(from.x, from.y, attackingRight);
    st.xg += xg;
    const spread = (100 - from.sht) * 1.2 + d * 0.09;
    const aimErr = (rnd() - 0.5) * spread * 2;
    const power = clamp(560 + (from.sht - 60) * 4 + (chip ? -160 : 0), 380, 780);
    const ang = Math.atan2(gy + aimErr - from.y, gx - from.x);
    releaseBall(Math.cos(ang) * power, Math.sin(ang) * power, chip ? 190 : 0);
    state.ball.shotBy = from;
    state.ball.shotDist = d;
    const entry = { x: from.x, y: from.y, team: from.home ? 0 : 1, scored: false };
    state.shotsLog.push(entry);
    state.ball.shotEntry = entry;
    state.ball.shotCounted = false;
    state.ball.savedChecked = false;
    state.ball.shotXg = xg;
    state.ball.shotChip = !!chip;
    return EVENT_SHOT;
  }

  function gkOf(team) { return state.teams[team].players[0]; }

  function trySave(shooter) {
    state.debug.saveTry += 1;
    const defTeam = shooter.home ? 1 : 0;
    const gk = gkOf(defTeam);
    const gx = shooter.home ? FIELD.x + FIELD.w : FIELD.x;
    const owned = state.ball.owner === shooter;
    const ballMovingToGoal = owned || (shooter.home ? state.ball.vx > 200 : state.ball.vx < -200);
    if (!ballMovingToGoal || state.ball.z > 60) return false;
    const gkSkill = teamDiff(defTeam).aiGk * (0.7 + gk.sta / 300);
    const dToLine = Math.abs(state.ball.x - gx);
    if (dToLine > 240) return false;
    // Peluang penyelamatan: makin dekat kiper ke garis tembak, makin besar.
    const lineY = state.ball.y + (state.ball.vy / Math.max(1, Math.abs(state.ball.vx))) * dToLine;
    const gap = Math.abs(lineY - gk.y);
    const distBonus = clamp(((state.ball.shotDist || 0) - 150) / 600, 0, 0.2);
    const p = clamp(gkSkill * 1.25 - gap / 500 + distBonus, 0.12, 0.92);
    if (rnd() < p) {
      state.debug.saveOk += 1;
      gk.diveT = 0.55; gk.diveX = clamp(lineY, GOAL_TOP, GOAL_BOT); gk.diveY = gk.y;
      // Defleksi: 30% penyelamatan membelokkan bola keluar jadi sepak pojok.
      // Tetap dihitung penyelamatan + on-target (tembakan itu memang tepat sasaran).
      if (!owned && rnd() < 0.3) {
        const attTeam = shooter.home ? 0 : 1;
        gk.saves += 1; state.stats[defTeam].saves += 1;
        state.stats[attTeam].onTarget += 1;
        state.stats[attTeam].corners += 1;
        const cy = lineY < FIELD.y + FIELD.h / 2 ? FIELD.y + 10 : FIELD.y + FIELD.h - 10;
        const cx = attTeam === 0 ? FIELD.x + FIELD.w - 10 : FIELD.x + 10;
        startSetPiece({ kind: 'corner', team: attTeam, x: cx, y: cy });
        setTicker('Ditepis kiper! Bola keluar — sepak pojok untuk ' + teamName(attTeam) + '.');
        return true;
      }
      if (owned) {
        // Smother: kiper menyergap pembawa bola — dihitung tekel, bukan penyelamatan,
        // dan penyerang terhuyung supaya tidak langsung merebut lagi.
        state.stats[defTeam].tacklesWon += 1; gk.tackles += 1;
        shooter.stagger = 0.6;
      } else {
        gk.saves += 1; state.stats[defTeam].saves += 1;
        state.stats[shooter.home ? 0 : 1].onTarget += 1;
      }
      const dir = shooter.home ? -1 : 1;
      releaseBall(dir * (380 + rnd() * 140), (rnd() - 0.5) * 240, 150);
      setTicker(fill(pick(rnd, COMMENT_SAVE), { t: teamName(defTeam) }));
      logEvent('Penyelamatan ' + gk.name + ' (' + teamName(defTeam) + ')');
      state.crowd = clamp(state.crowd + 0.12, 0, 1);
      return true;
    }
    return false;
  }

  function doGoal(scorer) {
    if (state.ball.owner) state.debug.goalDribble += 1; else state.debug.goalShot += 1;
    if (state.ball.shotEntry) state.ball.shotEntry.scored = true;
    else state.shotsLog.push({ x: scorer.x, y: scorer.y, team: scorer.home ? 0 : 1, scored: true });
    const t = scorer.home ? 0 : 1;
    state.kickoffTeam = t === 0 ? 1 : 0; // tim yang kebobolan melakukan kickoff
    state.score[t] += 1;
    // Setiap gol adalah tembakan tepat sasaran — selalu +1 onTarget (invarian:
    // onTarget = gol + saves, sehingga onTarget >= gol + saves lawan dan <= tembakan).
    state.stats[t].onTarget += 1;
    if (state.ball.owner || !state.ball.shotBy) {
      // Gol dribel / bola liar masuk gawang: belum dihitung sebagai tembakan.
      state.stats[t].shots += 1; state.stats[t].xg += 0.3;
      scorer.shots += 1;
    }
    scorer.goals += 1;
    // Assist: operan satu tim < 8 detik sebelum gol, bukan oleh pencetak gol.
    const lp = state.lastPass;
    if (lp && lp.player !== scorer && lp.player.home === scorer.home && state.time - lp.time < 8) {
      lp.player.assists += 1;
    }
    state.goalFlash = 1.6;
    state.scorer = scorer;
    state.phase = 'goal';
    state.phaseT = 2.6;
    state.crowd = 1;
    const txt = fill(pick(rnd, COMMENT_GOAL), { p: scorer.name, t: teamName(t === 0 ? 1 : 0) });
    setTicker(txt);
    logEvent(txt);
    return EVENT_GOAL;
  }

  function checkGoal() {
    const b = state.ball;
    if (b.z > 26) return 0;
    // Penembak: pembawa bola bila dribel masuk, kalau tidak penembak terakhir.
    const shooter = b.owner || b.shotBy;
    if (b.x < FIELD.x - 2 && b.y > GOAL_TOP && b.y < GOAL_BOT) {
      if (shooter && shooter.home === false && !b.savedChecked) {
        b.savedChecked = true;
        if (trySave(shooter)) return EVENT_SAVE;
      }
      if (shooter) return doGoal(shooter);
      return doGoal(nearestPlayer(b.x, b.y, 1, 400) || state.teams[1].players[6]);
    }
    if (b.x > FIELD.x + FIELD.w + 2 && b.y > GOAL_TOP && b.y < GOAL_BOT) {
      if (shooter && shooter.home === true && !b.savedChecked) {
        b.savedChecked = true;
        if (trySave(shooter)) return EVENT_SAVE;
      }
      if (shooter) return doGoal(shooter);
      return doGoal(nearestPlayer(b.x, b.y, 0, 400) || state.teams[0].players[6]);
    }
    return 0;
  }

  function outOfBounds() {
    const b = state.ball;
    if (b.x < FIELD.x - 2 || b.x > FIELD.x + FIELD.w + 2) {
      if (b.y > GOAL_TOP && b.y < GOAL_BOT) return null; // gol — ditangani checkGoal
      const team = b.lastTouch;
      const opp = team === 0 ? 1 : 0;
      const gy = clamp(b.y, FIELD.y + 30, FIELD.y + FIELD.h - 30);
      const gx = b.x < FIELD.x ? FIELD.x + 14 : FIELD.x + FIELD.w - 14;
      return { kind: 'goalkick', team: opp, x: gx, y: gy };
    }
    if (b.y < FIELD.y - 2 || b.y > FIELD.y + FIELD.h + 2) {
      const team = b.lastTouch;
      const opp = team === 0 ? 1 : 0;
      const cx = clamp(b.x, FIELD.x + 40, FIELD.x + FIELD.w - 40);
      const cy = b.y < FIELD.y ? FIELD.y + 12 : FIELD.y + FIELD.h - 12;
      // Dekat gawang lawan = sepak pojok; kalau tidak, lemparan ke dalam.
      const nearGoal = (opp === 0 && cx < FIELD.x + 170) || (opp === 1 && cx > FIELD.x + FIELD.w - 170);
      if (nearGoal) {
        state.stats[opp].corners += 1;
        const cornerX = opp === 0 ? FIELD.x + 10 : FIELD.x + FIELD.w - 10;
        const cornerY = b.y < FIELD.y ? FIELD.y + 10 : FIELD.y + FIELD.h - 10;
        return { kind: 'corner', team: opp, x: cornerX, y: cornerY };
      }
      return { kind: 'throwin', team: opp, x: cx, y: cy };
    }
    return null;
  }

  function startSetPiece(sp) {
    state.setPiece = sp;
    state.phase = sp.kind;
    state.phaseT = sp.kind === 'kickoff' ? 0.6 : 1.4;
    // Posisikan penendang di dekat bola.
    const taker = nearestPlayer(sp.x, sp.y, sp.team, 600) || state.teams[sp.team].players[6];
    taker.x = sp.x + (sp.team === 0 ? -14 : 14);
    taker.y = sp.y;
    state.ball.x = sp.x; state.ball.y = sp.y;
    state.ball.vx = 0; state.ball.vy = 0; state.ball.z = 0; state.ball.vz = 0;
    state.ball.owner = null;
    state.ball.shotBy = null;
    state.setPiece.taker = taker;
    state.setPiece.aimX = sp.team === 0 ? FIELD.x + FIELD.w : FIELD.x;
    state.setPiece.aimY = FIELD.y + FIELD.h / 2;
  }

  function executeSetPiece() {
    const sp = state.setPiece;
    if (!sp) { state.phase = 'play'; return 0; }
    const taker = sp.taker;
    let ev = 0;
    if (sp.kind === 'kickoff') {
      const mate = state.teams[sp.team].players[6];
      passBall(taker, mate, false);
    } else if (sp.kind === 'throwin') {
      const mate = nearestPlayer(sp.x + (sp.team === 0 ? 120 : -120), sp.y, sp.team, 500) || state.teams[sp.team].players[3];
      passBall(taker, mate, false);
    } else if (sp.kind === 'corner') {
      const target = nearestPlayer(sp.team === 0 ? FIELD.x + FIELD.w - 150 : FIELD.x + 150, FIELD.y + FIELD.h / 2, sp.team, 600) || state.teams[sp.team].players[6];
      const ang = Math.atan2(target.y - sp.y, target.x - sp.x);
      releaseBall(Math.cos(ang) * 430, Math.sin(ang) * 430, 150);
      state.ball.passTarget = target;
      ev = EVENT_CORNER;
    } else if (sp.kind === 'freekick') {
      shootBall(taker, sp.aimX, sp.aimY, false);
      ev = EVENT_SHOT;
    } else if (sp.kind === 'goalkick') {
      const mate = state.teams[sp.team].players[4];
      passBall(taker, mate, false);
    }
    state.setPiece = null;
    state.phase = 'play';
    return ev;
  }

  function foulBy(tackler, victim) {
    const t = tackler.home ? 0 : 1;
    const opp = t === 0 ? 1 : 0;
    state.stats[t].fouls += 1;
    const txt = fill(pick(rnd, COMMENT_FOUL), { p: tackler.name, t: teamName(opp) });
    setTicker(txt);
    logEvent(txt);
    const fx = clamp(victim.x, FIELD.x + 60, FIELD.x + FIELD.w - 60);
    const fy = clamp(victim.y, FIELD.y + 40, FIELD.y + FIELD.h - 40);
    startSetPiece({ kind: 'freekick', team: opp, x: fx, y: fy });
    return EVENT_FOUL;
  }

  // ---- AI ----
  // Difficulty mengatur TIM LAWAN (away); rekan home selalu level Pro — supaya
  // Santai/Pro/Legenda terasa sebagai kekuatan lawan, bukan kekuatan tim sendiri.
  function teamDiff(t) { return t === 0 ? DIFFS.pro : (DIFFS[state.diff] || DIFFS.pro); }

  function aiAttack(p, dt) {
    // AI membawa bola (tim lawan, atau home saat bot): dribel ke gawang, tembak bila dekat, oper bila ditekan.
    const b = state.ball;
    const teamT = p.home ? 0 : 1;
    // Kiper yang memegang bola langsung mendistribusikan ke bek, bukan dribel.
    if (p.idx === 0) {
      const mate = state.teams[teamT].players[2];
      passBall(p, mate, false);
      return 0;
    }
    const goalX = p.home ? FIELD.x + FIELD.w : FIELD.x;
    const goalY = FIELD.y + FIELD.h / 2;
    const dGoal = dist(p.x, p.y, goalX, goalY);
    const shotP = teamDiff(teamT).aiShot;
    // Kiper sudah maju menyergap: tembak sekarang, jangan jalan lebih dekat.
    const gk = gkOf(teamT === 0 ? 1 : 0);
    const gkNear = dist(p.x, p.y, gk.x, gk.y) < 120;
    if (gkNear && dGoal < 340 && rnd() < dt * 2.2 * shotP) {
      const ev0 = shootBall(p, goalX, goalY + (rnd() - 0.5) * 60, false);
      setTicker(fill(pick(rnd, COMMENT_SHOT), { p: p.name, t: teamName(teamT) }));
      return ev0;
    }
    if (dGoal < 260 && rnd() < dt * 1.2 * shotP) {
      const ev = shootBall(p, goalX, goalY + (rnd() - 0.5) * 60, false);
      setTicker(fill(pick(rnd, COMMENT_SHOT), { p: p.name, t: teamName(p.home ? 0 : 1) }));
      return ev;
    }
    const nearestOpp = nearestPlayer(p.x, p.y, p.home ? 1 : 0, 80);
    if (nearestOpp && rnd() < dt * 2.2) {
      const mates = state.teams[p.home ? 0 : 1].players.filter((q) => q !== p && q.idx !== 0);
      let best = null, bd = 1e9;
      for (const m of mates) {
        const dd = dist(m.x, m.y, goalX, goalY);
        if (dd < bd) { bd = dd; best = m; }
      }
      if (best) { passBall(p, best, rnd() < 0.35); return 0; }
    }
    moveToward(p, goalX, goalY + (p.y - goalY) * 0.4, 1, dt);
    return 0;
  }

  function aiMove(p, dt) {
    const team = state.teams[p.home ? 0 : 1];
    const b = state.ball;
    const isGk = p.idx === 0;
    let tx, ty, speedMul = 1;
    if (isGk) {
      const gx = p.home ? FIELD.x + 14 : FIELD.x + FIELD.w - 14;
      // Kiper maju mencegat bila pembawa bola sudah dekat gawang.
      const carrier = b.owner;
      const dCarrier = carrier && carrier.home !== p.home ? dist(p.x, p.y, carrier.x, carrier.y) : 1e9;
      if (dCarrier < 220) { tx = carrier.x; ty = carrier.y; speedMul = 1.2; }
      else { tx = gx; ty = clamp(b.y, GOAL_TOP - 10, GOAL_BOT + 10); speedMul = 0.85; }
    } else if (b.owner === p) {
      return; // ditangani aiAttack / pemain manusia
    } else if (b.owner && b.owner.home === p.home) {
      // Rekan membawa bola: dukung — maju ke posisi formasi yang digeser ke depan.
      const pos = formationPos(team, p.idx, b.x, b.y);
      tx = pos.x + (p.home ? 60 : -60);
      ty = pos.y;
      speedMul = 0.8;
    } else {
      // Lawan membawa bola / bola bebas: 2 terdekat menekan, sisanya kembali ke formasi.
      const d = dist(p.x, p.y, b.x, b.y);
      const mates = team.players.filter((q) => q.idx !== 0 && q !== p);
      let rank = 0;
      for (const q of mates) if (dist(q.x, q.y, b.x, b.y) < d) rank += 1;
      if (rank < 2 && d < 420) {
        const gx = p.home ? FIELD.x + FIELD.w : FIELD.x;
        const cutX = b.x + (gx - b.x) / Math.max(1, dist(b.x, b.y, gx, FIELD.y + FIELD.h / 2)) * 34;
        tx = cutX; ty = b.y; speedMul = 1.22 * teamDiff(p.home ? 0 : 1).aiPress;
      } else {
        const pos = formationPos(team, p.idx, b.x, b.y);
        tx = pos.x; ty = pos.y; speedMul = 0.75;
      }
    }
    moveToward(p, tx, ty, speedMul, dt);
  }

  function moveToward(p, tx, ty, speedMul, dt) {
    const dx = tx - p.x, dy = ty - p.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
    const staF = 0.55 + 0.45 * (p.stamina / 100);
    const spd = 168 * (p.spd / 72) * staF * speedMul * (p.home ? TACTICS[state.teams[0].tactic].stamina / 1 : 1);
    p.vx = (dx / d) * spd;
    p.vy = (dy / d) * spd;
    p.facing = Math.atan2(dy, dx);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    drainStamina(p, dt, speedMul);
  }

  function drainStamina(p, dt, mul) {
    const moving = Math.abs(p.vx) + Math.abs(p.vy) > 20;
    if (moving) p.stamina = clamp(p.stamina - dt * 1.1 * (mul || 1), 8, 100);
    else p.stamina = clamp(p.stamina + dt * 2.2, 8, 100);
  }

  function humanControl(p, input, acts, dt) {
    const mv = input.move();
    const b = state.ball;
    const sprinting = mv.sprint && p.stamina > 12;
    let mx = mv.x, my = mv.y;
    const len = Math.sqrt(mx * mx + my * my);
    if (len > 0) { mx /= len; my /= len; }
    const staF = 0.55 + 0.45 * (p.stamina / 100);
    const spd = 178 * (p.spd / 72) * staF * (sprinting ? 1.28 : 1);
    p.vx = mx * spd; p.vy = my * spd;
    if (len > 0) p.facing = Math.atan2(my, mx);
    p.x = clamp(p.x + p.vx * dt, FIELD.x + 6, FIELD.x + FIELD.w - 6);
    p.y = clamp(p.y + p.vy * dt, FIELD.y + 6, FIELD.y + FIELD.h - 6);
    drainStamina(p, dt, sprinting ? 1.9 : 1);
    if (b.owner !== p) return 0;
    // Bawa bola: oper / terobosan / chip / tembak (acts sudah diambil sekali per frame).
    if (acts & 4) { // pass
      const mates = state.teams[0].players.filter((q) => q !== p && q.idx !== 0);
      let best = null, bs = -1e9;
      for (const m of mates) {
        const ang = Math.atan2(m.y - p.y, m.x - p.x);
        const align = Math.cos(ang - p.facing);
        const score = align * 2 - dist(m.x, m.y, p.x, p.y) / 500;
        if (score > bs) { bs = score; best = m; }
      }
      if (best) { passBall(p, best, false); return 0; }
    }
    if (acts & 16) { // through
      const fwd = state.teams[0].players[6];
      passBall(p, fwd === p ? state.teams[0].players[5] : fwd, true);
      setTicker(fill(pick(rnd, COMMENT_PASS), { p: p.name }));
      return 0;
    }
    if (acts & 32) { // chip
      return shootBall(p, FIELD.x + FIELD.w, FIELD.y + FIELD.h / 2, true);
    }
    if (acts & 8) { // shoot (Space / klik)
      const m = input.mouse();
      const aimY = m.y > FIELD.y && m.y < FIELD.y + FIELD.h ? m.y : undefined;
      const ev = shootBall(p, FIELD.x + FIELD.w, aimY, false);
      setTicker(fill(pick(rnd, COMMENT_SHOT), { p: p.name, t: teamName(0) }));
      return ev;
    }
    return 0;
  }

  function resolveTackle(p, carrier) {
    // Kontes tekel geser: menang / pelanggaran / meleset. Dipakai pemain manusia (Z)
    // dan AI bertahan — supaya pelanggaran & tendangan bebas benar-benar terjadi.
    const t = p.home ? 0 : 1;
    p.slideT = 0.35; p.tackleCd = 1.1;
    state.stats[t].tackles += 1; p.tackles += 1;
    const winP = 0.42 + (p.sta - carrier.sta) / 220;
    const roll = rnd();
    if (roll < 0.15) return foulBy(p, carrier);
    if (roll < 0.15 + winP) {
      state.stats[t].tacklesWon += 1;
      giveBall(p);
      setTicker('Tekel bersih ' + p.name + ' merebut bola!');
      return 0;
    }
    carrier.stagger = 0.25;
    return 0;
  }

  function humanTackle(p, acts) {
    if (!(acts & 64)) return 0;
    if (p.tackleCd > 0 || state.ball.owner === null) return 0;
    const carrier = state.ball.owner;
    if (carrier.home) return 0;
    const d = dist(p.x, p.y, carrier.x, carrier.y);
    if (d > 46) { p.slideT = 0.35; p.tackleCd = 0.9; return 0; }
    return resolveTackle(p, carrier);
  }

  // ---- pergantian pemain ----
  function doSub(teamIdx) {
    const team = state.teams[teamIdx];
    if (state.subUsed >= 2 || team.bench.length === 0) return false;
    let worst = null, ws = 1e9;
    for (const p of team.players) {
      if (p.idx === 0) continue;
      if (p.stamina < ws) { ws = p.stamina; worst = p; }
    }
    if (!worst) return false;
    const sub = team.bench.shift();
    const np = {
      idx: worst.idx, name: sub.name, spd: sub.spd, sht: sub.sht, sta: sub.sta,
      x: worst.x, y: worst.y, vx: 0, vy: 0, stamina: 100, home: worst.home,
      role: worst.role, slideT: 0, tackleCd: 0, diveT: 0, diveX: 0, diveY: 0,
      goals: 0, assists: 0, shots: 0, passes: 0, tackles: 0, saves: 0,
      rating: 6.0, facing: worst.facing, stagger: 0,
    };
    team.players[worst.idx] = np;
    state.subUsed += 1;
    logEvent('Pergantian: ' + sub.name + ' masuk menggantikan ' + worst.name);
    setTicker('Pergantian pemain: ' + sub.name + ' masuk lapangan.');
    return true;
  }

  function computeRatings() {
    let best = null, br = -1;
    for (let t = 0; t < 2; t += 1) {
      for (const p of state.teams[t].players) {
        let r = 6.0 + p.goals * 1.1 + p.assists * 0.6 + p.passes * 0.02 + p.tackles * 0.12 + p.saves * 0.5 - p.shots * 0.03;
        r = clamp(r, 4.5, 9.9);
        p.rating = Math.round(r * 10) / 10;
        if (p.rating > br) { br = p.rating; best = p; }
      }
    }
    state.motm = best;
  }

  function endHalf() {
    if (state.clock.half === 1) {
      state.clock.half = 2;
      state.clock.minute = 45;
      state.kickoffTeam = 1;
      state.phase = 'halftime';
      state.phaseT = 5;
      logEvent('Babak pertama berakhir: ' + teamName(0) + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + teamName(1));
      setTicker('Turun minum! Skor sementara ' + state.score[0] + ' - ' + state.score[1] + '. Tekan Q untuk pergantian pemain.');
      return EVENT_HALF;
    }
    if (state.clock.et) {
      if (state.mode === 'tournament' && state.score[0] === state.score[1]) {
        startPenalties();
        return EVENT_PENALTY;
      }
      finishMatch();
      return EVENT_FULL;
    }
    if (state.mode === 'tournament' && state.score[0] === state.score[1]) {
      state.clock.et = true;
      state.clock.half = 3;
      state.clock.minute = 90;
      state.phase = 'halftime';
      state.phaseT = 4;
      setTicker('Skor imbang! Lanjut ke babak tambahan 2x15 detik.');
      logEvent('Babak tambahan dimulai.');
      return EVENT_HALF;
    }
    finishMatch();
    return EVENT_FULL;
  }

  function finishMatch() {
    state.phase = 'fulltime';
    state.phaseT = 0;
    computeRatings();
    const w = state.score[0] > state.score[1] ? 0 : state.score[0] < state.score[1] ? 1 : -1;
    if (w === 0) setTicker('PELUIT PANJANG! ' + teamName(0) + ' menang ' + state.score[0] + '-' + state.score[1] + '!');
    else if (w === 1) setTicker('PELUIT PANJANG! ' + teamName(1) + ' menang ' + state.score[1] + '-' + state.score[0] + '.');
    else setTicker('PELUIT PANJANG! Laga berakhir imbang ' + state.score[0] + '-' + state.score[1] + '.');
    logEvent('Full time: ' + teamName(0) + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + teamName(1));
  }

  function startPenalties() {
    state.pens = { kicks: [], home: 0, away: 0, turn: 0, kicker: 0, aim: 0.5, done: false, winner: -1 };
    state.phase = 'penalty';
    state.phaseT = 0;
    setTicker('ADU PENALTI! Lima penendang tiap tim. Arahkan dengan tombol kiri/kanan, tembak dengan Spasi.');
    logEvent('Adu penalti dimulai.');
  }

  function penaltyKick(aim) {
    // aim: -1 kiri, 0 tengah, 1 kanan (dari sudut penendang home).
    const pens = state.pens;
    const homeTurn = pens.turn % 2 === 0;
    const team = homeTurn ? 0 : 1;
    // Lima penendang bergilir (penyerang dulu, lalu gelandang); sudden death mengulang.
    const kickNo = Math.floor(pens.turn / 2) % 5;
    const kicker = state.teams[team].players[[6, 5, 4, 3, 2][kickNo]];
    const gk = gkOf(team === 0 ? 1 : 0);
    const gkDive = Math.floor(rnd() * 3) - 1; // -1/0/1
    const scored = gkDive !== aim || rnd() < 0.12;
    pens.kicks.push({ team, aim, gkDive, scored });
    if (scored) {
      if (homeTurn) pens.home += 1; else pens.away += 1;
      // Gol adu penalti TIDAK dihitung ke top skor / rating (aturan sepak bola).
      state.crowd = 1;
      setTicker('GOOL PENALTI! ' + kicker.name + ' menaklukkan kiper!');
    } else {
      gk.saves += 1;
      setTicker('DITEPIS! Kiper ' + gk.name + ' membaca arah tendangan!');
    }
    pens.turn += 1;
    // Cek pemenang: setelah 5 tendangan tiap tim, atau tak terkejar.
    const hTaken = Math.ceil(pens.turn / 2), aTaken = Math.floor(pens.turn / 2);
    const hLeft = 5 - hTaken, aLeft = 5 - aTaken;
    if ((pens.turn >= 10 && pens.home !== pens.away) || pens.home > pens.away + aLeft || pens.away > pens.home + hLeft) {
      pens.done = true;
      pens.winner = pens.home > pens.away ? 0 : 1;
      state.phase = 'fulltime';
      state.phaseT = 0;
      computeRatings();
      setTicker('PENALTI ' + pens.home + '-' + pens.away + '! ' + teamName(pens.winner) + ' melaju!');
      logEvent('Adu penalti ' + pens.home + '-' + pens.away + ' untuk ' + teamName(pens.winner));
      return EVENT_PENALTY;
    }
    return 0;
  }

  // ---- langkah utama ----
  function step(dt, input, botMode) {
    let ev = 0;
    state.time += dt;
    if (state.goalFlash > 0) state.goalFlash -= dt;
    if (state.tickerT > 0) { state.tickerT -= dt; if (state.tickerT <= 0 && state.phase === 'play' && rnd() < 0.5) setTicker(pick(rnd, COMMENT_FLAVOR)); }

    // Jam berjalan hanya saat fase play / set piece.
    if (state.phase === 'play' || state.phase === 'throwin' || state.phase === 'corner' || state.phase === 'freekick' || state.phase === 'goalkick') {
      const halfLen = state.clock.et ? ET_SECONDS : HALF_SECONDS;
      const rate = (state.clock.et ? 15 : 45) / halfLen;
      state.clock.minute += dt * rate;
      const endMin = state.clock.et ? (state.clock.half === 3 ? 105 : 120) : (state.clock.half === 1 ? 45 : 90);
      if (state.clock.minute >= endMin) {
        state.clock.minute = endMin;
        return ev | endHalf();
      }
    }

    if (state.phase === 'goal') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) { placeKickoff(); state.phase = 'kickoff'; state.phaseT = 0.6; }
      updateBall(dt);
      return ev;
    }
    if (state.phase === 'halftime') {
      state.phaseT -= dt;
      if (input && (input.takeActions() & 2048)) { if (doSub(0)) ev |= EVENT_SUB; }
      if (state.phaseT <= 0) {
        if (state.clock.et && state.clock.half === 3) { placeKickoff(); state.phase = 'kickoff'; state.phaseT = 0.6; }
        else if (state.clock.half === 2) { placeKickoff(); state.phase = 'kickoff'; state.phaseT = 0.6; }
        else { placeKickoff(); state.phase = 'kickoff'; state.phaseT = 0.6; }
      }
      return ev;
    }
    if (state.phase === 'kickoff') {
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        const kt = state.kickoffTeam;
        const taker = state.teams[kt].players[6];
        const mate = state.teams[kt].players[4];
        passBall(taker, mate, false);
        state.phase = 'play';
      }
      return ev;
    }
    if (state.phase === 'fulltime' || state.phase === 'ceremony') return ev;
    if (state.phase === 'penalty') {
      if (input) {
        const mv = input.move();
        if (mv.x !== 0) state.pens.aim = clamp(state.pens.aim + mv.x * dt * 1.6, 0, 1);
        const acts = input.takeActions();
        if (acts & 8) {
          const aim = state.pens.aim < 0.33 ? -1 : state.pens.aim > 0.66 ? 1 : 0;
          ev |= penaltyKick(aim);
        }
      } else if (botMode) {
        // Bot penalti: tembak berkala dengan arah acak.
        state.pens.aim = rnd();
        if (rnd() < dt * 1.4) ev |= penaltyKick(state.pens.aim < 0.33 ? -1 : state.pens.aim > 0.66 ? 1 : 0);
      }
      return ev;
    }
    if (state.phase === 'throwin' || state.phase === 'corner' || state.phase === 'freekick' || state.phase === 'goalkick') {
      // Fase aim: pemain mengarahkan dengan tombol gerak / mouse, Spasi mengeksekusi.
      state.phaseT -= dt;
      if (input) {
        const mv = input.move();
        const sp = state.setPiece;
        if (sp) {
          sp.aimX = clamp(sp.aimX + mv.x * dt * 320, FIELD.x, FIELD.x + FIELD.w);
          sp.aimY = clamp(sp.aimY + mv.y * dt * 220, FIELD.y, FIELD.y + FIELD.h);
          const acts = input.takeActions();
          if (acts & 8) ev |= executeSetPiece();
        }
      }
      if (state.phaseT <= 0) ev |= executeSetPiece();
      return ev;
    }

    // ---- fase play ----
    const home = state.teams[0];
    const away = state.teams[1];
    const b = state.ball;

    // Ganti pemain yang dikendalikan: yang terdekat dengan bola (tim home).
    if (!botMode && b.owner !== null && b.owner.home) state.controlled = b.owner.idx;
    if (!botMode && b.owner === null) {
      const near = nearestPlayer(b.x, b.y, 0, 1e9);
      if (near && near.idx !== 0) state.controlled = near.idx;
    }

    for (let t = 0; t < 2; t += 1) {
      const team = state.teams[t];
      for (let i = 0; i < 7; i += 1) {
        const p = team.players[i];
        if (p.tackleCd > 0) p.tackleCd -= dt;
        if (p.slideT > 0) p.slideT -= dt;
        if (p.diveT > 0) p.diveT -= dt;
        if (p.stagger > 0) { p.stagger -= dt; p.x = clamp(p.x, FIELD.x + 6, FIELD.x + FIELD.w - 6); p.y = clamp(p.y, FIELD.y + 6, FIELD.y + FIELD.h - 6); continue; }
        if (t === 0 && i === state.controlled && !botMode) continue; // ditangani humanControl
        if (b.owner === p) { ev |= aiAttack(p, dt); continue; }
        aiMove(p, dt);
        // Tekel AI: bek yang menempel pembawa bola lawan sesekali meluncur.
        if (p.idx !== 0 && b.owner && b.owner.home !== p.home && p.tackleCd <= 0 &&
            dist(p.x, p.y, b.owner.x, b.owner.y) < 26 && rnd() < dt * 0.8) {
          ev |= resolveTackle(p, b.owner);
        }
        p.x = clamp(p.x, FIELD.x + 6, FIELD.x + FIELD.w - 6);
        p.y = clamp(p.y, FIELD.y + 6, FIELD.y + FIELD.h - 6);
      }
    }

    if (!botMode && input) {
      const acts = input.takeActions();
      const cp = home.players[state.controlled];
      ev |= humanControl(cp, input, acts, dt);
      ev |= humanTackle(cp, acts);
      if (acts & 256) { home.tactic = 'bertahan'; state.tactic = 'bertahan'; setTicker('Taktik: BERTAHAN — tim mundur menjaga keunggulan.'); }
      if (acts & 512) { home.tactic = 'seimbang'; state.tactic = 'seimbang'; setTicker('Taktik: SEIMBANG.'); }
      if (acts & 1024) { home.tactic = 'menyerang'; state.tactic = 'menyerang'; setTicker('Taktik: MENYERANG — semua maju!'); }
      if (acts & 2048) { if (doSub(0)) ev |= EVENT_SUB; }
    }

    // Bola mengikuti pemiliknya; bila bebas, fisika + tangkapan.
    if (b.owner) {
      const o = b.owner;
      b.x = o.x + Math.cos(o.facing) * 13;
      b.y = o.y + Math.sin(o.facing) * 13;
      b.z = 0;
      // Lawan merebut bila sangat dekat dan pemilik tidak bergerak cepat.
      for (let t = 0; t < 2; t += 1) {
        if (t === (o.home ? 0 : 1)) continue;
        for (const q of state.teams[t].players) {
          if (q.stagger > 0) continue;
          const stealR = q.idx === 0 ? 22 : 16;
          const stealP = q.idx === 0 ? 4.0 : 2.0;
          if (dist(q.x, q.y, b.x, b.y) < stealR && rnd() < dt * stealP) {
            giveBall(q);
            state.stats[t].tacklesWon += 1; q.tackles += 1;
            break;
          }
        }
      }
    } else {
      updateBall(dt);
    }

    // Tangkapan bola bebas oleh pemain terdekat.
    if (b.owner === null && b.z < 24) {
      for (let t = 0; t < 2; t += 1) {
        for (const p of state.teams[t].players) {
          if (p.stagger > 0) continue;
          if (dist(p.x, p.y, b.x, b.y) < PLAYER_R + BALL_R + 3) {
            // Umpan yang ditujukan: hanya penerima (atau lawan yang mencegat) yang mengambil.
            if (b.passTarget && p !== b.passTarget && b.passFrom && p.home === b.passFrom.home && rnd() < 0.85) continue;
            if (b.passTarget && p !== b.passTarget && b.passFrom && p.home !== b.passFrom.home && rnd() < 0.45) continue;
            giveBall(p);
            if (b.passFrom && b.passFrom.home === p.home) state.stats[p.home ? 0 : 1].passOk += 1;
            b.passTarget = null; b.passFrom = null;
            break;
          }
        }
        if (b.owner) break;
      }
    }

    // Gol / keluar lapangan.
    ev |= checkGoal();
    if (state.phase === 'goal') return ev;
    if (b.owner === null) {
      const sp = outOfBounds();
      if (sp) { startSetPiece(sp); if (sp.kind === 'corner') ev |= EVENT_CORNER; }
    }

    // Possession + crowd.
    if (b.owner) state.stats[b.owner.home ? 0 : 1].poss += dt;
    else if (b.lastTouch !== undefined) state.stats[b.lastTouch].poss += dt;
    state.crowd = clamp(state.crowd - dt * 0.008, 0.15, 1);
    return ev;
  }

  function updateBall(dt) {
    const b = state.ball;
    const fric = state.rain ? 0.985 : 0.972;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.pow(fric, dt * 60);
    b.vy *= Math.pow(fric, dt * 60);
    if (Math.abs(b.vx) < 4) b.vx = 0;
    if (Math.abs(b.vy) < 4) b.vy = 0;
    if (b.z > 0 || b.vz !== 0) {
      b.z += b.vz * dt;
      b.vz -= 520 * dt;
      if (b.z <= 0) { b.z = 0; b.vz = 0; }
    }
    // Pantul di tiang gawang: hanya bola cepat yang mengenai tiang persis.
    if (b.postCd > 0) b.postCd -= dt;
    const nearPost = Math.min(Math.abs(b.y - GOAL_TOP), Math.abs(b.y - GOAL_BOT)) < 5;
    if (b.postCd <= 0 && Math.abs(b.vx) > 150 && nearPost &&
        ((b.x < FIELD.x + 4 && b.vx < 0) || (b.x > FIELD.x + FIELD.w - 4 && b.vx > 0))) {
      b.vx = -b.vx * 0.6;
      b.postCd = 0.3;
      state.debug.postHits += 1;
    }
  }

  reset();

  return {
    state, reset, step, doSub, startPenalties, penaltyKick,
    teamName, xgFor,
    // Dipakai shots.js / balance: jalankan laga penuh tanpa input manusia.
    simulateFull(seed) {
      const w = createWorld(createRandom(seed), { homeIdx: state.homeIdx, awayIdx: state.awayIdx, diff: state.diff, mode: state.mode, formation: state.formation, rain: state.rain });
      let steps = 0;
      while (w.state.phase !== 'fulltime' && steps < 60 * 400) {
        w.step(STEP, null, true);
        steps += 1;
      }
      if (w.state.phase === 'fulltime' && w.state.mode === 'tournament' && w.state.score[0] === w.state.score[1]) {
        w.startPenalties();
        let guard = 0;
        while (w.state.phase === 'penalty' && guard < 600) { w.step(STEP, null, true); guard += 1; }
      }
      return w.state;
    },
  };
}
