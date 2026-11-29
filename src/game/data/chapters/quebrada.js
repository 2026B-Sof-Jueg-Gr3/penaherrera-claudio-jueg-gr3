// Capítulo 1 · La Bestia — La quebrada (boceto del autor, 2026-11-26): 15 salas en cinco
// alturas. PRUEBA CON BLOQUES: la forma de cada sala, sus salidas, atajos, enemigos y espinas,
// para jugar el recorrido antes de dibujar el arte por capas.
//
// Rediseño al estilo de Hollow Knight (2026-11-26): se rompe la cuadrícula regular. Cornisas
// largas pegadas a las paredes, repisas cortas a distintas alturas (raíces de polylepis que se
// atraviesan desde abajo) y bloques sueltos de roca volcánica; apoyos de anchos y separaciones
// distintos. Huecos de combate (un enemigo de suelo patrullando dentro de una depresión, del que
// Inti puede salir con su salto) y huecos con espinas (raíces espinosas o puntas de roca oscura),
// que se ven antes de saltar. Se conservan las conexiones entre salas, el descenso por la
// quebrada y la ruta de los rastros. Comprobado con scripts/recorrido-quebrada.mjs.
//
// Medidas del salto de Inti (config/movement.js; mecanicas.md §7; Inti = 120 px):
//   subir ≤ 160 px de desnivel · hueco ≤ 160 px caminando (≈ 220 corriendo) al mismo nivel
//   en los pozos, las repisas de cada lado quedan a 130 px en horizontal y 130–150 en vertical
//
// Cada sala:
//   w, h      tamaño en píxeles (1 pantalla = 1920 × 1080)
//   map       { col, row } en el mapa (fila = altura: 0 borde … 4 fondo)
//   solids    rectángulos de roca { x, y, w, h }; `shortcut` = es la raíz que tapa ese atajo
//   ledges    repisas (raíces) que se atraviesan desde abajo { x, y, w } (S para bajar)
//   climbs    zonas para trepar (W) { x, y, w, h, side }: side +1 = la pared está a la derecha
//             de Inti, -1 = a la izquierda. Si suben por encima de la sala, llevan a otra.
//   water     agua { x, y, w, h }: Inti sale mojado a la última orilla firme
//   spikes    espinas { x, y, w, h }: quitan un ovillo y devuelven a la última orilla segura;
//             el daño es exactamente lo que se ve
//   exits     salidas { side: left|right|top|bottom, from, to (tramo del borde), room, entry }
//             `oneWay`: no hay vuelta por ahí · `shortcut`: cerrada hasta abrir ese atajo
//   entries   dónde aparece Inti { x, y } (y = suelo; si está arriba, cae)
//   knots     raíces que se sueltan con E (abren un atajo; solo existen en el lado que lo abre)
//   labels    notas del boceto { x, y, text }
//   event     algo que pasa en la sala ('bestia', 'fin')
//   gravel    grava { x, y, w, h, dir }: Inti se desliza cuesta abajo hacia `dir`
//   fogata    { x, y }: se descansa con E (vida llena, piedras, y ahí se vuelve al desmayarse)
//   enemies   los tres del capítulo (diseño del autor, systems/Enemies.js), cada uno con su
//             TERRITORIO `zona` { x1, x2, y1, y2 } (objects/territorio.js): no sale de él,
//             hace su vida dentro (pasea, descansa, duerme) y solo ataca si Inti entra.
//             Ningún territorio cubre una entrada de la sala.
//             sombra (Sombra del Pajonal) · aleteo (Aleteo de la Grieta) · rodador (Rodador
//             de Piedra). Vuelven al entrar otra vez a la sala, salvo el jefe (`boss`: la
//             Sombra vieja), que huye para siempre
//   arena     el jefe cierra la sala al acercarse: { trigger: x, walls: [rects] }
//   items     lo que se recoge con E { id, type: piedras|planta|comida, name?, count?, x, y }:
//             piedras (para tirar), plantas (al bolso, para Killa), comida (un ovillo)
//   breakables lo que se rompe con el azadón { id, kind: ramas|muro|planta, x, y, w, h, drop? }:
//             ramas y muros tapan un paso hasta romperse; la planta suelta `drop`
//
// Los bordes de cada sala son paredes salvo en sus salidas (las pone la escena).

const R = (x, y, w, h, extra = {}) => ({ x, y, w, h, ...extra });

/** Suelo desde `y` hasta el fondo de la sala, entre x1 y x2. */
const floor = (x1, x2, y, roomH) => R(x1, y, x2 - x1, roomH - y);

/** Bloque suelto de roca (o cornisa) de 40 px de grueso: su lomo está en `y`. */
const roca = (x1, x2, y, h = 40) => R(x1, y, x2 - x1, h);

/** Raíz de polylepis que se atraviesa desde abajo: su lomo está en `y`. */
const raiz = (x1, x2, y) => ({ x: x1, y, w: x2 - x1 });

/** Espinas de `h` px de alto apoyadas en `y` (su base). */
const espinas = (x1, x2, y, h = 40) => R(x1, y - h, x2 - x1, h);

/**
 * Pozo vertical (salas 06 y 08): repisas en zigzag de pared a pared, de abajo hacia arriba.
 * Cada paso: [y, lado, opciones]. Lado: 'L' cornisa pegada a la pared izquierda (0–700),
 * 'R' a la derecha (1220–1920), 'M' en el medio (830–1090). Los bordes que dan al medio quedan
 * siempre a 130 px, para que se pueda subir y bajar; lo que varía es el ancho hacia afuera
 * (`x1`, `x2`) y el tipo: `raiz` (se atraviesa desde abajo) o roca. Con `suelta` la cornisa no
 * toca la pared (bloque aislado).
 */
function shaft(steps) {
  const SIDE = { L: [0, 700], M: [830, 1090], R: [1220, 1920] };
  const solids = [];
  const ledges = [];
  for (const [y, side, opts = {}] of steps) {
    let [x1, x2] = SIDE[side];
    if (opts.x1 !== undefined) x1 = opts.x1;
    if (opts.x2 !== undefined) x2 = opts.x2;
    if (opts.raiz) ledges.push(raiz(x1, x2, y));
    else solids.push(roca(x1, x2, y, opts.grueso ?? 40));
  }
  return { solids, ledges };
}

/**
 * Ladera de grava: escalones bajos (que se ven y se sienten como una pendiente) desde (x1, y1)
 * hasta (x2, y2). Cada escalón baja `drop` px; deslizándose se baja rápido y no se puede volver.
 */
function gravelSteps(x1, y1, x2, y2, roomH, drop = 30) {
  const n = Math.round((y2 - y1) / drop);
  const w = (x2 - x1) / n;
  return Array.from({ length: n }, (_, i) => floor(x1 + i * w, x1 + (i + 1) * w, y1 + (i + 1) * drop, roomH));
}

/** Espinas sobre los escalones `from`–`to` de una ladera de grava (siguen su forma). */
function gravelSpikes(x1, y1, x2, y2, from, to, drop = 30) {
  const n = Math.round((y2 - y1) / drop);
  const w = (x2 - x1) / n;
  const out = [];
  for (let i = from; i <= to; i += 1) out.push(espinas(x1 + i * w, x1 + (i + 1) * w, y1 + (i + 1) * drop, 34));
  return out;
}

/** Lo que se recoge: piedras, una planta (al bolso) o comida. */
const piedras = (id, x, y, count = 2) => ({ id, type: 'piedras', count, x, y });
const planta = (id, name, x, y) => ({ id, type: 'planta', name, x, y });
const comida = (id, x, y, name = 'una papa') => ({ id, type: 'comida', name, x, y });
/** Lo que se rompe: un enredo de ramas, un muro agrietado o un arbusto que suelta una planta. */
const ramas = (id, x, y, w, h) => ({ id, kind: 'ramas', x, y, w, h });
const muro = (id, x, y, w, h) => ({ id, kind: 'muro', x, y, w, h });
const arbusto = (id, name, x, y) => ({ id, kind: 'planta', x: x - 45, y: y - 60, w: 90, h: 60, drop: { type: 'planta', name } });

/** Territorio: de x1 a x2 y de y1 (arriba) a y2 (abajo). */
const zona = (x1, x2, y1, y2) => ({ x1, x2, y1, y2 });
/** Sombra del Pajonal en su tramo de suelo (de x1 a x2; mira hasta 300 px hacia arriba). */
const sombra = (x, y, x1, x2) => ({ kind: 'sombra', x, y, zona: zona(x1, x2, y - 300, y + 40) });
/** Aleteo de la Grieta colgado en (x, y); su territorio es el aire donde vuela. */
const aleteo = (x, y, z) => ({ kind: 'aleteo', x, y, zona: z });
/** Rodador de Piedra en una pendiente; su territorio llega hasta donde rueda. */
const rodador = (x, y, dir, z) => ({ kind: 'rodador', x, y, dir, zona: z });

/** Trepadera en el borde izquierdo (side -1) o derecho (side +1) que sube fuera de la sala. */
const edgeClimb = (side, roomW, toY) => (side < 0 ? R(0, -400, 80, toY + 400, { side: -1 }) : R(roomW - 80, -400, 80, toY + 400, { side: 1 }));

export const SHORTCUTS = {
  'raiz-puente': { name: 'Raíz del puente', opensFrom: '02' },
  'raiz-agua': { name: 'Raíz tras el agua', opensFrom: '12' },
};

export const ROWS = ['Borde', 'Cornisas', 'Pared media', 'Cauce', 'Fondo'];

// Pozo de la sala 08: sube en zigzag; la cornisa R de 1430 sale al este (06); arriba, a la 05.
const POZO_08 = shaft([
  [2970, 'M', { x1: 760, x2: 1090 }],
  [2830, 'R', { x2: 1700 }], //                 suelta: no toca la pared
  [2690, 'M', { raiz: true }],
  [2550, 'L', { x2: 700 }],
  [2410, 'M'],
  [2270, 'R'],
  [2130, 'M', { raiz: true, x1: 860 }],
  [1990, 'L', { x1: 160 }], //                  suelta
  [1850, 'M', { grueso: 80 }],
  [1710, 'R', { x2: 1760 }],
  [1570, 'M', { raiz: true }],
  [1430, 'R'], //                               salida al este
  [1290, 'M'],
  [1150, 'L'],
  [1010, 'M', { raiz: true, x1: 880 }],
  [870, 'R', { x2: 1680 }],
  [730, 'M', { grueso: 70 }],
  [590, 'L', { x1: 120 }],
  [450, 'M', { raiz: true }],
  [310, 'R'], //                                arriba: se trepa por la pared a la 05
]);

const ROOMS = {
  // ======================================================================= 1 · BORDE
  '01': {
    name: 'Entrada',
    map: { col: 0, row: 0 },
    w: 3840,
    h: 1080,
    solids: [
      floor(0, 620, 860, 1080),
      floor(620, 980, 800, 1080), //   lomo de pajonal
      floor(980, 1400, 860, 1080),
      floor(1400, 1900, 1000, 1080), // hueco de combate (140 de hondo: se sale saltando)
      roca(1580, 1720, 760), //          piedra sobre el hueco: para cruzarlo por arriba
      floor(1900, 2350, 860, 1080),
      floor(2350, 2900, 820, 1080),
      floor(3060, 3840, 860, 1080),
      R(3780, 300, 60, 520, { shortcut: 'raiz-puente' }),
    ],
    ledges: [raiz(2460, 2700, 680), raiz(2760, 2960, 560)],
    exits: [
      { side: 'bottom', from: 2900, to: 3060, room: '04', entry: 'arriba' },
      { side: 'right', from: 300, to: 860, room: '02', entry: 'oeste', shortcut: 'raiz-puente' },
    ],
    entries: { inicio: { x: 300, y: 860 }, hoyo: { x: 3250, y: 860 }, este: { x: 3650, y: 860 } },
    enemies: [sombra(1650, 1000, 1420, 1880), aleteo(2860, 600, zona(2300, 3080, 380, 800))],
    items: [piedras('01-piedras', 2200, 860), comida('01-papa', 2860, 560)],
    breakables: [arbusto('01-arbusto', 'Chuquiragua', 480, 860)],
    labels: [
      { x: 500, y: 700, text: 'Pajonal dorado · primera vista de la quebrada' },
      { x: 1650, y: 600, text: 'Hueco de combate: salta por la piedra o baja a pelear' },
      { x: 2980, y: 760, text: '↓ bajada a la cornisa' },
      { x: 3600, y: 250, text: 'Raíz que tapa el puente\n(se suelta desde el otro lado)' },
    ],
  },
  '02': {
    name: 'Puente de raíces',
    map: { col: 1, row: 0 },
    w: 3840,
    h: 1080,
    solids: [
      floor(0, 700, 860, 1080),
      roca(700, 1500, 860), //  el puente, roto en tres tramos
      roca(1660, 2300, 860),
      roca(2460, 3140, 860),
      R(700, 1040, 2440, 40), // el fondo, con espinas, se ve por los huecos del puente
      floor(3140, 3580, 860, 1080),
      floor(3740, 3840, 860, 1080),
      R(0, 300, 60, 560, { shortcut: 'raiz-puente' }),
    ],
    ledges: [raiz(1100, 1340, 720), raiz(2650, 2880, 720)],
    spikes: [espinas(700, 3140, 1040, 60)],
    exits: [
      { side: 'left', from: 300, to: 860, room: '01', entry: 'este', shortcut: 'raiz-puente' },
      { side: 'right', from: 300, to: 860, room: '03', entry: 'oeste' },
      { side: 'bottom', from: 3580, to: 3740, room: '06', entry: 'arriba' },
    ],
    entries: { oeste: { x: 200, y: 860 }, este: { x: 3300, y: 860 }, hoyo: { x: 3790, y: 860 } },
    knots: [{ shortcut: 'raiz-puente', x: 200, y: 860 }],
    enemies: [aleteo(760, 520, zona(400, 1450, 250, 840)), aleteo(1950, 460, zona(1450, 2450, 250, 840)), aleteo(2700, 460, zona(2400, 3150, 250, 840))],
    items: [planta('02-chuquiragua', 'Chuquiragua', 2760, 720)],
    labels: [
      { x: 1900, y: 760, text: 'Puente roto: debajo, raíces espinosas' },
      { x: 3660, y: 760, text: '↓ repisas del este' },
    ],
  },
  '03': {
    name: 'Mirador',
    map: { col: 2, row: 0 },
    w: 1920,
    h: 1080,
    solids: [floor(0, 1920, 860, 1080), roca(1020, 1100, 800, 60), roca(620, 860, 720), roca(980, 1180, 600), roca(1300, 1820, 480)],
    // Espinas en parte del suelo, con una piedra segura en medio.
    spikes: [espinas(880, 1020, 860), espinas(1100, 1240, 860)],
    exits: [{ side: 'left', from: 300, to: 860, room: '02', entry: 'este' }],
    entries: { oeste: { x: 150, y: 860 } },
    enemies: [aleteo(1880, 300, zona(1100, 1900, 100, 840)), sombra(1580, 860, 1300, 1860)],
    items: [piedras('03-piedras', 300, 860)],
    breakables: [arbusto('03-arbusto', 'Chuquiragua', 1560, 480)],
    labels: [
      { x: 1550, y: 400, text: '★ Pista de los montañistas\n(envoltorio brillante)' },
      { x: 400, y: 700, text: 'Espinas: pisa la piedra del medio o sube por las rocas' },
    ],
  },

  // ======================================================================= 2 · CORNISAS
  '04': {
    name: 'Cornisa de las huellas',
    map: { col: 0, row: 1 },
    w: 3840,
    h: 1080,
    solids: [
      floor(0, 1500, 640, 1080), //      la cornisa larga del rastro
      floor(1660, 2100, 640, 1080),
      floor(2100, 2220, 740, 1080), //   escalón para salir del hueco
      floor(2220, 2700, 820, 1080), //   hueco de combate al costado de la cornisa
      floor(2700, 3840, 700, 1080),
    ],
    ledges: [raiz(2250, 2490, 500), raiz(2620, 2840, 560)],
    climbs: [edgeClimb(-1, 3840, 640)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '01', entry: 'hoyo' },
      { side: 'bottom', from: 1500, to: 1660, room: '07', entry: 'arriba' },
      { side: 'right', from: 0, to: 700, room: '05', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, hoyo: { x: 1760, y: 640 }, este: { x: 3700, y: 700 } },
    enemies: [sombra(900, 640, 400, 1400), sombra(2450, 820, 2230, 2690), aleteo(3300, 420, zona(2850, 3600, 300, 660))],
    items: [piedras('04-piedras', 2450, 820, 3)],
    breakables: [ramas('04-ramas', 1500, 640, 160, 40)], // tapan la bajada a la 07: hay que romperlas
    labels: [
      { x: 150, y: 300, text: '↑ W: trepar\na la entrada' },
      { x: 800, y: 540, text: 'Huellas de botas y hoyos de bastón' },
      { x: 1580, y: 540, text: '↓ abertura bajo el borde (rompe las ramas)' },
      { x: 2460, y: 420, text: 'Raíces: cruzar por arriba' },
      { x: 2460, y: 760, text: 'o bajar al hueco' },
    ],
  },
  '05': {
    name: 'Escalones de roca',
    map: { col: 1, row: 1 },
    w: 3840,
    h: 2160,
    solids: [
      floor(0, 620, 700, 2160),
      floor(620, 1000, 840, 2160),
      floor(1000, 1180, 960, 2160), //   escalón angosto
      floor(1180, 1700, 1100, 2160),
      floor(1700, 1870, 1320, 2160), //  hueco con espinas en todo el fondo
      floor(1870, 2350, 1180, 2160),
      floor(2350, 2600, 1320, 2160),
      floor(2600, 3100, 1460, 2160),
      floor(3100, 3480, 1620, 2160),
      floor(3640, 3840, 1620, 2160),
      roca(1300, 1480, 940), //          bloque suelto sobre la terraza
      roca(2700, 2860, 1300),
    ],
    spikes: [espinas(1700, 1870, 1320)],
    exits: [
      { side: 'left', from: 0, to: 700, room: '04', entry: 'este' },
      { side: 'bottom', from: 3480, to: 3640, room: '08', entry: 'arriba' },
    ],
    entries: { oeste: { x: 150, y: 700 }, hoyo: { x: 3300, y: 1620 } },
    enemies: [
      rodador(850, 840, 1, zona(650, 1690, 600, 1140)), //       baja rodando las terrazas
      rodador(2050, 1180, 1, zona(1880, 3100, 1000, 1480)),
      aleteo(2150, 900, zona(1800, 2650, 760, 1150)),
      aleteo(3800, 1200, zona(3000, 3840, 950, 1500)),
    ],
    items: [comida('05-papa', 1390, 940), piedras('05-piedras', 2780, 1300)],
    labels: [
      { x: 1500, y: 860, text: 'Terrazas de roca volcánica' },
      { x: 1785, y: 1240, text: 'espinas' },
      { x: 3560, y: 1520, text: '↓ el pozo' },
    ],
  },
  '06': {
    name: 'Repisas del este',
    map: { col: 2, row: 1 },
    w: 1920,
    h: 3240,
    // Kit modular del autor (capitulo1/sala_06): cada repisa en la superficie pintada
    // (superficies_ajustadas_a_la_pintura del montaje). Las cornisas y las rocas del centro se
    // atraviesan desde abajo: la sala se sube en zigzag.
    solids: [
      floor(0, 309, 2862, 3240), //       el suelo, con el pozo a la 09 (309–576)
      floor(576, 1525, 2862, 3240), //    y el hueco de la raíz a la 12 (1525–1717)
      floor(1717, 1920, 2862, 3240),
      R(1520, 2851, 203, 21, { shortcut: 'raiz-agua' }), // la tapa de raíces (cerrada)
    ],
    ledges: [
      raiz(43, 720, 352), raiz(843, 1056, 464), raiz(1195, 1872, 341), raiz(1125, 1813, 565),
      raiz(800, 1067, 682), raiz(53, 709, 767), raiz(837, 1061, 874), raiz(1136, 1888, 1012),
      raiz(795, 1078, 1098), raiz(0, 747, 1354), raiz(837, 1061, 1322), raiz(96, 720, 1561),
      raiz(805, 1077, 1609), raiz(1136, 1883, 1700), raiz(837, 1056, 1812), raiz(37, 720, 1993),
      raiz(795, 1078, 2041), raiz(1147, 1856, 2142), raiz(821, 1056, 2249), raiz(43, 752, 2409),
      raiz(805, 1077, 2483), raiz(1120, 1824, 2595), raiz(800, 1035, 2702),
      // Rocas añadidas del mismo kit (KitsSalas.js): peldaños donde el zigzag pintado es más alto
      // que el salto de Inti.
      raiz(850, 1050, 1460), raiz(862, 1048, 1210), raiz(845, 1050, 1925),
    ],
    spikes: [espinas(923, 1222, 2862)],
    // Arriba a la izquierda se trepa la pared hasta el puente (sala 02). A la derecha, el risco
    // pintado entre las cornisas de 2142 y 1012 se trepa: los huecos del zigzag de en medio
    // (1993 → 1812, 1561 → 1354 y 1322 → 1098) son más altos que el salto de Inti.
    climbs: [R(0, -400, 60, 752, { side: -1 }), R(1840, 1012, 80, 1130, { side: 1 })],
    exits: [
      { side: 'top', from: 0, to: 140, room: '02', entry: 'hoyo' },
      { side: 'left', from: 1183, to: 1354, room: '08', entry: 'este', at: 20 }, // el sensor al fondo de la cueva, tras el labio
      { side: 'bottom', from: 309, to: 576, room: '09', entry: 'arriba', oneWay: true },
      { side: 'bottom', from: 1525, to: 1717, room: '12', entry: 'raiz-abajo', shortcut: 'raiz-agua' },
    ],
    entries: { arriba: { x: 150, y: 60 }, oeste: { x: 90, y: 1354 }, raiz: { x: 1800, y: 2862 } },
    enemies: [aleteo(400, 2250, zona(0, 1150, 2050, 2800)), aleteo(1700, 1550, zona(800, 1920, 1350, 1950)), aleteo(1700, 800, zona(800, 1920, 450, 1150))],
    items: [planta('06-valeriana', 'Valeriana', 420, 1561)],
    labels: [
      { x: 440, y: 2780, text: '↓ ladera de grava\n(sin vuelta)' },
      { x: 1620, y: 2760, text: 'Raíz enredada\n(se suelta desde abajo)' },
      { x: 300, y: 1250, text: '← al pozo' },
      { x: 300, y: 140, text: '↑ W: al puente' },
    ],
  },

  // ======================================================================= 3 · PARED MEDIA
  '07': {
    name: 'Bajo la cornisa',
    map: { col: 0, row: 2 },
    w: 1920,
    h: 2160,
    solids: [
      R(500, 0, 1000, 680), // la cornisa de arriba es el techo: 80 px de paso, solo agachado (S)
      floor(0, 1500, 760, 2160),
      R(0, -400, 60, 1160), //    la pared de roca de la izquierda: se trepa por su filo
      floor(1500, 1700, 2008, 2160), // la roca de la salida, a la altura pintada
      roca(1520, 1720, 1590), //  piedra suelta en el pozo
    ],
    // Raíces a un lado y otro del pozo, hasta el paso de la cornisa (760).
    ledges: [
      raiz(1500, 1760, 1850),
      raiz(1660, 1920, 1720),
      raiz(1700, 1920, 1460),
      raiz(1500, 1760, 1330),
      raiz(1660, 1920, 1200),
      raiz(1500, 1740, 1070),
      raiz(1680, 1920, 950),
      raiz(1500, 1700, 880),
    ],
    spikes: [espinas(1500, 1600, 2008)], // sobre la roca (como el dibujo de las espinas, ya asentado)
    climbs: [R(60, -400, 60, 1160, { side: -1 })],
    exits: [
      { side: 'top', from: 0, to: 260, room: '04', entry: 'hoyo' },
      { side: 'bottom', from: 1700, to: 1920, room: '10', entry: 'arriba' },
    ],
    entries: { arriba: { x: 150, y: 60 }, abajo: { x: 1650, y: 2008 } },
    enemies: [aleteo(1880, 1300, zona(1500, 1920, 900, 1850))],
    items: [planta('07-valeriana', 'Valeriana', 1200, 760)],
    breakables: [ramas('07-ramas', 505, 680, 50, 80)], // tapan la entrada del paso bajo la cornisa
    labels: [
      { x: 300, y: 600, text: 'S: agacharse para pasar →' },
      { x: 1000, y: 640, text: 'Luz que se filtra por las grietas' },
      { x: 1250, y: 1500, text: '★ pedazo de ovillo (más adelante)' },
    ],
  },
  '08': {
    name: 'Salto de las dos paredes',
    map: { col: 1, row: 2 },
    w: 1920,
    h: 3240,
    solids: [floor(260, 1920, 3120, 3240), ...POZO_08.solids],
    ledges: POZO_08.ledges,
    spikes: [espinas(1500, 1900, 3120)],
    climbs: [edgeClimb(1, 1920, 310)],
    exits: [
      { side: 'top', from: 1660, to: 1920, room: '05', entry: 'hoyo' },
      { side: 'right', from: 1130, to: 1430, room: '06', entry: 'oeste' },
      { side: 'bottom', from: 0, to: 260, room: '11', entry: 'arriba' },
    ],
    entries: { arriba: { x: 1760, y: 60 }, este: { x: 1800, y: 1430 }, abajo: { x: 360, y: 3120 } },
    enemies: [aleteo(40, 2700, zona(0, 1100, 2400, 3000)), aleteo(1880, 1900, zona(800, 1920, 1600, 2250)), aleteo(40, 800, zona(0, 1100, 450, 1080))],
    items: [planta('08-ortiga', 'Ortiga', 960, 1850), piedras('08-piedras', 1600, 870)],
    labels: [
      { x: 960, y: 1580, text: 'De pared a pared: subir en zigzag, cruzar o bajar' },
      { x: 1560, y: 1330, text: '→ repisas del este' },
      { x: 130, y: 3000, text: '↓ cruce' },
      { x: 1700, y: 200, text: '↑ W' },
    ],
  },
  '09': {
    name: 'Ladera de grava',
    map: { col: 2, row: 2 },
    w: 3840,
    h: 1620,
    solids: [floor(0, 500, 400, 1620), ...gravelSteps(500, 400, 3300, 1360, 1620), floor(3300, 3400, 1360, 1620), floor(3640, 3840, 1360, 1620)],
    gravel: [R(500, 300, 2900, 1100, { dir: 1 })], // hasta el borde del hoyo: el impulso lleva a la cortina
    // Raíces espinosas a media ladera: deslizándose, hay que saltarlas.
    spikes: gravelSpikes(500, 400, 3300, 1360, 18, 19),
    exits: [{ side: 'bottom', from: 3400, to: 3640, room: '12', entry: 'grava', oneWay: true }],
    entries: { arriba: { x: 150, y: 60 } },
    labels: [
      { x: 1500, y: 520, text: 'Grava: Inti se desliza cuesta abajo (D acelera · A frena · Espacio salta)' },
      { x: 2150, y: 860, text: '¡salta las espinas!' },
      { x: 3520, y: 1260, text: '↓ cortina de agua' },
    ],
  },

  // ======================================================================= 4 · CAUCE
  '10': {
    name: 'Pozas',
    map: { col: 0, row: 3 },
    w: 3840,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_10): cada superficie en el borde pintado.
    solids: [
      floor(0, 610, 765, 1080),
      floor(780, 1043, 767, 1080), //   piedra entre pozas: hueco de combate
      floor(1218, 1533, 685, 1080), //  la roca alta
      floor(1533, 1667, 830, 1080), //  el suelo de las espinas
      floor(1667, 2010, 758, 1080),
      floor(2169, 2438, 730, 1080),
      floor(2610, 3840, 760, 1080),
      R(0, 1040, 3840, 40), //          el fondo de las pozas
      roca(1320, 1560, 510), //         la losa flotante sobre la roca alta
    ],
    water: [R(610, 805, 170, 235), R(1043, 805, 175, 235), R(2010, 800, 159, 240), R(2438, 800, 172, 240)],
    spikes: [espinas(1533, 1667, 830)],
    climbs: [edgeClimb(-1, 3840, 765)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '07', entry: 'abajo' },
      { side: 'right', from: 300, to: 860, room: '11', entry: 'oeste', at: 3690 }, // al entrar a la cueva
    ],
    entries: { arriba: { x: 150, y: 60 }, este: { x: 3600, y: 760 } },
    enemies: [
      sombra(910, 767, 790, 1035),
      sombra(2900, 760, 2680, 3500),
      aleteo(1225, 560, zona(700, 1700, 300, 850)),
      aleteo(2125, 560, zona(1650, 2600, 300, 850)),
    ],
    items: [piedras('10-piedras', 1440, 510, 3), comida('10-papa', 3250, 760, 'mortiño')],
    labels: [
      { x: 1600, y: 600, text: 'Pozas: piedras a distintas alturas' },
      { x: 1680, y: 960, text: 'espinas' },
    ],
  },
  '11': {
    name: 'Cruce del cauce',
    map: { col: 1, row: 3 },
    w: 3840,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_11).
    solids: [
      floor(0, 667, 828, 1080),
      floor(822, 1002, 813, 1080), //   apoyos entre las pozas
      floor(1156, 1314, 820, 1080),
      floor(1466, 2790, 828, 1080),
      floor(2920, 3840, 820, 1080),
      R(667, 1040, 799, 40), //         el lecho del arroyo
      R(-60, 600, 60, 260), //          tope tras la boca del túnel: trepando, Inti no se sale por ahí
      R(1600, 650, 150, 178), //        la roca partida
      R(1750, 697, 120, 131),
      roca(2600, 2780, 720), //         la roca inclinada sobre la fogata
    ],
    // Las repisas de la pared izquierda (se atraviesan desde abajo); la de junto a la fogata.
    // El lomo musgoso sobre la boca del túnel es el escalón: suelo → lomo → repisa baja → alta.
    ledges: [raiz(0, 480, 487), raiz(433, 767, 600), raiz(70, 235, 656), raiz(2295, 2550, 632)],
    water: [R(667, 840, 155, 200), R(1002, 840, 154, 200), R(1314, 840, 152, 200)],
    // La pared musgosa de la izquierda, sobre la boca del túnel: se trepa saltando hacia ella (W).
    climbs: [R(0, -400, 90, 1228, { side: -1 })],
    exits: [
      { side: 'left', from: 760, to: 860, room: '10', entry: 'este', at: 60 }, // al entrar al túnel
      { side: 'right', from: 300, to: 860, room: '12', entry: 'oeste', at: 3660 }, // al entrar a la cueva
      { side: 'top', from: 0, to: 260, room: '08', entry: 'abajo' },
      { side: 'bottom', from: 2790, to: 2920, room: '13', entry: 'arriba' },
    ],
    entries: { oeste: { x: 150, y: 828 }, este: { x: 3560, y: 820 }, arriba: { x: 150, y: 60 }, hoyo: { x: 3000, y: 820 }, fogata: { x: 2250, y: 828 } },
    fogata: { x: 2107, y: 828 },
    labels: [
      { x: 1760, y: 620, text: 'LA ROCA PARTIDA (para ubicarse)' },
      { x: 2100, y: 700, text: 'Fogata: E para descansar y guardar' },
      { x: 2920, y: 760, text: 'Marcas de garras ↓' },
      { x: 200, y: 440, text: '↑ W: salida elevada, al pozo' },
      { x: 1080, y: 800, text: 'apoyos junto al agua' },
    ],
  },
  '12': {
    name: 'Cortina de agua',
    map: { col: 2, row: 3 },
    w: 1920,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_12).
    solids: [floor(0, 1920, 805, 1080), roca(320, 580, 580), roca(660, 880, 457), R(1870, -400, 50, 1205)],
    ledges: [raiz(0, 250, 635)], //    el lomo musgoso sobre el túnel: paso a la repisa
    climbs: [R(1790, -400, 80, 1205, { side: 1, shortcut: 'raiz-agua' })], // la raíz bajada
    curtain: R(1045, 0, 355, 805), // el agua cae delante de Inti
    exits: [
      { side: 'left', from: 300, to: 860, room: '11', entry: 'este' },
      { side: 'top', from: 1660, to: 1920, room: '06', entry: 'raiz', shortcut: 'raiz-agua' },
    ],
    entries: { oeste: { x: 150, y: 805 }, grava: { x: 800, y: 60 }, 'raiz-abajo': { x: 1780, y: 60 } },
    knots: [{ shortcut: 'raiz-agua', x: 1700, y: 805 }],
    enemies: [aleteo(1500, 200, zona(1100, 1650, 100, 840))], // tras la cortina de agua
    items: [planta('12-ortiga', 'Ortiga', 770, 457)],
    breakables: [arbusto('12-arbusto', 'Chuquiragua', 260, 805)],
    labels: [
      { x: 1200, y: 300, text: 'Cortina de agua' },
      { x: 1700, y: 700, text: 'Raíz tras el agua' },
      { x: 560, y: 500, text: '★ recuerdo de la abuelita (más adelante)' },
    ],
  },

  // ======================================================================= 5 · FONDO
  '13': {
    name: 'Lecho de las garras',
    map: { col: 1, row: 4 },
    w: 3840,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_13): el sendero de barro a 815.
    solids: [
      floor(0, 1829, 815, 1080),
      floor(1981, 3840, 815, 1080),
      R(1829, 1040, 152, 40),
      R(0, -400, 110, 1215), //        la roca musgosa de la izquierda (se trepa por su cara)
    ],
    // Las rocas escalonadas están detrás del sendero (en el arte el barro pasa por delante): se
    // pisan desde arriba y se atraviesan desde abajo.
    ledges: [raiz(800, 1107, 624), raiz(1107, 1500, 520), raiz(1500, 1693, 660)],
    water: [R(1829, 830, 152, 210)],
    climbs: [R(110, -400, 70, 1215, { side: -1 })], // la cara derecha de la roca musgosa
    exits: [
      { side: 'top', from: 0, to: 260, room: '11', entry: 'hoyo' },
      { side: 'right', from: 300, to: 860, room: '14', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, este: { x: 3700, y: 815 } },
    enemies: [
      sombra(500, 815, 300, 780),
      rodador(1400, 520, -1, zona(300, 1500, 220, 835)), //   baja rodando de la roca grande
      aleteo(1700, 300, zona(1250, 2050, 150, 820)),
      { kind: 'sombra', boss: true, x: 3200, y: 815, zona: zona(2150, 3780, 455, 855) },
    ],
    arena: {
      trigger: 2250,
      walls: [R(2080, 255, 60, 560), R(3780, 255, 60, 560)],
      // Refuerzos de la Sombra vieja (su manada): al cerrarse la arena y cuando ya está herida
      // (`herida`: le queda esa fracción de valor o menos).
      refuerzos: [
        { al: 'cierre', def: { kind: 'sombra', x: 2350, y: 815, zona: zona(2150, 3780, 455, 855) } },
        { al: 'cierre', def: { kind: 'sombra', x: 3650, y: 815, zona: zona(2150, 3780, 455, 855) } },
        { herida: 0.5, def: { kind: 'sombra', x: 2500, y: 815, zona: zona(2150, 3780, 455, 855) } },
        { herida: 0.5, def: { kind: 'aleteo', x: 3000, y: 420, zona: zona(2150, 3780, 300, 820) } },
      ],
    },
    items: [comida('13-papa', 1300, 520), piedras('13-piedras', 950, 624, 3)],
    labels: [
      { x: 1350, y: 460, text: 'Rocas grandes · menos luz' },
      { x: 2600, y: 700, text: 'Huellas enormes · barro removido' },
      { x: 3200, y: 700, text: 'Un mechón rojo (el chullo de Killa)' },
    ],
  },
  '14': {
    name: 'Recodo de la Bestia',
    map: { col: 2, row: 4 },
    w: 3840,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_14): repisa, escalón y sendero pintados.
    solids: [floor(0, 900, 578, 1080), floor(900, 1150, 700, 1080), floor(1150, 3840, 825, 1080)],
    exits: [
      { side: 'left', from: 200, to: 578, room: '13', entry: 'este' },
      { side: 'right', from: 300, to: 860, room: '15', entry: 'oeste' },
    ],
    entries: { oeste: { x: 150, y: 578 }, este: { x: 3650, y: 825 } },
    event: 'bestia',
    // R: llamar a Wayra. Sale de la cueva de la izquierda (la boca del túnel, sobre la repisa) y
    // camina hacia Inti; con R junto a ella, se monta.
    wayra: { cueva: { x: 40, y: 578 } },
    labels: [{ x: 450, y: 440, text: 'Repisa elevada: desde aquí se ve todo el recodo' }],
  },
  '15': {
    name: 'Angostura',
    map: { col: 3, row: 4 },
    w: 3840,
    h: 1080,
    // Bloques ajustados al arte del kit (capitulo1/sala_15): el sendero de barro a 825.
    solids: [floor(0, 3840, 825, 1080), R(2000, 0, 1840, 300), R(2800, 0, 1040, 500)],
    exits: [{ side: 'left', from: 300, to: 860, room: '14', entry: 'este' }], // vuelve por el túnel
    entries: { oeste: { x: 150, y: 825 } },
    event: 'fin',
    wayra: { cueva: { x: 40, y: 825 } }, // R: Wayra llega por el túnel de la izquierda
    labels: [{ x: 1500, y: 700, text: 'Las paredes se acercan · el rastro fresco sigue →' }],
  },
};

export default ROOMS;

/** La primera sala y entrada del capítulo. */
export const START = { room: '01', entry: 'inicio' };
