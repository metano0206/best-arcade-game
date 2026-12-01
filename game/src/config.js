// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 16,
  speed: 380,
  fireInterval: 0.13,
  bulletSpeed: 760,
  bulletRadius: 5,
  dashCooldown: 1.6,
  dashTime: 0.18,
  dashSpeed: 950,
  invulnerable: 1.5,
  magnetRadius: 150,
  pickupRadius: 30,
};

export const LIVES = 3;

/** Seconds a kill or shard pickup keeps the combo alive; chaining inside it raises the multiplier. */
export const COMBO_WINDOW = 2.5;
export const COMBO_MAX = 8;
/** One multiplier step per this many chained actions. */
export const COMBO_PER_STEP = 4;

export const ENEMY = {
  mite: { hp: 1, speed: 82, radius: 15, score: 50, shards: 1, color: '#ff5e8a' },
  darter: { hp: 1, speed: 62, lungeSpeed: 560, radius: 13, score: 100, shards: 1, color: '#ff9a3d' },
  splitter: { hp: 2, speed: 56, radius: 21, score: 150, shards: 2, color: '#b78cff' },
  bulwark: { hp: 3, speed: 38, radius: 32, score: 300, shards: 5, color: '#ff4d4d' },
};

/** Wave N fields 6 + 3N enemies, spawned a little at a time. */
export const WAVE = {
  baseCount: 6,
  perWave: 3,
  spawnInterval: 0.7,
  spawnIntervalPerWave: 0.045,
  minSpawnInterval: 0.3,
  restSeconds: 2.5,
  speedPerWave: 5,
};

export const SHARD = { score: 25, radius: 9, drift: 26 };
export const NOVA_DROP = 0.02;
export const HEART_DROP = 0.006;

export const PALETTE = {
  backdrop: '#05060f',
  spaceTop: '#0a0d24',
  spaceBottom: '#04050c',
  player: '#4de3ff',
  playerDark: '#1b8fb0',
  shard: '#ffd75e',
  nova: '#8ff7ff',
  heart: '#ff7fa8',
  bullet: '#bff6ff',
  text: '#eef6ff',
  muted: '#93a7c4',
  gold: '#ffd75e',
  danger: '#ff4d4d',
  panel: 'rgba(8, 14, 34, 0.88)',
  panelEdge: '#2b4a7a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'shardstorm.best';
