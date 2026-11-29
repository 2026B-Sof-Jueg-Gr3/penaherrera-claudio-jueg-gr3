// Escenario de fondo de la quebrada (capítulo 1), al estilo de Hollow Knight: muchos planos que
// se mueven a distinta velocidad (parallax) y un primer plano oscuro y desenfocado delante de
// todo, como si la cámara enfocara solo el plano del juego.
//
// Piezas del autor (src/assets/niveles/capitulo1/escenario/), de atrás hacia adelante:
//   00 cielo · 01 montañas · 02 riscos · 03 cascada y rocas · 04 paja y arbustos
//   09 siluetas del primer plano (franja, mata, frailejón, arbusto, paja, polylepis, planta)
//
// Es UN escenario continuo para todo el capítulo: cada sala muestra el tramo que le toca según su
// lugar en el mapa, así al pasar de una sala a otra el fondo sigue. Cuanto más abajo en la
// quebrada, más oscuro y más violeta (las cinco alturas del mapa).
//
// Profundidad: cada plano a su velocidad (sin bruma: el autor los quiere nítidos). Las texturas
// se preparan una vez (texturas «-bruma», sin cubrir, y «-sombra» del primer plano).

const FILES = import.meta.glob('../../assets/niveles/capitulo1/escenario/*.{png,webp}', { eager: true, query: '?url', import: 'default' });
const key = (name) => `esc:${name}`;
const fileOf = (name) => Object.entries(FILES).find(([p]) => p.split('/').pop().replace(/\.\w+$/, '') === name)?.[1];

/** ¿Llegó el escenario? (si falta el cielo o las montañas, la sala sigue con su fondo de antes) */
export const hasScenery = () => Boolean(fileOf('00_cielo') && fileOf('01_montanas'));

/**
 * Archivos de la carpeta que no son imágenes (09_arbusto.webp trae un ZIP de 17 MB, no un webp):
 * no se cargan, así no fallan en cada sala.
 */
const NO_IMAGEN = new Set(['09_arbusto']);

export function preloadScenery(scene) {
  for (const p of Object.keys(FILES)) {
    const name = p.split('/').pop().replace(/\.\w+$/, '');
    if (NO_IMAGEN.has(name)) continue;
    if (!scene.textures.exists(key(name))) scene.load.image(key(name), FILES[p]);
  }
}

// Oscuridad de cada altura del mapa (fila): del borde con luz al lecho en penumbra.
// (Con un velo violeta de base: las pinturas son de día y el cielo del capítulo es de crepúsculo.)
const ROW_TINT = [0xffffff, 0xd6cef4, 0xbab0e4, 0xa49cd6, 0x857db6];

/**
 * Los planos del fondo. f: factor de cámara · s: escala · base: dónde queda el pie del dibujo en
 * la pantalla (con la cámara abajo de la sala) · bruma: [color, cuánto] · cada: separación entre
 * copias (en anchos del dibujo; > 1 deja huecos) · piezas: se alternan.
 */
const PLANES = [
  // Sin bruma ni bandas de niebla: el autor quiere los planos nítidos (2026-11-28).
  // Las montañas traen la lejanía pintada pálida (lavanda): se les sube el contraste y el color.
  { piezas: ['01_montanas'], f: 0.06, s: 1.0, base: 840, bruma: null, cada: 1, realce: 'contrast(1.28) saturate(1.35)' },
  { piezas: ['02_riscos'], f: 0.18, s: 0.7, base: 900, bruma: null, cada: 1 }, // llega al borde de su imagen: continua, en espejo
  { piezas: ['03_cascada', '03_rocas'], f: 0.4, s: 0.48, base: 935, bruma: null, cada: 1.6 },
  { piezas: ['04_paja', '04_arbustos', '03_rocas'], f: 0.68, s: 0.34, base: 990, bruma: null, cada: 1.7 },
];

/** Las siluetas del primer plano: color casi negro índigo y desenfoque (más cerca, más borroso). */
const SOMBRA = '#0b0918';
const FRENTE = {
  // La franja apenas asoma por el borde de abajo; las plantas sueltas, de a una, a los lados.
  // La franja: una sola imagen repetida en espejo, copia junto a copia (sin cortes).
  franja: { pieza: '09_franja', f: 1.25, s: 0.55, blur: 4, base: 1130 },
  sueltas: { piezas: ['09_frailejon', '09_paja', '09_mata', '09_planta', '09_polylepis'], f: 1.45, s: 0.34, blur: 9, cada: 1500 },
};

// ---------------------------------------------------------------- texturas preparadas

/**
 * Borra el fondo casi invisible que traen algunas imágenes (alfa muy bajo en todo el lienzo): al
 * teñir o cubrir de bruma se volvía un rectángulo visible.
 */
function clearFaint(ctx, w, h, below) {
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < below) px[i] = 0;
  ctx.putImageData(data, 0, 0);
}

/** Copia del dibujo cubierta de bruma (solo donde hay dibujo: lo lejano se aclara y se apaga). */
function hazed(scene, name, bruma, realce = '') {
  const [color, amount] = bruma ?? ['#000', 0];
  const out = `${key(name)}-bruma${amount}${realce ? '-realce' : ''}`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(key(name)).getSourceImage();
  const canvas = scene.textures.createCanvas(out, src.width, src.height);
  const ctx = canvas.getContext();
  if (realce) ctx.filter = realce; // más contraste y color: la lejanía deja de verse borrosa
  ctx.drawImage(src, 0, 0);
  ctx.filter = 'none';
  clearFaint(ctx, src.width, src.height, 24);
  if (amount > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = amount;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, src.width, src.height);
  }
  canvas.refresh();
  return out;
}

/**
 * Silueta del primer plano: teñida de sombra y desenfocada (con margen para que el borroso no se
 * corte). `seamless`: para la franja que se repite en espejo; se desenfoca con sus copias espejadas
 * a los lados y sin margen a lo ancho, así copia con copia empalman sin corte ni costura.
 */
function shadowed(scene, name, blur, seamless = false) {
  if (!scene.textures.exists(key(name))) return key(name);
  const out = `${key(name)}-sombra${blur}${seamless ? '-continua' : ''}`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(key(name)).getSourceImage();
  const pad = blur * 3;
  const tint = document.createElement('canvas');
  tint.width = src.width;
  tint.height = src.height;
  const t = tint.getContext('2d');
  t.drawImage(src, 0, 0);
  clearFaint(t, src.width, src.height, 60);
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = SOMBRA;
  t.fillRect(0, 0, src.width, src.height);
  const padX = seamless ? 0 : pad;
  const canvas = scene.textures.createCanvas(out, src.width + padX * 2, src.height + pad * 2);
  const ctx = canvas.getContext();
  ctx.filter = `blur(${blur}px)`;
  ctx.drawImage(tint, padX, pad);
  if (seamless) {
    // Las copias espejadas a cada lado: el borroso del borde sale igual que el de la copia vecina.
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir < 0 ? 0 : src.width * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(tint, 0, pad);
      ctx.restore();
    }
  }
  canvas.refresh();
  return out;
}

/** Banda de niebla: lavanda en el medio, transparente arriba y abajo. */
function mistBand(scene) {
  const out = 'esc:niebla-banda';
  if (scene.textures.exists(out)) return out;
  const canvas = scene.textures.createCanvas(out, 16, 256);
  const ctx = canvas.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgba(176,166,226,0)');
  g.addColorStop(0.55, 'rgba(176,166,226,0.55)');
  g.addColorStop(1, 'rgba(176,166,226,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  canvas.refresh();
  return out;
}

// ---------------------------------------------------------------- armado

/** Mezcla dos colores 0xRRGGBB (multiplicados, como hace el tinte). */
const multiply = (a, b) => {
  const c = (shift) => Math.round((((a >> shift) & 255) * ((b >> shift) & 255)) / 255);
  return (c(16) << 16) | (c(8) << 8) | c(0);
};

/**
 * Arma el escenario de una sala. `depths`: { fondo, frente } (profundidades de la escena).
 * Devuelve true si lo armó.
 */
export function buildScenery(scene, room, depths) {
  if (!hasScenery() || !scene.textures.exists(key('00_cielo'))) return false;
  const { w, h, map } = room;
  const W = 1920;
  const H = 1080;
  const rowTint = ROW_TINT[map.row] ?? ROW_TINT[0];
  // Lugar de la sala en el escenario continuo (en píxeles del mapa).
  const globalX = map.col * 3840;
  const climb = Math.max(0, h - H); // cuánto sube la cámara en la sala

  // En vertical el fondo casi no se mueve (como en Hollow Knight): queda encuadrado en la pantalla
  // y solo se desliza un poco al subir o bajar. Se ancla con la cámara a media sala.
  const fy = (f) => f * 0.12;
  const worldY = (base, f) => base + (climb / 2) * fy(f);

  // Cielo: cubre todo el recorrido, casi quieto.
  const sky = scene.add.image(0, 0, key('00_cielo')).setOrigin(0).setScrollFactor(0.02, 0).setDepth(depths.fondo);
  const needSky = Math.max((W + (w - W) * 0.02) / sky.width, H / sky.height) * 1.02;
  sky.setScale(needSky).setTint(multiply(0xffffff, rowTint));

  // Planos del fondo, del más lejano al más cercano.
  PLANES.forEach((plane, i) => {
    const depth = depths.fondo + 0.1 + i * 0.1;
    const tint = multiply(0xffffff, rowTint);
    const sample = scene.textures.get(key(plane.piezas[0])).getSourceImage();
    const tileW = sample.width * plane.s;
    const step = tileW * plane.cada;
    const need = W + (w - W) * plane.f;
    // Empieza donde le toca en el escenario continuo (así las salas vecinas encajan).
    const offset = (globalX * plane.f) % step;
    const y = worldY(plane.base, plane.f);
    let n = Math.floor((globalX * plane.f) / step);
    for (let x = -offset - step; x < need + step; x += step, n += 1) {
      const name = plane.piezas[((n % plane.piezas.length) + plane.piezas.length) % plane.piezas.length];
      const tex = hazed(scene, name, plane.bruma, plane.realce);
      scene.add
        .image(x, y, tex)
        .setOrigin(0, 1)
        .setScale(plane.s)
        .setFlipX(n % 2 === 1)
        .setScrollFactor(plane.f, fy(plane.f))
        .setTint(tint)
        .setDepth(depth);
    }
    // Banda de niebla al pie del plano: separa este plano del siguiente.
    if (plane.niebla) {
      scene.add
        .image(-200, worldY(plane.niebla, plane.f), mistBand(scene))
        .setOrigin(0, 0.5)
        .setDisplaySize(need + 400, 260)
        .setScrollFactor(plane.f, fy(plane.f))
        .setAlpha(0.85)
        .setTint(tint)
        .setDepth(depth + 0.05);
    }
  });

  // Bruma al pie de la pantalla, fija: donde los planos dejan huecos (en los pozos, entre repisas)
  // no se ve el cielo por debajo, sino la quebrada que se pierde en la niebla.
  // (Degradado dibujado, no una textura estirada: así no queda una raya en su borde de arriba.)
  const mist = scene.add.graphics().setScrollFactor(0).setDepth(depths.fondo + 0.5).setVisible(climb > 0);
  const c1 = multiply(0x463a80, rowTint);
  const c2 = multiply(0x261e4e, rowTint);
  mist.fillGradientStyle(c1, c1, c1, c1, 0, 0, 0.55, 0.55).fillRect(0, H - 420, W, 190);
  mist.fillGradientStyle(c1, c1, c2, c2, 0.55, 0.55, 0.95, 0.95).fillRect(0, H - 230, W, 230);

  buildForeground(scene, room, depths.frente);
  return true;
}

/**
 * Primer plano (como en Hollow Knight): siluetas oscuras y borrosas que pasan delante de la cámara
 * más rápido que el juego. `franja`: la banda de matas al pie de la pantalla (las salas cuyo kit
 * ya trae su propio primer plano llevan solo las plantas sueltas). En las salas altas se repiten a
 * cada altura de pantalla, para que siempre haya algo cerca.
 */
export function buildForeground(scene, room, depth, { franja = true } = {}) {
  if (!hasScenery() || !scene.textures.exists(key('09_franja'))) return;
  const { w, map } = room;
  const W = 1920;
  const H = 1080;
  const globalX = map.col * 3840;
  const fr = FRENTE.franja;
  const su = FRENTE.sueltas;
  // Pegadas al borde de abajo de la PANTALLA (factor vertical 0): en ninguna sala suben a media
  // pantalla ni quedan flotando; en lo ancho pasan más rápido que el juego (parallax).
  if (franja) {
    const tex = shadowed(scene, fr.pieza, fr.blur, true);
    const tileW = scene.textures.get(tex).getSourceImage().width * fr.s;
    const needF = W + (w - W) * fr.f;
    const start = -(((globalX * fr.f) % (tileW * 2)) + tileW * 2);
    for (let x = start, n = 0; x < needF + tileW; x += tileW, n += 1) {
      scene.add.image(x, fr.base, tex).setOrigin(0, 1).setScale(fr.s).setFlipX(n % 2 === 1).setScrollFactor(fr.f, 0).setDepth(depth);
    }
  }
  // Plantas sueltas, más cerca y más borrosas, asomando por abajo (solo la copa y las hojas).
  const needS = W + (w - W) * su.f;
  for (let x = 80 + (globalX % 400), n = Math.round(globalX / 700); x < needS; x += su.cada, n += 1) {
    const name = su.piezas[n % su.piezas.length];
    const tex = shadowed(scene, name, su.blur);
    const big = name === '09_polylepis' ? 1.25 : name === '09_mata' ? 0.6 : 1;
    scene.add
      .image(x, H + 150, tex)
      .setOrigin(0.5, 1)
      .setScale(su.s * big * (0.85 + ((n * 37) % 30) / 100))
      .setFlipX(n % 2 === 0)
      .setScrollFactor(su.f, 0)
      .setDepth(depth + 0.1);
  }
}

/** Silueta en sombra y desenfocada de una pieza del escenario (para el primer plano de otras salas). */
export const frontShadow = (scene, name, blur) => shadowed(scene, name, blur);
