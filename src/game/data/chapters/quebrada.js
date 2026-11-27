// Capítulo 1 · La Bestia — La quebrada (boceto del autor, 2026-11-26): 15 salas en cinco
// alturas. PRUEBA CON BLOQUES (paso B): solo la forma de cada sala, sus salidas y sus
// atajos, para jugar el recorrido antes de dibujar el arte por capas.
//
// Medidas (mecanicas.md §7, Inti = 120 px, pantalla = 1920 × 1080):
//   desnivel ≤ 160 px se salta (más alto: se trepa o es de un solo sentido)
//   hoyos y pozas de 160 px: se cruzan caminando (corriendo, hasta 220 px)
//
// Cada sala:
//   w, h      tamaño en píxeles (1 pantalla = 1920 × 1080)
//   map       { col, row } en el mapa (fila = altura: 0 borde … 4 fondo)
//   solids    rectángulos de roca { x, y, w, h }; `shortcut` = es la raíz que tapa ese atajo
//   ledges    repisas que se atraviesan desde abajo { x, y, w } (S para bajar de ellas)
//   climbs    zonas para trepar (W) { x, y, w, h, side }: side +1 = la pared está a la derecha
//             de Inti, -1 = a la izquierda. Si suben por encima de la sala, llevan a otra.
//   water     agua { x, y, w, h }: Inti sale mojado a la última orilla firme
//   exits     salidas { side: left|right|top|bottom, from, to (tramo del borde), room, entry }
//             `oneWay`: no hay vuelta por ahí · `shortcut`: cerrada hasta abrir ese atajo
//   entries   dónde aparece Inti { x, y } (y = suelo; si está arriba, cae)
//   knots     raíces que se sueltan con E (abren un atajo; solo existen en el lado que lo abre)
//   labels    notas del boceto { x, y, text }
//   event     algo que pasa en la sala ('bestia', 'fin')
//   gravel    grava { x, y, w, h, dir }: Inti se desliza cuesta abajo hacia `dir` (paso C)
//   fogata    { x, y }: se descansa con E (vida llena, piedras, y ahí se vuelve al desmayarse)
//   enemies   los tres del capítulo (diseño del autor, systems/Enemies.js), cada uno con su
//             TERRITORIO `zona` { x1, x2, y1, y2 } (objects/territorio.js), como en Hollow
//             Knight: no sale de él, hace su vida dentro (pasea, descansa, duerme) y solo ataca
//             si Inti entra. Ningún territorio cubre una entrada de la sala.
//             sombra (Sombra del Pajonal, en su tramo de suelo) · aleteo (Aleteo de la Grieta,
//             colgado de una pared; su territorio es aire) · rodador (Rodador de Piedra, en
//             una pendiente). Vuelven al entrar otra vez a la sala, salvo el jefe (`boss`: la
//             Sombra vieja), que huye para siempre
//   arena     el jefe cierra la sala al acercarse: { trigger: x, walls: [rects] }
//
// Los bordes de cada sala son paredes salvo en sus salidas (las pone la escena).

const R = (x, y, w, h, extra = {}) => ({ x, y, w, h, ...extra });

/** Suelo desde `y` hasta el fondo de la sala, entre x1 y x2. */
const floor = (x1, x2, y, roomH) => R(x1, y, x2 - x1, roomH - y);

/**
 * Repisas en zigzag para subir y bajar por un pozo: cada `step` px una repisa, alternando
 * izquierda y derecha (`firstLeft`). Las de un lado y otro se montan un poco (unos 120 px):
 * en esa franja se sube saltando recto, a través de la repisa de arriba.
 */
function zigzag({ fromY, toY, step = 160, left, right, firstLeft = true }) {
  const ledges = [];
  for (let y = fromY, i = 0; y >= toY; y -= step, i += 1) {
    const isLeft = (i % 2 === 0) === firstLeft;
    const [x1, x2] = isLeft ? left : right;
    ledges.push({ x: x1, y, w: x2 - x1 });
  }
  return ledges;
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

const ROOMS = {
  // ======================================================================= 1 · BORDE
  '01': {
    name: 'Entrada',
    map: { col: 0, row: 0 },
    w: 3840,
    h: 1080,
    solids: [floor(0, 2900, 860, 1080), floor(3060, 3840, 860, 1080), R(3780, 300, 60, 560, { shortcut: 'raiz-puente' })],
    exits: [
      { side: 'bottom', from: 2900, to: 3060, room: '04', entry: 'arriba' },
      { side: 'right', from: 300, to: 860, room: '02', entry: 'oeste', shortcut: 'raiz-puente' },
    ],
    entries: { inicio: { x: 300, y: 860 }, hoyo: { x: 3250, y: 860 }, este: { x: 3650, y: 860 } },
    enemies: [sombra(1700, 860, 700, 2800)],
    labels: [
      { x: 600, y: 700, text: 'Pajonal dorado · primera vista de la quebrada' },
      { x: 3000, y: 760, text: '↓ bajada a la cornisa' },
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
      R(700, 860, 2440, 40), // el puente: debajo, el vacío
      floor(3140, 3580, 860, 1080),
      floor(3740, 3840, 860, 1080),
      R(0, 300, 60, 560, { shortcut: 'raiz-puente' }),
    ],
    exits: [
      { side: 'left', from: 300, to: 860, room: '01', entry: 'este', shortcut: 'raiz-puente' },
      { side: 'right', from: 300, to: 860, room: '03', entry: 'oeste' },
      { side: 'bottom', from: 3580, to: 3740, room: '06', entry: 'arriba' },
    ],
    entries: { oeste: { x: 200, y: 860 }, este: { x: 3300, y: 860 }, hoyo: { x: 3790, y: 860 } },
    knots: [{ shortcut: 'raiz-puente', x: 200, y: 860 }],
    enemies: [aleteo(760, 520, zona(400, 1500, 250, 840)), aleteo(2700, 460, zona(2100, 3150, 250, 840))],
    labels: [
      { x: 1900, y: 760, text: 'Puente de raíces · el cauce, muy abajo, entre la niebla' },
      { x: 3620, y: 760, text: '↓ repisas del este' },
    ],
  },
  '03': {
    name: 'Mirador',
    map: { col: 2, row: 0 },
    w: 1920,
    h: 1080,
    solids: [floor(0, 1920, 860, 1080), R(900, 700, 300, 40), R(1300, 540, 500, 40)],
    exits: [{ side: 'left', from: 300, to: 860, room: '02', entry: 'este' }],
    entries: { oeste: { x: 150, y: 860 } },
    enemies: [aleteo(1880, 300, zona(1100, 1900, 100, 840))],
    labels: [
      { x: 1550, y: 440, text: '★ Pista de los montañistas\n(envoltorio brillante)' },
      { x: 600, y: 700, text: 'Desde arriba se ve la cortina de agua' },
    ],
  },

  // ======================================================================= 2 · CORNISAS
  '04': {
    name: 'Cornisa de las huellas',
    map: { col: 0, row: 1 },
    w: 3840,
    h: 1080,
    solids: [floor(0, 1500, 700, 1080), floor(1660, 3840, 700, 1080)],
    climbs: [edgeClimb(-1, 3840, 700)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '01', entry: 'hoyo' },
      { side: 'bottom', from: 1500, to: 1660, room: '07', entry: 'arriba' },
      { side: 'right', from: 0, to: 700, room: '05', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, hoyo: { x: 1760, y: 700 }, este: { x: 3700, y: 700 } },
    enemies: [sombra(900, 700, 300, 1450), sombra(2600, 700, 1850, 3550)],
    labels: [
      { x: 150, y: 300, text: '↑ W: trepar\na la entrada' },
      { x: 900, y: 600, text: 'Huellas de botas y hoyos de bastón' },
      { x: 1600, y: 600, text: '↓ abertura bajo el borde' },
      { x: 2700, y: 600, text: 'Las huellas siguen →' },
    ],
  },
  '05': {
    name: 'Escalones de roca',
    map: { col: 1, row: 1 },
    w: 3840,
    h: 2160,
    solids: [
      floor(0, 700, 700, 2160),
      floor(700, 1100, 860, 2160),
      floor(1100, 1500, 1020, 2160),
      floor(1500, 1900, 1180, 2160),
      floor(1900, 2300, 1340, 2160),
      floor(2300, 2700, 1500, 2160),
      floor(2700, 3100, 1660, 2160),
      floor(3100, 3480, 1820, 2160),
      floor(3640, 3840, 1820, 2160),
    ],
    exits: [
      { side: 'left', from: 0, to: 700, room: '04', entry: 'este' },
      { side: 'bottom', from: 3480, to: 3640, room: '08', entry: 'arriba' },
    ],
    entries: { oeste: { x: 150, y: 700 }, hoyo: { x: 3300, y: 1820 } },
    enemies: [
      rodador(900, 860, 1, zona(700, 2300, 560, 1400)), //   baja rodando los escalones
      rodador(2100, 1340, 1, zona(1900, 3150, 1040, 1840)),
      aleteo(3800, 1200, zona(3000, 3840, 900, 1650)),
    ],
    labels: [
      { x: 1500, y: 900, text: 'Escalones de 160 px: se bajan y se suben' },
      { x: 3520, y: 1700, text: '↓ el pozo' },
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
    ],
    ledges: zigzag({ fromY: 2960, toY: 240, left: [0, 1020], right: [900, 1920], firstLeft: false }),
    climbs: [edgeClimb(-1, 1920, 240)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '02', entry: 'hoyo' },
      { side: 'left', from: 900, to: 1200, room: '08', entry: 'este' },
      { side: 'bottom', from: 300, to: 600, room: '09', entry: 'arriba', oneWay: true },
      { side: 'bottom', from: 1600, to: 1760, room: '12', entry: 'raiz-abajo', shortcut: 'raiz-agua' },
    ],
    entries: { arriba: { x: 150, y: 60 }, oeste: { x: 120, y: 1200 }, raiz: { x: 1840, y: 3120 } },
    enemies: [aleteo(40, 2400, zona(0, 1200, 1950, 3100)), aleteo(1880, 1600, zona(700, 1920, 1250, 2000)), aleteo(1880, 760, zona(700, 1920, 350, 1150))],
    labels: [
      { x: 420, y: 3000, text: '↓ ladera de grava\n(sin vuelta)' },
      { x: 1660, y: 3020, text: 'Raíz enredada\n(se suelta desde abajo)' },
      { x: 300, y: 1080, text: '← al pozo' },
      { x: 300, y: 150, text: '↑ W: al puente' },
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
    ],
    ledges: zigzag({ fromY: 1820, toY: 920, left: [1500, 1760], right: [1660, 1920] }),
    climbs: [edgeClimb(-1, 1920, 760)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '04', entry: 'hoyo' },
      { side: 'bottom', from: 1700, to: 1920, room: '10', entry: 'arriba' },
    ],
    entries: { arriba: { x: 150, y: 60 }, abajo: { x: 1600, y: 1980 } },
    enemies: [aleteo(1880, 1300, zona(1500, 1920, 900, 1850))],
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
    solids: [floor(260, 1920, 3120, 3240)],
    ledges: zigzag({ fromY: 2960, toY: 240, left: [0, 1020], right: [900, 1920] }),
    climbs: [edgeClimb(1, 1920, 240)],
    exits: [
      { side: 'top', from: 1660, to: 1920, room: '05', entry: 'hoyo' },
      { side: 'right', from: 900, to: 1200, room: '06', entry: 'oeste' },
      { side: 'bottom', from: 0, to: 260, room: '11', entry: 'arriba' },
    ],
    entries: { arriba: { x: 1760, y: 60 }, este: { x: 1800, y: 1200 }, abajo: { x: 360, y: 3120 } },
    enemies: [aleteo(1880, 2520, zona(800, 1920, 2250, 3100)), aleteo(40, 1560, zona(0, 1100, 1250, 1900)), aleteo(40, 680, zona(0, 1100, 350, 1000))],
    labels: [
      { x: 960, y: 1600, text: 'El pozo vertical: de pared a pared' },
      { x: 1500, y: 1080, text: '→ repisas del este' },
      { x: 130, y: 3000, text: '↓ cruce' },
      { x: 1700, y: 150, text: '↑ W' },
    ],
  },
  '09': {
    name: 'Ladera de grava',
    map: { col: 2, row: 2 },
    w: 3840,
    h: 1620,
    solids: [floor(0, 500, 400, 1620), ...gravelSteps(500, 400, 3300, 1360, 1620), floor(3300, 3400, 1360, 1620), floor(3640, 3840, 1360, 1620)],
    gravel: [R(500, 300, 2900, 1100, { dir: 1 })], // hasta el borde del hoyo: el impulso lleva a la cortina
    exits: [{ side: 'bottom', from: 3400, to: 3640, room: '12', entry: 'grava', oneWay: true }],
    entries: { arriba: { x: 150, y: 60 } },
    labels: [
      { x: 1500, y: 520, text: 'Grava: Inti se desliza cuesta abajo (D acelera · A frena · Espacio salta)' },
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
      floor(860, 1150, 860, 1080),
      floor(1310, 1600, 860, 1080),
      floor(1760, 2050, 860, 1080),
      floor(2210, 2500, 860, 1080),
      floor(2660, 3840, 860, 1080),
      R(0, 1040, 3840, 40), // el fondo de las pozas
    ],
    water: [R(700, 900, 160, 140), R(1150, 900, 160, 140), R(1600, 900, 160, 140), R(2050, 900, 160, 140), R(2500, 900, 160, 140)],
    climbs: [edgeClimb(-1, 3840, 860)],
    exits: [
      { side: 'top', from: 0, to: 260, room: '07', entry: 'abajo' },
      { side: 'right', from: 300, to: 860, room: '11', entry: 'oeste' },
    ],
    entries: { arriba: { x: 150, y: 60 }, este: { x: 3700, y: 860 } },
    enemies: [sombra(2900, 860, 2660, 3500), aleteo(1225, 560, zona(700, 1700, 300, 850)), aleteo(2125, 560, zona(1650, 2600, 300, 850))],
    labels: [
      { x: 1600, y: 700, text: 'Pozas: piedras anchas sobre el agua' },
      { x: 3300, y: 700, text: '★ pared falsa (azadón, más adelante)' },
    ],
  },
  '11': {
    name: 'Cruce del cauce',
    map: { col: 1, row: 3 },
    w: 3840,
    h: 1080,
    solids: [
      floor(0, 2840, 860, 1080),
      floor(3000, 3840, 860, 1080),
      R(350, 700, 300, 40),
      R(0, 540, 400, 40),
      R(1300, 700, 110, 160), // la roca partida
      R(1430, 740, 110, 120),
    ],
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
      { x: 1420, y: 620, text: 'LA ROCA PARTIDA (para ubicarse)' },
      { x: 2100, y: 700, text: 'Fogata: E para descansar y guardar' },
      { x: 2900, y: 760, text: 'Marcas de garras ↓' },
      { x: 200, y: 440, text: '↑ W: al pozo' },
    ],
  },
  '12': {
    name: 'Cortina de agua',
    map: { col: 2, row: 3 },
    w: 1920,
    h: 1080,
    solids: [floor(0, 1920, 860, 1080)],
    climbs: [R(1840, -400, 80, 1260, { side: 1, shortcut: 'raiz-agua' })],
    curtain: R(1050, 0, 300, 860), // el agua cae delante de Inti
    exits: [
      { side: 'left', from: 300, to: 860, room: '11', entry: 'este' },
      { side: 'top', from: 1660, to: 1920, room: '06', entry: 'raiz', shortcut: 'raiz-agua' },
    ],
    entries: { oeste: { x: 150, y: 860 }, grava: { x: 800, y: 60 }, 'raiz-abajo': { x: 1780, y: 60 } },
    knots: [{ shortcut: 'raiz-agua', x: 1700, y: 860 }],
    enemies: [aleteo(1500, 200, zona(1100, 1650, 100, 840))], // tras la cortina de agua
    labels: [
      { x: 1200, y: 300, text: 'Cortina de agua' },
      { x: 1700, y: 700, text: 'Raíz tras el agua' },
      { x: 400, y: 700, text: '★ recuerdo de la abuelita (más adelante)' },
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
      sombra(500, 860, 250, 880),
      rodador(1450, 560, -1, zona(300, 1500, 260, 880)), //   baja rodando de la roca grande
      { kind: 'sombra', boss: true, x: 3200, y: 860, zona: zona(2150, 3780, 500, 900) },
    ],
    arena: { trigger: 2250, walls: [R(2080, 300, 60, 560), R(3780, 300, 60, 560)] },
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
