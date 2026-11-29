// Kit «Quebrada alta» del autor (src/assets/niveles/capitulo1/salas_01_03/, ver su LEEME):
// arte propio de las salas 01 (Entrada), 02 (Puente de raíces) y 03 (Mirador, con el mismo kit), armado como la panorámica
// aprobada (06_referencias). Las dos salas son un solo escenario: Sala 01 desde x = 0 y Sala 02
// desde x = 3840 del mundo; los planos del fondo se calculan con la x global de la cámara, así
// al pasar de una a otra el fondo no salta.
//
// Fondo armado como la referencia del autor (06_referencias/referencia_salas_01_02.webp):
//   cielo con nubes 0 · cordillera lejana 0.04 · volcán 0.06 · niebla · cordillera media 0.12 ·
//   niebla · laderas doradas 0.42 · acantilados del fondo de la quebrada 0.82 · niebla de la
//   quebrada (detrás del juego) · juego 1 · niebla delante de los pies de los acantilados ·
//   primer plano 1.12. Árboles y plantas del nivel 0 ambientan las rocas, sin amontonar.
//
// El plano del juego se arma con piezas sueltas, a su tamaño (nunca estiradas), sobre la colisión
// de quebrada.js (que coincide con 05_montaje/guia_colisiones.csv): cornisas en las superficies,
// bordes en las esquinas al aire, el hueco de combate, la roca flotante, el puente de tres tramos,
// las espinas, las raíces atravesables y los detalles (pajonal, flora, líquenes, grietas, agua).

import { pieceTexture } from './Parallax.js';
import { frontShadow } from './EscenarioQuebrada.js';
import nivel00 from '../data/levels/nivel00.js';

const BASE = '../../assets/niveles/capitulo1/salas_01_03/';
const FILES = import.meta.glob('../../assets/niveles/capitulo1/salas_01_03/0[1-4]_*/*.{png,webp}', { eager: true, query: '?url', import: 'default' });
const k = (name) => `alta:${name}`;
/** Nombre de un archivo sin carpeta ni extensión (.png o .webp). */
const baseName = (p) => p.split('/').pop().replace(/\.\w+$/, '');
const url = (name) => Object.entries(FILES).find(([p]) => baseName(p) === name)?.[1];

/** Salas que se visten con este kit y su x en el mundo común. */
const ROOMS = { '01': 0, '02': 3840, '03': 7680 };

export const usesAltaKit = (id) => id in ROOMS && Boolean(url('01_cielo') && url('cornisa'));

export function preloadAltaKit(scene) {
  for (const p of Object.keys(FILES)) {
    const name = baseName(p);
    if (!scene.textures.exists(k(name))) scene.load.image(k(name), FILES[p]);
  }
}

/**
 * Medidas de las piezas (en píxeles de su PNG, medidas sobre el dibujo):
 *   pisa  fila donde apoyan los pies: el medio de la franja ocre del sendero (el dibujo está en
 *         perspectiva: el borde de arriba es el fondo del sendero; apoyar ahí hacía flotar a Inti)
 *   x0/x1 primera y última columna con dibujo
 */
const P = {
  cornisa: { pisa: 76, x0: 6, x1: 480 },
  hueco_combate: { pisa: 74, x0: 6, x1: 482 },
  borde_izquierdo: { pisa: 70, x0: 6, x1: 420 },
  borde_derecho: { pisa: 60, x0: 6, x1: 384 },
  roca_flotante: { pisa: 62, x0: 6, x1: 236 },
  puente_izquierdo: { pisa: 58, x0: 6, x1: 460 },
  puente_central: { pisa: 24, x0: 6, x1: 418 },
  puente_derecho: { pisa: 60, x0: 6, x1: 458 },
  raiz_atravesable: { pisa: 46, x0: 6, x1: 332 },
  espinas: { pisa: 40, x0: 8, x1: 468 },
};

/** Dibujo de lo que se recoge o se rompe en estas salas: { pieza, ancho en pantalla, pie (fila) }. */
export const ALTA_ITEMS = {
  piedras: { name: 'piedra_coleccionable', w: 56, pie: 256, cw: 0.96 }, // cw: parte del ancho con dibujo
  'una papa': { name: 'papa', w: 46, pie: 356, cw: 0.5 },
  Chuquiragua: { name: 'chuquiragua', w: 70, pie: 390, cw: 0.63 },
};
export const ALTA_BREAK = { planta: { name: 'planta_rompible', w: 104, pie: 330 } };
export const altaKey = k;

// ---------------------------------------------------------------- armado

/**
 * Viste la sala con el kit. `D`: profundidades de la escena { BG, ROCK, LEDGE, PLAYER }.
 * Devuelve true si la armó (si falta el kit, la sala sigue con su arte anterior).
 */
export function buildAltaRoom(scene, roomId, room, D) {
  if (!usesAltaKit(roomId) || !scene.textures.exists(k('cornisa'))) return false;
  const gx = ROOMS[roomId];
  const add = (name, x, y, depth, origin = [0, 0]) => scene.add.image(x, y, k(name)).setOrigin(...origin).setDepth(depth);
  buildBackdrop(scene, room, gx, D);
  buildGround(scene, room, add, D);
  buildDetails(scene, room, add, D);
  return true;
}

/** Banda de niebla suave (lavanda), hecha a mano con manchas difusas; se repite a lo ancho. */
function fogTexture(scene) {
  const key = 'alta:niebla-suave';
  if (scene.textures.exists(key)) return key;
  const W = 2048;
  const H = 256;
  const canvas = scene.textures.createCanvas(key, W, H);
  const ctx = canvas.getContext();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i += 1) {
    const x = rnd() * W;
    const y = H * (0.4 + rnd() * 0.2);
    const r = 50 + rnd() * 80;
    // Cada mancha se dibuja también a ±W para que la banda empalme consigo misma.
    for (const dx of [-W, 0, W]) {
      const g = ctx.createRadialGradient(x + dx, y, 0, x + dx, y, r);
      g.addColorStop(0, 'rgba(214,206,246,0.42)');
      g.addColorStop(1, 'rgba(214,206,246,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x + dx - r, y - r, r * 2, r * 2);
    }
  }
  // Arriba y abajo se desvanece del todo: la banda no tiene bordes rectos.
  const mask = ctx.createLinearGradient(0, 0, 0, H);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.3, 'rgba(0,0,0,1)');
  mask.addColorStop(0.7, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, W, H);
  canvas.refresh();
  return key;
}

/**
 * Copia de una pieza cuyo último tramo (`desde`: fracción del alto) se desvanece: en las salas 04
 * y 05 el pie de cornisas y columnas se funde con la roca que sigue debajo, sin recorte recto.
 */
function fadeBottom(scene, tex, desde = 0.62) {
  const out = `${tex}-fundida`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(tex).getSourceImage();
  const canvas = scene.textures.createCanvas(out, src.width, src.height);
  const ctx = canvas.getContext();
  ctx.drawImage(src, 0, 0);
  const g = ctx.createLinearGradient(0, src.height * desde, 0, src.height);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, src.width, src.height);
  canvas.refresh();
  return out;
}

/**
 * Copia de una pieza con los bordes difuminados (arriba un 35 %, a los lados un 14 %): las piezas
 * de pared, repetidas y encimadas, se funden unas con otras sin uniones a la vista.
 */
function feathered(scene, tex) {
  const out = `${tex}-difuminada`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(tex).getSourceImage();
  const canvas = scene.textures.createCanvas(out, src.width, src.height);
  const ctx = canvas.getContext();
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'destination-in';
  const v = ctx.createLinearGradient(0, 0, 0, src.height);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.35, 'rgba(0,0,0,1)');
  v.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, src.width, src.height);
  const hz = ctx.createLinearGradient(0, 0, src.width, 0);
  hz.addColorStop(0, 'rgba(0,0,0,0)');
  hz.addColorStop(0.14, 'rgba(0,0,0,1)');
  hz.addColorStop(0.86, 'rgba(0,0,0,1)');
  hz.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hz;
  ctx.fillRect(0, 0, src.width, src.height);
  canvas.refresh();
  return out;
}

/** Un pedazo (filas y columnas) de una hoja, guardado como textura propia. */
function sheetPiece(scene, name, [sx, sy, sw, sh]) {
  const key = k(`${name}-${sx}-${sy}`);
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(k(name)).getSourceImage();
  const canvas = scene.textures.createCanvas(key, sw, sh);
  canvas.getContext().drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
  canvas.refresh();
  return key;
}

/** Los planos del fondo, continuos entre las salas (x global de la cámara). */
function buildBackdrop(scene, room, gx, D) {
  const W = 1920;
  const { w } = room;
  const has = (n) => scene.textures.exists(k(n));
  // Cielo con nubes: quieto, cubre la pantalla.
  const sky = scene.add.image(0, 0, k(has('00_cielo_nubes') ? '00_cielo_nubes' : '01_cielo')).setOrigin(0).setScrollFactor(0).setDepth(D.BG);
  sky.setScale(Math.max(W / sky.width, 1080 / sky.height));

  /** Una textura repetida en espejo a lo ancho, alineada al mundo común (factor f). */
  const strip = (key, f, s, bottom, depth, { alpha = 1, tint = 0xffffff, origin = 1, mirror = true } = {}) => {
    const tex = scene.textures.get(key).getSourceImage();
    const tile = tex.width * s;
    const need = W + (w - W) * f;
    const shift = (gx * f) % (tile * 2);
    let n = Math.floor((gx * f) / tile);
    const out = [];
    for (let x = -shift - tile * 2; x < need + tile; x += tile, n += 1) {
      out.push(
        scene.add
          .image(x, bottom, key)
          .setOrigin(0, origin)
          .setScale(s)
          .setFlipX(mirror && ((n % 2) + 2) % 2 === 1)
          .setScrollFactor(f, 0)
          .setAlpha(alpha)
          .setTint(tint)
          .setDepth(depth),
      );
    }
    return out;
  };
  /** Banda de niebla a la altura `y` (centro), que se desliza despacio. */
  const fog = (f, y, height, depth, alpha) => {
    const key = fogTexture(scene);
    const s = height / 256;
    // (Sin espejo: la textura ya empalma consigo misma.) Escala pareja en ancho y alto.
    const parts = strip(key, f, s, y, depth, { alpha, origin: 0.5, mirror: false });
    scene.tweens.add({ targets: parts, x: '+=60', duration: 14000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  };

  // El valle en niebla: de la línea de las cordilleras hacia abajo, un degradado lavanda fijo.
  // Así, donde ningún plano tapa, se ve la quebrada perdida en la niebla (como en la referencia)
  // y nunca el azul del cielo.
  const valle = scene.add.graphics().setScrollFactor(0).setDepth(D.BG + 0.01);
  valle.fillGradientStyle(0xa9a3dc, 0xa9a3dc, 0xc9c2ee, 0xc9c2ee, 0, 0, 1, 1).fillRect(0, 430, W, 220);
  valle.fillStyle(0xc9c2ee, 1).fillRect(0, 650, W, 430);
  if (has('01_cordilleras_hoja')) {
    // La hoja trae tres franjas: cordillera lejana (filas 56–144), el volcán (222–414) y la
    // cordillera media (482–613). Se recorta cada una y se pone a su distancia.
    const lejana = sheetPiece(scene, '01_cordilleras_hoja', [20, 50, 1960, 100]);
    const volcan = sheetPiece(scene, '01_cordilleras_hoja', [120, 214, 1760, 204]);
    const media = sheetPiece(scene, '01_cordilleras_hoja', [20, 476, 1960, 140]);
    strip(lejana, 0.04, 1.1, 470, D.BG + 0.05, { tint: 0xd8d4f4 });
    // Un solo volcán, al centro del recorrido de las tres salas.
    const v = scene.add.image(0, 500, volcan).setOrigin(0.5, 1).setScale(1.45).setScrollFactor(0.06, 0).setDepth(D.BG + 0.1);
    v.x = 960 + 5760 * 0.06 - gx * 0.06;
    fog(0.05, 480, 120, D.BG + 0.12, 0.9);
    strip(media, 0.12, 1.2, 600, D.BG + 0.15);
    fog(0.1, 590, 150, D.BG + 0.18, 0.95);
  }
  // Lomas doradas y riscos (01_montanas, 02_riscos) entre la cordillera y las laderas.
  if (has('01_montanas')) strip(k('01_montanas'), 0.22, 0.8, 760, D.BG + 0.2, { tint: 0xe6e0f6 });
  fog(0.2, 700, 160, D.BG + 0.22, 0.8);
  if (has('02_riscos')) strip(k('02_riscos'), 0.32, 0.62, 860, D.BG + 0.25, { tint: 0xece6f8 });
  // Laderas doradas de la quebrada (con su cascada), más cerca.
  strip(k('05_laderas_quebrada'), 0.42, 1.15, 1010, D.BG + 0.3);
  // Rocas, paja y arbustos sueltos al pie de las laderas.
  {
    const f = 0.6;
    const need = W + (w - W) * f;
    const names = ['03_rocas', '04_paja', '04_arbustos'].filter(has);
    const step = 760;
    let n = Math.floor((gx * f) / step);
    for (let x = -((gx * f) % step); names.length && x < need + step; x += step, n += 1) {
      const name = names[((n % names.length) + names.length) % names.length];
      scene.add.image(x, 990, k(name)).setOrigin(0.5, 1).setScale(0.36 + ((n * 37) % 10) / 100).setFlipX(n % 2 === 0).setScrollFactor(f, 0).setDepth(D.BG + 0.31);
    }
  }
  fog(0.4, 880, 220, D.BG + 0.32, 0.9);
  // (Sin acantilados de fondo: sus cimas parejas se leían como plataformas donde pararse.)
  fog(0.85, 1000, 260, D.BG + 0.45, 1);
  // Lecho de la quebrada: rocas y pajonal del mismo kit (08_primer_plano) detrás de las rocas del
  // juego, en dos filas cruzadas. Rellena los huecos de abajo entre las rocas, que se veían como
  // espacios en blanco (la niebla lavanda sola).
  if (has('08_primer_plano')) {
    const front = strip(k('08_primer_plano'), 1, 1, 1150, D.ROCK - 0.45, { tint: 0x9d94c8 });
    // La fila de atrás, media pieza corrida respecto de la de adelante: sus rocas altas (los
    // costados de cada pieza) quedan justo en el bajo del medio de la otra.
    for (const img of front) {
      scene.add.image(img.x + img.displayWidth / 2, 1105, img.texture.key).setOrigin(0, 1).setScale(1)
        .setFlipX(!img.flipX).setScrollFactor(1, 0).setTint(0x8178ad).setDepth(D.ROCK - 0.5);
    }
  }
  // Niebla delante del pie de las rocas del juego (por detrás de Inti): las rocas se pierden en la
  // quebrada, sin que se vea dónde terminan.
  // (Tenue y muy abajo: espesa, se leía como espacios en blanco entre las rocas.)
  fog(1, 1140, 200, D.ROCK + 0.6, 0.18);
  // Primer plano: rocas y pajonal que enmarcan abajo, delante de todo.
  // (Más abajo: solo asoman sus puntas y no tapa el puente ni a Inti.)
  strip(k('08_primer_plano'), 1.12, 0.85, 1260, 60);
  // Primera capa del primer plano: plantas en sombra, desenfocadas (escenario del capítulo), que
  // pasan muy cerca de la cámara por las esquinas de abajo.
  const blur = ['09_frailejon', '09_paja', '09_planta', '09_polylepis', '09_arbusto', '09_mata'].filter((n) => scene.textures.exists(`esc:${n}`));
  if (blur.length) {
    const f = 1.45;
    const need = W + (w - W) * f;
    const step = 1300;
    let n = Math.floor((gx * f) / step);
    for (let x = 140 - ((gx * f) % step); x < need + step; x += step, n += 1) {
      const name = blur[((n % blur.length) + blur.length) % blur.length];
      const key = frontShadow(scene, name, 9);
      const big = name === '09_polylepis' ? 1.2 : name === '09_mata' ? 0.6 : 1;
      // Abajo, asomando solo la copa por el borde de la pantalla.
      scene.add.image(x, 1320, key).setOrigin(0.5, 1).setScale(0.3 * big).setFlipX(n % 2 === 0).setScrollFactor(f, 0).setDepth(61);
    }
  }
}

/** El plano del juego: cornisas, bordes, hueco, roca flotante, puente, espinas y raíces. */
/**
 * Solo el suelo del kit (cornisas largas, bordes y columnas) sobre la colisión de otra sala (04 y
 * 05, que conservan su fondo y sus detalles). Devuelve true si lo armó.
 */
export function buildAltaGround(scene, room, D) {
  if (!scene.textures.exists(k('cornisa_larga'))) return false;
  // (Las piezas del suelo, con el pie fundido en la roca de abajo.)
  const add = (name, x, y, depth, origin = [0, 0]) => scene.add.image(x, y, fadeBottom(scene, k(name))).setOrigin(...origin).setDepth(depth);
  buildGround(scene, room, add, D, { soloMasas: true });
  return true;
}

function buildGround(scene, room, add, D, { soloMasas = false } = {}) {
  const { w, h } = room;
  const solids = room.solids.filter((s) => !s.shortcut);
  const isBridge = (s) => s.h <= 45 && s.y + s.h < h && s.y > 800; // los tramos del puente (40 px)
  // Rocas sueltas: delgadas y en el aire, o angostas (≤ 120 px, como la piedra segura entre espinas).
  // (Las angostas que llegan al fondo de la sala son roca firme: llevan su pared, para trepar.)
  const isFloat = (s) => ((s.h <= 45 && s.y + s.h < h) || (s.w <= 120 && s.y + s.h < h - 1)) && !isBridge(s);
  const isPitBed = (s) => s.y >= 1000 && s.h <= 80; // el fondo del hueco o el de las espinas
  // (soloMasas: en salas de otra altura, toda roca que llega al fondo es masa, esté a la altura que esté.)
  const masses = soloMasas
    ? solids.filter((s) => s.y + s.h >= h - 1 && s.h > 45)
    : solids.filter((s) => !isBridge(s) && !isFloat(s) && s.y < 1000);

  // Suelo con las piezas del autor, cada una donde corresponde (sin recortes ni desvanecidos):
  //   cornisa          lo recto, donde se camina
  //   borde izq./der.  las puntas de cada roca que dan al vacío o a un hueco
  //   escalón          donde dos rocas seguidas cambian de altura (≤ 120 px)
  //   hueco de combate solo en el fondo de los huecos
  //   roca flotante    solo las piedras en el aire
  const STEP_MAX = 120;
  const neighbor = (s, side) =>
    masses.find((t) => (side < 0 ? Math.abs(t.x + t.w - s.x) < 3 : Math.abs(s.x + s.w - t.x) < 3));
  // Suelo limpio, sin recortes a la vista ni difuminados. Cada roca es UNA pieza entera del autor,
  // o piezas unidas SOLO por sus cortes rectos (las «plantillas» hechas para empalmar):
  //   rocas sueltas (≤ 720 px)  una columna de acantilado entera (acantilados_hoja), con sus dos
  //                             costados redondeados y la pared que baja a la niebla
  //   rocas largas              borde_izquierdo_largo | cornisa_larga … | borde_derecho_largo,
  //                             juntados corte recto con corte recto (medidos: la roca tiene el
  //                             mismo grosor a los dos lados del corte); contra la pared de la sala
  //                             la cornisa sigue fuera de la pantalla
  // Medidas en px de cada imagen.
  const CL = { key: 'cornisa_larga', w: 1999, top: 199, grosor: 215, pisa: 222 };
  const BI = { key: 'borde_izquierdo_largo', s: 215 / 407, corte: 1531, punta: 38, top: 302 };
  const BD = { key: 'borde_derecho_largo', s: 215 / 424, corte: 0, punta: 1494, top: 314 };
  const COL = {
    ancha: { sx: 716, w: 498, pisa: 54 }, //  la de cima pareja con alero
    angosta: { sx: 1492, w: 318, pisa: 57 }, // la de hongo
  };
  const hasLong = scene.textures.exists(k(CL.key));
  const depthOf = (s) => D.ROCK + (1100 - s.y) * 0.0002; // la más alta, delante
  /** La cornisa larga entera, con el sendero (fila `pisa`) en y. */
  const clAt = (x, y, depth) => add(CL.key, x, y - CL.pisa, depth);
  /** Columna de acantilado entera, del ancho de la roca (+40 de alero). */
  const pillar = (s, x0 = s.x - 20, x1 = s.x + s.w + 20, wall = false) => {
    // (Contra la pared de la sala, la ancha: su cara baja recta, para trepar; la angosta tiene cuello.)
    // (En las salas de terrazas, siempre la ancha: la de hongo, en escalera, se veía flotando.)
    const col = wall || soloMasas || x1 - x0 > 420 ? COL.ancha : COL.angosta;
    let key = sheetPiece(scene, 'acantilados_hoja', [col.sx, 323, col.w, 344]);
    if (soloMasas) key = fadeBottom(scene, key, 0.55); // su pie se funde con la roca de abajo
    const scale = (x1 - x0) / col.w;
    scene.add.image(x0, s.y - col.pisa * scale, key).setOrigin(0, 0).setScale(scale).setDepth(depthOf(s));
  };
  /** Una roca larga, con su borde redondeado donde da al vacío y cornisa entera en lo recto. */
  const longRock = (s, openL, openR) => {
    const depth = depthOf(s);
    const clTop = s.y - CL.pisa + CL.top; // fila del borde de arriba de la cornisa en el mundo
    let x0 = -400; // donde empieza la cornisa
    let x1 = w + 400; // donde termina
    if (openL) {
      const bx = s.x - 30 - BI.punta * BI.s;
      add(BI.key, bx, clTop - BI.top * BI.s, depth + 0.001).setScale(BI.s);
      x0 = bx + BI.corte * BI.s - 1;
    }
    if (openR) {
      const bx = s.x + s.w + 30 - BD.punta * BD.s;
      add(BD.key, bx, clTop - BD.top * BD.s, depth + 0.001).setScale(BD.s);
      x1 = bx + 1;
    }
    if (x1 <= x0) return;
    // Tramos enteros, corte con corte. Si hay borde a la derecha, se tiende de derecha a
    // izquierda (el último tramo cae debajo del borde izquierdo o fuera de la pantalla).
    if (openR) {
      for (let x = x1 - CL.w; x + CL.w > x0; x -= CL.w) clAt(x, s.y, depth);
    } else {
      for (let x = x0; x < x1; x += CL.w) clAt(x, s.y, depth);
    }
  };
  const ledge = (s) => {
    const left = neighbor(s, -1);
    const right = neighbor(s, 1);
    const wallL = s.x <= 2;
    const wallR = s.x + s.w >= w - 2;
    // Al lado de una roca a la misma altura, sigue; con cualquier otra cosa, termina redondeada.
    const contL = wallL || (left && Math.abs(left.y - s.y) <= 4);
    const contR = wallR || (right && Math.abs(right.y - s.y) <= 4);
    if (!contL && !contR && s.w <= 720) pillar(s);
    // Roca angosta pegada a la pared de la sala: una columna que sigue fuera de la pantalla (su
    // pared al hoyo baja entera, para trepar).
    else if (s.w < 320 && wallR && !contL) pillar(s, s.x - 20, w + 260, true);
    else if (s.w < 320 && wallL && !contR) pillar(s, -260, s.x + s.w + 20, true);
    else if (hasLong) longRock(s, !contL, !contR);
  };
  /** Repisa suelta (en el aire): cornisas encadenadas, con su panza de roca abajo. */
  const floating = (s) => {
    const m = P.cornisa;
    const tile = m.x1 - m.x0;
    const n = Math.max(1, Math.ceil((s.w + 20 - tile) / (tile * 0.7)) + 1);
    const step = n > 1 ? (s.w + 20 - tile) / (n - 1) : 0;
    for (let j = 0; j < n; j += 1) add('cornisa', s.x - 10 + j * step - m.x0, s.y - m.pisa, D.ROCK + j * 0.003);
  };
  // (Debajo de cada roca se ve el lecho de rocas del fondo; ya no se apilan cornisas oscuras,
  // que formaban un dibujo en zigzag.)
  if (soloMasas) {
    // Cada roca sigue hasta el fondo de la sala (no queda flotando): la cara de roca de la columna
    // ancha del kit, repetida hacia abajo en espejo, más oscura cuanto más honda (como en Hollow
    // Knight). Sus costados son irregulares: sin bordes rectos.
    const seg = sheetPiece(scene, 'acantilados_hoja', [716, 530, 498, 160]); // solo cara de roca (sin alero ni la fila clara del borde de abajo de la hoja)
    const mix = (a, b, t) => {
      const c = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t);
      return (c(16) << 16) | (c(8) << 8) | c(0);
    };
    for (const s of masses) {
      const x0 = Math.max(-60, s.x - 24);
      const x1 = Math.min(w + 60, s.x + s.w + 24);
      const cols = Math.max(1, Math.round((x1 - x0) / 460));
      const tw = (x1 - x0) / cols;
      const sc = (tw * 1.3) / 498; // se pisan: sus bordes difuminados se funden
      const th = 160 * sc * 0.66; // cada fila se funde sobre el pie de la anterior
      // Base de roca oscura detrás de las filas (más angosta que ellas: sus bordes no se ven), por
      // si entre fila y fila asoma una rendija del fondo.
      scene.add.graphics().setDepth(D.ROCK - 0.45)
        .fillGradientStyle(0x6a5f92, 0x6a5f92, 0x231d38, 0x231d38, 1, 1, 1, 1)
        .fillRect(x0 + 30, s.y + 160, x1 - x0 - 60, Math.min(820, h - s.y - 160))
        .fillStyle(0x231d38, 1)
        .fillRect(x0 + 30, s.y + 980, x1 - x0 - 60, Math.max(0, h - s.y - 980));
      // Oscurecer de arriba abajo en degradado continuo (cada pieza con su tono arriba y abajo):
      // sin bandas por fila.
      const tone = (y) => mix(0xf4f0ff, 0x231d38, Math.min(1, Math.max(0, y - s.y - 120) / 900));
      const soft = feathered(scene, seg);
      for (let y = s.y + 70, row = 0; y < h + 40; y += th, row += 1) {
        const top = tone(y);
        const bottom = tone(y + 160 * sc);
        for (let c = 0; c < cols; c += 1) {
          // Difuminadas y cada fila delante de la anterior, para fundirse sobre su pie (la
          // primera empieza bajo la roca de arriba, que tapa su borde).
          scene.add.image(x0 + c * tw - tw * 0.15, y, soft).setOrigin(0, 0).setScale(sc)
            .setFlipX((c + row) % 2 === 1).setTint(top, top, bottom, bottom).setDepth(D.ROCK - 0.35 + row * 0.001 + c * 0.0001);
        }
      }
    }
  }
  for (const s of masses) ledge(s);
  if (soloMasas) {
    // Sobre cada roca, piedras con líquenes y matas del kit, en las puntas (lejos del medio, donde
    // se pelea): la roca se ve asentada y viva.
    const deco = (name, x, y, width, flip) => {
      if (!scene.textures.exists(k(name))) return;
      const img = scene.add.image(x, y, k(name)).setOrigin(0.5, 0.78).setFlipX(flip).setDepth(D.ROCK + 1.1);
      img.setScale(width / img.width);
    };
    const DECO = [['liquen_verde', 110], ['pajonal', 120], ['grieta_morada', 100], ['flora_morada', 110], ['liquen_ambar', 100]];
    masses.forEach((s, i) => {
      const xa = Math.max(s.x, 40) + 40;
      const xb = Math.min(s.x + s.w, w - 40) - 40;
      if (xb - xa < 60) return;
      const [a, wa] = DECO[i % DECO.length];
      const [b, wb] = DECO[(i + 2) % DECO.length];
      deco(a, xa, s.y + 4, wa, i % 2 === 0);
      if (xb - xa > 220) deco(b, xb, s.y + 4, wb, i % 2 === 1);
    });
    return; // lo demás (puente, espinas, raíces, rocas sueltas) lo pone el kit de la sala
  }

  // Fondo del hueco de combate (el del puente queda para las espinas).
  for (const s of solids.filter(isPitBed)) {
    if (room.spikes?.some((sp) => sp.x <= s.x + 4 && sp.x + sp.w >= s.x + s.w - 4)) continue;
    const m = P.hueco_combate;
    const scale = (s.w + 20) / (m.x1 - m.x0);
    add('hueco_combate', s.x - 10 - m.x0 * scale, s.y - m.pisa * scale, D.ROCK + 0.05).setScale(scale);
  }

  // (Las puntas al vacío las pone `ledge` con los bordes largos del autor.)

  // Rocas sueltas: las anchas (> 300 px), una repisa de cornisas; las demás, la roca flotante.
  for (const s of solids.filter(isFloat)) {
    if (s.w > 300) {
      // Repisa en el aire: la cornisa corta del autor, entera (bordes redondeados a los dos lados).
      const scale = (s.w + 50) / 476;
      add('cornisa', s.x - 25 - 5 * scale, s.y - 72 * scale, depthOf(s)).setScale(scale);
      continue;
    }
    const m = P.roca_flotante;
    const scale = (s.w * 1.2) / (m.x1 - m.x0);
    add('roca_flotante', s.x + s.w / 2, s.y - m.pisa * scale, D.ROCK + 0.3, [0.5, 0]).setScale(scale);
  }

  // Puente de raíces en tramos: el primero nace de la roca (izquierdo), el último llega a la roca
  // (derecho), y en medio el tramo central; entre tramo y tramo quedan los huecos del salto.
  const bridge = solids.filter(isBridge).sort((a, b) => a.x - b.x);
  bridge.forEach((s, i) => {
    const first = i === 0;
    const last = i === bridge.length - 1;
    const c = P.puente_central;
    const tile = c.x1 - c.x0;
    let from = s.x;
    let to = s.x + s.w;
    if (first) {
      const m = P.puente_izquierdo;
      add('puente_izquierdo', s.x - 60 - m.x0, s.y - m.pisa, D.LEDGE - 0.2);
      from = s.x - 60 + (m.x1 - m.x0) - 30;
    }
    if (last) {
      const m = P.puente_derecho;
      add('puente_derecho', s.x + s.w + 60 - m.x1, s.y - m.pisa, D.LEDGE - 0.2);
      to = s.x + s.w + 60 - (m.x1 - m.x0) + 30;
    }
    const n = Math.max(1, Math.ceil((to - from - tile) / (tile * 0.82)) + 1);
    const step = n > 1 ? (to - from - tile) / (n - 1) : 0;
    for (let j = 0; j < n; j += 1) add('puente_central', from + j * step - c.x0, s.y - c.pisa, D.LEDGE - 0.25).setFlipX(j % 2 === 1);
  });

  // Espinas: raíces espinosas a lo largo del fondo del puente.
  // (Las zonas chicas, como las de la 03, llevan las espinas achicadas a su ancho: lo que pincha es
  // justo lo que se ve.)
  for (const sp of room.spikes ?? []) {
    const m = P.espinas;
    const tile = m.x1 - m.x0;
    const sc = Math.min(1, (sp.w + 30) / tile);
    const t = tile * sc;
    const n = Math.max(1, Math.round((sp.w + 30) / (t * 0.85)));
    const step = n > 1 ? (sp.w + 30 - t) / (n - 1) : 0;
    for (let j = 0; j < n; j += 1) {
      add('espinas', sp.x - 15 + j * step - m.x0 * sc, sp.y + sp.h + 6 - 154 * sc, D.ROCK + 0.1).setScale(sc).setFlipX(j % 2 === 1);
    }
  }

  // Raíces atravesables: la raíz corta, al ancho de cada una (como en la panorámica aprobada).
  for (const l of room.ledges ?? []) {
    const m = P.raiz_atravesable;
    const scale = (l.w * 1.18) / (m.x1 - m.x0);
    add('raiz_atravesable', l.x + l.w / 2, l.y - m.pisa * scale, D.LEDGE, [0.5, 0]).setScale(scale).setFlipX(l.x % 3 === 0);
  }
}

/**
 * Detalles: pajonal y flora en las orillas (lejos de donde pisa Inti), líquenes y grietas moradas
 * en las paredes de roca, un hilo de agua en la pared de cada bajada.
 */
function buildDetails(scene, room, add, D) {
  const { w, h } = room;
  const masses = room.solids.filter((s) => !s.shortcut && s.h > 45 && s.y < 1000 && s.y + s.h >= h - 1);
  const deco = (name, x, y, width, depth, flip = false) => {
    const img = scene.add.image(x, y, k(name)).setOrigin(0.5, 0.86).setDepth(depth).setFlipX(flip);
    img.setScale(width / img.width);
    return img;
  };
  // Ambientación con el nivel 0 (sin amontonar): un polylepis detrás de cada roca ancha y, de
  // cada dos, un frailejón en la otra punta. Van detrás de Inti y de lo que se recoge.
  const tree = (ref, x, y, hgt, flip) => {
    const p = pieceTexture(scene, nivel00, ref);
    if (!scene.textures.exists(p.key)) return;
    const img = scene.add.image(x, y + 10, p.key).setOrigin(0.5, 1).setDepth(D.ROCK - 0.2).setFlipX(flip);
    img.setScale(hgt / img.height);
  };
  masses.forEach((s, i) => {
    if (s.w < 420) return;
    const xs = Math.max(s.x, 60);
    const xe = Math.min(s.x + s.w, w - 60);
    tree(i % 2 ? 'arboles.polylepisMediano' : 'arboles.polylepisPequeno', xs + (xe - xs) * 0.72, s.y, i % 2 ? 360 : 260, i % 2 === 0);
    if (i % 2 === 0) tree('pajonal.frailejonMediano', xs + (xe - xs) * 0.22, s.y, 150, false);
  });
  // Sala 03: el envoltorio brillante de los montañistas (pista), con la pieza del kit común.
  if (room.name === 'Mirador' && scene.textures.exists('q1:kit/envoltorio')) {
    const img = scene.add.image(1665, 486, 'q1:kit/envoltorio').setOrigin(0.5, 1).setDepth(D.ROCK + 0.7);
    img.setScale(52 / img.width);
  }
  // (Sin hilos de agua en las bajadas: el autor no los quiere.)
}
