import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { radialTexture } from '../ui/textures.js';
import { createFireflies } from '../ui/fireflies.js';
import { hasSprites, createAnims } from '../objects/characterSprites.js';
import { PARALLAX_DEPTH } from './Parallax.js';

// Día, noche, clima y color del nivel (estetica.md §4, guía de arte §10).
// Un nivel se dibuja UNA vez; la hora y el clima son ajustes encima de las mismas piezas:
// tinte por profundidad, cielo propio, luces cálidas, niebla y partículas. Así el trazado
// nunca cambia entre el día y la noche.

/** Tintes por momento del día: lejos (montañas, colinas), mundo y personajes. */
const TIMES = {
  dia: { far: 0xffffff, world: 0xffffff, characters: 0xffffff, sky: 'dia', ambient: 0 },
  atardecer: { far: 0xf2b8a8, world: 0xffd6b8, characters: 0xffe2c8, sky: 'atardecer', ambient: 0.6 },
  noche: { far: 0x4a5490, world: 0x6670b0, characters: 0x9aa4d8, sky: 'noche', ambient: 1 },
};
export const TIME_NAMES = Object.keys(TIMES);
export const WEATHER_NAMES = ['despejado', 'niebla', 'lluvia', 'granizo'];

const DEPTH = {
  SKY_BLEND: 0.5, //       cielos de atardecer y noche, sobre el de día
  MOON: 1,
  BIRDS: 15,
  FOG_BACK: 45, //         niebla que tapa el fondo pero no el mundo
  GLOW: PARALLAX_DEPTH.PLAYER + 2,
  SMOKE: PARALLAX_DEPTH.BEHIND - 0.2,
  WEATHER: PARALLAX_DEPTH.ATMOSPHERE + 2,
  FLASH: PARALLAX_DEPTH.ATMOSPHERE + 3,
};

export default class Lighting {
  /**
   * @param {Phaser.Scene} scene
   * @param {object} level  datos del nivel (usa level.lighting)
   * @param {{sky: Record<string,string>, characters: Phaser.GameObjects.GameObject[]}} refs
   *   sky: claves de textura de los cielos por momento; characters: Inti, Yana, Wayra.
   */
  constructor(scene, level, refs) {
    this.scene = scene;
    this.level = level;
    this.config = level.lighting ?? {};
    this.characters = new Set(refs.characters);
    this.time = 'dia';
    this.weather = 'despejado';

    this.createSkies(refs.sky);
    this.collectTargets();
    this.createLights();
    this.createLife();
    this.createWeather();
    this.setSaturation(this.config.saturation ?? 1);

    this.setTime(this.config.time ?? 'dia', 0);
    this.setWeather(this.config.weather ?? 'despejado', 0);
  }

  /** ¿Existe la imagen de la que depende esta luz (p. ej. la casa)? */
  present(item) {
    return !item.needs || this.scene.textures.exists(`${this.level.kit}-${item.needs}`);
  }

  // ---------------------------------------------------------------- objetos que se tiñen

  /**
   * Todo lo que tiene tinte y está entre las montañas y el primer plano se tiñe con la hora.
   * Se guarda su tinte propio (la neblina de las capas lejanas) para combinarlo.
   */
  collectTargets() {
    this.targets = [];
    for (const obj of this.scene.children.list) {
      if (typeof obj.setTint !== 'function' || obj.noLight) continue;
      if (obj.depth < 9 || obj.depth > PARALLAX_DEPTH.FOREGROUND) continue;
      if (obj.blendMode === Phaser.BlendModes.ADD) continue; // luces y luciérnagas brillan solas
      obj.baseTint = obj.tintTopLeft ?? 0xffffff;
      const group = this.characters.has(obj) ? 'characters' : obj.depth < 30 ? 'far' : 'world';
      this.targets.push({ obj, group });
    }
    for (const obj of this.characters) {
      if (!this.targets.some((t) => t.obj === obj)) {
        obj.baseTint = 0xffffff;
        this.targets.push({ obj, group: 'characters' });
      }
    }
  }

  /** Vuelve a reunir lo que se tiñe (tras añadir objetos al nivel) y aplica la hora actual. */
  refresh() {
    this.collectTargets();
    this.applyTint(TIMES[this.time], TIMES[this.time], 1);
  }

  applyTint(from, to, t) {
    const lerp = (a, b) => {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(a),
        Phaser.Display.Color.IntegerToColor(b),
        100,
        t * 100,
      );
      return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    };
    for (const { obj, group } of this.targets) {
      if (!obj.active) continue;
      obj.setTint(multiply(obj.baseTint, lerp(from[group], to[group])));
    }
  }

  // ---------------------------------------------------------------- cielo

  createSkies(keys) {
    this.skies = {};
    for (const [time, key] of Object.entries(keys)) {
      if (time === 'dia') continue; // el cielo de día ya es la primera capa del nivel
      const sky = this.scene.add.image(0, 0, key).setOrigin(0).setScrollFactor(0).setDepth(DEPTH.SKY_BLEND);
      sky.setScale(Math.max(GAME_WIDTH / sky.width, GAME_HEIGHT / sky.height)).setAlpha(0);
      sky.noLight = true;
      this.skies[time] = sky;
    }
    // Luna con halo (la noche del kit no la trae: se añade aquí).
    this.moon = this.scene.add.container(GAME_WIDTH * 0.8, 170).setScrollFactor(0.02, 0).setDepth(DEPTH.MOON).setAlpha(0);
    this.moon.add([
      this.scene.add.image(0, 0, radialTexture(this.scene, 'halo-luna', 200, COLOR.MOON, 0.35)).setScale(1.4),
      this.scene.add.circle(0, 0, 44, COLOR.MOON),
      this.scene.add.circle(-12, -8, 9, 0x9fb4d4, 0.7),
      this.scene.add.circle(14, 12, 6, 0x9fb4d4, 0.7),
    ]);
  }

  // ---------------------------------------------------------------- luces cálidas

  createLights() {
    this.lights = (this.config.lights ?? []).filter((light) => this.present(light)).map((light) => {
      const warm = light.kind === 'fogata' ? COLOR.ORANGE : COLOR.GOLD;
      const glow = this.scene.add
        .image(light.x, light.y, radialTexture(this.scene, `luz-${light.kind}`, 120, warm, 0.8))
        .setScale(light.radius ?? 1.4)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(DEPTH.GLOW)
        .setAlpha(0);
      glow.noLight = true;
      // Parpadeo del fuego.
      this.scene.tweens.add({
        targets: glow,
        scale: (light.radius ?? 1.4) * (light.kind === 'fogata' ? 1.12 : 1.04),
        duration: light.kind === 'fogata' ? 140 : 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      return { ...light, glow, on: light.on ?? true };
    });

    // Fuego de la fogata: partículas de llama y chispas (siempre encendida en el nivel 0).
    for (const light of this.lights.filter((l) => l.kind === 'fogata')) {
      light.flames = this.scene.add
        .particles(light.x, light.y + 18, radialTexture(this.scene, 'llama', 16, COLOR.ORANGE, 1), {
          x: { min: -14, max: 14 },
          speedY: { min: -120, max: -60 },
          speedX: { min: -12, max: 12 },
          scale: { start: 1.1, end: 0.1 },
          alpha: { start: 0.95, end: 0 },
          lifespan: 600,
          frequency: 40,
          blendMode: Phaser.BlendModes.ADD,
        })
        .setDepth(PARALLAX_DEPTH.PLAY + 0.5);
      light.flames.emitting = light.on;
    }

    // De noche vuelven las luciérnagas, cerca del suelo.
    this.nightFlies = createFireflies(this.scene, {
      count: 12,
      zones: [[0, 1]],
      topY: GAME_HEIGHT * 0.5,
      depth: PARALLAX_DEPTH.ATMOSPHERE + 1,
    });
    for (const fly of this.nightFlies) fly.setScrollFactor(0.95, 1);
  }

  // ---------------------------------------------------------------- mundo vivo

  createLife() {
    // Humo de la chimenea (estetica.md §6).
    const chimney = this.config.chimney;
    if (chimney && this.present(chimney)) {
      this.smoke = this.scene.add
        .particles(chimney.x, chimney.y, radialTexture(this.scene, 'humo-chimenea', 40, 0xd8d4e6, 0.5), {
          speedY: { min: -60, max: -35 },
          speedX: { min: 8, max: 26 },
          scale: { start: 0.5, end: 2.6 },
          alpha: { start: 0.55, end: 0 },
          lifespan: 4200,
          frequency: 260,
        })
        .setDepth(DEPTH.SMOKE);
    }

    // Cóndores que cruzan a lo lejos, de vez en cuando.
    this.createCondorTexture();
    this.scene.time.addEvent({ delay: 9000, loop: true, startAt: 6000, callback: () => this.flyCondor() });
  }

  createCondorTexture() {
    if (this.scene.textures.exists('condor-silueta')) return;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x2a2440, 1);
    g.fillPoints(
      [
        { x: 0, y: 14 }, { x: 22, y: 6 }, { x: 40, y: 10 }, { x: 46, y: 4 }, { x: 52, y: 10 },
        { x: 70, y: 6 }, { x: 92, y: 14 }, { x: 64, y: 14 }, { x: 52, y: 18 }, { x: 40, y: 18 }, { x: 28, y: 14 },
      ],
      true,
    );
    g.generateTexture('condor-silueta', 92, 22);
    g.destroy();
  }

  flyCondor() {
    if (this.time === 'noche' || this.weather === 'granizo') return;
    const cam = this.scene.cameras.main;
    const scroll = 0.15;
    const left = cam.scrollX * scroll - 120;
    const fromRight = Phaser.Math.Between(0, 1) === 1;
    const y = Phaser.Math.Between(140, 320);
    // Con el ave del autor (personajes/condor): aletea y planea. Sin ella, la silueta.
    const animated = hasSprites(this.scene, 'condor');
    const startX = fromRight ? left + GAME_WIDTH + 240 : left;
    const bird = animated
      ? this.scene.add.sprite(startX, y, 'condor-volar-1').setScale(Phaser.Math.FloatBetween(0.14, 0.24))
      : this.scene.add.image(startX, y, 'condor-silueta').setScale(Phaser.Math.FloatBetween(0.5, 0.9));
    bird.setScrollFactor(scroll, 0).setDepth(DEPTH.BIRDS).setFlipX(fromRight);
    bird.noLight = true;
    if (animated) {
      createAnims(this.scene, 'condor');
      bird.setTint(this.time === 'atardecer' ? 0xd8a8a0 : 0xc4c2d8); // lejos: un poco de bruma
      this.flapAndGlide(bird);
    }
    this.scene.tweens.add({
      targets: bird,
      x: fromRight ? left - 200 : left + GAME_WIDTH + 400,
      duration: 16000,
      onUpdate: () => {
        bird.y = y + Math.sin(bird.x / 140) * 18;
      },
      onComplete: () => bird.destroy(),
    });
  }

  /** El ave aletea unos segundos y planea otros, con las alas abiertas (cuadro 2). */
  flapAndGlide(bird) {
    if (!bird.active) return;
    const gliding = bird.anims.currentAnim?.key === 'condor-volar';
    bird.play(gliding ? 'condor-planear' : 'condor-volar');
    bird.anims.timeScale = Phaser.Math.FloatBetween(0.85, 1.15);
    this.scene.time.delayedCall(gliding ? Phaser.Math.Between(1400, 2600) : Phaser.Math.Between(900, 1600), () => this.flapAndGlide(bird));
  }

  // ---------------------------------------------------------------- clima

  createWeather() {
    // Niebla que tapa el fondo pero deja claro el plano de juego (estetica.md §4).
    this.fogBack = this.scene.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.MIST)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.FOG_BACK)
      .setAlpha(0);
    this.fogBack.noLight = true;
    this.fogFront = this.scene.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT - 80, radialTexture(this.scene, 'niebla-baja', 200, COLOR.MOON, 0.5))
      .setScale(12, 1.6)
      .setScrollFactor(0)
      .setDepth(PARALLAX_DEPTH.FOREGROUND + 1)
      .setAlpha(0);
    this.fogFront.noLight = true;

    const drop = this.lineTexture('gota', 3, 34, 0xc8d6f0);
    this.rain = this.scene.add
      .particles(0, -40, drop, {
        x: { min: -200, max: GAME_WIDTH + 200 },
        speedY: { min: 1400, max: 1700 },
        speedX: { min: -260, max: -200 },
        rotate: 10,
        lifespan: 900,
        quantity: 4,
        frequency: 16,
        alpha: { start: 0.6, end: 0.3 },
        emitting: false,
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.WEATHER);

    this.hail = this.scene.add
      .particles(0, -40, radialTexture(this.scene, 'granizo', 6, 0xf4f6ff, 1), {
        x: { min: -200, max: GAME_WIDTH + 200 },
        speedY: { min: 1100, max: 1400 },
        speedX: { min: -320, max: -180 },
        scale: { min: 0.7, max: 1.3 },
        lifespan: 1100,
        quantity: 3,
        frequency: 20,
        emitting: false,
      })
      .setScrollFactor(0)
      .setDepth(DEPTH.WEATHER);

    // Destello de rayo MODERADO (sin parpadeo intenso, estetica.md §4).
    this.flash = this.scene.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0xe8eeff)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.FLASH)
      .setAlpha(0);
    this.flash.noLight = true;
    this.thunder = this.scene.time.addEvent({
      delay: 7000,
      loop: true,
      paused: true,
      callback: () => {
        this.scene.tweens.add({ targets: this.flash, alpha: { from: 0.22, to: 0 }, duration: 500, ease: 'Quad.easeOut' });
        this.scene.cameras.main.shake(300, 0.003);
      },
    });
  }

  lineTexture(key, w, h, color) {
    if (!this.scene.textures.exists(key)) {
      const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(color, 1);
      g.fillRect(0, 0, w, h);
      g.generateTexture(key, w, h);
      g.destroy();
    }
    return key;
  }

  // ---------------------------------------------------------------- cambios

  /** Cambia la hora con una transición suave (ms). */
  setTime(time, duration = 2000) {
    const from = TIMES[this.time];
    const to = TIMES[time];
    this.time = time;
    const tween = (targets, alpha) =>
      this.scene.tweens.add({ targets, alpha, duration: Math.max(duration, 1), ease: 'Sine.easeInOut' });

    for (const [name, sky] of Object.entries(this.skies)) tween(sky, name === to.sky ? 1 : 0);
    const storm = this.weather === 'lluvia' || this.weather === 'granizo';
    tween(this.moon, time === 'noche' && !storm ? 1 : 0);
    for (const light of this.lights) tween(light.glow, this.lightAlpha(light, to));
    for (const fly of this.nightFlies) fly.setVisible(time === 'noche');
    this.smoke?.setAlpha(time === 'noche' ? 0.6 : 1);

    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: Math.max(duration, 1),
      ease: 'Sine.easeInOut',
      onUpdate: (tw) => this.applyTint(from, to, tw.getValue()),
    });
  }

  /** Brillo de una luz según la hora (apagada: 0). */
  lightAlpha(light, time = TIMES[this.time]) {
    if (!light.on) return 0;
    return light.kind === 'fogata' ? 0.35 + time.ambient * 0.65 : time.ambient;
  }

  /** Prende o apaga una luz por su id (p. ej. la fogata al encenderla). */
  setLightOn(id, on) {
    const light = this.lights.find((l) => l.id === id);
    if (!light) return;
    light.on = on;
    if (light.flames) light.flames.emitting = on;
    this.scene.tweens.add({ targets: light.glow, alpha: this.lightAlpha(light), duration: 600 });
  }

  setWeather(weather, duration = 1500) {
    this.weather = weather;
    const d = Math.max(duration, 1);
    // Con tormenta, el fondo se cubre de nubes oscuras y no se ve la luna.
    const storm = weather === 'lluvia' || weather === 'granizo';
    this.fogBack.setFillStyle(storm ? 0x2b2d45 : COLOR.MIST);
    const fog = weather === 'niebla' ? 0.42 : storm ? 0.38 : 0;
    this.scene.tweens.add({ targets: this.fogBack, alpha: fog, duration: d });
    this.scene.tweens.add({ targets: this.moon, alpha: this.time === 'noche' && !storm ? 1 : 0, duration: d });
    this.scene.tweens.add({ targets: this.fogFront, alpha: weather === 'niebla' ? 0.9 : 0, duration: d });
    this.rain.emitting = weather === 'lluvia';
    this.hail.emitting = weather === 'granizo';
    this.thunder.paused = weather !== 'granizo';
  }

  /**
   * Color del nivel (estetica.md §4, E-4): 1 = color pleno (nivel 0), 0.35 = casi gris (nivel 1).
   * Filtro de saturación sobre la cámara; solo con WebGL.
   */
  setSaturation(value) {
    const camera = this.scene.cameras.main;
    if (this.scene.game.renderer.type !== Phaser.WEBGL) return;
    if (!this.colorMatrix) this.colorMatrix = camera.postFX.addColorMatrix();
    this.colorMatrix.reset();
    if (value < 1) this.colorMatrix.saturate(value - 1); // 0 = normal, -1 = gris
  }
}

/** Multiplica dos colores (como un filtro de color). */
function multiply(a, b) {
  const r = (((a >> 16) & 255) * ((b >> 16) & 255)) / 255;
  const g = (((a >> 8) & 255) * ((b >> 8) & 255)) / 255;
  const bl = ((a & 255) * (b & 255)) / 255;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
