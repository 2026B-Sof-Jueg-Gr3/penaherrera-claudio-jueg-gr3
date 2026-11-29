import Phaser from 'phaser';
import { radialTexture } from '../ui/textures.js';
import cieloDia from '../../assets/niveles/nivel00/v2/cielo/n0_cielo_dia.png';
import cieloAtardecer from '../../assets/niveles/nivel00/v2/cielo/n0_cielo_atardecer.png';
import cieloNoche from '../../assets/niveles/nivel00/v2/cielo/n0_cielo_noche.png';

// Luz de la quebrada (capítulo 1), al estilo de Hollow Knight: cuanto más se baja, más oscuro;
// en la oscuridad la luz cuenta: Inti lleva un halo suave, la fogata ilumina y parpadea, las
// luciérnagas brillan y alumbran a su alrededor, y unas motas de polvo flotan en la luz.
//
//   · Oscuridad: una capa de sombra sobre el mundo (debajo del primer plano y del HUD) a la que se
//     le «borran» las luces cada fotograma, con bordes suaves.
//   · Color: un tinte que multiplica (cálido al atardecer, violeta al anochecer, azul de noche,
//     frío en el fondo de la quebrada).
//   · Arriba (filas 0 y 1 del mapa: salas 01–06), el día pasa: día → tarde → anochecer → noche →
//     día, en un ciclo de 8 minutos que sigue de sala en sala (state.hora). En las salas 01–03 se
//     ve el cielo del capítulo 0 de cada momento. De noche, más luciérnagas y más luz.

const CICLO = 480; // segundos de un día completo arriba

/** Momentos del día: tinte, oscuridad y peso de cada cielo. */
const MOMENTOS = {
  dia: { tinte: 0xffffff, oscuro: 0, cielo: [1, 0, 0], luciernagas: 0 },
  tarde: { tinte: 0xffd3ae, oscuro: 0.06, cielo: [0, 1, 0], luciernagas: 0.2 },
  anochecer: { tinte: 0xc9a9e2, oscuro: 0.3, cielo: [0, 0.55, 0.45], luciernagas: 0.7 },
  noche: { tinte: 0x8b93d4, oscuro: 0.52, cielo: [0, 0, 1], luciernagas: 1 },
};
/** Cuándo empieza cada momento en el ciclo (con su transición hasta el siguiente). */
const LINEA = [
  [0, 'dia'], [200, 'dia'], [240, 'tarde'], [290, 'tarde'], [320, 'anochecer'], [350, 'anochecer'],
  [385, 'noche'], [450, 'noche'], [480, 'dia'],
];
/** La quebrada por filas: oscuridad de base y tinte (más hondo, más oscuro y más frío). */
const FILAS = [
  { oscuro: 0, tinte: 0xffffff },
  { oscuro: 0.1, tinte: 0xf2eefc },
  { oscuro: 0.36, tinte: 0xc9c6ec },
  { oscuro: 0.5, tinte: 0xb2b4e2 },
  { oscuro: 0.6, tinte: 0xa2a2d6 },
];
const SOMBRA = 0x0a0918; // el color de la oscuridad (índigo casi negro)

/**
 * Luz mágica por sala (pedido del autor): rayos de luz que bajan entre las rocas, esporas de
 * colores que flotan, brillan y alumbran, y más luciérnagas. En el fondo de la quebrada (13–15)
 * la oscuridad es un poco más honda, pero la luz es mucho más (como un bosque encantado).
 *   oscuro: oscuridad extra · rayos: cuántos (color) · orbes: cuántas esporas (colores)
 *   luciernagas: multiplicador · inti: tamaño del halo de Inti · brillo: fuerza de los rayos
 *   (la 06 es de día y su fondo es claro: sus rayos de sol van más fuertes)
 */
const MAGIA = {
  '06': { oscuro: 0, brillo: 2.6, rayos: 6, rayo: 0xffe9bd, orbes: 4, colores: [0xfff0b0, 0xc8f7ff], luciernagas: 1.2, inti: 1 },
  '13': { oscuro: 0.08, rayos: 4, rayo: 0x9fe8ff, orbes: 9, colores: [0x7ff3ff, 0xb98cff, 0x9dff9a], luciernagas: 1.6, inti: 1.3 },
  '14': { oscuro: 0.08, rayos: 5, rayo: 0xa8f0ff, orbes: 10, colores: [0x7ff3ff, 0xff9ad8, 0xb98cff], luciernagas: 1.6, inti: 1.3 },
  '15': { oscuro: 0.1, rayos: 4, rayo: 0xc7b8ff, orbes: 10, colores: [0xb98cff, 0x7ff3ff, 0xffb8e8], luciernagas: 1.8, inti: 1.35 },
};
/** En las demás salas hondas (filas 3 y 4), un poco de esa magia. */
const MAGIA_HONDA = { oscuro: 0, rayos: 2, rayo: 0xa8f0ff, orbes: 5, colores: [0x7ff3ff, 0x9dff9a], luciernagas: 1.2, inti: 1.15 };
const SIN_MAGIA = { oscuro: 0, rayos: 0, orbes: 0, colores: [], luciernagas: 1, inti: 1 };

const mix = (a, b, t) => {
  const c = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
const mul = (a, b) => {
  const c = (sh) => Math.round((((a >> sh) & 255) * ((b >> sh) & 255)) / 255);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/** Precarga de los cielos del capítulo 0. */
export function preloadLuz(scene) {
  for (const [k, url] of [['luz:cielo-dia', cieloDia], ['luz:cielo-tarde', cieloAtardecer], ['luz:cielo-noche', cieloNoche]]) {
    if (!scene.textures.exists(k)) scene.load.image(k, url);
  }
}

export default class LuzQuebrada {
  /**
   * @param {Phaser.Scene} scene  la sala (Quebrada)
   * @param {object} room   datos de la sala
   * @param {object} state  la partida (state.hora: el reloj del día, en segundos)
   * @param {{BG:number}} D profundidades
   * @param {{cielos:boolean}} opts  cielos del capítulo 0 (salas del kit «Quebrada alta»)
   */
  constructor(scene, room, state, D, { cielos = false, id = null } = {}) {
    this.scene = scene;
    this.room = room;
    this.state = state;
    this.magia = MAGIA[id] ?? (room.map.row >= 3 ? MAGIA_HONDA : SIN_MAGIA);
    this.focos = [];
    this.seguidos = [];
    this.fila = FILAS[room.map.row] ?? FILAS[FILAS.length - 1];
    this.diaNoche = room.map.row <= 1; // arriba pasa el día
    state.hora ??= 30;
    const W = scene.scale.width;
    const H = scene.scale.height;

    // Cielos del capítulo 0 (encima del cielo del kit, debajo de las cordilleras).
    this.cielos = [];
    if (cielos && this.diaNoche) {
      for (const k of ['luz:cielo-dia', 'luz:cielo-tarde', 'luz:cielo-noche']) {
        if (!scene.textures.exists(k)) continue;
        const img = scene.add.image(0, 0, k).setOrigin(0).setScrollFactor(0).setDepth(D.BG + 0.01);
        img.setScale(Math.max(W / img.width, H / img.height));
        this.cielos.push(img);
      }
    }

    // Tinte (multiplica) y oscuridad: entre el mundo y el primer plano (60).
    this.tinte = scene.add.rectangle(0, 0, W, H, 0xffffff).setOrigin(0).setScrollFactor(0).setDepth(55).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.rt = scene.add.renderTexture(0, 0, W, H).setOrigin(0).setScrollFactor(0).setDepth(56);
    this.borrador = scene.make.image({ key: radialTexture(scene, 'luz-borrador', 128, 0xffffff, 1), add: false }).setOrigin(0.5);
    // Viñeta suave (los bordes de la pantalla un poco más oscuros, siempre).
    this.vineta = scene.add.image(W / 2, H / 2, this.vignetteTexture(W, H)).setScrollFactor(0).setDepth(56.5);

    // Luces que brillan (se suman): la fogata y las luciérnagas.
    const halo = radialTexture(scene, 'luz-halo-calido', 128, 0xffb060, 0.55);
    this.fuego = room.fogata ? scene.add.image(room.fogata.x, room.fogata.y - 60, halo).setDepth(57).setBlendMode(Phaser.BlendModes.ADD).setScale(4) : null;
    this.luciernagas = this.makeFireflies();
    this.motas = this.makeMotes();
    this.rayos = this.makeRays();
    this.orbes = this.makeOrbs();
    this.t = 0;
  }

  /** Viñeta: transparente al centro, sombra en los bordes. */
  vignetteTexture(W, H) {
    const key = 'luz-vineta';
    if (this.scene.textures.exists(key)) return key;
    const c = this.scene.textures.createCanvas(key, W, H);
    const ctx = c.getContext();
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(10,9,24,0)');
    g.addColorStop(1, 'rgba(10,9,24,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    c.refresh();
    return key;
  }

  /** Luciérnagas: puntos cálidos que vagan y laten (en el fondo de la quebrada y de noche). */
  makeFireflies() {
    const scene = this.scene;
    const { w, h } = this.room;
    // (Pocas y bien puestas: antes había hasta 40 en una sala y el juego se ponía pesado.)
    const n = Math.min(16, Math.round((this.room.map.row >= 2 ? 10 : 8) * this.magia.luciernagas));
    const dot = radialTexture(scene, 'luz-luciernaga', 24, 0xe8ff9a, 1);
    const rnd = new Phaser.Math.RandomDataGenerator([`luz-${this.room.name}`]);
    return Array.from({ length: n }, () => {
      const img = scene.add.image(0, 0, dot).setDepth(57.5).setBlendMode(Phaser.BlendModes.ADD);
      const f = {
        img,
        x0: rnd.between(60, w - 60),
        y0: rnd.between(Math.max(120, h - 900), h - 160),
        ax: rnd.between(40, 140),
        ay: rnd.between(20, 70),
        sx: rnd.realInRange(0.12, 0.35),
        sy: rnd.realInRange(0.2, 0.5),
        ph: rnd.realInRange(0, Math.PI * 2),
        pulse: rnd.realInRange(0.6, 1.4),
        size: rnd.realInRange(0.5, 0.9),
      };
      return f;
    });
  }

  /** Rayos de luz que bajan entre las rocas (se suman a la imagen y alumbran por donde pasan). */
  makeRays() {
    const scene = this.scene;
    const { w, h } = this.room;
    const n = this.magia.rayos;
    if (!n) return [];
    const key = 'luz-rayo';
    if (!scene.textures.exists(key)) {
      const c = scene.textures.createCanvas(key, 160, 1200);
      const ctx = c.getContext();
      const hz = ctx.createLinearGradient(0, 0, 160, 0);
      hz.addColorStop(0, 'rgba(255,255,255,0)');
      hz.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      hz.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, 0, 160, 1200);
      ctx.globalCompositeOperation = 'destination-in';
      const vt = ctx.createLinearGradient(0, 0, 0, 1200);
      vt.addColorStop(0, 'rgba(0,0,0,0)');
      vt.addColorStop(0.15, 'rgba(0,0,0,1)');
      vt.addColorStop(0.7, 'rgba(0,0,0,0.6)');
      vt.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = vt;
      ctx.fillRect(0, 0, 160, 1200);
      c.refresh();
    }
    const rnd = new Phaser.Math.RandomDataGenerator([`rayos-${this.room.name}`]);
    const rows = Math.max(1, Math.round(h / 1080));
    const out = [];
    for (let r = 0; r < rows; r += 1) {
      for (let i = 0; i < n; i += 1) {
        const x = ((i + 0.5) / n) * w + rnd.between(-120, 120);
        const y = r * 1080 - 80;
        const ray = scene.add
          .image(x, y, key)
          .setOrigin(0.5, 0)
          .setAngle(rnd.between(14, 24))
          .setScale(rnd.realInRange(0.9, 1.8), rnd.realInRange(0.8, 1.05))
          .setTint(this.magia.rayo)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(57.2)
          .setAlpha(0);
        out.push({ img: ray, x, y, base: rnd.realInRange(0.18, 0.32), ph: rnd.realInRange(0, 6.28), sp: rnd.realInRange(0.25, 0.6) });
      }
    }
    return out;
  }

  /** Esporas de colores: flotan despacio, laten y alumbran a su alrededor. */
  makeOrbs() {
    const scene = this.scene;
    const { w, h } = this.room;
    const n = this.magia.orbes;
    if (!n) return [];
    const rnd = new Phaser.Math.RandomDataGenerator([`orbes-${this.room.name}`]);
    return Array.from({ length: n }, (_, i) => {
      const color = this.magia.colores[i % this.magia.colores.length];
      const key = `luz-orbe-${color.toString(16)}`;
      const halo = scene.add.image(0, 0, radialTexture(scene, key, 64, color, 0.7)).setBlendMode(Phaser.BlendModes.ADD).setDepth(57.6);
      const core = scene.add.image(0, 0, radialTexture(scene, 'luz-orbe-nucleo', 10, 0xffffff, 1)).setBlendMode(Phaser.BlendModes.ADD).setDepth(57.7);
      return {
        halo,
        core,
        color,
        x0: rnd.between(80, w - 80),
        y0: rnd.between(Math.max(80, h - 1000), h - 140),
        ax: rnd.between(60, 220),
        ay: rnd.between(30, 120),
        sx: rnd.realInRange(0.05, 0.16),
        sy: rnd.realInRange(0.08, 0.22),
        ph: rnd.realInRange(0, 6.28),
        size: rnd.realInRange(0.25, 0.55),
      };
    });
  }

  /**
   * Foco de color que sigue a algo (p. ej. la Bestia roja): un resplandor intenso a su alrededor
   * que también le abre la oscuridad. Se ve mientras `obj` está visible.
   */
  addFoco(obj, color, r = 520) {
    const scene = this.scene;
    const key = `luz-foco-${color.toString(16)}`;
    const detras = scene.add.image(0, 0, radialTexture(scene, key, 128, color, 0.9)).setBlendMode(Phaser.BlendModes.ADD).setDepth((obj.depth ?? 20) - 0.05).setVisible(false);
    const delante = scene.add.image(0, 0, radialTexture(scene, key, 128, color, 0.9)).setBlendMode(Phaser.BlendModes.ADD).setDepth(57.3).setVisible(false);
    this.focos.push({ obj, r, detras, delante });
  }

  /**
   * Luz que acompaña algo (como en Hollow Knight, para que se distinga en la penumbra): le abre la
   * oscuridad alrededor y, con `glow`, deja un halo suave de color detrás. `obj`: un objeto del
   * juego (sprite, imagen) o { x, y, active }. Se quita solo cuando el objeto deja de existir.
   *   r: radio de la luz · a: fuerza · color · glow: opacidad del halo (0 = sin halo) · pulso
   */
  seguir(obj, { r = 220, a = 0.8, color = 0xffffff, glow = 0, pulso = false } = {}) {
    if (!obj) return;
    const scene = this.scene;
    const halo = glow > 0
      ? scene.add.image(0, 0, radialTexture(scene, `luz-seguir-${color.toString(16)}`, 64, color, 1)).setBlendMode(Phaser.BlendModes.ADD).setDepth((obj.depth ?? 20) - 0.05).setAlpha(glow)
      : null;
    this.seguidos.push({ obj, r, a, glow, halo, pulso, ph: Math.random() * 6.28 });
  }

  /** Motas de polvo que flotan despacio (brillan poco; en las salas oscuras se notan más). */
  makeMotes() {
    const scene = this.scene;
    const p = scene.add.particles(0, 0, radialTexture(scene, 'luz-mota', 6, 0xfff2d8, 1), {
      x: { min: 0, max: scene.scale.width },
      y: { min: 0, max: scene.scale.height },
      lifespan: 9000,
      speedX: { min: -8, max: 8 },
      speedY: { min: -14, max: -3 },
      alpha: { start: 0.7, end: 0 },
      scale: { min: 0.5, max: 1.2 },
      frequency: 650,
      blendMode: 'ADD',
    });
    p.setScrollFactor(0).setDepth(57.4); // en la pantalla (flotan delante de la cámara)
    return p;
  }

  /** El momento del día ahora (mezcla de dos momentos en las transiciones). */
  momento() {
    if (!this.diaNoche) return { tinte: 0xffffff, oscuro: 0, cielo: [1, 0, 0], luciernagas: 0 };
    const t = ((this.state.hora % CICLO) + CICLO) % CICLO;
    let i = 0;
    while (i < LINEA.length - 2 && t >= LINEA[i + 1][0]) i += 1;
    const [t0, a] = LINEA[i];
    const [t1, b] = LINEA[i + 1];
    const k = t1 > t0 ? (t - t0) / (t1 - t0) : 0;
    const A = MOMENTOS[a];
    const B = MOMENTOS[b];
    return {
      tinte: mix(A.tinte, B.tinte, k),
      oscuro: A.oscuro + (B.oscuro - A.oscuro) * k,
      cielo: A.cielo.map((v, j) => v + (B.cielo[j] - v) * k),
      luciernagas: A.luciernagas + (B.luciernagas - A.luciernagas) * k,
    };
  }

  /** Cada fotograma: avanza el día, mezcla el color, la oscuridad y las luces. */
  update(dt, { inti, fogata } = {}) {
    const scene = this.scene;
    this.t += dt;
    if (this.diaNoche) this.state.hora += dt;
    const m = this.momento();
    const oscuro = Math.min(0.78, this.fila.oscuro + this.magia.oscuro + m.oscuro * (this.room.map.row === 0 ? 1 : 0.85));
    this.cielos.forEach((img, i) => img.setAlpha(m.cielo[i] ?? 0));
    this.tinte.setFillStyle(mul(this.fila.tinte, m.tinte));
    this.vineta.setAlpha(0.45 + oscuro * 0.8);

    // Luciérnagas: abajo siempre; arriba, según la hora (de noche, todas).
    const visibles = this.room.map.row >= 2 ? 1 : m.luciernagas;
    const cam = scene.cameras.main;
    const lights = [];
    // La vista de la cámara con margen: fuera de ella nada se mueve, se dibuja ni alumbra.
    const v = cam.worldView;
    const enVista = (x, y, pad = 260) => x > v.x - pad && x < v.right + pad && y > v.y - pad && y < v.bottom + pad;
    for (const f of this.luciernagas) {
      const fx = f.x0;
      const fy = f.y0;
      if (!enVista(fx, fy, 400)) {
        f.img.setVisible(false);
        continue;
      }
      f.img.setVisible(true);
      const x = f.x0 + Math.sin(this.t * f.sx + f.ph) * f.ax;
      const y = f.y0 + Math.sin(this.t * f.sy + f.ph * 1.7) * f.ay;
      const pulse = 0.55 + 0.45 * Math.sin(this.t * 2.2 * f.pulse + f.ph);
      f.img.setPosition(x, y).setScale(f.size * (0.8 + pulse * 0.4)).setAlpha(visibles * pulse);
      if (visibles > 0.05) lights.push({ x, y, r: 110, a: visibles * pulse * 0.7 });
    }
    this.motas.setAlpha(0.25 + oscuro * 0.9);

    // Rayos de luz: laten despacio (más visibles cuanto más oscuro) y alumbran por donde bajan.
    for (const r of this.rayos) {
      const a = Math.min(0.85, r.base * (0.75 + 0.25 * Math.sin(this.t * r.sp + r.ph)) * (0.6 + oscuro) * (this.magia.brillo ?? 1));
      r.img.setAlpha(a);
      const ang = Phaser.Math.DegToRad(r.img.angle);
      for (const d of [250, 550, 850]) {
        const lx = r.x - Math.sin(ang) * d;
        const ly = r.y + Math.cos(ang) * d;
        if (enVista(lx, ly)) lights.push({ x: lx, y: ly, r: 230, a: a * 1.6 });
      }
    }
    // Esporas de colores.
    for (const o of this.orbes) {
      if (!enVista(o.x0, o.y0, 450)) {
        o.halo.setVisible(false);
        o.core.setVisible(false);
        continue;
      }
      o.halo.setVisible(true);
      o.core.setVisible(true);
      const x = o.x0 + Math.sin(this.t * o.sx + o.ph) * o.ax;
      const y = o.y0 + Math.sin(this.t * o.sy + o.ph * 1.3) * o.ay;
      const pulse = 0.6 + 0.4 * Math.sin(this.t * 1.4 + o.ph);
      o.halo.setPosition(x, y).setScale(o.size * (1 + pulse * 0.4)).setAlpha(0.35 + pulse * 0.35);
      o.core.setPosition(x, y).setScale(o.size * 0.9).setAlpha(0.55 + pulse * 0.45);
      lights.push({ x, y, r: 260 * o.size + 50, a: 0.45 + pulse * 0.3 });
    }
    // Focos (la Bestia roja): resplandor intenso alrededor, que late.
    for (const f of this.focos) {
      const vis = f.obj.active && f.obj.visible;
      f.detras.setVisible(vis);
      f.delante.setVisible(vis);
      if (!vis) continue;
      const b = f.obj.getBounds();
      const cx = b.centerX;
      const cy = b.centerY;
      const beat = 0.85 + 0.15 * Math.sin(this.t * 3.1);
      f.detras.setPosition(cx, cy).setScale((f.r / 128) * 1.15 * beat).setAlpha(0.95);
      f.delante.setPosition(cx, cy).setScale((f.r / 128) * 0.7 * beat).setAlpha(0.28);
      lights.push({ x: cx, y: cy, r: f.r * 1.4, a: 1 });
    }

    // La fogata: halo que parpadea (y alumbra mucho).
    if (this.fuego) {
      const flick = 0.85 + Math.sin(this.t * 13) * 0.06 + Math.sin(this.t * 7.3) * 0.05 + Math.random() * 0.04;
      this.fuego.setScale(4 * flick).setAlpha(0.35 + oscuro * 0.6);
      lights.push({ x: fogata.x, y: fogata.y - 60, r: 620 * flick, a: 1 });
    }
    // Lo que se sigue (Yana, enemigos, objetos): su luz y su halo.
    this.seguidos = this.seguidos.filter((s) => {
      if (!s.obj.active) {
        s.halo?.destroy();
        return false;
      }
      const b = s.obj.getBounds ? s.obj.getBounds() : null;
      const x = b ? b.centerX : s.obj.x;
      const y = b ? b.centerY : s.obj.y;
      const vis = s.obj.visible !== false && enVista(x, y);
      s.halo?.setVisible(vis);
      if (!vis) return true;
      const k = s.pulso ? 0.8 + 0.2 * Math.sin(this.t * 2.6 + s.ph) : 1;
      if (s.halo) s.halo.setPosition(x, y).setScale((s.r / 64) * 0.75 * k).setAlpha(s.glow * k * (0.5 + oscuro));
      lights.push({ x, y, r: s.r * k, a: s.a });
      return true;
    });
    // Inti (o Wayra, si va montado): un halo suave alrededor, como un farolito.
    if (inti) lights.push({ x: inti.x, y: inti.y - 60, r: (420 + oscuro * 260) * this.magia.inti, a: 1 }); // (más grande y más fuerte: pedido del autor)

    // La oscuridad, con las luces borradas.
    this.rt.clear();
    this.rt.setVisible(oscuro > 0.01);
    if (oscuro > 0.01) {
      this.rt.fill(SOMBRA, oscuro);
      for (const l of lights) {
        this.borrador.setScale(l.r / 128).setAlpha(l.a);
        this.rt.erase(this.borrador, l.x - cam.scrollX, l.y - cam.scrollY);
      }
    }
  }
}
