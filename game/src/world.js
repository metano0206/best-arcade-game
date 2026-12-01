// The game's rules and state, with no drawing and no browser in it: the salvage ship, the
// four enemy types, waves, spawning, collisions, shards, combo, lives and pickups. step()
// advances one fixed step from a control bundle {mx, my, aimX, aimY, firing, dash} and returns
// what happened as bit flags, so the caller can react (sound, announcements) without the world
// knowing about screens or sound. The same seed always gives the same game.
import { COMBO_MAX, COMBO_PER_STEP, COMBO_WINDOW, FIELD, HEART_DROP, LIVES, NOVA_DROP, PLAYER, SHARD, WAVE } from './config.js';
import {
  burst, createEnemy, createFloat, createPickup, edgeSpawn,
  KIND_BULWARK, KIND_DARTER, KIND_MITE, KIND_SPLITTER,
  PICKUP_HEART, PICKUP_NOVA, PICKUP_SHARD,
} from './entities.js';

export const EVENT_KILL = 1;
export const EVENT_SHARD = 2;
export const EVENT_HIT = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE_CLEAR = 16;
export const EVENT_NOVA = 32;
export const EVENT_HEART = 64;
export const EVENT_DASH = 128;
export const EVENT_SHOOT = 256;

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const player = {
    x: FIELD.width / 2, y: FIELD.height / 2, angle: -Math.PI / 2,
    fireTimer: 0, dashCooldown: 0, dashTime: 0, dashId: 0,
    dashX: 1, dashY: 0, invulnerable: 0,
  };
  const state = {
    player,
    enemies: [],
    bullets: [],
    pickups: [],
    particles: [],
    floats: [],
    score: 0,
    lives: LIVES,
    wave: 1,
    waveState: 'spawning',
    spawnQueue: [],
    spawnTimer: 0,
    restTimer: 0,
    kills: 0,
    comboChain: 0,
    comboTimer: 0,
    comboMult: 1,
    time: 0,
    shake: 0,
    flash: 0,
    banner: { text: '', sub: '', timer: 0 },
    gameOver: false,
    attractTimer: 0,
  };

  function showBanner(text, sub, seconds) {
    state.banner.text = text;
    state.banner.sub = sub;
    state.banner.timer = seconds;
  }

  function buildWaveQueue(wave) {
    const total = WAVE.baseCount + WAVE.perWave * wave;
    const darters = wave >= 2 ? 1 + wave : 0;
    const splitters = wave >= 3 ? Math.floor(wave / 2) + 1 : 0;
    const bulwarks = wave >= 4 ? Math.floor((wave - 1) / 3) : 0;
    const mites = Math.max(2, total - darters - splitters - bulwarks);
    const queue = [];
    for (let index = 0; index < mites; index += 1) queue.push(KIND_MITE);
    for (let index = 0; index < darters; index += 1) queue.push(KIND_DARTER);
    for (let index = 0; index < splitters; index += 1) queue.push(KIND_SPLITTER);
    for (let index = 0; index < bulwarks; index += 1) queue.push(KIND_BULWARK);
    // Fisher-Yates with the seeded random, so the same seed deals the same wave.
    for (let index = queue.length - 1; index > 0; index -= 1) {
      const other = Math.floor(random() * (index + 1));
      const held = queue[index];
      queue[index] = queue[other];
      queue[other] = held;
    }
    return queue;
  }

  function spawnInterval() {
    return Math.max(WAVE.minSpawnInterval, WAVE.spawnInterval - WAVE.spawnIntervalPerWave * (state.wave - 1));
  }

  function spawnEnemy(kind) {
    const at = edgeSpawn(random);
    const speedBoost = WAVE.speedPerWave * (state.wave - 1);
    const enemy = createEnemy(kind, at.x, at.y, speedBoost, random);
    // Face the player at birth; drifters in attract mode get a straight velocity instead.
    enemy.angle = Math.atan2(player.y - at.y, player.x - at.x);
    state.enemies.push(enemy);
  }

  function chainCombo() {
    state.comboChain += 1;
    state.comboTimer = COMBO_WINDOW;
    state.comboMult = Math.min(COMBO_MAX, 1 + Math.floor(state.comboChain / COMBO_PER_STEP));
  }

  function dropShards(enemy) {
    for (let index = 0; index < enemy.shards; index += 1) {
      state.pickups.push(createPickup(PICKUP_SHARD, enemy.x, enemy.y, random));
    }
  }

  function killEnemy(index, awardScore) {
    const enemy = state.enemies[index];
    state.enemies.splice(index, 1);
    burst(state.particles, enemy.x, enemy.y, enemy.color, random, enemy.kind === KIND_BULWARK ? 26 : 14, 260, 5, 0.7);
    burst(state.particles, enemy.x, enemy.y, '#ffffff', random, 5, 160, 3, 0.35);
    if (awardScore) {
      const points = enemy.score * state.comboMult;
      state.score += points;
      state.floats.push(createFloat(enemy.x, enemy.y - 10, `+${points}`, enemy.color, 20));
      chainCombo();
      state.kills += 1;
    }
    dropShards(enemy);
    if (enemy.kind === KIND_SPLITTER) {
      for (let index = 0; index < 2; index += 1) {
        const mite = createEnemy(KIND_MITE, enemy.x + (index === 0 ? -18 : 18), enemy.y, WAVE.speedPerWave * (state.wave - 1), random);
        state.enemies.push(mite);
      }
    }
    if (random() < NOVA_DROP) state.pickups.push(createPickup(PICKUP_NOVA, enemy.x, enemy.y, random));
    else if (state.lives < LIVES && random() < HEART_DROP) state.pickups.push(createPickup(PICKUP_HEART, enemy.x, enemy.y, random));
  }

  function triggerNova() {
    for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = state.enemies[index];
      enemy.hp -= 3;
      if (enemy.hp <= 0) killEnemy(index, true);
      else enemy.flash = 0.2;
    }
    state.flash = 1;
    state.shake = 18;
    burst(state.particles, player.x, player.y, '#8ff7ff', random, 60, 520, 5, 0.9);
    burst(state.particles, player.x, player.y, '#ffd75e', random, 30, 380, 4, 0.8);
    showBanner('NOVA BURST', '', 1.2);
  }

  function hurtPlayer(enemyIndex) {
    const enemy = state.enemies[enemyIndex];
    burst(state.particles, enemy.x, enemy.y, enemy.color, random, 20, 300, 5, 0.7);
    state.enemies.splice(enemyIndex, 1);
    state.lives -= 1;
    state.comboChain = 0;
    state.comboTimer = 0;
    state.comboMult = 1;
    state.shake = 16;
    state.flash = 0.55;
    player.invulnerable = PLAYER.invulnerable;
    showBanner('HULL BREACH', state.lives > 0 ? `${state.lives} ${state.lives === 1 ? 'LIFE' : 'LIVES'} LEFT` : '', 1.2);
    if (state.lives <= 0) {
      state.gameOver = true;
      burst(state.particles, player.x, player.y, '#4de3ff', random, 60, 420, 6, 1.1);
      burst(state.particles, player.x, player.y, '#ffffff', random, 30, 300, 4, 0.8);
      return EVENT_HIT | EVENT_OVER;
    }
    return EVENT_HIT;
  }

  function updateParticles(dt) {
    for (let index = state.particles.length - 1; index >= 0; index -= 1) {
      const particle = state.particles[index];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.94;
      particle.vy *= 0.94;
      particle.life -= dt;
      if (particle.life <= 0) state.particles.splice(index, 1);
    }
    for (let index = state.floats.length - 1; index >= 0; index -= 1) {
      const float = state.floats[index];
      float.y -= 42 * dt;
      float.life -= dt;
      if (float.life <= 0) state.floats.splice(index, 1);
    }
  }

  function updateEnemy(enemy, dt) {
    enemy.flash = Math.max(0, enemy.flash - dt);
    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const dist = Math.hypot(dx, dy) || 1;
    if (enemy.kind === KIND_DARTER) {
      enemy.modeTimer -= dt;
      if (enemy.mode === 'approach') {
        enemy.x += (dx / dist) * enemy.speed * dt;
        enemy.y += (dy / dist) * enemy.speed * dt;
        enemy.angle = Math.atan2(dy, dx);
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'aim';
          enemy.modeTimer = 0.35;
        }
      } else if (enemy.mode === 'aim') {
        enemy.targetX = player.x;
        enemy.targetY = player.y;
        enemy.angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'lunge';
          enemy.modeTimer = 0.45;
        }
      } else if (enemy.mode === 'lunge') {
        const tx = enemy.targetX - enemy.x;
        const ty = enemy.targetY - enemy.y;
        const tdist = Math.hypot(tx, ty) || 1;
        enemy.x += (tx / tdist) * enemy.speed * 9 * dt;
        enemy.y += (ty / tdist) * enemy.speed * 9 * dt;
        enemy.angle = Math.atan2(ty, tx);
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'recover';
          enemy.modeTimer = 0.7;
        }
      } else {
        enemy.x += (dx / dist) * enemy.speed * 0.25 * dt;
        enemy.y += (dy / dist) * enemy.speed * 0.25 * dt;
        if (enemy.modeTimer <= 0) {
          enemy.mode = 'approach';
          enemy.modeTimer = 0.8 + random() * 0.6;
        }
      }
      return;
    }
    // MITE, SPLITTER and BULWARK steer straight at the ship, with a slow wobble.
    enemy.spin += dt;
    const wobble = Math.sin(enemy.spin * 2.2 + enemy.radius) * 0.35;
    const nx = dx / dist;
    const ny = dy / dist;
    const wx = nx - ny * wobble;
    const wy = ny + nx * wobble;
    const wlen = Math.hypot(wx, wy) || 1;
    enemy.x += (wx / wlen) * enemy.speed * dt;
    enemy.y += (wy / wlen) * enemy.speed * dt;
    enemy.angle = Math.atan2(dy, dx);
  }

  function step(dt, ctl) {
    let events = 0;
    state.time += dt;
    if (state.banner.timer > 0) state.banner.timer -= dt;
    state.shake = Math.max(0, state.shake - 42 * dt);
    state.flash = Math.max(0, state.flash - 1.8 * dt);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) {
        state.comboChain = 0;
        state.comboMult = 1;
      }
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);

    // --- waves ---
    if (state.waveState === 'spawning') {
      state.spawnTimer -= dt;
      if (state.spawnQueue.length > 0 && state.spawnTimer <= 0) {
        spawnEnemy(state.spawnQueue.shift());
        if (state.wave >= 5 && state.spawnQueue.length > 0 && random() < 0.4) spawnEnemy(state.spawnQueue.shift());
        state.spawnTimer += spawnInterval();
      } else if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
        const bonus = 100 * state.wave;
        state.score += bonus;
        state.floats.push(createFloat(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE BONUS +${bonus}`, '#ffd75e', 26));
        showBanner(`WAVE ${state.wave} CLEAR`, `BONUS +${bonus}`, 2);
        state.waveState = 'rest';
        state.restTimer = WAVE.restSeconds;
        events |= EVENT_WAVE_CLEAR;
      }
    } else if (state.waveState === 'rest') {
      state.restTimer -= dt;
      if (state.restTimer <= 0) {
        state.wave += 1;
        state.spawnQueue = buildWaveQueue(state.wave);
        state.spawnTimer = 0.4;
        state.waveState = 'spawning';
        showBanner(`WAVE ${state.wave}`, '', 1.4);
      }
    }

    // --- player movement and dash ---
    const moving = ctl.mx !== 0 || ctl.my !== 0;
    if (ctl.dash && player.dashCooldown <= 0 && player.dashTime <= 0) {
      let dirX = ctl.mx;
      let dirY = ctl.my;
      if (!moving) {
        dirX = Math.cos(player.angle);
        dirY = Math.sin(player.angle);
      }
      player.dashX = dirX;
      player.dashY = dirY;
      player.dashTime = PLAYER.dashTime;
      player.dashCooldown = PLAYER.dashCooldown;
      player.dashId += 1;
      player.invulnerable = Math.max(player.invulnerable, PLAYER.dashTime + 0.15);
      burst(state.particles, player.x, player.y, '#4de3ff', random, 10, 200, 4, 0.4);
      events |= EVENT_DASH;
    }
    if (player.dashTime > 0) {
      player.dashTime -= dt;
      player.x += player.dashX * PLAYER.dashSpeed * dt;
      player.y += player.dashY * PLAYER.dashSpeed * dt;
      state.particles.push({
        x: player.x, y: player.y, vx: -player.dashX * 60, vy: -player.dashY * 60,
        color: '#4de3ff', size: 5, life: 0.3, maxLife: 0.3,
      });
    } else {
      player.x += ctl.mx * PLAYER.speed * dt;
      player.y += ctl.my * PLAYER.speed * dt;
    }
    player.x = Math.min(FIELD.width - 24, Math.max(24, player.x));
    player.y = Math.min(FIELD.height - 24, Math.max(24, player.y));
    player.angle = Math.atan2(ctl.aimY - player.y, ctl.aimX - player.x);

    // Dash damage: anything the ship passes through while dashing takes a heavy hit.
    if (player.dashTime > 0) {
      for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
        const enemy = state.enemies[index];
        if (enemy.dashId === player.dashId) continue;
        if (distance(player.x, player.y, enemy.x, enemy.y) < PLAYER.radius + enemy.radius + 10) {
          enemy.dashId = player.dashId;
          enemy.hp -= 2;
          enemy.flash = 0.15;
          if (enemy.hp <= 0) killEnemy(index, true);
        }
      }
    }

    // --- firing ---
    player.fireTimer -= dt;
    if (ctl.firing && player.fireTimer <= 0) {
      const nose = PLAYER.radius + 8;
      state.bullets.push({
        x: player.x + Math.cos(player.angle) * nose,
        y: player.y + Math.sin(player.angle) * nose,
        vx: Math.cos(player.angle) * PLAYER.bulletSpeed,
        vy: Math.sin(player.angle) * PLAYER.bulletSpeed,
        radius: PLAYER.bulletRadius,
      });
      player.fireTimer = PLAYER.fireInterval;
      events |= EVENT_SHOOT;
    }

    // --- bullets ---
    for (let index = state.bullets.length - 1; index >= 0; index -= 1) {
      const bullet = state.bullets[index];
      bullet.x += bullet.vx * dt;
      bullet.y += bullet.vy * dt;
      if (bullet.x < -40 || bullet.x > FIELD.width + 40 || bullet.y < -40 || bullet.y > FIELD.height + 40) {
        state.bullets.splice(index, 1);
      }
    }

    // --- enemies ---
    for (let index = 0; index < state.enemies.length; index += 1) updateEnemy(state.enemies[index], dt);

    // --- bullet hits ---
    for (let bi = state.bullets.length - 1; bi >= 0; bi -= 1) {
      const bullet = state.bullets[bi];
      let consumed = false;
      for (let ei = state.enemies.length - 1; ei >= 0; ei -= 1) {
        const enemy = state.enemies[ei];
        if (distance(bullet.x, bullet.y, enemy.x, enemy.y) < bullet.radius + enemy.radius) {
          enemy.hp -= 1;
          enemy.flash = 0.12;
          burst(state.particles, bullet.x, bullet.y, enemy.color, random, 3, 140, 3, 0.3);
          if (enemy.hp <= 0) {
            killEnemy(ei, true);
            events |= EVENT_KILL;
          }
          consumed = true;
          break;
        }
      }
      if (consumed) {
        state.bullets.splice(bi, 1);
      }
    }

    // --- enemy contact with the ship ---
    if (player.invulnerable <= 0) {
      for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
        const enemy = state.enemies[index];
        if (distance(player.x, player.y, enemy.x, enemy.y) < PLAYER.radius + enemy.radius - 4) {
          events |= hurtPlayer(index);
          if (state.gameOver) break;
        }
      }
    }

    // --- pickups: magnet, then collect ---
    for (let index = state.pickups.length - 1; index >= 0; index -= 1) {
      const pickup = state.pickups[index];
      pickup.life -= dt;
      pickup.spin += dt * 3;
      const dx = player.x - pickup.x;
      const dy = player.y - pickup.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist < PLAYER.magnetRadius) {
        const pull = 900 * (1 - dist / PLAYER.magnetRadius) + 120;
        pickup.vx += (dx / dist) * pull * dt;
        pickup.vy += (dy / dist) * pull * dt;
      } else {
        pickup.vx *= 0.985;
        pickup.vy *= 0.985;
      }
      pickup.x += pickup.vx * dt;
      pickup.y += pickup.vy * dt;
      if (pickup.life <= 0) {
        state.pickups.splice(index, 1);
        continue;
      }
      if (dist < PLAYER.pickupRadius + pickup.radius) {
        state.pickups.splice(index, 1);
        if (pickup.kind === PICKUP_SHARD) {
          const points = SHARD.score * state.comboMult;
          state.score += points;
          state.floats.push(createFloat(player.x, player.y - 26, `+${points}`, '#ffd75e', 18));
          chainCombo();
          events |= EVENT_SHARD;
        } else if (pickup.kind === PICKUP_NOVA) {
          triggerNova();
          events |= EVENT_NOVA;
        } else if (pickup.kind === PICKUP_HEART) {
          state.lives = Math.min(LIVES, state.lives + 1);
          state.floats.push(createFloat(player.x, player.y - 26, '+1 HULL', '#ff7fa8', 22));
          events |= EVENT_HEART;
        }
      }
    }

    updateParticles(dt);
    return events;
  }

  /** Title-screen backdrop: the ship hovers at the centre while mites drift across the stars. */
  function attract(dt) {
    state.time += dt;
    if (state.banner.timer > 0) state.banner.timer -= dt;
    state.shake = 0;
    state.flash = Math.max(0, state.flash - 1.8 * dt);
    player.x = FIELD.width / 2 + Math.cos(state.time * 0.5) * 90;
    player.y = FIELD.height / 2 + 40 + Math.sin(state.time * 0.8) * 26;
    player.angle = -Math.PI / 2 + Math.sin(state.time * 0.5) * 0.25;
    state.attractTimer -= dt;
    if (state.attractTimer <= 0) {
      const at = edgeSpawn(random);
      const angle = Math.atan2(FIELD.height / 2 - at.y, FIELD.width / 2 - at.x) + (random() - 0.5) * 0.7;
      const enemy = createEnemy(KIND_MITE, at.x, at.y, 0, random);
      enemy.vx = Math.cos(angle) * 70;
      enemy.vy = Math.sin(angle) * 70;
      state.enemies.push(enemy);
      state.attractTimer = 1.1;
    }
    for (let index = state.enemies.length - 1; index >= 0; index -= 1) {
      const enemy = state.enemies[index];
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      enemy.spin += dt;
      if (enemy.x < -60 || enemy.x > FIELD.width + 60 || enemy.y < -60 || enemy.y > FIELD.height + 60) {
        state.enemies.splice(index, 1);
      }
    }
    updateParticles(dt);
  }

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.angle = -Math.PI / 2;
    player.fireTimer = 0;
    player.dashCooldown = 0;
    player.dashTime = 0;
    player.invulnerable = 0;
    state.enemies.length = 0;
    state.bullets.length = 0;
    state.pickups.length = 0;
    state.particles.length = 0;
    state.floats.length = 0;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.waveState = 'spawning';
    state.spawnQueue = buildWaveQueue(1);
    state.spawnTimer = 0.5;
    state.restTimer = 0;
    state.kills = 0;
    state.comboChain = 0;
    state.comboTimer = 0;
    state.comboMult = 1;
    state.time = 0;
    state.shake = 0;
    state.flash = 0;
    state.banner.text = '';
    state.banner.sub = '';
    state.banner.timer = 0;
    state.gameOver = false;
    state.attractTimer = 0;
    showBanner('WAVE 1', 'SALVAGE RUN START', 1.6);
  }

  /** Jump straight to a wave, for the screenshot scenes. */
  function startWave(wave) {
    reset();
    state.wave = wave;
    state.spawnQueue = buildWaveQueue(wave);
    state.spawnTimer = 0.2;
    state.waveState = 'spawning';
    showBanner(`WAVE ${wave}`, '', 1.4);
  }

  function forceGameOver() {
    state.lives = 0;
    state.gameOver = true;
  }

  reset();
  return { state, reset, step, attract, triggerNova, startWave, forceGameOver };
}
