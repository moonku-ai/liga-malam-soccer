// Liga Malam — semua angka tuning dan warna di satu tempat. Lapangan logis 1280x480
// (lebar siaran TV), supaya screenshot 1280x480 menampilkan lapangan penuh + HUD siaran.
export const VIEW = { width: 1280, height: 480 };
export const STEP = 1 / 60;

// Lapangan: x 36..1244, y 66..438 (HUD siaran di atas, ticker di bawah).
export const FIELD = { x: 36, y: 66, w: 1208, h: 372, goalH: 96, goalDepth: 16 };
export const BALL_R = 5;
export const PLAYER_R = 10;

// Durasi laga: 2 babak x 80 detik nyata = 90 menit laga.
export const HALF_SECONDS = 80;
export const ET_SECONDS = 16; // extra time per babak bila turnamen seri
export const CLOCK_RATE = 45 / HALF_SECONDS; // menit laga per detik nyata

export const DIFFS = {
  santai: { label: 'Santai', aiSpeed: 0.86, aiShot: 0.65, aiGk: 0.65, aiPress: 0.8, aiPassErr: 0.18 },
  pro: { label: 'Pro', aiSpeed: 0.98, aiShot: 0.75, aiGk: 0.75, aiPress: 0.9, aiPassErr: 0.13 },
  legenda: { label: 'Legenda', aiSpeed: 1.08, aiShot: 0.9, aiGk: 0.9, aiPress: 1.0, aiPassErr: 0.07 },
};

// Formasi 7v7: posisi relatif (0..1) di lapangan, dari gawang sendiri ke gawang lawan.
export const FORMATIONS = {
  '3-2-1': [[0.06, 0.5], [0.22, 0.18], [0.22, 0.5], [0.22, 0.82], [0.5, 0.3], [0.5, 0.7], [0.74, 0.5]],
  '2-3-1': [[0.06, 0.5], [0.22, 0.28], [0.22, 0.72], [0.48, 0.2], [0.48, 0.5], [0.48, 0.8], [0.74, 0.5]],
  '1-3-2': [[0.06, 0.5], [0.2, 0.5], [0.46, 0.2], [0.46, 0.5], [0.46, 0.8], [0.72, 0.32], [0.72, 0.68]],
};
export const FORMATION_NAMES = ['3-2-1', '2-3-1', '1-3-2'];
export const ROLES = ['Kiper', 'Bek', 'Bek', 'Bek', 'Gelandang', 'Gelandang', 'Penyerang'];

export const TACTICS = {
  bertahan: { label: 'Bertahan', push: -0.14, stamina: 0.7, risk: 0.35 },
  seimbang: { label: 'Seimbang', push: 0, stamina: 1.0, risk: 0.6 },
  menyerang: { label: 'Menyerang', push: 0.16, stamina: 1.35, risk: 0.85 },
};
export const TACTIC_ORDER = ['bertahan', 'seimbang', 'menyerang'];

// 8 tim turnamen malam. Warna: jersey utama + celana/aksen.
export const TEAMS = [
  { id: 'GRD', name: 'Garuda Malam', short: 'GRD', color: '#e11d48', dark: '#7f1d2e', accent: '#fbbf24', home: 'Stadion Senja' },
  { id: 'ELG', name: 'Elang Biru', short: 'ELG', color: '#2563eb', dark: '#1e3a8a', accent: '#f8fafc', home: 'Lapangan Biru' },
  { id: 'MCP', name: 'Macan Putih', short: 'MCP', color: '#f8fafc', dark: '#475569', accent: '#0f172a', home: 'Kandang Macan' },
  { id: 'NAG', name: 'Naga Merah', short: 'NAG', color: '#dc2626', dark: '#450a0a', accent: '#fde68a', home: 'Sarang Naga' },
  { id: 'RJW', name: 'Rajawali Emas', short: 'RJW', color: '#f59e0b', dark: '#78350f', accent: '#111827', home: 'Sarang Rajawali' },
  { id: 'HRM', name: 'Harimau Sumatera', short: 'HRM', color: '#ea580c', dark: '#431407', accent: '#fef3c7', home: 'Rimba Harimau' },
  { id: 'BDK', name: 'Badak Banten', short: 'BDK', color: '#16a34a', dark: '#052e16', accent: '#fefce8', home: 'Kandang Badak' },
  { id: 'KMD', name: 'Komodo Hitam', short: 'KMD', color: '#334155', dark: '#020617', accent: '#f97316', home: 'Pulau Komodo' },
];

// Nama pemain Indonesia (dipakai bergilir per tim, dari seed — deterministik).
export const FIRST = ['Joko', 'Budi', 'Agus', 'Slamet', 'Rudi', 'Dedi', 'Andi', 'Eko', 'Fajar', 'Hendra', 'Irfan', 'Tono', 'Wawan', 'Yudi', 'Rizky', 'Bagas', 'Dimas', 'Gilang', 'Putra', 'Sigit', 'Asep', 'Dadan', 'Udin', 'Jajang', 'Rian', 'Fikri', 'Ilham', 'Taufik'];
export const LAST = ['Prasetyo', 'Santoso', 'Wijaya', 'Saputra', 'Hidayat', 'Nugroho', 'Setiawan', 'Kusuma', 'Ramadhan', 'Firmansyah', 'Maulana', 'Gunawan', 'Siregar', 'Pangestu', 'Laksmana', 'Wibowo'];

export const PALETTE = {
  night: '#070d1d',       // langit malam
  night2: '#0b1730',      // langit bawah
  flood: '#fef3c7',       // sorot lampu
  pitchA: '#14532d',      // rumput gelap
  pitchB: '#166534',      // rumput garis
  pitchLine: '#e7f9ee',
  panel: '#0f1e3d',       // panel siaran navy
  panel2: '#132a52',
  panelEdge: '#2c4a7c',
  text: '#f1f5f9',
  muted: '#94a3b8',
  gold: '#fbbf24',
  red: '#dc2626',
  green: '#22c55e',
  ticker: '#0a1428',
  rain: '#bfdbfe',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_DISPLAY = '"Arial Narrow", "Helvetica Neue Condensed", system-ui, sans-serif';

export const BEST_KEY = 'liga-malam.best';
export const SAVE_KEY = 'liga-malam.save.v1';

// Cuaca malam: hujan rintik membuat bola sedikit lebih licin.
export const RAIN = { friction: 0.985, dryFriction: 0.975, slip: 1.06 };
