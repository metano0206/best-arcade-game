// The screenshot scenes behind ?shot=start|play|nova|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot (fly
// to the nearest shard, aim at the nearest enemy, fire when one is in range, dash when the
// swarm closes in), so the frame is what a real game looks like and the same seed always
// gives the same frame. The end scene's pilot never fires and flies toward the nearest
// enemy, so it is caught out the way a hurried player is.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const NOVA_SECONDS = 9;
const END_LIMIT_SECONDS = 240;
/** The end scene's pilot plays properly first, then stops dodging and gets caught. */
const END_SKILL_SECONDS = 18;
/** The play scene's wave: late enough that the swarm is thick and spawns outpace the guns. */
const PLAY_WAVE = 6;

/** The autopilot's control bundle for one step: move, aim, fire, dash. */
function autopilot(state, reckless, fireRange = 300) {
  const player = state.player;
  // The staged frame keeps the ship out of the HUD strip: prefer targets below it.
  function belowHud(list, isShard) {
    let best = null;
    let bestDist = Infinity;
    for (const item of list) {
      if (isShard && item.kind !== 'shard') continue;
      if (!isShard && item.kind === 'shard') continue;
      if (item.y < 200) continue;
      const dist = Math.hypot(item.x - player.x, item.y - player.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = item;
      }
    }
    return { item: best, dist: bestDist };
  }
  let nearestEnemy = null;
  let nearestEnemyDist = Infinity;
  const enemyPick = belowHud(state.enemies, false);
  if (enemyPick.item !== null) {
    nearestEnemy = enemyPick.item;
    nearestEnemyDist = enemyPick.dist;
  } else {
    for (const enemy of state.enemies) {
      const dist = Math.hypot(enemy.x - player.x, enemy.y - player.y);
      if (dist < nearestEnemyDist) {
        nearestEnemyDist = dist;
        nearestEnemy = enemy;
      }
    }
  }
  let nearestShard = null;
  let nearestShardDist = Infinity;
  const shardPick = belowHud(state.pickups, true);
  if (shardPick.item !== null) {
    nearestShard = shardPick.item;
    nearestShardDist = shardPick.dist;
  } else {
    for (const pickup of state.pickups) {
      if (pickup.kind !== 'shard') continue;
      const dist = Math.hypot(pickup.x - player.x, pickup.y - player.y);
      if (dist < nearestShardDist) {
        nearestShardDist = dist;
        nearestShard = pickup;
      }
    }
  }

  if (reckless) {
    // Fly at the nearest enemy and never shoot: a quick, honest game over.
    const target = nearestEnemy ?? { x: FIELD.width / 2, y: FIELD.height / 2 };
    const dx = target.x - player.x;
    const dy = target.y - player.y;
    const length = Math.hypot(dx, dy) || 1;
    return { mx: dx / length, my: dy / length, aimX: target.x, aimY: target.y, firing: false, dash: false };
  }

  const target = nearestShard ?? nearestEnemy ?? { x: FIELD.width / 2, y: FIELD.height / 2 };
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  // Keep a little distance from the nearest enemy while chasing shards.
  let mx = dx / length;
  let my = dy / length;
  // Stay out of the HUD strip at the top so the staged frame stays readable.
  if (player.y < 170) my += 0.7;
  // And out of the bottom edge, so the ship stays in the frame's middle band.
  if (player.y > 560) my -= 0.7;
  if (nearestEnemy !== null && nearestEnemyDist < 130) {
    const awayX = (player.x - nearestEnemy.x) / nearestEnemyDist;
    const awayY = (player.y - nearestEnemy.y) / nearestEnemyDist;
    mx = (mx + awayX) / 2;
    my = (my + awayY) / 2;
    const mlen = Math.hypot(mx, my) || 1;
    mx /= mlen;
    my /= mlen;
  }
  const aim = nearestEnemy ?? target;
  return {
    mx,
    my,
    aimX: aim.x,
    aimY: aim.y,
    firing: nearestEnemy !== null && nearestEnemyDist < fireRange,
    dash: nearestEnemy !== null && nearestEnemyDist < 85 && player.dashCooldown <= 0,
  };
}

/** How busy a frame looks: enemies count double, bullets and shards count once. */
function busyness(state) {
  return state.enemies.length * 2 + state.bullets.length + state.pickups.length;
}

/** A plain-data copy of the world's state, for rewinding to the busiest moment. */
function snapshotState(state) {
  return JSON.parse(JSON.stringify(state));
}

/** Put a snapshotted state back into the world, keeping the object identities the engine holds. */
function restoreState(state, snap) {
  for (const key of Object.keys(snap)) {
    const value = snap[key];
    if (Array.isArray(value)) {
      state[key].length = 0;
      state[key].push(...value);
    } else if (value !== null && typeof value === 'object') {
      Object.assign(state[key], value);
    } else {
      state[key] = value;
    }
  }
}

/**
 * Set `world` to the named scene (start, play, nova or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'nova' && name !== 'end') {
    world.reset();
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.attract(STEP);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'end') {
    world.reset();
    let over = false;
    for (let index = 0; index < END_SKILL_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) {
        over = true;
        break;
      }
    }
    for (let index = 0; !over && index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state, true)) & EVENT_OVER) {
        over = true;
        break;
      }
    }
    if (!world.state.gameOver) world.forceGameOver();
    // Let the hit flash and the HULL BREACH banner settle so the panel reads cleanly.
    world.state.flash = 0;
    world.state.shake = 0;
    world.state.banner.timer = 0;
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'nova') {
    world.startWave(4);
    for (let index = 0; index < NOVA_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) break;
    }
    // Detonate a nova mid-swarm and let the flash and particles bloom for a few frames.
    // The nova may clear the wave, which would swap the banner: put NOVA BURST back.
    world.triggerNova();
    for (let index = 0; index < 0.3 / STEP; index += 1) world.step(STEP, autopilot(world.state, false));
    world.state.banner.text = 'NOVA BURST';
    world.state.banner.sub = '';
    world.state.banner.timer = 1.2;
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  world.startWave(PLAY_WAVE);
  // Play one real run forward and rewind to its busiest moment, so the frame catches the
  // fight at its thickest instead of the wave's quiet tail.
  let bestScore = -1;
  let bestSnap = null;
  for (let index = 0; index < 24 / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state, false)) & EVENT_OVER) break;
    if (world.state.gameOver) break;
    if (index < 4 / STEP) continue; // let the wave get going first
    const score = busyness(world.state);
    if (score > bestScore) {
      bestScore = score;
      bestSnap = snapshotState(world.state);
    }
  }
  if (bestSnap !== null) {
    restoreState(world.state, bestSnap);
    world.state.flash = 0;
    world.state.shake = 0;
  }
  return { screen: SCREEN_PLAY, best: world.state.score };
}
