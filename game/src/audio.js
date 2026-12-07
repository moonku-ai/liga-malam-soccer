// Semua suara disintesis Web Audio — tanpa file audio, tanpa network.
// Bus: master -> sfx + ambience. AudioContext dibuat malas, resume saat gestur pertama.
export function createAudio() {
  let ctx = null;
  let master = null, sfxBus = null, ambBus = null;
  let muted = false;
  let ambNodes = null;
  let voices = 0;
  const MAX_VOICES = 12;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return true; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      ambBus = ctx.createGain(); ambBus.gain.value = 0.16; ambBus.connect(master);
    } catch { return false; }
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure() || muted || voices >= MAX_VOICES) return;
    voices += 1;
    const t0 = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.05);
    o.onended = () => { voices -= 1; };
  }

  function noise(dur, vol, filterFreq, type, delay) {
    if (!ensure() || muted || voices >= MAX_VOICES) return;
    voices += 1;
    const t0 = ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = filterFreq || 1200; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.05);
    src.onended = () => { voices -= 1; };
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; },
    isMuted() { return muted; },
    click() { tone(660, 0.07, 'square', 0.12); },
    whistle(long) {
      const d = long ? 0.55 : 0.22;
      tone(2350, d, 'square', 0.10); tone(2350, d, 'square', 0.10, null, long ? 0 : 0.25);
      if (long) tone(2350, 0.5, 'square', 0.10, null, 0.6);
    },
    kick(power) { tone(160, 0.12, 'sine', 0.25 + 0.2 * power, 55); noise(0.06, 0.12, 900, 'lowpass'); },
    pass() { tone(320, 0.07, 'sine', 0.12, 210); },
    bounce() { tone(120, 0.06, 'sine', 0.08, 70); },
    tackle() { noise(0.14, 0.2, 500, 'lowpass'); },
    cheer(big) {
      noise(big ? 1.8 : 0.9, big ? 0.5 : 0.28, 1100, 'bandpass');
      noise(big ? 1.6 : 0.8, big ? 0.3 : 0.15, 2400, 'highpass', 0.05);
      if (big) { tone(523, 0.5, 'triangle', 0.1, null, 0.1); tone(659, 0.5, 'triangle', 0.1, null, 0.2); tone(784, 0.7, 'triangle', 0.12, null, 0.3); }
    },
    groan() { noise(0.8, 0.18, 700, 'bandpass'); tone(220, 0.5, 'sawtooth', 0.04, 160); },
    save() { noise(0.4, 0.3, 1600, 'bandpass'); tone(440, 0.15, 'triangle', 0.12, 660); },
    post() { tone(190, 0.3, 'square', 0.16, 120); noise(0.12, 0.2, 3000, 'highpass'); },
    startAmbience() {
      if (!ensure() || ambNodes) return;
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420;
      const g = ctx.createGain(); g.gain.value = 0.5;
      src.connect(f); f.connect(g); g.connect(ambBus);
      src.start();
      ambNodes = { src, g };
    },
    setCrowd(level) {
      if (ambNodes) ambNodes.g.gain.setTargetAtTime(0.25 + 0.75 * level, ctx.currentTime, 0.4);
    },
  };
}
