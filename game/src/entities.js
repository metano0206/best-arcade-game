// Factories for everything that moves besides the player: enemies with their per-type
// behaviour state, pickups, particles and floating score text. Nothing here draws or
// decides the rules; it only builds the plain objects the world steps and the renderer paints.
import { ENEMY, FIELD, SHARD } from './config.js';

export const KIND_MITE = 'mite';
export const KIND_DARTER = 'darter';
export const KIND_SPLITTER = 'splitter';
export const KIND_BULWARK = 'bulwark';

export const PICKUP_SHARD = 'shard';
export const PICKUP_NOVA = 'nova';
export const PICKUP_HEART = 'heart';

/** Pick a point just outside one edge of the field, aimed at the play area. */
export function edgeSpawn(random) {
  const edge = Math.floor(random() * 4);
  const margin = 40;
  if (edge === 0) return { x: random() * FIELD.width, y: -margin };
  if (edge === 1) return { x: FIELD.width + margin, y: random() * FIELD.height };
  if (edge === 2) return { x: random() * FIELD.width, y: FIELD.height + margin };
  return { x: -margin, y: random() * FIELD.height };
}

export function createEnemy(kind, x, y, speedBoost, random) {
  const def = ENEMY[kind];
  return {
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed + speedBoost,
    radius: def.radius,
    score: def.score,
    shards: def.shards,
    color: def.color,
    angle: 0,
    spin: 0,
    // DARTER state machine: 'approach' -> 'aim' -> 'lunge' -> 'recover' -> 'approach'.
    mode: 'approach',
    modeTimer: 0.8 + random() * 0.6,
    targetX: 0,
    targetY: 0,
    dashId: -1,
    flash: 0,
  };
}

export function createPickup(kind, x, y, random) {
  const angle = random() * Math.PI * 2;
  const speed = 40 + random() * 60;
  return {
    kind,
    x,
    y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: kind === PICKUP_SHARD ? SHARD.radius : 16,
    life: kind === PICKUP_SHARD ? 14 : 9,
    spin: random() * Math.PI * 2,
  };
}

export function createParticle(x, y, color, random, speed = 220, size = 4, life = 0.6) {
  const angle = random() * Math.PI * 2;
  const power = (0.3 + random() * 0.7) * speed;
  return {
    x,
    y,
    vx: Math.cos(angle) * power,
    vy: Math.sin(angle) * power,
    color,
    size: size * (0.6 + random() * 0.8),
    life,
    maxLife: life,
  };
}

/** A short burst of `count` particles in one colour. */
export function burst(particles, x, y, color, random, count, speed = 220, size = 4, life = 0.6) {
  for (let index = 0; index < count; index += 1) {
    particles.push(createParticle(x, y, color, random, speed, size, life));
  }
}

export function createFloat(x, y, text, color, size = 20) {
  return { x, y, text, color, size, life: 1.1, maxLife: 1.1 };
}
