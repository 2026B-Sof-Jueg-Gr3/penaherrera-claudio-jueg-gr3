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

// Pozo de la sala 06: la cornisa L de 1290 sale al oeste (08); arriba, al puente (02).
const POZO_06 = shaft([
  [2980, 'M', { x1: 780 }],
  [2850, 'R', { x2: 1760 }],
  [2720, 'M', { raiz: true }],
  [2590, 'L'],
  [2460, 'M', { grueso: 80 }],
  [2330, 'R'],
  [2200, 'M', { raiz: true, x1: 860 }],
  [2070, 'L', { x1: 140 }],
  [1940, 'M'],
  [1810, 'R', { x2: 1700 }],
  [1680, 'M', { raiz: true }],
  [1550, 'L', { x1: 180 }],
  [1420, 'M', { grueso: 70 }],
  [1290, 'L'], //                               salida al oeste
  [1160, 'M', { raiz: true }],
  [1030, 'R'],
  [900, 'M'],
  [770, 'L', { x1: 160 }],
  [640, 'M', { raiz: true, x1: 860 }],
  [510, 'R', { x2: 1720 }],
  [380, 'M'],
  [250, 'L'], //                                arriba: se trepa por la pared al puente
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
    solids: [
      floor(0, 300, 3120, 3240),
      floor(600, 1600, 3120, 3240),
      floor(1760, 1920, 3120, 3240),
      R(1600, 3120, 160, 40, { shortcut: 'raiz-agua' }),
      ...POZO_06.solids,
    ],
    ledges: POZO_06.ledges,
    spikes: [espinas(900, 1250, 3120)],
    climbs: [edgeClimb(-1, 1920, 250)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '02', entry: 'hoyo' },
      { side: 'left', from: 990, to: 1290, room: '08', entry: 'este' },
      { side: 'bottom', from: 300, to: 600, room: '09', entry: 'arriba', oneWay: true },
      { side: 'bottom', from: 1600, to: 1760, room: '12', entry: 'raiz-abajo', shortcut: 'raiz-agua' },
    ],
    entries: { arriba: { x: 150, y: 60 }, oeste: { x: 120, y: 1290 }, raiz: { x: 1840, y: 3120 } },
    enemies: [aleteo(40, 2400, zona(0, 1150, 2150, 3050)), aleteo(1880, 1650, zona(800, 1920, 1450, 2000)), aleteo(1880, 760, zona(800, 1920, 450, 1150))],
    items: [planta('06-valeriana', 'Valeriana', 420, 1550)],
    labels: [
      { x: 450, y: 3000, text: '↓ ladera de grava\n(sin vuelta)' },
      { x: 1680, y: 3020, text: 'Raíz enredada\n(se suelta desde abajo)' },
      { x: 300, y: 1180, text: '← al pozo' },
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
      floor(1500, 1700, 1980, 2160),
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
    spikes: [espinas(1500, 1600, 1980)],
    climbs: [edgeClimb(-1, 1920, 760)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '04', entry: 'hoyo' },
      { side: 'bottom', from: 1700, to: 1920, room: '10', entry: 'arriba' },
    ],
    entries: { arriba: { x: 150, y: 60 }, abajo: { x: 1650, y: 1980 } },
    enemies: [aleteo(1880, 1300, zona(1500, 1920, 900, 1850))],
    items: [planta('07-valeriana', 'Valeriana', 1200, 760)],
    breakables: [ramas('07-ramas', 430, 600, 60, 160)], // tapan la entrada del paso bajo la cornisa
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
    solids: [
      floor(0, 700, 860, 1080),
      floor(860, 1150, 860, 1080), //   piedra ancha: hueco de combate entre pozas
      floor(1310, 1600, 820, 1080),
      floor(1760, 2050, 880, 1080),
      floor(2210, 2500, 840, 1080),
      floor(2660, 3840, 860, 1080),
      R(0, 1040, 3840, 40), //          el fondo de las pozas
      roca(1420, 1600, 660), //         repisa alta: por encima de la poza con espinas
    ],
    water: [R(700, 900, 160, 140), R(1150, 900, 160, 140), R(2050, 900, 160, 140), R(2500, 900, 160, 140)],
    spikes: [espinas(1600, 1760, 1040)],
    climbs: [edgeClimb(-1, 3840, 860)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '07', entry: 'abajo' },
      { side: 'right', from: 300, to: 860, room: '11', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, este: { x: 3700, y: 860 } },
    enemies: [
      sombra(1000, 860, 870, 1140),
      sombra(2900, 860, 2680, 3500),
      aleteo(1225, 560, zona(700, 1700, 300, 850)),
      aleteo(2125, 560, zona(1650, 2600, 300, 850)),
    ],
    items: [piedras('10-piedras', 1500, 660, 3), comida('10-papa', 3250, 860, 'mortiño')],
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
    solids: [
      floor(0, 700, 860, 1080),
      floor(860, 1000, 880, 1080), //   apoyos bajos junto al agua
      floor(1160, 1300, 880, 1080),
      floor(1460, 2840, 860, 1080),
      floor(3000, 3840, 860, 1080),
      R(700, 1040, 760, 40), //         el lecho del arroyo
      roca(350, 650, 700), //           subida a la salida elevada (al pozo)
      roca(0, 400, 540),
      R(1640, 700, 110, 160), //        la roca partida
      R(1770, 740, 110, 120),
      roca(2420, 2660, 720), //         mirador sobre la fogata
    ],
    water: [R(700, 920, 160, 120), R(1000, 920, 160, 120), R(1300, 920, 160, 120)],
    climbs: [edgeClimb(-1, 3840, 540)],
    exits: [
      { side: 'left', from: 600, to: 860, room: '10', entry: 'este' },
      { side: 'right', from: 300, to: 860, room: '12', entry: 'oeste' },
      { side: 'top', from: 0, to: 260, room: '08', entry: 'abajo' },
      { side: 'bottom', from: 2840, to: 3000, room: '13', entry: 'arriba' },
    ],
    entries: { oeste: { x: 150, y: 860 }, este: { x: 3700, y: 860 }, arriba: { x: 150, y: 60 }, hoyo: { x: 3100, y: 860 }, fogata: { x: 2200, y: 860 } },
    fogata: { x: 2100, y: 860 },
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
    solids: [floor(0, 1920, 860, 1080), roca(300, 520, 700), roca(620, 820, 580)],
    climbs: [R(1840, -400, 80, 1260, { side: 1, shortcut: 'raiz-agua' })],
    curtain: R(1050, 0, 300, 860), // el agua cae delante de Inti
    exits: [
      { side: 'left', from: 300, to: 860, room: '11', entry: 'este' },
      { side: 'top', from: 1660, to: 1920, room: '06', entry: 'raiz', shortcut: 'raiz-agua' },
    ],
    entries: { oeste: { x: 150, y: 860 }, grava: { x: 800, y: 60 }, 'raiz-abajo': { x: 1780, y: 60 } },
    knots: [{ shortcut: 'raiz-agua', x: 1700, y: 860 }],
    enemies: [aleteo(1500, 200, zona(1100, 1650, 100, 840))], // tras la cortina de agua
    items: [planta('12-ortiga', 'Ortiga', 720, 580)],
    breakables: [arbusto('12-arbusto', 'Chuquiragua', 260, 860)],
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
    solids: [
      floor(0, 1920, 860, 1080),
      floor(2080, 3840, 860, 1080),
      R(900, 700, 300, 160),
      R(1200, 560, 300, 300),
      roca(1500, 1640, 710, 150), //  escalón para volver a subir a las rocas grandes
      R(1920, 1040, 160, 40),
    ],
    water: [R(1920, 900, 160, 140)],
    climbs: [edgeClimb(-1, 3840, 860)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '11', entry: 'hoyo' },
      { side: 'right', from: 300, to: 860, room: '14', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, este: { x: 3700, y: 860 } },
    enemies: [
      sombra(550, 860, 300, 880),
      rodador(1450, 560, -1, zona(300, 1500, 260, 880)), //   baja rodando de la roca grande
      aleteo(1700, 300, zona(1250, 2050, 150, 820)),
      { kind: 'sombra', boss: true, x: 3200, y: 860, zona: zona(2150, 3780, 500, 900) },
    ],
    arena: { trigger: 2250, walls: [R(2080, 300, 60, 560), R(3780, 300, 60, 560)] },
    items: [comida('13-papa', 1350, 560), piedras('13-piedras', 1000, 700, 3)],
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
    solids: [floor(0, 900, 560, 1080), floor(900, 1100, 720, 1080), floor(1100, 3840, 860, 1080)],
    exits: [
      { side: 'left', from: 200, to: 560, room: '13', entry: 'este' },
      { side: 'right', from: 300, to: 860, room: '15', entry: 'oeste', oneWay: true },
    ],
    entries: { oeste: { x: 150, y: 560 } },
    event: 'bestia',
    labels: [{ x: 450, y: 440, text: 'Repisa elevada: desde aquí se ve todo el recodo' }],
  },
  '15': {
    name: 'Angostura',
    map: { col: 3, row: 4 },
    w: 3840,
    h: 1080,
    solids: [floor(0, 3840, 860, 1080), R(2000, 0, 1840, 300), R(2800, 0, 1040, 500)],
    exits: [],
    entries: { oeste: { x: 150, y: 860 } },
    event: 'fin',
    labels: [{ x: 1500, y: 700, text: 'Las paredes se acercan · el rastro fresco sigue →' }],
  },
};

export default ROOMS;

/** La primera sala y entrada del capítulo. */
export const START = { room: '01', entry: 'inicio' };
