import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { radialTexture } from './textures.js';

// Fondo PROVISIONAL de las páginas de narrativa mientras no exista su ilustración final.
// Dibuja el ambiente del páramo con la paleta de la guía: cielo, sol o luna, cordilleras en
// capas con el Taita Imbabura, niebla y algunos detalles de la escena (casa, arcoíris…).
// No intenta dibujar personajes: eso lo hará la ilustración definitiva.

const W = GAME_WIDTH;
const H = GAME_HEIGHT;

const MOODS = {
  amanecer: {
    sky: ['#1b2348', '#5d5f8e', '#c98a6a'],
    light: { kind: 'sun', x: 0.7, y: 0.6, color: COLOR.GOLD, radius: 46 },
    layers: [0x5a5a86, 0x3a3358, 0x1b1828],
    mist: COLOR.MIST,
  },
  dia: {
    sky: ['#4f6db0', '#8897C0', '#c9d8ec'],
    light: { kind: 'sun', x: 0.8, y: 0.16, color: 0xfff4e0, radius: 40 },
    layers: [0x7d88b3, 0x5d6a4a, 0x2c2a24],
    mist: COLOR.MOON,
  },
  atardecer: {
    sky: ['#2b2245', '#8d3550', '#f0894a'],
    light: { kind: 'sun', x: 0.32, y: 0.66, color: COLOR.ORANGE, radius: 54 },
    layers: [0x6a3f62, 0x3c2a4a, 0x181424],
    mist: 0xd78a7a,
  },
  noche: {
    sky: ['#0b0a16', '#172344', '#2c2a52'],
    light: { kind: 'moon', x: 0.78, y: 0.2, color: COLOR.MOON, radius: 42 },
    layers: [0x2c3766, 0x1f2245, 0x110f1c],
    mist: COLOR.MIST,
    stars: true,
  },
};

/**
 * @param {Phaser.Scene} scene
 * @param {'amanecer'|'dia'|'atardecer'|'noche'|'fogon'} mood
 * @param {{house?: boolean, rainbow?: boolean, valleyLights?: boolean, denseMist?: boolean}} details
 * @param {number} seed  para que cada página tenga sus propias montañas, siempre iguales
 * @returns {Phaser.GameObjects.Container}
 */
export function createBackdrop(scene, mood, details = {}, seed = 1) {
  if (mood === 'fogon') return createHearth(scene);
  const config = MOODS[mood] ?? MOODS.noche;
  const rnd = new Phaser.Math.RandomDataGenerator([`guagua-${mood}-${seed}`]);
  const root = scene.add.container(0, 0);

  root.add(scene.add.image(W / 2, H / 2, skyTexture(scene, mood, config.sky)).setDisplaySize(W, H));
  if (config.stars) addStars(scene, root, rnd);
  addLight(scene, root, config.light);
  if (details.rainbow) addRainbow(scene, root);

  // Tres cordilleras: lejos el Imbabura con nieve, luego lomas y al frente el filo del cerro.
  const far = ridge(scene, rnd, { base: 0.66, amp: 26, color: config.layers[0], peak: { x: 0.56, h: 0.3, w: 0.1 }, snow: true });
  const mid = ridge(scene, rnd, { base: 0.76, amp: 34, color: config.layers[1], peak: { x: 0.18, h: 0.1, w: 0.2 } });
  const near = ridge(scene, rnd, { base: 0.9, amp: 22, color: config.layers[2], grass: true });

  const mistKey = radialTexture(scene, `niebla-${mood}`, 160, config.mist, details.denseMist ? 0.42 : 0.26);
  const mistBand = (y, count, alpha) => {
    const band = scene.add.container(0, 0);
    for (let i = 0; i < count; i += 1) {
      band.add(
        scene.add
          .image(rnd.realInRange(-100, W + 100), y + rnd.realInRange(-40, 40), mistKey)
          .setScale(rnd.realInRange(3, 5.5), rnd.realInRange(0.8, 1.4))
          .setAlpha(alpha),
      );
    }
    return band;
  };

  root.add(far);
  root.add(mistBand(H * 0.68, 7, 1));
  root.add(mid);
  if (details.valleyLights) addValleyLights(scene, root, rnd);
  root.add(mistBand(H * 0.8, details.denseMist ? 9 : 5, 1));
  root.add(near);
  if (details.house) root.add(house(scene, W * 0.27, H * 0.9 - 6, mood));
  if (details.denseMist) root.add(mistBand(H * 0.95, 8, 0.9));

  // Movimiento lento de cada capa (las lejanas se mueven menos).
  [
    [far, 10],
    [mid, 22],
    [near, 38],
  ].forEach(([layer, distance]) => {
    scene.tweens.add({ targets: layer, x: -distance, duration: 18000, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
  });
  return root;
}

// ---------------------------------------------------------------- piezas

function skyTexture(scene, mood, [top, middle, bottom]) {
  const key = `cielo-${mood}`;
  if (!scene.textures.exists(key)) {
    const canvas = scene.textures.createCanvas(key, 4, 512);
    const ctx = canvas.getContext();
    const gradient = ctx.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, middle);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 4, 512);
    canvas.refresh();
  }
  return key;
}

function addStars(scene, root, rnd) {
  const g = scene.add.graphics();
  for (let i = 0; i < 140; i += 1) {
    g.fillStyle(COLOR.MOON, rnd.realInRange(0.25, 0.9));
    g.fillCircle(rnd.between(0, W), rnd.between(0, H * 0.55), rnd.realInRange(0.8, 2.2));
  }
  root.add(g);
  scene.tweens.add({ targets: g, alpha: 0.7, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
}

function addLight(scene, root, { kind, x, y, color, radius }) {
  const halo = radialTexture(scene, `halo-${kind}-${color}`, 200, color, kind === 'moon' ? 0.35 : 0.5);
  root.add(scene.add.image(W * x, H * y, halo).setScale(2));
  const g = scene.add.graphics();
  g.fillStyle(color, 1);
  g.fillCircle(W * x, H * y, radius);
  if (kind === 'moon') {
    g.fillStyle(0x8fa6c8, 0.5);
    g.fillCircle(W * x - radius * 0.3, H * y - radius * 0.2, radius * 0.22);
    g.fillCircle(W * x + radius * 0.25, H * y + radius * 0.3, radius * 0.16);
  }
  root.add(g);
}

function addRainbow(scene, root) {
  const colors = [COLOR.ANDEAN_RED, COLOR.ORANGE, COLOR.GOLD, COLOR.OLIVE, COLOR.TURQUOISE, COLOR.PONCHO, COLOR.SHADOW];
  const g = scene.add.graphics().setAlpha(0.32);
  colors.forEach((color, i) => {
    g.lineStyle(16, color, 1);
    g.beginPath();
    g.arc(W * 0.62, H * 0.86, 560 - i * 15, Math.PI, Math.PI * 2, false);
    g.strokePath();
  });
  root.add(g);
}

function addValleyLights(scene, root, rnd) {
  const key = radialTexture(scene, 'luz-valle', 24, COLOR.GOLD, 0.9);
  for (let i = 0; i < 14; i += 1) {
    const light = scene.add
      .image(rnd.realInRange(W * 0.55, W * 0.95), rnd.realInRange(H * 0.8, H * 0.86), key)
      .setScale(rnd.realInRange(0.4, 0.8))
      .setBlendMode(Phaser.BlendModes.ADD);
    root.add(light);
    scene.tweens.add({
      targets: light,
      alpha: 0.4,
      duration: rnd.between(900, 2200),
      yoyo: true,
      repeat: -1,
      delay: rnd.between(0, 1500),
    });
  }
}

/**
 * Silueta de una cordillera. La línea del filo mezcla ondas suaves y un pico opcional
 * (el Imbabura). Con `snow` se pinta la nieve de la cumbre; con `grass`, matas de paja.
 */
function ridge(scene, rnd, { base, amp, color, peak, snow = false, grass = false }) {
  const g = scene.add.graphics();
  const waves = Array.from({ length: 3 }, (_, i) => ({
    length: rnd.realInRange(180, 520) / (i + 1),
    phase: rnd.realInRange(0, Math.PI * 2),
    size: amp / (i + 1),
  }));
  // Cumbre irregular: un pico principal y dos hombros, como el perfil del Imbabura.
  const shoulders = peak
    ? [
        { x: peak.x - peak.w * 0.55, h: peak.h * 0.55, w: peak.w * 0.45 },
        { x: peak.x + peak.w * 0.7, h: peak.h * 0.4, w: peak.w * 0.6 },
      ]
    : [];
  const topAt = (x) => {
    let y = H * base;
    for (const wave of waves) y -= Math.sin(x / wave.length + wave.phase) * wave.size;
    if (peak) {
      let lift = H * peak.h * Math.exp(-(((x - W * peak.x) / (W * peak.w)) ** 2));
      for (const s of shoulders) lift = Math.max(lift, H * s.h * Math.exp(-(((x - W * s.x) / (W * s.w)) ** 2)));
      y -= lift + Math.sin(x / 23) * 4 * (lift / (H * peak.h));
    }
    return y;
  };

  const points = [];
  for (let x = -160; x <= W + 160; x += 16) points.push({ x, y: topAt(x) + rnd.realInRange(-2, 2) });

  g.fillStyle(color, 1);
  g.fillPoints([...points, { x: W + 160, y: H + 10 }, { x: -160, y: H + 10 }], true);

  if (snow && peak) {
    const summit = topAt(W * peak.x);
    const line = summit + H * peak.h * 0.2;
    const cap = points.filter((p) => p.y < line);
    if (cap.length > 2) {
      g.fillStyle(COLOR.CREAM, 0.75);
      const jagged = [...cap].reverse().map((p, i) => ({ x: p.x, y: line - (i % 2 ? 10 : 22) }));
      g.fillPoints([...cap, ...jagged], true);
    }
  }

  if (grass) {
    g.fillStyle(color, 1);
    for (let x = -60; x < W + 60; x += rnd.between(10, 26)) {
      const y = topAt(x);
      const h = rnd.realInRange(10, 34);
      g.fillTriangle(x - 5, y + 2, x + rnd.realInRange(-6, 6), y - h, x + 5, y + 2);
    }
  }
  return g;
}

/** Casa de adobe y paja en silueta, con ventana encendida y humo. */
function house(scene, x, groundY, mood) {
  const c = scene.add.container(x, groundY);
  const g = scene.add.graphics();
  g.fillStyle(0x1a1520, 1);
  g.fillRect(-70, -70, 140, 70); //                      paredes
  g.fillTriangle(-96, -64, 0, -130, 96, -64); //          techo de paja
  g.fillStyle(0x2a2030, 1);
  g.fillRect(-118, -26, 40, 26); //                      corral
  const lit = mood === 'noche' || mood === 'atardecer' || mood === 'amanecer';
  g.fillStyle(lit ? COLOR.GOLD : 0x3a3040, 1);
  g.fillRect(22, -50, 22, 20); //                        ventana
  c.add(g);
  if (lit) c.add(scene.add.image(33, -40, radialTexture(scene, 'luz-ventana', 40, COLOR.ORANGE, 0.6)).setBlendMode(Phaser.BlendModes.ADD));

  const smokeKey = radialTexture(scene, 'humo', 40, COLOR.MIST, 0.35);
  for (let i = 0; i < 5; i += 1) {
    const puff = scene.add.image(-30, -120, smokeKey).setScale(0.6).setAlpha(0);
    c.add(puff);
    scene.tweens.add({
      targets: puff,
      y: -320,
      x: -30 + 50,
      scale: 2.2,
      alpha: { from: 0.7, to: 0 },
      duration: 5200,
      delay: i * 1040,
      repeat: -1,
    });
  }
  return c;
}

/** Interior de la cocina: pared de adobe, ventanita con el cerro y la luz del fogón. */
function createHearth(scene) {
  const root = scene.add.container(0, 0);
  root.add(scene.add.rectangle(0, 0, W, H, 0x1c1620).setOrigin(0));

  // Hiladas de adobe apenas visibles.
  // Adobes irregulares, apenas marcados (no una cuadrícula).
  const rnd = new Phaser.Math.RandomDataGenerator(['guagua-adobe']);
  const wall = scene.add.graphics();
  for (let y = 40; y < H; y += rnd.between(62, 78)) {
    for (let x = rnd.between(-120, 0); x < W; x += rnd.between(150, 210)) {
      wall.fillStyle(0x2a2030, rnd.realInRange(0.25, 0.6));
      wall.fillRoundedRect(x + 6, y + 6, rnd.between(130, 190), rnd.between(50, 62), 10);
    }
  }
  root.add(wall);

  // Ventanita: el Taita de noche, como lo mira Inti en la escena 4 del guion.
  const win = scene.add.graphics();
  win.fillStyle(COLOR.NIGHT, 1);
  win.fillRect(1250, 170, 300, 220);
  win.fillStyle(0x0f0e1a, 1);
  win.fillTriangle(1250, 390, 1420, 240, 1550, 390);
  win.fillStyle(COLOR.MOON, 0.9);
  win.fillCircle(1500, 215, 14);
  win.lineStyle(14, 0x120e16, 1);
  win.strokeRect(1250, 170, 300, 220);
  root.add(win);

  // Luz del fogón que tiembla.
  const glow = scene.add
    .image(W * 0.42, H * 0.86, radialTexture(scene, 'luz-fogon', 300, COLOR.ORANGE, 0.75))
    .setScale(3.4, 2.4)
    .setBlendMode(Phaser.BlendModes.ADD);
  root.add(glow);
  scene.tweens.add({ targets: glow, alpha: 0.75, scaleX: 3.2, duration: 180, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  const embers = scene.add.particles(W * 0.42, H * 0.9, radialTexture(scene, 'brasa', 8, COLOR.GOLD, 1), {
    x: { min: -120, max: 120 },
    lifespan: 2600,
    speedY: { min: -120, max: -50 },
    speedX: { min: -20, max: 20 },
    scale: { start: 1, end: 0.2 },
    alpha: { start: 1, end: 0 },
    frequency: 120,
    blendMode: Phaser.BlendModes.ADD,
  });
  root.add(embers);
  return root;
}
