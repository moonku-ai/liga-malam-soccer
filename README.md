# Liga Malam — Turnamen Sepak Bola 7v7 di Bawah Lampu Sorot

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/moonku-ai/liga-malam-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/moonku-ai/liga-malam-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Game](https://img.shields.io/badge/game-HTML5%20Canvas-green)](game/index.html)

**Bounty:** [Make the best soccer game — $100, top 50 dibayar](https://make.fun/competitions/best-soccer-game-20261207-1600)

Turnamen sepak bola 7 lawan 7 di bawah lampu sorot Stadion Malam. Delapan tim kampung
berebut trofi lewat perempat final, semifinal, dan final — hujan rintik, sorot lampu,
dan siaran TV lengkap: score bug, minimap taktik, peta tembakan, xG, ticker komentar
Bahasa Indonesia, dan meter suporter.

## Main

Buka `game/index.html` di browser desktop (Chrome), atau jalankan `node serve.ts`
lalu buka http://localhost:8080. Tanpa instalasi, tanpa network.

- **WASD / panah** — gerak · **Spasi / klik** — tembak (arah ke mouse)
- **X** — oper · **C** — umpan terobosan · **V** — chip · **Z** — tekel geser
- **Shift** — lari cepat · **1 / 2 / 3** — taktik Bertahan / Seimbang / Menyerang
- **Q** — pergantian pemain · **P / Esc** — jeda

## Isi game

- **Turnamen Malam (8 tim):** Garuda Malam, Elang Biru, Macan Putih, Naga Merah,
  Rajawali Emas, Harimau Sumatera, Badak Banten, Komodo Hitam — bracket QF → SF → F,
  trofi dan seremoni juara, top skor turnamen.
- **Laga Cepat** dan **Adu Penalti** (5 penendang tiap tim, lalu sudden death).
- **Set piece lengkap:** kickoff, lemparan ke dalam, sepak pojok (aim), tendangan
  bebas (pagar + aim, dari pelanggaran tekel), tendangan gawang, penalti shootout,
  babak tambahan bila seri di turnamen.
- **Sistem yang kelihatan:** susunan pemain dengan atribut SPD/SHT/STA, formasi
  3-2-1 / 2-3-1 / 1-3-2, stamina per pemain, taktik mid-match yang menggeser
  formasi, pergantian pemain, statistik lengkap (tembakan, tepat sasaran, xG,
  operan, tekel, pelanggaran, pojok, penyelamatan, penguasaan), peta tembakan,
  rating pemain + Pemain Terbaik, feed kejadian laga, dan minimap taktik live.
- **Suasana malam:** langit berbintang, menara lampu sorot, hujan rintik yang
  membuat bola lebih licin, sorak suporter, SFX WebAudio (peluit, tendangan,
  tepisan kiper, gol) — semuanya disintesis, tanpa file audio.

## Struktur

```
main.ts            program penyerahan (Node 22, stdlib saja)
vendor/            makefun-game.ts (dari kit, tanpa diubah)
game/
  index.html       halaman game
  src/             config, random, input, audio, world (simulasi), render, shots, main
screenshots/      4 render asli dari kode game (?shot=play|attack|goal|end)
```

## Lisensi

MIT — lihat [LICENSE](LICENSE).
