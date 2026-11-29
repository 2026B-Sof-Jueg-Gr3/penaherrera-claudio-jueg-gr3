// Kits de sala del autor (src/assets/niveles/capitulo1/sala_XX/): cada sala trae su
// propuesta, sus piezas y un montaje.json con el lugar exacto de cada pieza. Este módulo lee esos
// montajes (hay tres formatos) y arma la sala tal cual, con su orden y su parallax.
//
//   formato «capas»      salas 04, 05, 07, 08: capas[] con x, y, ancho, alto (px de juego),
//                        espejo_horizontal, parallax_x/y y orden_z (u orden)
//   formato «_juego»     salas 10, 11, 13, 14, 15 (y piezas de la 12): x_juego, y_juego,
//                        ancho_juego, alto_juego y z (montaje fiel, parallax 1)
//   formato «fiel»       sala 09: capas a pantalla completa en un lienzo de 1930 × 815 que se
//                        escala entero al tamaño de la sala
//   sala 12              piezas + dos estados según la raíz del atajo (recogida o bajada)
//   formato «modular»    sala 06 (montaje.json): piezas[] con x, y, ancho, alto, z (Inti en z = 3)
//                        y estado «cerrado» / «abierto» para la raíz del atajo a la sala 12
//
// La colisión sigue saliendo de quebrada.js (los planos de los kits salen de ella). Las cosas que se
// recogen las sigue dibujando el juego (desaparecen al tomarlas); las que se rompen usan la pieza
// del kit y se van al romperse.

const ROOT = '../../assets/niveles/capitulo1/';
const FILES = import.meta.glob('../../assets/niveles/capitulo1/sala_*/**/*.png', { eager: true, query: '?url', import: 'default' });
const MONTAJES = import.meta.glob('../../assets/niveles/capitulo1/sala_*/montaje.json', { eager: true, import: 'default' });

/** Carpeta del kit de cada sala. */
const KITS = {
  '04': 'sala_04',
  '05': 'sala_05',
  '06': 'sala_06',
  '07': 'sala_07',
  '08': 'sala_08',
  '09': 'sala_09',
  '10': 'sala_10',
  '11': 'sala_11',
  '12': 'sala_12',
  '13': 'sala_13',
  '14': 'sala_14',
  '15': 'sala_15',
};

/**
 * Desde qué orden Z una capa va DELANTE de Inti (Inti va en ≈ 45 en los kits). Las capas con
 * parallax mayor que 1 (primer plano) siempre van delante.
 */
// (12: la cascada y sus salpicaduras van detrás de Inti; delante solo la roca del túnel.)
// (06: Inti va en z = 3; delante, el labio de la cueva (5) y el follaje del marco (7).)
const FRONT_Z = { '04': 50, '06': 4, '05': 60, '07': 99, '08': 55, '09': 40, '10': 32, '11': 40, '12': 38, '13': 55, '14': 55, '15': 55 };

/**
 * Las salas cuyo sendero pintado queda más alto que el piso del plano (la guía lo avisa): el
 * montaje se estira apenas en vertical, desde arriba, para que la pisada pintada caiga en el piso.
 */
// (Ya no hace falta: los bloques de quebrada.js se ajustaron al arte. Se deja para otras salas.)
const STRETCH_Y = {};

/** Capas que no se dibujan: lo que se recoge lo dibuja el juego (y lo quita al tomarlo). */
// (ramas_entrada de la 07: colgaban en la esquina de arriba y se veían mal.)
const SKIP = /(^|\/)(piedras|papa|valeriana|ortiga|ramas_entrada)\.png$/;

/**
 * Salas 04 y 05: el suelo se arma con las cornisas y columnas del kit «Quebrada alta»
 * (KitQuebradaAlta.buildAltaGround); del terreno del kit de la sala queda la roca de abajo, en
 * penumbra (de su color arriba a casi negro abajo), como masa de fondo. Valor: el orden Z hasta
 * donde una capa es terreno (lo de más arriba es detalle y va delante del suelo nuevo).
 */
const ALTA_GROUND = { '04': 16, '05': 21 };
/** Capas que el suelo nuevo reemplaza (bordes y perfiles finos de las terrazas de la 05). */
// (04 y 05: las placas lisas del terreno; la roca nueva las reemplaza hasta el fondo.)
const SKIP_ROOM = {
  '04': /02_terreno\/(cornisa|escalon)\.png$/,
  '05': /(borde_[ab]|risco)\.png$|terrazas\//,
};
export const usesAltaGround = (id) => id in ALTA_GROUND;

/** El musgo colgante del kit de la 08 (para las cornisas nuevas de 04 y 05). */
const MUSGO = '06_vegetacion/musgo.png';

/** Capas del primer plano que son siluetas: se difuminan (como en Hollow Knight). */
const SILUETA = /sombra|silueta|frente|primer/;

/** Copia desenfocada de una textura (`blur` en px de pantalla; `w`: ancho con que se muestra). */
function blurredTexture(scene, tex, blur, w) {
  const out = `${tex}-difuso${blur}`;
  if (scene.textures.exists(out)) return out;
  const src = scene.textures.get(tex).getSourceImage();
  const b = Math.max(1, Math.round((blur * src.width) / w));
  const canvas = scene.textures.createCanvas(out, src.width, src.height);
  const ctx = canvas.getContext();
  ctx.filter = `blur(${b}px)`;
  ctx.drawImage(src, 0, 0);
  canvas.refresh();
  return out;
}

/** Capas que son algo que se rompe (se ocultan al romperse). */
const BREAKS = /tapa_quebradiza|barrera/;

/**
 * Ajustes de juego sobre el montaje (sin tocar los archivos del autor):
 *  · 08: el musgo colgante sube a la repisa que lo lleva (en el montaje quedaba debajo, como un
 *    segundo piso partido); su césped queda sobre el borde de la repisa y los flecos cuelgan.
 *  · 06: tres rocas más del mismo kit en la columna del medio, de peldaño entre repisas que el
 *    salto de Inti no alcanza (1561 → 1322, 1322 → 1098 y 1993 → 1812). Sus bloques están en
 *    quebrada.js (repisas a 1460, 1210 y 1925).
 */
const MUSGO_08 = { 342: 290, 615: 570, 1180: 1126, 1463: 1412, 2024: 1970, 2310: 2252, 2576: 2530, 3140: 3098 };
const EXTRA = {
  '06': [
    { archivo: 'piezas/roca.png', x: 850, y: 1421, w: 200, h: 90, z: 0 },
    { archivo: 'piezas/roca.png', x: 862, y: 1171, w: 186, h: 90, z: 0 },
    { archivo: 'piezas/roca.png', x: 845, y: 1886, w: 205, h: 90, z: 0 },
    // La subida a la sala 02 (arriba a la izquierda): la raíz trepable del mismo kit, colgada de la
    // pared sobre la cornisa de 352 (detrás de la cornisa, que tapa su pie).
    { archivo: 'piezas/raiz_trepable.png', x: -20, y: -40, w: 130, h: 420, z: -0.5 },
  ],
};
function adjust(id, out) {
  // 05: el fondo pintado, más chico (como en la 04): lo justo para cubrir el recorrido con su
  // parallax de 0.2 (1920 + 1920·0.2 por 1080 + 1080·0.2), sin agrandarse el doble.
  if (id === '05') for (const l of out) if (l.name === 'fondo') Object.assign(l, { w: 2400, h: 1350 });
  // 07: las espinas sobre la roca de la salida (en el montaje quedaban 30 px en el aire).
  if (id === '07') for (const l of out) if (/espinas\.png$/.test(l.archivo)) l.y = 1968;
  if (id === '08') for (const l of out) if (l.name === 'musgo' && MUSGO_08[l.y] !== undefined) l.y = MUSGO_08[l.y];
  for (const e of EXTRA[id] ?? []) out.push({ flip: false, px: 1, py: 1, name: e.archivo.split('/').pop(), ...e });
  return out;
}

const key = (dir, archivo) => `kit${dir}:${archivo}`;
const url = (dir, archivo) => FILES[`${ROOT}${dir}/${archivo}`];

/**
 * El agua pintada se mueve: las superficies de las pozas brillan y ondulan; la cascada cae (una
 * copia más clara se desliza hacia abajo sobre ella) y su espuma late.
 */
function animateWater(scene, img, l) {
  const n = `${l.name} ${l.archivo}`;
  if (/superficie|reflejo/.test(n)) {
    scene.tweens.add({ targets: img, alpha: { from: 0.7, to: 1 }, duration: 900 + (l.x % 400), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: img, x: img.x + 5, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  } else if (/cuerpo|lecho/.test(n)) {
    scene.tweens.add({ targets: img, alpha: { from: 0.88, to: 1 }, duration: 1600, yoyo: true, repeat: -1 });
  } else if (/cortina/.test(n)) {
    const flow = scene.add.image(img.x, img.y, img.texture.key).setOrigin(0, 0).setDisplaySize(img.displayWidth, img.displayHeight)
      .setScrollFactor(img.scrollFactorX, img.scrollFactorY).setDepth(img.depth + 0.001).setBlendMode('ADD').setAlpha(0.35);
    scene.tweens.add({ targets: flow, y: img.y + 60, alpha: 0, duration: 700, repeat: -1 });
    scene.tweens.add({ targets: img, alpha: { from: 0.85, to: 1 }, duration: 350, yoyo: true, repeat: -1 });
  } else if (/salpicadura|espuma/.test(n)) {
    scene.tweens.add({ targets: img, alpha: { from: 0.6, to: 1 }, scaleY: img.scaleY * 1.15, duration: 300, yoyo: true, repeat: -1 });
  }
}

/** El montaje de la sala (montaje.json), o undefined. */
const montajeOf = (id) => KITS[id] && MONTAJES[`${ROOT}${KITS[id]}/montaje.json`];

/** ¿La sala tiene kit del autor (con su montaje)? */
export const hasRoomKit = (id) => Boolean(montajeOf(id));

/** Lista normalizada de capas: { archivo, x, y, w, h, flip, px, py, z, name, estado? }. */
function layersOf(id) {
  const dir = KITS[id];
  const m = montajeOf(id);
  const out = [];
  const push = (c, extra = {}) => {
    const juego = c.x_juego !== undefined;
    out.push({
      archivo: c.archivo,
      x: juego ? c.x_juego : c.x,
      y: juego ? c.y_juego : c.y,
      w: juego ? c.ancho_juego : c.ancho,
      h: juego ? c.alto_juego : c.alto,
      flip: Boolean(c.espejo_horizontal),
      px: c.parallax_x ?? 1,
      py: c.parallax_y ?? 1,
      z: c.orden_z ?? c.z ?? c.orden ?? 0,
      name: c.elemento ?? c.id ?? c.archivo.split('/').pop(),
      ...extra,
    });
  };
  if (id === '09') {
    // Lienzo de 1930 × 815 escalado entero a la sala.
    const f = m.montaje_fiel;
    const sx = m.lienzo_juego.ancho / f.ancho;
    const sy = m.lienzo_juego.alto / f.alto;
    for (const c of f.capas) out.push({ archivo: c.archivo, x: c.x * sx, y: c.y * sy, w: f.ancho * sx, h: f.alto * sy, flip: false, px: c.parallax_x ?? 1, py: c.parallax_y ?? 1, z: c.z, name: c.archivo.split('/').pop() });
  } else if (id === '12') {
    // Los dos estados de la raíz: lo común va siempre; lo propio de cada estado, con su marca.
    const fiel = m.montaje_fiel;
    const all = new Set([...fiel.raiz_bajada, ...fiel.raiz_recogida]);
    for (const name of all) {
      const inB = fiel.raiz_bajada.includes(name);
      const inR = fiel.raiz_recogida.includes(name);
      push({ ...m.piezas[name], id: name }, inB && inR ? {} : { estado: inB ? 'bajada' : 'recogida' });
    }
  } else if (m.piezas && Array.isArray(m.piezas)) {
    // Formato modular (06): la raíz del atajo cerrada (tapa) o abierta (raíz trepable).
    const ESTADO = { cerrado: 'recogida', abierto: 'bajada' };
    for (const c of m.piezas) push(c, c.estado ? { estado: ESTADO[c.estado] } : {});
  } else {
    for (const c of [...(m.capas ?? []), ...(m.reflejos ?? []), ...(m.lechos ?? [])]) push(c);
  }
  adjust(id, out);
  return out.filter((l) => !SKIP.test(l.archivo) && !SKIP_ROOM[id]?.test(l.archivo) && url(dir, l.archivo)).sort((a, b) => a.z - b.z);
}

export function preloadRoomKit(scene, id) {
  if (!hasRoomKit(id)) return;
  // 04 y 05: el musgo colgante del kit de la 08, para las cornisas nuevas.
  if (usesAltaGround(id) && !scene.textures.exists(key(KITS['08'], MUSGO))) scene.load.image(key(KITS['08'], MUSGO), url(KITS['08'], MUSGO));
  const dir = KITS[id];
  for (const l of layersOf(id)) {
    const k = key(dir, l.archivo);
    if (!scene.textures.exists(k)) scene.load.image(k, url(dir, l.archivo));
  }
}

/**
 * Arma la sala con su kit. D: profundidades de la escena { BG, ROCK, PLAYER }.
 * Devuelve { breaks: [imágenes de lo que se rompe], estados: { bajada: [], recogida: [] } } o null.
 */
export function buildRoomKit(scene, id, D) {
  if (!hasRoomKit(id)) return null;
  const dir = KITS[id];
  const k = STRETCH_Y[id] ?? 1;
  const front = FRONT_Z[id] ?? 50;
  const result = { breaks: [], estados: { bajada: [], recogida: [] }, hasFront: false };
  const groundZ = ALTA_GROUND[id];
  // Parallax en salas altas: cada capa se corre para verse en su lugar del montaje cuando la cámara
  // la encuadra (si no, en la parte baja de una sala de 3240 las siluetas de primer plano quedaban
  // flotando cientos de px más arriba y los árboles lejanos, fuera de su sitio).
  const viewH = scene.cameras.main.height;
  const roomH = scene.room?.h ?? viewH;
  const anchorY = (y, h) => Math.max(0, Math.min(roomH - viewH, y + h / 2 - viewH / 2));
  // (Solo para el primer plano: el fondo lento queda arriba a la izquierda y así cubre siempre.)
  layersOf(id).forEach((l, i) => {
    const tex = key(dir, l.archivo);
    if (!scene.textures.exists(tex)) return;
    const ahead = l.px > 1 || l.z >= front;
    // Detrás de Inti: del fondo (BG) hasta justo antes de Inti; delante: por encima de todo.
    let depth = ahead ? 60 + i * 0.01 : (l.px < 1 ? D.BG : D.ROCK - 1) + i * 0.01;
    // 04 y 05: el terreno del kit, detrás del suelo nuevo; los detalles, delante de él.
    if (groundZ !== undefined && !ahead && l.px >= 1) depth = l.z < groundZ ? D.ROCK - 1 + i * 0.001 : D.ROCK + 0.6 + i * 0.001;
    const silueta = ahead && SILUETA.test(`${l.name} ${l.archivo}`);
    if (silueta) result.hasFront = true;
    const img = scene.add
      .image(l.x, l.y * k + (l.py > 1 ? (l.py - 1) * anchorY(l.y * k, l.h * k) : 0), silueta ? blurredTexture(scene, tex, 7, l.w) : tex)
      .setOrigin(0, 0)
      .setDisplaySize(l.w, l.h * k)
      .setFlipX(l.flip)
      .setScrollFactor(l.px, l.py)
      .setDepth(depth);
    // La roca de abajo en penumbra: de su color arriba a casi negro abajo.
    if (groundZ !== undefined && !ahead && l.px >= 1 && l.z < groundZ && l.h > 200) img.setTint(0xb9b0d8, 0xb9b0d8, 0x1e1830, 0x1e1830);
    if (BREAKS.test(l.name) || BREAKS.test(l.archivo)) result.breaks.push(img);
    animateWater(scene, img, l);
    if (l.estado) result.estados[l.estado].push(img);
  });
  // 04 y 05: musgo colgando del filo de cada roca nueva (sobre su cara, bajo el sendero).
  const musgo = key(KITS['08'], MUSGO);
  if (groundZ !== undefined && scene.textures.exists(musgo) && scene.room) {
    const { w: rw, h: rh } = scene.room;
    for (const s of scene.room.solids.filter((r) => !r.shortcut && r.y + r.h >= rh - 1 && r.h > 45)) {
      const x0 = Math.max(0, s.x + 10);
      const x1 = Math.min(rw, s.x + s.w - 10);
      for (let x = x0, n = 0; x < x1 - 120; x += 520, n += 1) {
        const mw = Math.min(480, x1 - x);
        scene.add.image(x, s.y + 6, musgo).setOrigin(0, 0).setDisplaySize(mw, mw * 0.17).setFlipX(n % 2 === 1).setDepth(D.ROCK + 0.55);
      }
    }
  }
  return result;
}
