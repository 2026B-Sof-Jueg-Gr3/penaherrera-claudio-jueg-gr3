// Arte por capas de la quebrada (capítulo 1, paso E). Kit del autor «Guagua · Capítulo 1»
// (copia de referencia en docs/arte/kit_capitulo1/).
//
// Carpetas (src/assets/niveles/capitulo1/):
//   compartidas/        fondos por altura que comparten varias salas (A1 cielo … A6 lecho, B1 riscos)
//   salas/sala_XX/      las capas propias de cada sala y su montaje.json (origen, tamaño y
//                       parallax de cada capa, y los objetos con su lugar)
//   kit/                piezas sueltas: bordes curvos, bloques, raíces, objetos, rompibles…
//
// Las 15 salas se arman igual: cada capa en su origen del montaje, con su factor de cámara. La
// colisión sigue saliendo de quebrada.js (calza con el arte: comprobado sala por sala). Si a una
// sala le falta una capa, sigue con bloques.

const BASE = '../../../assets/niveles/capitulo1/';
const FILES = import.meta.glob(['../../../assets/niveles/capitulo1/compartidas/*.png', '../../../assets/niveles/capitulo1/salas/*/*.png', '../../../assets/niveles/capitulo1/kit/*.png'], { eager: true, query: '?url', import: 'default' });
const MONTAJES = import.meta.glob('../../../assets/niveles/capitulo1/salas/*/montaje.json', { eager: true, import: 'default' });

/** Del camino del ZIP del autor al de la carpeta del juego. */
const localPath = (archivo) => archivo.replace(/^capas_compartidas\//, 'compartidas/');
const url = (path) => FILES[BASE + localPath(path)];
/** Clave de textura de un archivo del kit (una sola por archivo, aunque lo usen varias salas). */
export const artKey = (archivo) => `q1:${localPath(archivo).replace(/\.png$/, '')}`;
/** Clave de una pieza del kit por su nombre (p. ej. 'esquina_izquierda'). */
export const kitKey = (name) => artKey(`kit/${name}.png`);

/**
 * Qué es cada capa (por su `nombre` en el montaje): dónde va en profundidad y cómo entra.
 *   fondo/mundo/raices/vegetacion/cortina/frente  →  la profundidad (ver Quebrada.drawRoomArt)
 *   encaje: 'cubrir'     pintura opaca: se escala parejo lo justo para cubrir todo el recorrido
 *           'recorrido'  se achica parejo (no menos de 0.8) para recorrerse de punta a punta
 *           (nada)       en su origen, a escala 1 (calza con la colisión o ya viene a medida)
 *   anim:   el movimiento que pide el montaje
 */
const ROLES = {
  cielo: { depth: 'fondo', encaje: 'cubrir' },
  fondo_de_altura: { depth: 'fondo', encaje: 'cubrir' },
  pared_lejana: { depth: 'fondo', encaje: 'recorrido' },
  riscos_y_polylepis: { depth: 'fondo', encaje: 'recorrido' },
  niebla: { depth: 'fondo' },
  pared_cercana: { depth: 'fondo', encaje: 'recorrido' },
  luz_de_grietas: { depth: 'fondo' },
  terreno: { depth: 'mundo' },
  raices: { depth: 'raices' },
  espinas: { depth: 'raices' },
  agua_y_reflejos: { depth: 'agua' },
  vegetacion: { depth: 'vegetacion' },
  rastros_y_referencias: { depth: 'rastros' },
  cortina_de_agua: { depth: 'cortina' },
  primer_plano: { depth: 'frente' },
};

/** El arte de una sala (capas + objetos del montaje), solo si están todas sus capas. */
export function roomArt(id) {
  const m = MONTAJES[`${BASE}salas/sala_${id}/montaje.json`];
  if (!m || !m.capas.every((c) => url(c.archivo))) return null;
  return {
    layers: m.capas.map((c) => ({
      key: artKey(c.archivo),
      name: c.nombre,
      x: c.origen[0],
      y: c.origen[1],
      w: c.dimensiones[0],
      h: c.dimensiones[1],
      f: c.parallax,
      anim: c.animacion,
      ...(ROLES[c.nombre] ?? { depth: 'fondo' }),
    })),
    // Objetos del montaje: la raíz del atajo (con su dibujo abierto) y los adornos de la historia.
    // Los «de referencia» (pistas de más adelante) no se dibujan todavía.
    objects: (m.objetos ?? []).filter((o) => !o.referencia && url(o.archivo)),
  };
}

/** Carga las capas de la sala y todas las piezas del kit (las ya cargadas no se repiten). */
export function preloadRoomArt(scene, id) {
  const art = roomArt(id);
  // (Las piezas del kit se cargan siempre: las usan también las salas sin montaje, como la 01 y la 02.)
  for (const l of art?.layers ?? []) if (!scene.textures.exists(l.key)) scene.load.image(l.key, url(l.key.slice(3) + '.png'));
  for (const path of Object.keys(FILES)) {
    const rel = path.slice(BASE.length);
    if (!rel.startsWith('kit/')) continue;
    const key = artKey(rel);
    if (!scene.textures.exists(key)) scene.load.image(key, FILES[path]);
  }
}

/** ¿Está cargada esta pieza del kit? */
export const hasKit = (scene, name) => scene.textures.exists(kitKey(name));

/**
 * Medidas de las piezas de borde y bloques (en píxeles de su PNG), tomadas de los dibujos:
 *   musgo  fila donde empieza el musgo de arriba (la línea que se pisa)
 *   cuerpo fila donde termina la roca (abajo)
 *   pata   columna del borde de afuera de la pared que baja (esquinas)
 *   x0/x1  primera y última columna con dibujo
 */
export const EDGES = {
  escalaEsquina: 0.7, // su banda de musgo mide ≈ 44 px y la pintada en el terreno ≈ 30
  izq: { name: 'esquina_izquierda', musgo: 26, pata: 16 },
  der: { name: 'esquina_derecha', musgo: 27, pata: 308 },
  laja: { name: 'bloque_laja', musgo: 41, cuerpo: 83, x0: 6, x1: 388 },
  repisa: { name: 'repisa_corta', musgo: 32, cuerpo: 120, x0: 4, x1: 313 },
  corto: { name: 'bloque_corto', musgo: 40, cuerpo: 165, x0: 5, x1: 266 },
  columna: { name: 'roca_columna_1', musgo: 20, cuerpo: 396, x0: 40, x1: 215 }, // cuerpo ≈ 175 px de ancho
};

/** Dibujo de lo que se recoge (por tipo o por nombre) y su ancho en pantalla. */
export const ITEM_ART = {
  piedras: { name: 'piedras', w: 48 },
  'una papa': { name: 'papa', w: 46 },
  mortiño: { name: 'mortino', w: 46 },
  Chuquiragua: { name: 'arbusto_chuquiragua', w: 64 },
  Valeriana: { name: 'valeriana', w: 64 },
  Ortiga: { name: 'ortiga', w: 60 },
};

/** Dibujo de lo que se rompe: entero y roto. */
export const BREAK_ART = {
  planta: { name: 'arbusto_chuquiragua', broken: 'arbusto_cortado' },
  ramasPiso: { name: 'ramas_piso', broken: 'ramas_piso_rotas' },
  ramasTunel: { name: 'ramas_tunel', broken: 'ramas_tunel_rotas' },
  muro: { name: 'muro_fracturado', broken: 'escombros' },
};

/** Lo que cuelga bajo los techos de roca, para que no terminen en una línea recta. */
export const HANGING = ['colgante_musgo_1', 'colgante_raiz_1', 'colgante_musgo_2', 'colgante_raiz_2', 'colgante_raiz_3'];
