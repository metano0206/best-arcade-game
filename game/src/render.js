// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Vector shapes drawn in code, no image assets; the starfield and nebulae are fixed
// at boot from a seeded random so every run looks the same.
import { FIELD, FONT, LIVES, PALETTE, PLAYER } from './config.js';
import { createRandom } from './random.js';
import { KIND_BULWARK, KIND_DARTER, KIND_MITE, KIND_SPLITTER, PICKUP_HEART, PICKUP_NOVA, PICKUP_SHARD } from './entities.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 660, top: 128, line: 34, bottom: 76 };

function buildStars() {
  const random = createRandom(1337);
  const stars = [];
  for (let index = 0; index < 170; index += 1) {
    stars.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      size: 0.6 + random() * 1.9,
      phase: random() * Math.PI * 2,
      speed: 0.4 + random() * 1.2,
    });
  }
  const nebulae = [];
  const colors = ['#1b2a6b', '#3a1b5e', '#0e3a4a', '#4a1b3a', '#14295e'];
  for (let index = 0; index < 5; index += 1) {
    nebulae.push({
      x: random() * FIELD.width,
      y: random() * FIELD.height,
      radius: 190 + random() * 190,
      color: colors[index % colors.length],
    });
  }
  return { stars, nebulae };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const { stars, nebulae } = buildStars();
  const fonts = new Map();

  function font(size, weight = 700) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align = 'center', weight = 700) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawBackground(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, PALETTE.spaceTop);
    gradient.addColorStop(1, PALETTE.spaceBottom);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const nebula of nebulae) {
      const glow = context.createRadialGradient(nebula.x, nebula.y, 0, nebula.x, nebula.y, nebula.radius);
      glow.addColorStop(0, nebula.color);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.5;
      context.fillStyle = glow;
      context.fillRect(nebula.x - nebula.radius, nebula.y - nebula.radius, nebula.radius * 2, nebula.radius * 2);
    }
    context.globalAlpha = 1;
    for (const star of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(state.time * star.speed + star.phase);
      context.globalAlpha = twinkle;
      context.fillStyle = '#dfe9ff';
      context.fillRect(star.x, star.y, star.size, star.size);
    }
    context.globalAlpha = 1;
  }

  function drawShipIcon(x, y, size, color) {
    context.save();
    context.translate(x, y);
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, -size);
    context.lineTo(size * 0.75, size * 0.8);
    context.lineTo(0, size * 0.35);
    context.lineTo(-size * 0.75, size * 0.8);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawShip(state) {
    const player = state.player;
    if (player.invulnerable > 0 && player.dashTime <= 0 && Math.floor(player.invulnerable * 12) % 2 === 0) return;
    context.save();
    context.translate(player.x, player.y);
    context.rotate(player.angle + Math.PI / 2);
    // Engine flame.
    const flame = 10 + Math.sin(state.time * 31) * 4;
    context.fillStyle = '#ff9a3d';
    context.beginPath();
    context.moveTo(-5, 14);
    context.lineTo(0, 14 + flame);
    context.lineTo(5, 14);
    context.closePath();
    context.fill();
    // Hull: a sleek salvage dart, cyan with a bright core.
    context.shadowColor = PALETTE.player;
    context.shadowBlur = 16;
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.moveTo(0, -20);
    context.lineTo(13, 12);
    context.lineTo(6, 8);
    context.lineTo(0, 12);
    context.lineTo(-6, 8);
    context.lineTo(-13, 12);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#dffaff';
    context.beginPath();
    context.moveTo(0, -12);
    context.lineTo(5, 6);
    context.lineTo(0, 3);
    context.lineTo(-5, 6);
    context.closePath();
    context.fill();
    context.restore();
    // Dash cooldown ring around the ship while it recharges.
    if (player.dashCooldown > 0) {
      const done = 1 - player.dashCooldown / PLAYER.dashCooldown;
      context.strokeStyle = 'rgba(77,227,255,0.7)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(player.x, player.y, 28, -Math.PI / 2, -Math.PI / 2 + done * Math.PI * 2);
      context.stroke();
    }
  }

  function drawEnemy(enemy) {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.shadowColor = enemy.color;
    context.shadowBlur = 12;
    context.lineWidth = 3;
    context.strokeStyle = enemy.color;
    context.fillStyle = enemy.color;
    if (enemy.kind === KIND_MITE) {
      // Spiky orb: a dark core ringed with sharp points.
      context.beginPath();
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2 + enemy.spin;
        const tipX = Math.cos(angle) * (enemy.radius + 9);
        const tipY = Math.sin(angle) * (enemy.radius + 9);
        const baseAngle = angle + Math.PI / 8;
        const baseX = Math.cos(baseAngle) * enemy.radius * 0.55;
        const baseY = Math.sin(baseAngle) * enemy.radius * 0.55;
        context.moveTo(0, 0);
        context.lineTo(tipX, tipY);
        context.lineTo(baseX, baseY);
        context.closePath();
      }
      context.globalAlpha = 0.9;
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = enemy.color;
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.75, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2b0a18';
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.4, 0, Math.PI * 2);
      context.fill();
    } else if (enemy.kind === KIND_DARTER) {
      context.rotate(enemy.angle);
      context.globalAlpha = 0.9;
      context.beginPath();
      context.moveTo(enemy.radius + 8, 0);
      context.lineTo(-enemy.radius, -enemy.radius * 0.9);
      context.lineTo(-enemy.radius * 0.4, 0);
      context.lineTo(-enemy.radius, enemy.radius * 0.9);
      context.closePath();
      context.fill();
      context.globalAlpha = 1;
      if (enemy.mode === 'aim') {
        context.strokeStyle = '#ffffff';
        context.beginPath();
        context.arc(0, 0, enemy.radius + 8, 0, Math.PI * 2);
        context.stroke();
      }
    } else if (enemy.kind === KIND_SPLITTER) {
      context.rotate(enemy.spin * 0.6);
      context.globalAlpha = 0.9;
      context.beginPath();
      for (let index = 0; index < 6; index += 1) {
        const angle = (index / 6) * Math.PI * 2;
        const px = Math.cos(angle) * enemy.radius;
        const py = Math.sin(angle) * enemy.radius;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.globalAlpha = 1;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.3, 0, Math.PI * 2);
      context.fill();
    } else if (enemy.kind === KIND_BULWARK) {
      context.rotate(enemy.spin * 0.25);
      context.globalAlpha = 0.92;
      context.fillRect(-enemy.radius, -enemy.radius, enemy.radius * 2, enemy.radius * 2);
      context.globalAlpha = 1;
      context.fillStyle = '#3a0505';
      context.fillRect(-enemy.radius * 0.55, -enemy.radius * 0.55, enemy.radius * 1.1, enemy.radius * 1.1);
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.22, 0, Math.PI * 2);
      context.fill();
      // Health pips above the hull.
      for (let pip = 0; pip < enemy.maxHp; pip += 1) {
        context.fillStyle = pip < enemy.hp ? '#ff8a8a' : 'rgba(255,255,255,0.25)';
        context.fillRect(-enemy.radius + pip * 16 + 4, -enemy.radius - 14, 12, 5);
      }
    }
    // White flash on a fresh hit.
    if (enemy.flash > 0) {
      context.shadowBlur = 0;
      context.globalAlpha = Math.min(1, enemy.flash * 6);
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, enemy.radius * 0.9, 0, Math.PI * 2);
      context.fill();
      context.globalAlpha = 1;
    }
    context.restore();
  }

  function drawPickup(pickup) {
    context.save();
    context.translate(pickup.x, pickup.y);
    if (pickup.kind === PICKUP_SHARD) {
      context.rotate(pickup.spin);
      context.shadowColor = PALETTE.shard;
      context.shadowBlur = 10;
      context.fillStyle = PALETTE.shard;
      context.beginPath();
      context.moveTo(0, -10);
      context.lineTo(7, 0);
      context.lineTo(0, 10);
      context.lineTo(-7, 0);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#fff6d8';
      context.beginPath();
      context.moveTo(0, -5);
      context.lineTo(3, 0);
      context.lineTo(0, 5);
      context.lineTo(-3, 0);
      context.closePath();
      context.fill();
    } else if (pickup.kind === PICKUP_NOVA) {
      const pulse = 1 + Math.sin(pickup.spin * 4) * 0.15;
      context.scale(pulse, pulse);
      context.shadowColor = PALETTE.nova;
      context.shadowBlur = 18;
      context.fillStyle = '#eafcff';
      context.beginPath();
      for (let index = 0; index < 8; index += 1) {
        const angle = (index / 8) * Math.PI * 2;
        const outer = index % 2 === 0 ? 20 : 8;
        const px = Math.cos(angle) * outer;
        const py = Math.sin(angle) * outer;
        if (index === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
    } else if (pickup.kind === PICKUP_HEART) {
      context.shadowColor = PALETTE.heart;
      context.shadowBlur = 14;
      context.fillStyle = PALETTE.heart;
      context.beginPath();
      context.moveTo(0, 12);
      context.bezierCurveTo(-16, -2, -10, -14, 0, -6);
      context.bezierCurveTo(10, -14, 16, -2, 0, 12);
      context.fill();
    }
    context.restore();
  }

  function drawHud(state, muted) {
    // Score: big, top centre.
    text(String(state.score), FIELD.width / 2, 52, 46, PALETTE.text, 'center', 800);
    // Wave: top left.
    text(`WAVE ${state.wave}`, 28, 44, 28, PALETTE.text, 'left', 800);
    // Lives: ship icons, top right.
    const iconSize = 13;
    const gap = 30;
    for (let index = 0; index < LIVES; index += 1) {
      const x = FIELD.width - 28 - index * gap;
      drawShipIcon(x, 34, iconSize, index < state.lives ? PALETTE.player : 'rgba(147,167,196,0.3)');
    }
    // Combo multiplier and its timer bar, under the score.
    if (state.comboMult > 1 || state.comboTimer > 0) {
      const multColor = state.comboMult >= 5 ? PALETTE.gold : PALETTE.player;
      text(`COMBO x${state.comboMult}`, FIELD.width / 2, 88, 26, multColor, 'center', 800);
      const barWidth = 150;
      const barX = FIELD.width / 2 - barWidth / 2;
      context.fillStyle = 'rgba(255,255,255,0.18)';
      context.fillRect(barX, 96, barWidth, 6);
      context.fillStyle = multColor;
      context.fillRect(barX, 96, barWidth * Math.max(0, state.comboTimer / 2.5), 6);
    }
    // Dash cooldown, under the combo bar.
    const dashDone = 1 - state.player.dashCooldown / PLAYER.dashCooldown;
    const dashWidth = 110;
    const dashX = FIELD.width / 2 - dashWidth / 2;
    context.fillStyle = 'rgba(255,255,255,0.18)';
    context.fillRect(dashX, 112, dashWidth, 5);
    context.fillStyle = dashDone >= 1 ? PALETTE.player : '#7fa8c9';
    context.fillRect(dashX, 112, dashWidth * dashDone, 5);
    text(dashDone >= 1 ? 'DASH READY' : 'DASH', FIELD.width / 2, 132, 13, PALETTE.muted, 'center', 700);
    // Mute state, bottom left.
    text(muted ? 'M: SOUND OFF' : 'M: MUTE', 24, FIELD.height - 18, 15, PALETTE.muted, 'left', 600);
    text('P: PAUSE', FIELD.width - 24, FIELD.height - 18, 15, PALETTE.muted, 'right', 600);
  }

  function drawBanner(state) {
    if (state.banner.timer <= 0 || state.banner.text === '') return;
    const alpha = Math.min(1, state.banner.timer * 2);
    context.globalAlpha = alpha;
    text(state.banner.text, FIELD.width / 2, 250, 54, state.banner.text === 'HULL BREACH' ? PALETTE.danger : PALETTE.text, 'center', 800);
    if (state.banner.sub !== '') text(state.banner.sub, FIELD.width / 2, 292, 24, PALETTE.gold, 'center', 700);
    context.globalAlpha = 1;
  }

  /** A line's vertical slot: tall enough for its own font size, so a big line never crowds its neighbours. */
  function lineSlot(line) {
    if (line === '') return PANEL.line;
    return Math.max(PANEL.line, line.size + 14);
  }

  function drawPanel(title, lines, prompt, titleColor = PALETTE.text) {
    const height = PANEL.top + lines.reduce((sum, line) => sum + lineSlot(line), 0) + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 78, 52, titleColor, 'center', 800);
    let cursor = y + PANEL.top;
    for (const line of lines) {
      const slot = lineSlot(line);
      if (line !== '') text(line.text, FIELD.width / 2, cursor + slot - 8, line.size, line.color, 'center', line.weight ?? 600);
      cursor += slot;
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.gold, 'center', 700);
  }

  function drawField(state) {
    drawBackground(state);
    for (const pickup of state.pickups) drawPickup(pickup);
    for (const enemy of state.enemies) drawEnemy(enemy);
    for (const bullet of state.bullets) {
      context.fillStyle = PALETTE.bullet;
      context.shadowColor = PALETTE.bullet;
      context.shadowBlur = 8;
      context.beginPath();
      context.arc(bullet.x, bullet.y, bullet.radius, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
    }
    if (!state.gameOver) drawShip(state);
    for (const particle of state.particles) {
      context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      context.fillStyle = particle.color;
      context.beginPath();
      context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const float of state.floats) {
      context.globalAlpha = Math.max(0, float.life / float.maxLife);
      const floatX = Math.min(FIELD.width - 60, Math.max(60, float.x));
      text(float.text, floatX, float.y, float.size, float.color, 'center', 800);
    }
    context.globalAlpha = 1;
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, muted) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: a smooth deterministic wobble from the world's clock, not Math.random.
    const shakeX = state.shake > 0 ? Math.sin(state.time * 91) * state.shake * 0.5 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.time * 113) * state.shake * 0.5 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (state.flash > 0) {
      context.fillStyle = `rgba(255,255,255,${(state.flash * 0.45).toFixed(3)})`;
      context.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
    }
    if (screen === SCREEN_TITLE) {
      drawPanel('SHARDSTORM', [
        { text: 'Salvage the star shards. Blast the void mites.', size: 22, color: PALETTE.text },
        { text: '', size: 22, color: PALETTE.text },
        { text: 'MOVE  WASD / ARROWS      AIM  MOUSE', size: 20, color: PALETTE.muted },
        { text: 'FIRE  HOLD CLICK / SPACE      DASH  SHIFT / RIGHT CLICK', size: 20, color: PALETTE.muted },
        { text: 'Chain kills within 2.5s to raise the combo — up to x8.', size: 20, color: PALETTE.muted },
        { text: 'Dash through a swarm to damage it. Getting hit resets the combo.', size: 20, color: PALETTE.muted },
        { text: '', size: 22, color: PALETTE.text },
        { text: `BEST  ${best}`, size: 22, color: PALETTE.gold },
      ], 'CLICK OR PRESS ENTER');
      return;
    }
    drawHud(state, muted);
    drawBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', [
        { text: 'The void mites will wait for you.', size: 22, color: PALETTE.muted },
        { text: '', size: 22, color: PALETTE.text },
        { text: `SCORE  ${state.score}      WAVE  ${state.wave}`, size: 22, color: PALETTE.text },
      ], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_OVER) {
      const lines = [
        { text: 'FINAL SCORE', size: 22, color: PALETTE.muted },
        { text: String(state.score), size: 64, color: PALETTE.gold, weight: 800 },
        { text: `BEST  ${best}`, size: 24, color: PALETTE.text },
        { text: `WAVE  ${state.wave}      KILLS  ${state.kills}`, size: 24, color: PALETTE.text },
      ];
      drawPanel('GAME OVER', lines, 'PRESS ENTER TO RESTART', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  /** Convert a mouse position in canvas CSS pixels into field coordinates. */
  function toField(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (cssX * ratio - view.x) / view.scale,
      y: (cssY * ratio - view.y) / view.scale,
    };
  }
  return { draw, toField };
}
