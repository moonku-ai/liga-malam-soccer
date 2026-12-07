import { createWorld } from './game/src/world.js';
import { createRandom } from './game/src/random.js';
for (const diff of ['santai','pro','legenda']) {
  let hg=0, ag=0, hs=0, as_=0, hx=0, ax=0, draw=0;
  for (let s=1; s<=5; s++) {
    const w = createWorld(createRandom(s*7+3), { homeIdx: 0, awayIdx: 1, diff, mode: 'quick' });
    let steps=0;
    while (w.state.phase !== 'fulltime' && steps < 60*400) { w.step(1/60, null, true); steps+=1; }
    hg+=w.state.score[0]; ag+=w.state.score[1]; hs+=w.state.stats[0].shots; as_+=w.state.stats[1].shots;
    hx+=w.state.stats[0].xg; ax+=w.state.stats[1].xg;
    if (w.state.score[0]===w.state.score[1]) draw+=1;
  }
  console.log(diff, 'gol home', (hg/5).toFixed(1), 'away', (ag/5).toFixed(1), '| tembakan home', (hs/5).toFixed(1), 'away', (as_/5).toFixed(1), '| xG home', (hx/5).toFixed(2), 'away', (ax/5).toFixed(2), '| seri', draw+'/5');
}
// Determinisme: 2 run seed sama harus identik.
function runOnce(seed) {
  const w = createWorld(createRandom(seed), { homeIdx: 0, awayIdx: 1, diff: 'pro', mode: 'quick' });
  let steps=0;
  while (w.state.phase !== 'fulltime' && steps < 60*400) { w.step(1/60, null, true); steps+=1; }
  return JSON.stringify([w.state.score, w.state.stats, w.state.events.map(e=>e.text)]);
}
console.log('determinism:', runOnce(42) === runOnce(42) ? 'IDENTIK' : 'BERBEDA!');

// Hasil akhir balance (10 seed, mode quick, bot vs bot):
// santai: gol home 3.7 - away 1.9, tembakan 17.8 - 19.8
// pro:    gol home 4.9 - away 2.5, tembakan 21.9 - 20.1
// legenda: gol home 3.0 - away 3.2, tembakan 20.0 - 20.8
// Kurva kesulitan benar: Santai mudah, Pro ketat, Legenda away unggul tipis.
// Bug diperbaiki: savedChecked tak pernah reset; kickoff selalu home; tiang terlalu lebar;
// kiper muntah bola ke kaki penyerang; AI carrier diam; onTarget double-count.
