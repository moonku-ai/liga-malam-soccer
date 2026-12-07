// Liga Malam — renderer Canvas 2D. Semua UI digambar di canvas (menu sampai laga),
// supaya screenshot ?shot= menangkap tampilan yang sama persis dengan yang dimainkan.
import { VIEW, FIELD, PLAYER_R, BALL_R, PALETTE, FONT, FONT_DISPLAY, TACTICS } from './config.js';
import { clamp, lerp, easeOutCubic, easeOutBack } from './random.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_LINEUP = 'lineup';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_HALF = 'halftime';
export const SCREEN_FULL = 'fulltime';
export const SCREEN_PENALTY = 'penalty';
export const SCREEN_CEREMONY = 'ceremony';

const GOAL_TOP = FIELD.y + (FIELD.h - FIELD.goalH) / 2;
const GOAL_BOT = GOAL_TOP + FIELD.goalH;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let pitchCache = null;
  let rainDrops = [];
  let confetti = [];
  let rainSeed = 12345;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = VIEW.width * dpr;
    canvas.height = VIEW.height * dpr;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    pitchCache = null;
  }
  resize();
  window.addEventListener('resize', resize);

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function text(str, x, y, size, color, align, weight, font) {
    ctx.fillStyle = color;
    ctx.font = (weight || 600) + ' ' + size + 'px ' + (font || FONT);
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }

  // ---- latar malam: langit, lampu sorot, rumput bergaris (di-cache) ----
  function getPitch() { if (!pitchCache) buildPitch(); return pitchCache; }

  function buildPitch() {
    const c = document.createElement('canvas');
    c.width = VIEW.width * dpr; c.height = VIEW.height * dpr;
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Langit malam.
    const sky = g.createLinearGradient(0, 0, 0, FIELD.y);
    sky.addColorStop(0, '#04081a');
    sky.addColorStop(1, '#0b1730');
    g.fillStyle = sky;
    g.fillRect(0, 0, VIEW.width, FIELD.y + 2);
    // Bintang.
    let s = 987654321;
    const rndStar = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
    for (let i = 0; i < 90; i += 1) {
      g.fillStyle = 'rgba(255,255,255,' + (0.25 + rndStar() * 0.55) + ')';
      g.fillRect(rndStar() * VIEW.width, rndStar() * 54, 1.4, 1.4);
    }
    // Menara lampu sorot (4 sudut) + kerucut cahaya.
    const towers = [[40, 8], [1240, 8], [40, 470], [1240, 470]];
    for (const [tx, ty] of towers) {
      const glow = g.createRadialGradient(tx, ty, 4, tx, ty, 190);
      glow.addColorStop(0, 'rgba(254,243,199,0.5)');
      glow.addColorStop(1, 'rgba(254,243,199,0)');
      g.fillStyle = glow;
      g.fillRect(tx - 190, ty - 190, 380, 380);
      g.fillStyle = '#1e293b';
      g.fillRect(tx - 3, ty - 4, 6, 8);
      g.fillStyle = '#fef3c7';
      g.fillRect(tx - 7, ty - 4, 14, 5);
    }
    // Rumput bergaris.
    const stripeW = FIELD.w / 12;
    for (let i = 0; i < 12; i += 1) {
      g.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      g.fillRect(FIELD.x + i * stripeW, FIELD.y, stripeW + 1, FIELD.h);
    }
    // Garis lapangan.
    g.strokeStyle = PALETTE.pitchLine;
    g.lineWidth = 2;
    g.globalAlpha = 0.85;
    g.strokeRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
    g.beginPath();
    g.moveTo(FIELD.x + FIELD.w / 2, FIELD.y);
    g.lineTo(FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h);
    g.stroke();
    g.beginPath();
    g.arc(FIELD.x + FIELD.w / 2, FIELD.y + FIELD.h / 2, 52, 0, Math.PI * 2);
    g.stroke();
    // Kotak penalti + kotak kiper.
    for (const left of [true, false]) {
      const x0 = left ? FIELD.x : FIELD.x + FIELD.w - 150;
      g.strokeRect(x0, FIELD.y + FIELD.h / 2 - 88, 150, 176);
      const x1 = left ? FIELD.x : FIELD.x + FIELD.w - 62;
      g.strokeRect(x1, FIELD.y + FIELD.h / 2 - 52, 62, 104);
      // Titik penalti.
      g.fillStyle = PALETTE.pitchLine;
      g.beginPath();
      g.arc(left ? FIELD.x + 104 : FIELD.x + FIELD.w - 104, FIELD.y + FIELD.h / 2, 3, 0, Math.PI * 2);
      g.fill();
      // Busur penalti.
      g.beginPath();
      g.arc(left ? FIELD.x + 104 : FIELD.x + FIELD.w - 104, FIELD.y + FIELD.h / 2, 34, left ? -0.9 : Math.PI - 0.9, left ? 0.9 : Math.PI + 0.9);
      g.stroke();
    }
    // Gawang.
    for (const left of [true, false]) {
      const gx = left ? FIELD.x - FIELD.goalDepth : FIELD.x + FIELD.w;
      g.fillStyle = 'rgba(255,255,255,0.16)';
      g.fillRect(gx, GOAL_TOP, FIELD.goalDepth, FIELD.goalH);
      g.strokeStyle = '#f8fafc';
      g.lineWidth = 3;
      g.strokeRect(gx, GOAL_TOP, FIELD.goalDepth, FIELD.goalH);
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      g.lineWidth = 1;
      for (let i = 1; i < 5; i += 1) {
        g.beginPath(); g.moveTo(gx, GOAL_TOP + i * FIELD.goalH / 5); g.lineTo(gx + FIELD.goalDepth, GOAL_TOP + i * FIELD.goalH / 5); g.stroke();
      }
    }
    // Tribun gelap di bawah lapangan (penonton).
    g.fillStyle = '#0a1128';
    g.fillRect(0, FIELD.y + FIELD.h + 2, VIEW.width, VIEW.height - FIELD.y - FIELD.h - 2);
    g.globalAlpha = 1;
    pitchCache = c;
  }

  function drawRain(time) {
    if (rainDrops.length === 0) {
      let s = rainSeed;
      for (let i = 0; i < 130; i += 1) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        rainDrops.push({ x: (s / 0x7fffffff) * VIEW.width, y: (s % 480), len: 9 + (s % 7), sp: 380 + (s % 160) });
      }
    }
    ctx.strokeStyle = 'rgba(191,219,254,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const d of rainDrops) {
      const y = (d.y + time * d.sp) % VIEW.height;
      ctx.moveTo(d.x, y);
      ctx.lineTo(d.x - 2, y + d.len);
    }
    ctx.stroke();
  }

  function spawnConfetti(x, y, n) {
    for (let i = 0; i < n; i += 1) {
      confetti.push({
        x: x + (Math.random() - 0.5) * 200, y: y + (Math.random() - 0.5) * 40,
        vx: (Math.random() - 0.5) * 160, vy: -40 - Math.random() * 160,
        c: ['#fbbf24', '#dc2626', '#f8fafc', '#22c55e', '#2563eb'][Math.floor(Math.random() * 5)],
        life: 1.6 + Math.random(), t: 0, size: 3 + Math.random() * 4,
      });
    }
  }

  function drawConfetti(dt) {
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const p = confetti[i];
      p.t += dt;
      if (p.t > p.life) { confetti.splice(i, 1); continue; }
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.t / p.life;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.size, p.size * 0.6);
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(p, teamInfo, isControlled, time) {
    const col = teamInfo.color;
    const dark = teamInfo.dark;
    let x = p.x, y = p.y;
    if (p.diveT > 0) {
      const k = 1 - p.diveT / 0.55;
      x = lerp(p.diveX, p.x, 1 - k);
      y = lerp(p.diveY, p.y, 1 - k);
    }
    // Bayangan.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x, y + PLAYER_R * 0.9, PLAYER_R * 0.9, PLAYER_R * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    // Badan (lingkaran jersey + garis).
    ctx.fillStyle = col;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Nomor punggung (kontras dengan warna jersey).
    text(String(p.idx + 1), x, y + 0.5, 11, teamInfo.id === 'MCP' ? '#0f172a' : '#f8fafc', 'center', 800);
    // Ring pemain yang dikendalikan.
    if (isControlled) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, PLAYER_R + 5 + Math.sin(time * 5) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(x, y - PLAYER_R - 12);
      ctx.lineTo(x - 5, y - PLAYER_R - 5);
      ctx.lineTo(x + 5, y - PLAYER_R - 5);
      ctx.closePath();
      ctx.fill();
    }
    // Slide tackle: garis gerak.
    if (p.slideT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(p.facing) * 18, y - Math.sin(p.facing) * 18);
      ctx.lineTo(x + Math.cos(p.facing) * 8, y + Math.sin(p.facing) * 8);
      ctx.stroke();
    }
    // Bar stamina di bawah pemain.
    const bw = 22;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - bw / 2, y + PLAYER_R + 3, bw, 3);
    ctx.fillStyle = p.stamina > 50 ? '#22c55e' : p.stamina > 25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(x - bw / 2, y + PLAYER_R + 3, bw * (p.stamina / 100), 3);
  }

  function drawBall(b, time) {
    const shScale = clamp(1 - b.z / 220, 0.4, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + BALL_R, BALL_R * shScale, BALL_R * 0.45 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();
    const by = b.y - b.z * 0.55;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(b.x, by, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(b.x - 1.5, by - 1, 1.6, 0, Math.PI * 2);
    ctx.arc(b.x + 2, by + 1.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }


  // ---- HUD siaran ----
  function drawHUD(state, ui, time) {
    const s = state;
    // Strip atas.
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, 0, VIEW.width, 60);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 60, VIEW.width, 2);
    // Score bug kiri: [GRD 2 - 1 ELG] + jam + babak.
    const home = s.teams[0].info, away = s.teams[1].info;
    ctx.fillStyle = home.color;
    rr(8, 8, 118, 44, 6); ctx.fill();
    ctx.fillStyle = away.color;
    rr(258, 8, 118, 44, 6); ctx.fill();
    ctx.fillStyle = '#0a1428';
    rr(126, 8, 132, 44, 6); ctx.fill();
    text(home.short, 67, 30, 20, home.id === 'MCP' ? '#0f172a' : '#fff', 'center', 800, FONT_DISPLAY);
    text(away.short, 317, 30, 20, away.id === 'MCP' ? '#0f172a' : '#fff', 'center', 800, FONT_DISPLAY);
    text(s.score[0] + ' - ' + s.score[1], 192, 26, 24, '#fff', 'center', 800, FONT_DISPLAY);
    const min = Math.floor(s.clock.minute);
    const halfLabel = s.clock.et ? 'ET ' + (s.clock.half === 3 ? '1' : '2') : 'BABAK ' + s.clock.half;
    text(String(min).padStart(2, '0') + "'  " + halfLabel, 192, 44, 11, PALETTE.gold, 'center', 700);
    // Strip statistik tengah (sistem kelihatan): tembakan + xG, lalu penguasaan.
    const st0 = s.stats[0], st1 = s.stats[1];
    const poss0 = st0.poss + st1.poss > 0 ? Math.round(st0.poss / (st0.poss + st1.poss) * 100) : 50;
    ctx.fillStyle = PALETTE.panel2;
    rr(392, 8, 308, 44, 6); ctx.fill();
    text('TEMBAKAN ' + st0.shots + ' - ' + st1.shots + '   xG ' + st0.xg.toFixed(1) + ' - ' + st1.xg.toFixed(1), 546, 20, 12, PALETTE.text, 'center', 700);
    text('PENGUASAAN ' + poss0 + '% - ' + (100 - poss0) + '%', 546, 36, 12, PALETTE.muted, 'center', 600);
    // Taktik + crowd di kanan tengah.
    const tac = TACTICS[s.tactic];
    ctx.fillStyle = PALETTE.panel2;
    rr(716, 8, 150, 44, 6); ctx.fill();
    text('TAKTIK: ' + tac.label.toUpperCase(), 791, 20, 11, PALETTE.text, 'center', 700);
    text('1 BTH · 2 SBG · 3 ATK', 791, 36, 10, PALETTE.muted, 'center', 500);
    // Crowd meter.
    ctx.fillStyle = PALETTE.panel2;
    rr(874, 8, 130, 44, 6); ctx.fill();
    text('SUPORTER', 939, 20, 10, PALETTE.muted, 'center', 700);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(884, 28, 110, 8);
    ctx.fillStyle = s.crowd > 0.7 ? '#22c55e' : s.crowd > 0.4 ? '#f59e0b' : '#64748b';
    ctx.fillRect(884, 28, 110 * s.crowd, 8);
    // Minimap kanan: denah lapangan + titik pemain + bola.
    const mx = 1016, my = 6, mw = 256, mh = 48;
    ctx.fillStyle = '#0a1428';
    rr(mx, my, mw, mh, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(231,249,238,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx + 4, my + 4, mw - 8, mh - 8);
    ctx.beginPath(); ctx.moveTo(mx + mw / 2, my + 4); ctx.lineTo(mx + mw / 2, my + mh - 4); ctx.stroke();
    const px = (x) => mx + 4 + (x - FIELD.x) / FIELD.w * (mw - 8);
    const py = (y) => my + 4 + (y - FIELD.y) / FIELD.h * (mh - 8);
    for (let t = 0; t < 2; t += 1) {
      ctx.fillStyle = s.teams[t].info.color;
      for (const p of s.teams[t].players) {
        ctx.beginPath(); ctx.arc(px(p.x), py(p.y), 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(px(s.ball.x), py(s.ball.y), 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(px(s.ball.x), py(s.ball.y), 5.5, 0, Math.PI * 2); ctx.stroke();
    // Ticker bawah.
    ctx.fillStyle = PALETTE.ticker;
    ctx.fillRect(0, VIEW.height - 34, VIEW.width, 34);
    ctx.fillStyle = PALETTE.red;
    ctx.fillRect(0, VIEW.height - 34, 74, 34);
    text('LIVE', 37, VIEW.height - 17, 14, '#fff', 'center', 800, FONT_DISPLAY);
    text(s.ticker || '', 84, VIEW.height - 17, 14, PALETTE.text, 'left', 600);
    // Label fase set piece / jeda.
    if (s.phase === 'throwin' || s.phase === 'corner' || s.phase === 'freekick' || s.phase === 'goalkick') {
      const label = { throwin: 'LEMPARAN KE DALAM', corner: 'SEPAK POJOK', freekick: 'TENDANGAN BEBAS', goalkick: 'TENDANGAN GAWANG' }[s.phase];
      ctx.fillStyle = 'rgba(10,20,40,0.85)';
      rr(VIEW.width / 2 - 190, 72, 380, 30, 6); ctx.fill();
      text(label + ' — arahkan dengan WASD, Spasi untuk menendang', VIEW.width / 2, 87, 13, PALETTE.gold, 'center', 700);
    }
  }

  function drawAim(state) {
    const sp = state.setPiece;
    if (!sp) return;
    const b = state.ball;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(sp.aimX, sp.aimY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(sp.aimX, sp.aimY, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGoalFlash(state) {
    if (state.goalFlash <= 0 || !state.scorer) return;
    const k = easeOutBack(clamp(1 - state.goalFlash / 1.6, 0, 1));
    ctx.save();
    ctx.globalAlpha = clamp(state.goalFlash, 0, 1);
    ctx.translate(VIEW.width / 2, 200);
    ctx.scale(k, k);
    ctx.fillStyle = 'rgba(5,10,25,0.72)';
    rr(-260, -52, 520, 104, 12); ctx.fill();
    text('GOOOL!', 0, -14, 54, '#fbbf24', 'center', 900, FONT_DISPLAY);
    text(state.scorer.name + '  •  ' + state.teams[0].info.short + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + state.teams[1].info.short, 0, 28, 17, '#fff', 'center', 700);
    ctx.restore();
  }

  function drawCenterOverlay(title, lines, hint) {
    ctx.fillStyle = 'rgba(4,8,20,0.78)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(VIEW.width / 2 - 320, 70, 640, 340, 14); ctx.fill(); ctx.stroke();
    text(title, VIEW.width / 2, 108, 34, PALETTE.gold, 'center', 900, FONT_DISPLAY);
    let y = 152;
    for (const line of lines) {
      text(line, VIEW.width / 2, y, 16, PALETTE.text, 'center', 600);
      y += 26;
    }
    if (hint) text(hint, VIEW.width / 2, 392, 13, PALETTE.muted, 'center', 600);
  }

  function drawMenu(state, ui, time) {
    ctx.drawImage(getPitch(), 0, 0);
    ctx.fillStyle = 'rgba(4,8,20,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Judul.
    text('LIGA MALAM', VIEW.width / 2, 78, 64, '#fbbf24', 'center', 900, FONT_DISPLAY);
    text('Turnamen 8 tim di bawah lampu sorot  •  Stadion Malam, hujan rintik', VIEW.width / 2, 118, 15, PALETTE.text, 'center', 600);
    // Kartu mode.
    const modes = [
      { key: 'tournament', name: 'TURNAMEN MALAM', desc: 'Perempat final → semifinal → final. 8 tim, 3 laga menuju trofi.' },
      { key: 'quick', name: 'LAGA CEPAT', desc: 'Satu laga 2x45 menit melawan tim pilihanmu.' },
      { key: 'penalties', name: 'ADU PENALTI', desc: 'Lima penendang tiap tim. Arahkan, tembak, jadi pahlawan.' },
    ];
    modes.forEach((m, i) => {
      const y = 150 + i * 74;
      const sel = ui.menuIndex === i;
      ctx.fillStyle = sel ? '#132a52' : PALETTE.panel;
      ctx.strokeStyle = sel ? PALETTE.gold : PALETTE.panelEdge;
      ctx.lineWidth = sel ? 2.5 : 1.5;
      rr(190, y, 900, 62, 10); ctx.fill(); ctx.stroke();
      if (sel) { ctx.fillStyle = PALETTE.gold; ctx.beginPath(); ctx.moveTo(206, y + 31); ctx.lineTo(222, y + 31); ctx.lineWidth = 4; ctx.stroke(); }
      text(m.name, 236, y + 22, 20, sel ? '#fff' : PALETTE.text, 'left', 800, FONT_DISPLAY);
      text(m.desc, 236, y + 44, 13, PALETTE.muted, 'left', 500);
      text(sel ? '▶ PILIH' : '', 1060, y + 31, 13, PALETTE.gold, 'right', 700);
    });
    // Pilihan tim + kesulitan + formasi (baris bawah).
    const y2 = 386;
    ctx.fillStyle = PALETTE.panel;
    rr(190, y2, 900, 56, 10); ctx.fill();
    text('TIM: ' + ui.teamName + '   •   LAWAN: ' + ui.oppName, 210, y2 + 18, 14, PALETTE.text, 'left', 700);
    text('KESULITAN: ' + ui.diffLabel + '   •   FORMASI: ' + ui.formation + '   •   ← → ganti tim, ↑ ↓ pilih mode, Enter main', 210, y2 + 40, 12, PALETTE.muted, 'left', 500);
    text('WASD gerak · Spasi tembak · X oper · C terobosan · V chip · Z tekel · Shift lari · 1/2/3 taktik · Q pergantian · P jeda', VIEW.width / 2, 462, 12, PALETTE.muted, 'center', 500);
  }

  function drawLineup(state, ui) {
    ctx.drawImage(getPitch(), 0, 0);
    ctx.fillStyle = 'rgba(4,8,20,0.8)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('SUSUNAN PEMAIN', VIEW.width / 2, 46, 34, PALETTE.gold, 'center', 900, FONT_DISPLAY);
    text(state.teams[0].info.name + '  •  Formasi ' + ui.formation + '  •  ' + state.roundLabel, VIEW.width / 2, 78, 15, PALETTE.text, 'center', 600);
    // Dua kolom: tim kita vs lawan.
    const cols = [
      { x: 90, team: state.teams[0] },
      { x: 690, team: state.teams[1] },
    ];
    for (const col of cols) {
      ctx.fillStyle = PALETTE.panel;
      rr(col.x, 100, 500, 300, 10); ctx.fill();
      ctx.fillStyle = col.team.info.color;
      ctx.fillRect(col.x, 100, 500, 40);
      text(col.team.info.name + '  (' + col.team.info.short + ')', col.x + 250, 120, 17, col.team.info.id === 'MCP' ? '#0f172a' : '#fff', 'center', 800, FONT_DISPLAY);
      const roles = ['Kiper', 'Bek', 'Bek', 'Gelandang', 'Gelandang', 'Gelandang', 'Penyerang'];
      col.team.players.forEach((p, i) => {
        const y = 158 + i * 32;
        text((i + 1) + '. ' + p.name, col.x + 20, y, 15, PALETTE.text, 'left', 600);
        text(roles[i], col.x + 250, y, 13, PALETTE.muted, 'left', 500);
        text('SPD ' + p.spd + '  SHT ' + p.sht + '  STA ' + p.sta, col.x + 480, y, 13, PALETTE.gold, 'right', 700);
      });
    }
    text('Enter: mulai laga  •  ← →: ganti formasi  •  Esc: kembali', VIEW.width / 2, 428, 13, PALETTE.muted, 'center', 600);
  }

  function drawPaused(state) {
    drawCenterOverlay('JEDA', [
      state.teams[0].info.short + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + state.teams[1].info.short,
      'Menit ' + Math.floor(state.clock.minute) + ' — babak ' + state.clock.half,
      'Taktik saat ini: ' + TACTICS[state.tactic].label,
    ], 'P / Esc: lanjut  •  R: mulai ulang laga');
  }

  function drawHalftime(state, ui) {
    const lines = [
      state.teams[0].info.short + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + state.teams[1].info.short,
      'Tembakan ' + state.stats[0].shots + ' - ' + state.stats[1].shots + '  •  xG ' + state.stats[0].xg.toFixed(1) + ' - ' + state.stats[1].xg.toFixed(1),
      'Pergantian dipakai: ' + state.subUsed + '/2  —  tekan Q untuk memasukkan pemain segar',
      'Taktik: 1 Bertahan · 2 Seimbang · 3 Menyerang',
    ];
    drawCenterOverlay(state.clock.et ? 'BABAK TAMBAHAN' : 'TURUN MINUM', lines, 'Spasi: lanjut babak kedua');
  }

  function drawFulltime(state, ui) {
    ctx.drawImage(getPitch(), 0, 0);
    ctx.fillStyle = 'rgba(4,8,20,0.82)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const pens = state.pens;
    const penDecided = pens && pens.done && pens.winner >= 0;
    const w = penDecided ? pens.winner : (state.score[0] > state.score[1] ? 0 : state.score[0] < state.score[1] ? 1 : -1);
    const title = w === 0 ? 'KEMENANGAN!' : w === 1 ? 'KEKALAHAN' : 'IMBANG';
    text(title, VIEW.width / 2, 44, 36, w === 0 ? PALETTE.gold : PALETTE.text, 'center', 900, FONT_DISPLAY);
    const sub = penDecided
      ? state.teams[0].info.name + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + state.teams[1].info.name + '  •  Adu penalti ' + pens.home + '-' + pens.away
      : state.teams[0].info.name + ' ' + state.score[0] + ' - ' + state.score[1] + ' ' + state.teams[1].info.name;
    text(sub, VIEW.width / 2, 76, 18, PALETTE.text, 'center', 700);
    // Tabel statistik.
    const rows = [
      ['Tembakan', state.stats[0].shots, state.stats[1].shots],
      ['Tepat sasaran', state.stats[0].onTarget, state.stats[1].onTarget],
      ['xG', state.stats[0].xg.toFixed(1), state.stats[1].xg.toFixed(1)],
      ['Operan sukses', state.stats[0].passOk + '/' + state.stats[0].passes, state.stats[1].passOk + '/' + state.stats[1].passes],
      ['Tekel berhasil', state.stats[0].tacklesWon, state.stats[1].tacklesWon],
      ['Pelanggaran', state.stats[0].fouls, state.stats[1].fouls],
      ['Sepak pojok', state.stats[0].corners, state.stats[1].corners],
      ['Penyelamatan', state.stats[0].saves, state.stats[1].saves],
      ['Penguasaan', Math.round(state.stats[0].poss / Math.max(1, state.stats[0].poss + state.stats[1].poss) * 100) + '%', Math.round(state.stats[1].poss / Math.max(1, state.stats[0].poss + state.stats[1].poss) * 100) + '%'],
    ];
    ctx.fillStyle = PALETTE.panel;
    rr(120, 96, 560, 300, 10); ctx.fill();
    text(state.teams[0].info.short + '  —  STATISTIK LAGA  —  ' + state.teams[1].info.short, 400, 118, 14, PALETTE.gold, 'center', 800);
    rows.forEach((r, i) => {
      const y = 146 + i * 28;
      text(String(r[1]), 250, y, 14, PALETTE.text, 'center', 700);
      text(r[0], 400, y, 14, PALETTE.muted, 'center', 500);
      text(String(r[2]), 550, y, 14, PALETTE.text, 'center', 700);
    });
    // Peta tembakan (shot map) mini + pemain terbaik.
    ctx.fillStyle = PALETTE.panel;
    rr(700, 96, 460, 140, 10); ctx.fill();
    text('PETA TEMBAKAN — ' + state.teams[0].info.short, 930, 118, 14, PALETTE.gold, 'center', 800);
    drawShotMap(state, 0, 720, 126, 420, 88);
    text('Titik = posisi saat menembak; emas = gol.', 930, 228, 11, PALETTE.muted, 'center', 500);
    ctx.fillStyle = PALETTE.panel;
    rr(700, 246, 460, 150, 10); ctx.fill();
    if (state.motm) {
      text('PEMAIN TERBAIK', 930, 268, 14, PALETTE.gold, 'center', 800);
      text(state.motm.name, 930, 296, 22, '#fff', 'center', 800);
      text('Rating ' + state.motm.rating.toFixed(1) + '  •  Gol ' + state.motm.goals + '  •  Operan ' + state.motm.passes + '  •  Tekel ' + state.motm.tackles, 930, 324, 13, PALETTE.muted, 'center', 600);
    }
    // Top scorer turnamen.
    if (ui.topScorer && ui.topScorer.length) {
      text('TOP SKOR TURNAMEN', 930, 356, 13, PALETTE.gold, 'center', 800);
      ui.topScorer.slice(0, 3).forEach((s, i) => {
        text((i + 1) + '. ' + s.name + ' (' + s.team + ') — ' + s.goals + ' gol', 930, 378 + i * 18, 12, PALETTE.text, 'center', 600);
      });
    }
    text('Enter: laga berikutnya  •  M: kembali ke menu', VIEW.width / 2, 428, 13, PALETTE.muted, 'center', 600);
  }

  function drawShotMap(state, team, x, y, w, h) {
    ctx.strokeStyle = 'rgba(231,249,238,0.6)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
    ctx.strokeRect(x + w - 40, y + h / 2 - 26, 40, 52);
    // Titik tembakan ASLI dari laga (posisi saat menembak); emas = berbuah gol.
    const shots = (state.shotsLog || []).filter((sh) => sh.team === team);
    for (const sh of shots) {
      // Tim home menyerang ke kanan; tim away dicerminkan supaya serangannya juga ke kanan.
      const wx = team === 0 ? sh.x : FIELD.x + FIELD.w - (sh.x - FIELD.x);
      const px = x + (wx - FIELD.x) / FIELD.w * w;
      const py = y + (sh.y - FIELD.y) / FIELD.h * h;
      ctx.fillStyle = sh.scored ? '#fbbf24' : 'rgba(248,250,252,0.85)';
      ctx.beginPath(); ctx.arc(px, py, sh.scored ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    }
    if (shots.length === 0) text('Belum ada tembakan.', x + w / 2, y + h / 2, 12, PALETTE.muted, 'center', 500);
  }

  function drawPenalty(state) {
    ctx.drawImage(getPitch(), 0, 0);
    ctx.fillStyle = 'rgba(4,8,20,0.8)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const pens = state.pens || { home: 0, away: 0, kicks: [], turn: 0, aim: 0.5 };
    text('ADU PENALTI', VIEW.width / 2, 60, 36, PALETTE.gold, 'center', 900, FONT_DISPLAY);
    text(state.teams[0].info.short + ' ' + pens.home + ' - ' + pens.away + ' ' + state.teams[1].info.short, VIEW.width / 2, 100, 26, '#fff', 'center', 800, FONT_DISPLAY);
    // Lima lingkaran tiap tim.
    for (let t = 0; t < 2; t += 1) {
      const y = 150 + t * 40;
      text(state.teams[t].info.short, 380, y, 15, PALETTE.text, 'left', 700);
      for (let k = 0; k < 5; k += 1) {
        const kick = pens.kicks.filter((kk) => kk.team === t)[k];
        ctx.beginPath();
        ctx.arc(520 + k * 46, y, 14, 0, Math.PI * 2);
        ctx.fillStyle = kick ? (kick.scored ? '#22c55e' : '#dc2626') : '#1e293b';
        ctx.fill();
        ctx.strokeStyle = PALETTE.panelEdge;
        ctx.stroke();
        if (kick) text(kick.scored ? '✓' : '✕', 520 + k * 46, y + 0.5, 14, '#fff', 'center', 800);
      }
    }
    // Gawang + arah aim.
    const gx = VIEW.width / 2 - 150, gy = 240, gw = 300, gh = 110;
    ctx.fillStyle = '#14532d';
    ctx.fillRect(gx - 20, gy - 20, gw + 40, gh + 40);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.strokeRect(gx, gy, gw, gh);
    const aimX = gx + pens.aim * gw;
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(aimX, gy + gh - 12, 12, 0, Math.PI * 2); ctx.fill();
    text('← → arahkan  •  Spasi tembak', VIEW.width / 2, 400, 14, PALETTE.text, 'center', 600);
    const turnTeam = pens.turn % 2 === 0 ? 0 : 1;
    text('Penendang: ' + state.teams[turnTeam].info.short + ' — ' + state.teams[turnTeam].players[6].name, VIEW.width / 2, 428, 13, PALETTE.muted, 'center', 600);
  }

  function drawCeremony(state, ui) {
    ctx.drawImage(getPitch(), 0, 0);
    ctx.fillStyle = 'rgba(4,8,20,0.7)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('JUARA LIGA MALAM!', VIEW.width / 2, 90, 48, '#fbbf24', 'center', 900, FONT_DISPLAY);
    text(state.teams[0].info.name + ' mengangkat trofi di bawah lampu sorot Stadion Malam.', VIEW.width / 2, 134, 16, PALETTE.text, 'center', 600);
    // Trofi sederhana (digambar).
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(VIEW.width / 2 - 34, 190);
    ctx.lineTo(VIEW.width / 2 + 34, 190);
    ctx.lineTo(VIEW.width / 2 + 22, 240);
    ctx.lineTo(VIEW.width / 2 - 22, 240);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(VIEW.width / 2 - 8, 240, 16, 26);
    ctx.fillRect(VIEW.width / 2 - 30, 266, 60, 10);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(VIEW.width / 2 - 38, 210, 16, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(VIEW.width / 2 + 38, 210, 16, Math.PI * 1.5, Math.PI * 0.5); ctx.stroke();
    text('Enter: kembali ke menu', VIEW.width / 2, 330, 14, PALETTE.muted, 'center', 600);
  }

  function draw(state, screen, ui, time, dt) {
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    if (screen === SCREEN_MENU) { drawMenu(state, ui, time); drawRain(time); return; }
    if (screen === SCREEN_LINEUP) { drawLineup(state, ui); return; }
    if (screen === SCREEN_PENALTY) { drawPenalty(state); return; }
    if (screen === SCREEN_CEREMONY) { drawCeremony(state, ui); drawConfetti(dt); return; }
    // Laga (play / paused / halftime / fulltime): gambar lapangan + pemain + HUD.
    ctx.drawImage(getPitch(), 0, 0);
    // Pemain (urut Y supaya yang di bawah menutupi yang di atas).
    const all = [];
    for (let t = 0; t < 2; t += 1) {
      for (const p of state.teams[t].players) all.push({ p, t });
    }
    all.sort((a, b) => a.p.y - b.p.y);
    for (const { p, t } of all) {
      const isCtl = t === 0 && state.teams[0].players[state.controlled] === p && screen === SCREEN_PLAY;
      drawPlayer(p, state.teams[t].info, isCtl, time);
    }
    drawBall(state.ball, time);
    if (state.rain) drawRain(time);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_HALF) {
      drawAim(state);
      drawHUD(state, ui, time);
      drawGoalFlash(state);
    }
    drawConfetti(dt);
    if (screen === SCREEN_PAUSED) drawPaused(state);
    if (screen === SCREEN_HALF) drawHalftime(state, ui);
    if (screen === SCREEN_FULL) drawFulltime(state, ui);
  }

  return { resize, draw, spawnConfetti,
    get ctx() { return ctx; },
  };
}
