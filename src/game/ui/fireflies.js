import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { COLOR } from '../config/palette.js';

// Luces del ambiente al estilo de los menús de los metroidvania dibujados a mano
// (pedido del autor): pocas, pequeñas y suaves.
//   - Luciérnagas: nacen en el suelo, en zonas concretas (no en toda la pantalla), suben
//     despacio y se apagan pronto, sin destellos bruscos.
//   - Rayos de luz: haces translúcidos que entran en diagonal y respiran muy lento.
//   - Viñeta: bordes oscuros que concentran la mirada en el centro.

const TEXTURE = 'luciernaga';

function createTexture(scene) {
  if (scene.textures.exists(TEXTURE)) return;
  const radius = 24;
  const canvas = scene.textures.createCanvas(TEXTURE, radius * 2, radius * 2);
  const ctx = canvas.getContext();
  const gradient = ctx.createRadialGradient(radius, radius, 0, radius, radius, radius);
  gradient.addColorStop(0, 'rgba(255, 250, 225, 1)'); //      núcleo
  gradient.addColorStop(0.16, 'rgba(248, 220, 130, 0.85)'); // amarillo cálido
  gradient.addColorStop(0.45, 'rgba(242, 182, 50, 0.18)'); //  halo dorado tenue
  gradient.addColorStop(1, 'rgba(242, 182, 50, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, radius * 2, radius * 2);
  canvas.refresh();
}

/**
 * Luciérnagas que suben desde el suelo en zonas concretas.
 * @param {Phaser.Scene} scene
 * @param {{
 *   count?: number,
 *   zones?: Array<[number, number]>,   // tramos horizontales donde nacen, en fracciones del ancho
 *   topY?: number,                     // altura a la que ya se han apagado
 *   depth?: number,
 * }} options
 */
export function createFireflies(scene, options = {}) {
  createTexture(scene);
  const {
    count = 12,
    zones = [
      [0.02, 0.3],
      [0.72, 0.98],
    ],
    topY = GAME_HEIGHT * 0.62,
    depth = 0,
  } = options;
  const bottomY = GAME_HEIGHT + 10;
  const rnd = Phaser.Math.RND;

  const spawn = (fly, firstTime) => {
    const [from, to] = zones[rnd.between(0, zones.length - 1)];
    fly.x = GAME_WIDTH * rnd.realInRange(from, to);
    fly.y = firstTime ? rnd.realInRange(topY, bottomY) : bottomY + rnd.realInRange(0, 80);
    fly.speed = rnd.realInRange(9, 24); //           px/s hacia arriba, muy lento
    fly.ampX = rnd.realInRange(8, 26); //            vaivén lateral corto
    fly.swaySpeed = rnd.realInRange(0.25, 0.6);
    fly.phase = rnd.realInRange(0, Math.PI * 2);
    fly.pulseSpeed = rnd.realInRange(0.12, 0.35); // respiración lenta, sin destellos
    fly.pulsePhase = rnd.realInRange(0, Math.PI * 2);
    fly.baseScale = rnd.realInRange(0.5, 1);
  };

  const flies = Array.from({ length: count }, () => {
    const fly = {
      sprite: scene.add.image(0, 0, TEXTURE).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth),
    };
    spawn(fly, true);
    return fly;
  });

  const update = (time, delta) => {
    const t = time / 1000;
    const dt = Math.min(delta, 50) / 1000;
    for (const fly of flies) {
      fly.y -= fly.speed * dt;
      if (fly.y < topY - 20) spawn(fly, false);

      const height = Phaser.Math.Clamp((bottomY - fly.y) / (bottomY - topY), 0, 1);
      const fadeIn = Phaser.Math.Clamp(height / 0.15, 0, 1);
      const fadeOut = 1 - Phaser.Math.Clamp((height - 0.5) / 0.5, 0, 1);
      const pulse = Math.sin(t * fly.pulseSpeed * Math.PI * 2 + fly.pulsePhase) ** 2;

      fly.sprite.setPosition(fly.x + Math.sin(t * fly.swaySpeed + fly.phase) * fly.ampX, fly.y);
      fly.sprite.setAlpha((0.4 + pulse * 0.6) * fadeIn * fadeOut);
      fly.sprite.setScale(fly.baseScale * (0.85 + pulse * 0.25));
    }
  };

  scene.events.on(Phaser.Scenes.Events.UPDATE, update);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, update));
  update(scene.time.now, 0);
  return flies.map((fly) => fly.sprite);
}

/**
 * Haces de luz que entran en diagonal desde (x, y), muy translúcidos, que respiran despacio.
 * @param {{x?: number, y?: number, angle?: number, count?: number, color?: number, depth?: number}} options
 *   angle en grados: dirección en la que caen los rayos.
 */
export function createLightRays(scene, options = {}) {
  const { x = GAME_WIDTH * 0.82, y = -60, angle = 118, count = 4, color = COLOR.MOON, depth = 0 } = options;

  const key = `rayo-${color}`;
  if (!scene.textures.exists(key)) {
    const w = 64;
    const h = 512;
    const canvas = scene.textures.createCanvas(key, w, h);
    const ctx = canvas.getContext();
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    // Degradado a lo largo (se desvanece al alejarse) y a lo ancho (bordes suaves).
    const along = ctx.createLinearGradient(0, 0, 0, h);
    along.addColorStop(0, `rgba(${r},${g},${b},0.75)`);
    along.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = along;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    const across = ctx.createLinearGradient(0, 0, w, 0);
    across.addColorStop(0, 'rgba(0,0,0,0)');
    across.addColorStop(0.5, 'rgba(0,0,0,1)');
    across.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, w, h);
    canvas.refresh();
  }

  const rnd = Phaser.Math.RND;
  const rays = [];
  for (let i = 0; i < count; i += 1) {
    const ray = scene.add
      .image(x + rnd.between(-140, 140), y, key)
      .setOrigin(0.5, 0)
      .setAngle(angle - 90 + rnd.realInRange(-7, 7))
      .setScale(rnd.realInRange(1.6, 3.4), rnd.realInRange(2, 2.8))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0)
      .setDepth(depth);
    scene.tweens.add({
      targets: ray,
      alpha: { from: 0.12, to: rnd.realInRange(0.3, 0.45) },
      duration: rnd.between(4000, 7000),
      delay: rnd.between(0, 3000),
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    rays.push(ray);
  }
  return rays;
}

/** Viñeta: oscurece suavemente los bordes de la pantalla. */
export function createVignette(scene, { strength = 0.75, depth = 0 } = {}) {
  const key = `vineta-${strength}`;
  if (!scene.textures.exists(key)) {
    const w = 480;
    const h = 270;
    const canvas = scene.textures.createCanvas(key, w, h);
    const ctx = canvas.getContext();
    const gradient = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.62);
    gradient.addColorStop(0, 'rgba(21,19,33,0)');
    gradient.addColorStop(1, `rgba(21,19,33,${strength})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    canvas.refresh();
  }
  return scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(depth);
}

