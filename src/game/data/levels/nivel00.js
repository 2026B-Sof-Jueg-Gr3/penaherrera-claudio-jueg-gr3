// Nivel 0 · La casa de arriba, armado con el kit de piezas del autor
// (docs/arte/kit_nivel00.md, data/kits/kitNivel00.js), siguiendo el mockup aprobado.
//
// De izquierda a derecha (mecanicas.md §8, lo que se aprende en el nivel 0), 10 240 px:
//   1 La casa (0–1900): corral, casa, fogata. Wayra y Yana.
//   2 La chacra (1900–3400): terrazas, tierra blanda (cavar), piedra para empujar, roca alta (trepar).
//   3 La quebrada (3400–3900): cascada y piedras de paso.
//   4 El filo del bosque (3900–5100): polylepis; el árbol que de noche parece un gigante.
//   5 Las lajas (5100–6300): escalera de lajas hasta una segunda roca para trepar, y bajada.
//   6 El puente (6300–7200): puente de cuerda sobre otra quebrada.
//   7 El pajonal (7200–8600): plantas, otra tierra blanda, y una roca alta que solo se sube
//     empujando la piedra hasta ella.
//   8 El mirador (8600–10240): lajas hasta un mirador, una segunda fogata y el bosque al final.
//
// Medidas en píxeles del mundo (pantalla de 1920 × 1080, Inti = 120 px de alto).
// Reglas (mecanicas.md §7): desnivel ≤ 180 px se salta; más alto, se trepa o se busca ayuda.
// Cada pieza se coloca por su base (x = centro, y = línea donde se apoya) y su altura en
// pantalla `h` (o su escala `s`). En las capas de fondo, x está en el espacio de esa capa.

import { DAYS } from '../stories/nivel00Dias.js';

const GROUND_Y = 820;
const WIDTH = 10900; // con el tramo final: la barrera de raíces bajo el árbol inclinado

/** Creeks: el agua y su lecho, entre dos tramos de suelo. */
const CREEKS = [
  { from: 3420, to: 3900, waterY: 870, bedY: 960 },
  { from: 6600, to: 7000, waterY: 915, bedY: 990 }, // bajo el puente: el agua más abajo que las tablas
];

/** Tramos de suelo: lo que no es quebrada. */
const SEGMENTS = [
  { from: 0, to: CREEKS[0].from },
  { from: CREEKS[0].to, to: CREEKS[1].from },
  { from: CREEKS[1].to, to: WIDTH },
];

/**
 * Lejanía repetida: un patrón de piezas de fondo que se repite cada `every` px de su capa,
 * cambiando el volteo para que no se note la repetición.
 */
function repeatPattern(pattern, { layer, from, to, every, y }) {
  const pieces = [];
  for (let base = from, round = 0; base < to; base += every, round += 1) {
    pattern.forEach(([f, dx, h], i) => {
      const x = base + dx;
      if (x < to) pieces.push({ f, layer, x, y, h, flip: (i + round) % 2 === 1 });
    });
  }
  return pieces;
}

export default {
  id: 0,
  name: 'La casa de arriba',

  /** Los días con la abuelita (Fase 7). Al terminar el último, el nivel termina. */
  days: DAYS,

  /**
   * Al terminar: la narrativa «Las malas lunas» (la muerte de la abuelita, los lobos, la fiebre y
   * los monstruos que se llevan a Killa) y después el nivel 1. Inti lleva el azadón, piedras y
   * las plantas que juntó en el bosque para Killa.
   */
  after: {
    story: 'malasLunas',
    level: 1,
    inventory: { azadon: true, piedras: 3, plantas: { Chuquiragua: 1, Valeriana: 1, Ortiga: 1 } },
  },
  kit: 'nivel00',
  width: WIDTH,
  groundY: GROUND_Y,
  start: { x: 380 },

  /** Pinturas lejanas, repetidas en espejo a lo largo del nivel. `bottom`: base del contenido. */
  far: [
    { sheet: 'cieloDia', scroll: 0, cover: true },
    // Panorama (1672 × 941): las cumbres quedan arriba y las lomas bajan detrás de las colinas.
    { sheet: 'montanas', frame: 'todo', scroll: 0.08, s: 1.05, bottom: 1090, repeat: true },
    { sheet: 'colinas', frame: 'todo', scroll: 0.18, s: 1.65, bottom: 850, repeat: true },
  ],

  /**
   * Suelo: la tira continua del autor (v3) repetida a lo ancho de cada tramo. Fila 435 de la
   * tira = suelo firme (groundY); filas 370–460 = pasto, que se redibuja delante de las bases.
   * Si falta la tira, se arma con los bloques de la hoja n0_suelo (escala 0.8).
   */
  ground: {
    strip: 'sueloTira',
    solidRow: 435,
    lip: [370, 460],
    overhang: 60, // en los cortes, la tierra se dibuja 60 px más allá, bajo las orillas
    scale: 0.8,
    segments: SEGMENTS,
  },

  /** Colisiones que no salen de una pieza: el suelo y el lecho de las quebradas. */
  solids: [
    ...SEGMENTS.map(({ from, to }) => ({ x: from, y: GROUND_Y, w: to - from, h: 300 })),
    // Lecho de la primera quebrada: se puede caminar por el agua. La segunda la tapa el puente.
    { x: CREEKS[0].from, y: CREEKS[0].bedY, w: CREEKS[0].to - CREEKS[0].from, h: 160 },
  ],

  /**
   * Luz y clima (systems/Lighting.js). Las posiciones de la ventana, la fogata y la chimenea
   * están medidas sobre las piezas colocadas más abajo.
   */
  lighting: {
    time: 'dia',
    weather: 'despejado',
    saturation: 1, // nivel 0: color pleno (estetica.md §4)
    skies: { atardecer: 'cieloAtardecer', noche: 'cieloNoche' },
    // Ventanas y farol de la casa (medidos sobre su dibujo; solo si está la imagen: needs).
    lights: [
      { kind: 'ventana', x: 997, y: 533, radius: 0.7, needs: 'casa' }, //  ventana de arriba
      { kind: 'ventana', x: 1168, y: 682, radius: 0.8, needs: 'casa' }, // ventana de abajo
      { kind: 'ventana', x: 1225, y: 700, radius: 0.5, needs: 'casa' }, // farol de la puerta
      { id: 'fogata-casa', kind: 'fogata', x: 1800, y: 790, radius: 1.6, on: false },
      { id: 'fogata-mirador', kind: 'fogata', x: 10105, y: 790, radius: 1.6, on: false },
    ],
  },

  /**
   * Cosas que se recogen con Acción (Fase 5). type: piedras · lena · planta (name) · comida.
   * El id evita que reaparezcan después de recogerlas (se guarda).
   */
  pickups: [
    // El azadón de la abuelita, en el suelo junto a la casa (sin él no se cava ni se golpea).
    { id: 'azadon', type: 'azadon', piece: 'azadon.azadon', x: 1380, h: 34 },
    { id: 'lena-casa', type: 'lena', piece: 'interactivos.lena', x: 1910, h: 46 },
    { id: 'piedra-1', type: 'piedras', piece: 'rocas.piedraB', x: 990, h: 26 },
    { id: 'piedra-2', type: 'piedras', piece: 'rocas.piedraC', x: 2700, h: 26 },
    { id: 'piedra-3', type: 'piedras', piece: 'rocas.piedraA', x: 4250, h: 26 },
    { id: 'chuquiragua-1', type: 'planta', name: 'Chuquiragua', piece: 'pajonal.chuquiraguaPequena', x: 2730, h: 70 },
    // Las lajas y el pajonal
    { id: 'piedra-4', type: 'piedras', piece: 'rocas.piedraB', x: 6260, h: 26 },
    { id: 'chuquiragua-2', type: 'planta', name: 'Chuquiragua', piece: 'pajonal.chuquiraguaPequena', x: 7330, h: 70 },
    { id: 'piedra-5', type: 'piedras', piece: 'rocas.piedraC', x: 7480, h: 26 },
    { id: 'chuquiragua-3', type: 'planta', name: 'Chuquiragua', piece: 'pajonal.chuquiraguaPequena', x: 8860, h: 70 },
    // Día 2: la leña del filo del bosque (al atardecer, con la abuelita).
    { id: 'lena-bosque', type: 'lena', piece: 'interactivos.lena', x: 4560, h: 46, fromDay: 2 },
    // Leña para la fogata del mirador (antes de subir)
    { id: 'lena-mirador', type: 'lena', piece: 'interactivos.lena', x: 8930, h: 46 },
  ],

  /** Fogatas: se prenden con leña y luego sirven para descansar y guardar (mecanicas.md §6). */
  fogatas: [
    { id: 'fogata-casa', x: 1800, h: 64, unlit: 'interactivos.fogataApagada', lit: 'interactivos.fogataLista' },
    { id: 'fogata-mirador', x: 10105, h: 64, unlit: 'interactivos.fogataApagada', lit: 'interactivos.fogataLista' },
  ],

  /**
   * "Mirar bien" (Fase 5). En el GDD se aprende en el nivel 1; aquí hay un objeto de prueba:
   * a lo lejos, un árbol que de noche parece un gigante con ojos.
   */
  lens: {
    strength: 1,
    // nightOnly: de día es un árbol más; de noche, con la luna, parece un gigante con ojos.
    pairs: [{ x: 4330, h: 430, real: 'arboles.arbolSolitario', story: 'arboles.arbolSolitario', storyTint: 0x3a2850, storyScale: 1.3, nightOnly: true }],
  },

  /**
   * La abuelita (Mama Tránsito): anda entre la puerta de la casa y la fogata. Con Acción se
   * habla con ella (Fase 7: diálogos completos y las tareas de cada día).
   */
  grandma: { x: 1420, from: 1300, to: 1720 },

  /** Raíces trenzadas que cierran el camino al final: tres golpes de azadón las rompen. */
  barrier: { x: 10300, h: 372, hits: 3, exitX: 10620 }, // bajo la rama del árbol inclinado: la sostiene

  /** Penumbra del bosque al final (desde `from`, se oscurece en `fade` px). */
  darkForest: { from: 9550, fade: 700 },

  /** La chacra: con el azadón dentro de este tramo, Inti afloja la tierra (día 1). */
  chacra: { from: 2010, to: 2630, hits: 3 },

  /** Compañeros: Yana sigue a Inti; Wayra empieza delante del corral. */
  companions: { yana: { x: 290 }, wayra: { x: 760 } },

  /**
   * Tierra blanda donde Yana puede cavar (orden 3). Al cavar cambia a la pieza `dugPiece` y aparece
   * lo que había enterrado. Es también el objetivo del rastro cuando Yana olfatea (orden 1).
   */
  digSpots: [
    // Detrás del corral: la que Yana cava el día 2 (cerca de la casa, donde se aprende la orden).
    { x: 240, h: 44, piece: 'interactivos.tierraBlanda', dugPiece: 'interactivos.tierraCavada', item: 'un choclo olvidado' },
    { x: 2800, h: 44, piece: 'interactivos.tierraBlanda', dugPiece: 'interactivos.tierraCavada', item: 'una papa olvidada' },
    { x: 7640, h: 44, piece: 'interactivos.tierraBlanda', dugPiece: 'interactivos.tierraCavada', item: 'una oca escondida' },
  ],

  /** Piedras que Inti puede empujar (Acción + dirección). x = centro, h = alto en pantalla. */
  pushables: [
    { f: 'interactivos.piedraEmpujar', x: 2900, h: 84 },
    // El pajonal: se empuja hasta la roca alta (rocaA, x 8250) para subirla.
    { f: 'interactivos.piedraEmpujar', x: 7780, h: 84 },
  ],

  /** Quebradas: tierra oscura y agua entre los tramos de suelo. */
  creeks: CREEKS,

  /**
   * Primer plano: la tira de rocas y plantas del autor, delante de todo, repetida en espejo
   * (normal, volteada, normal…) para que las uniones no se noten. Tapa la base del suelo y del
   * agua. `top`: altura donde empieza la imagen (1536 × 1024, casi toda vacía): las rocas
   * de los lados suben hasta ≈ 790 y el centro queda abajo, ≈ 1030, sin tapar el camino.
   */
  front: [
    { sheet: 'frenteTira', scroll: 1.15, s: 0.8, top: 291 },
    // Segunda tira, más cerca y más rápida: rocas, paja y hojas oscuras abajo que tapan las
    // uniones (la línea donde termina la tierra y los cortes de la primera tira). Desfasada para
    // que sus uniones no coincidan con las de la primera.
    { sheet: 'frenteTira2', scroll: 1.3, s: 1.05, top: 132, offset: 640 },
  ],

  /**
   * Piezas. layer: 'medio' (0.45) · 'cercano' (0.75) · 'detras' (con el mundo, detrás de Inti)
   * · 'juego' (con el mundo, pisables o interactivos) · 'orilla' (delante del agua).
   * solid: true → su parte superior es una plataforma. climb: true → sus caras se trepan.
   */
  pieces: [
    // ---------- capa media (0.45): lejanía con niebla. Recorre 0–5700 de su capa.
    ...repeatPattern(
      [
        ['pajonal.frailejonPequeno', 180, 95],
        ['arboles.polylepisPequeno', 420, 170],
        ['pajonal.pajaMediana', 640, 55],
        ['pajonal.frailejonMediano', 900, 120],
        ['rocas.rocaB', 1180, 70],
        ['pajonal.frailejonAlto', 1420, 150],
        ['arboles.polylepisMediano', 1760, 230],
        ['pajonal.pajaGrande', 2050, 70],
        ['pajonal.frailejonPequeno', 2300, 95],
        ['arboles.arbolSolitario', 2620, 210],
        ['pajonal.frailejonMediano', 2950, 120],
        ['arboles.polylepisPequeno', 3200, 170],
      ],
      { layer: 'medio', from: 0, to: 6200, every: 3300, y: 800 },
    ),

    // ---------- capa cercana (0.75). Recorre 0–8200 de su capa.
    { f: 'arboles.arbolSolitario', layer: 'cercano', x: 120, y: 822, h: 520 },
    { f: 'rocas.lajaA', layer: 'cercano', x: 700, y: 826, h: 120 },
    { f: 'pajonal.frailejonAlto', layer: 'cercano', x: 1050, y: 826, h: 240 },
    { f: 'rocas.rocaA', layer: 'cercano', x: 1480, y: 826, h: 110 },
    { f: 'pajonal.frailejonMediano', layer: 'cercano', x: 1900, y: 826, h: 190, flip: true },
    { f: 'arboles.polylepisMediano', layer: 'cercano', x: 2300, y: 826, h: 420 },
    { f: 'arboles.polylepisGrande', layer: 'cercano', x: 3500, y: 826, h: 640 },
    { f: 'arboles.polylepisMediano', layer: 'cercano', x: 3800, y: 826, h: 480, flip: true },
    { f: 'arboles.polylepisGrande', layer: 'cercano', x: 4150, y: 826, h: 700, flip: true },
    { f: 'rocas.lajaB', layer: 'cercano', x: 4700, y: 826, h: 160 },
    { f: 'pajonal.frailejonAlto', layer: 'cercano', x: 5050, y: 826, h: 260 },
    { f: 'arboles.arbolSolitario', layer: 'cercano', x: 5500, y: 822, h: 480, flip: true },
    { f: 'pajonal.frailejonMediano', layer: 'cercano', x: 5950, y: 826, h: 200 },
    { f: 'rocas.rocaC', layer: 'cercano', x: 6250, y: 826, h: 120 },
    { f: 'arboles.polylepisMediano', layer: 'cercano', x: 6650, y: 826, h: 440 },
    { f: 'pajonal.frailejonAlto', layer: 'cercano', x: 7050, y: 826, h: 250, flip: true },
    { f: 'rocas.lajaA', layer: 'cercano', x: 7400, y: 826, h: 130, flip: true },
    { f: 'arboles.polylepisGrande', layer: 'cercano', x: 7800, y: 826, h: 680 },
    { f: 'arboles.arbolSolitario', layer: 'cercano', x: 8150, y: 822, h: 500 },
    { f: 'arboles.polylepisMediano', layer: 'cercano', x: 8600, y: 826, h: 460, flip: true },

    // ---------- 1 · La casa y 2 · La chacra (con el mundo, detrás de Inti)
    { f: 'pajonal.pajaMediana', layer: 'detras', x: 60, y: 832, h: 70 },
    { f: 'corral.corral', layer: 'detras', x: 560, y: 828, h: 150 },
    { f: 'objetosCasa.costal', layer: 'detras', x: 660, y: 826, h: 62 },
    // La casa: la puerta mide ≈ 1.2 Inti. Su base de piedras se hunde un poco en el pasto.
    { f: 'casa.casa', layer: 'detras', x: 1150, y: 878, h: 520, shadow: true },
    { f: 'objetosCasa.cantaro', layer: 'detras', x: 1600, y: 826, h: 86 },
    { f: 'objetosCasa.ollas', layer: 'detras', x: 1655, y: 826, h: 44 },
    // La chacra: tierra arada el día 1; desde el día 2 (y en juego libre), con el maíz crecido.
    // `name`: Journey muestra una u otra.
    // Las dos versiones con el mismo ancho y la misma base: la tierra entra en el pasto.
    { f: 'chacra.chacra', name: 'chacra-tierra', layer: 'sobreSuelo', x: 2320, y: 846, w: 720 },
    { f: 'chacraMaiz.chacra', name: 'chacra-maiz', layer: 'sobreSuelo', x: 2320, y: 846, w: 720 },
    { f: 'pajonal.pajaGrande', layer: 'detras', x: 3290, y: 832, h: 80 },

    // La roca alta (2 Inti) no se salta: se trepa por sus grietas o se empuja la piedra hasta
    // ella para subir desde encima.
    { f: 'rocaTrepar.roca', layer: 'juego', x: 3200, y: 830, h: 240, solid: true, climb: true },

    // ---------- 3 · La quebrada
    // La cascada cae dentro de la quebrada: con el mundo y detrás del agua, que tapa su base.
    { f: 'quebrada.cascada', layer: 'detras', x: 3660, y: 885, h: 260 },
    // Orillas delante del agua: su pasto (fila `top` del recorte) a la altura del camino (820)
    // y sus rocas bajando hasta el agua, sobre el corte del suelo.
    { f: 'quebrada.orillaIzq', layer: 'orilla', x: 3371, y: 913, h: 150 },
    { f: 'quebrada.orillaDer', layer: 'orilla', x: 3977, y: 923, h: 150 },
    // Una sola piedra de paso, en el medio: se cruza saltando orilla → piedra → orilla. Si Inti
    // cae al agua, sale a la última orilla (Journey.js).
    { f: 'quebrada.piedraPaso', layer: 'juego', x: 3660, y: 905, h: 92, solid: true }, // su lomo casi a la altura de las orillas
    { f: 'primerPlano.helecho', layer: 'orilla', x: 3480, y: 1100, h: 210 },
    { f: 'primerPlano.helecho', layer: 'orilla', x: 3860, y: 1110, h: 190, flip: true },
    // Matas delante de las orillas tapan sus cortes.
    { f: 'pajonal.pajaGrande', layer: 'orilla', x: 3300, y: 905, h: 90 },
    { f: 'pajonal.chuquiraguaGrande', layer: 'orilla', x: 3480, y: 965, h: 90, flip: true },
    { f: 'rocas.rocaC', layer: 'orilla', x: 3850, y: 1040, h: 130 }, // tapa el corte de la tierra
    { f: 'pajonal.pajaMediana', layer: 'orilla', x: 3850, y: 965, h: 90 },
    { f: 'pajonal.pajaGrande', layer: 'orilla', x: 4020, y: 905, h: 90, flip: true },

    // ---------- 4 · El filo del bosque
    // El árbol de "Mirar bien" (x 4330) va solo: nada detrás que su copa tape a medias.
    { f: 'pajonal.pajaMediana', layer: 'detras', x: 4640, y: 832, h: 64, flip: true },
    { f: 'arboles.polylepisMediano', layer: 'detras', x: 4800, y: 832, h: 500, flip: true },
    { f: 'arboles.polylepisGrande', layer: 'detras', x: 5020, y: 832, h: 700 },

    // ---------- 5 · Las lajas: escalones de ≈ 110 px hasta la roca, y bajada al otro lado.
    { f: 'pajonal.frailejonPequeno', layer: 'detras', x: 5180, y: 832, h: 110 },
    { f: 'rocasPlataformas.bloque', layer: 'juego', x: 5300, y: 836, h: 110, solid: true },
    { f: 'rocasPlataformas.escalon', layer: 'juego', x: 5650, y: 836, h: 260, solid: true }, // dos alturas
    { f: 'arboles.polylepisPequeno', layer: 'detras', x: 5800, y: 832, h: 360, flip: true },
    { f: 'rocasPlataformas.bloque', layer: 'juego', x: 5822, y: 836, h: 100, solid: true }, // escalón entre la laja y la roca: nadie queda atrapado abajo
    { f: 'rocaTrepar.roca', layer: 'juego', x: 5930, y: 832, h: 360, solid: true, climb: true, flip: true }, // cima ≈ 498
    { f: 'pajonal.pajaGrande', layer: 'detras', x: 6240, y: 832, h: 80, flip: true },
    { f: 'pajonal.frailejonMediano', layer: 'detras', x: 6420, y: 830, h: 180 },

    // ---------- 6 · El puente sobre la segunda quebrada (el puente es el suelo: no se cae)
    { f: 'quebrada.orillaIzq', layer: 'orilla', x: 6491, y: 913, h: 150 },
    { f: 'quebrada.orillaDer', layer: 'orilla', x: 7097, y: 923, h: 150 },
    // El puente va delante del agua (capa orilla): sus postes y tablas no se hunden.
    { f: 'interactivos.puente', layer: 'orilla', x: 6800, y: 921, h: 220, solid: true }, // tablas a 820
    { f: 'rocas.rocaC', layer: 'orilla', x: 6600, y: 1050, h: 130, flip: true }, // tapan los cortes de la tierra
    { f: 'rocas.rocaB', layer: 'orilla', x: 7000, y: 1050, h: 130 },
    { f: 'pajonal.chuquiraguaGrande', layer: 'orilla', x: 6560, y: 990, h: 90 },
    { f: 'pajonal.pajaMediana', layer: 'orilla', x: 7040, y: 990, h: 90, flip: true },

    // ---------- 7 · El pajonal: la roca alta (≈ 216 px) solo se sube desde la piedra empujada.
    { f: 'pajonal.pajaGrande', layer: 'detras', x: 7220, y: 832, h: 90 },
    { f: 'pajonal.frailejonAlto', layer: 'detras', x: 7420, y: 830, h: 230 },
    { f: 'pajonal.pajaMediana', layer: 'detras', x: 7560, y: 832, h: 70, flip: true },
    { f: 'pajonal.chuquiraguaGrande', layer: 'detras', x: 7760, y: 832, h: 80 },
    { f: 'pajonal.frailejonMediano', layer: 'detras', x: 8060, y: 830, h: 190, flip: true },
    { f: 'rocasPlataformas.larga', layer: 'juego', x: 8300, y: 836, h: 290, solid: true }, // alta: se sube desde la piedra
    { f: 'rocasPlataformas.bloque', layer: 'juego', x: 8680, y: 836, h: 110, solid: true }, // escalón de vuelta
    { f: 'pajonal.pajaGrande', layer: 'detras', x: 8620, y: 832, h: 80 },

    // ---------- 8 · El mirador: lajas hasta lo alto, la fogata y el bosque que cierra el nivel.
    { f: 'arboles.polylepisMediano', layer: 'detras', x: 8820, y: 832, h: 460 },
    { f: 'suelo.escalon', layer: 'juego', x: 9020, y: 832, h: 60, solid: true }, //          ≈ 780
    { f: 'pajonal.frailejonAlto', layer: 'detras', x: 9400, y: 830, h: 240, flip: true },
    { f: 'rocasPlataformas.escalon', layer: 'juego', x: 9300, y: 836, h: 300, solid: true }, // dos alturas
    { f: 'rocasPlataformas.larga', layer: 'juego', x: 9720, y: 836, h: 320, solid: true }, //   el mirador
    { f: 'rocasPlataformas.bloque', layer: 'juego', x: 10010, y: 836, h: 110, solid: true }, // escalón de vuelta
    // ---------- 9 · El final: el bosque se cierra y oscurece (troncos en sombra detrás del camino).
    // Capa `sombra` (scroll 0.88): x en el espacio de esa capa; se ven al llegar al final.
    ...[
      ['arboles.polylepisGrande', 8420, 760],
      ['arboles.polylepisMediano', 8640, 600],
      ['arboles.arbolSolitario', 8860, 540],
      ['arboles.polylepisGrande', 9080, 800],
      ['arboles.polylepisMediano', 9300, 640],
      ['arboles.polylepisGrande', 9520, 780],
      ['arboles.polylepisPequeno', 9700, 520],
      ['arboles.polylepisGrande', 9900, 820],
      ['arboles.polylepisMediano', 10120, 660],
    ].map(([f, x, h], i) => ({ f, layer: 'sombra', x, y: 836, h, flip: i % 2 === 0 })),

    // ---------- el árbol inclinado sobre el camino y las raíces que lo cierran.
    // La barrera (Journey) se rompe con tres golpes de azadón; detrás sigue el camino al nivel 1.
    { f: 'arbolInclinado.arbol', layer: 'detras', x: 10370, y: 834, h: 640 }, // tronco ≈ 10640
    { f: 'pajonal.frailejonMediano', layer: 'detras', x: 10820, y: 832, h: 200 },
    { f: 'pajonal.pajaMediana', layer: 'detras', x: 10010, y: 832, h: 64 },
  ],
};
