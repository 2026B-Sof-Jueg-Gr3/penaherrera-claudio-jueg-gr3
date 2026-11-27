// Nivel 1 · La Bestia (docs/guion_cambio_niveles_1_2.md §4). Empieza justo después de la
// narrativa «Las malas lunas»: Inti acaba de ver a los monstruos llevarse a Killa. PROVISIONAL: mientras
// llega el arte del nivel 1, se juega sobre el mismo escenario del nivel 0 (la casa, ahora
// vacía, el bosque, las lajas, el puente, el pajonal y el bosque del final), de la mañana a la
// noche, con las primeras peleas del juego contra las sombras de ojos amarillos (los lobos).
//
// Lo que cambia respecto al nivel 0: no está la abuelita, Inti ya lleva el azadón, hay más
// piedras para lanzar, y los lobos andan de noche (systems/Enemies.js, objects/Lobo.js).

import nivel00 from './nivel00.js';

const I = 'Inti';

/** Los pasos del nivel (mismo formato que los días del nivel 0, data/stories/nivel00Dias.js). */
const DAYS = [
  {
    day: 1, // sin título: ya se ve el del capítulo
    steps: [
      {
        id: 'casa-vacia',
        time: 'atardecer',
        talk: [
          { text: 'Los monstruos ya no se veían. En el barro del sendero quedaban sus huellas: unas grandes, y al lado, agujeritos, como de patas delgadas. Cuatro patas.' },
          { speaker: I, text: 'Te voy a encontrar, ñañita.' },
          { speaker: I, text: 'Yana. Busca a Killa.' },
        ],
        task: 'Pide a Yana que huela el rastro de Killa (1)',
        done: { event: 'yana-order', type: 'oler' },
      },
      {
        id: 'rastro',
        talk: [{ text: 'Un hilo de luz morada salía de la puerta y bajaba hacia el bosque. Era el olor de Killa.' }],
        task: 'Sigue el rastro hacia el bosque (Wayra: R)',
        done: { event: 'reach', from: 4050 },
      },
      {
        id: 'lobos',
        time: 'noche',
        talk: [
          { text: 'Cayó la noche, y con la niebla llegaron otra vez las sombras de ojos amarillos. Las mismas que se llevaron los borregos.' },
          { speaker: I, text: 'Esta vez no, Yana. Esta vez no se llevan nada.' },
        ],
        task: 'Espanta a la manada (J azadón · K piedra · 2 Yana ladra)',
        done: { event: 'pack-cleared', id: 'bosque' },
      },
      {
        id: 'puente',
        task: 'Sigue el rastro por las lajas y el puente',
        done: { event: 'reach', from: 7150 },
      },
      {
        id: 'lobo-viejo',
        talk: [
          { text: 'En el pajonal lo esperaba el más grande de todos: un lobo viejo, con un ojo blanco.' },
          { speaker: I, text: 'Déjame pasar. Mi ñaña va adelante.' },
        ],
        task: 'Espanta al lobo viejo (S+J espanta · 2 ladra · J escupe montado)',
        done: { event: 'pack-cleared', id: 'viejo' },
      },
      {
        id: 'raices',
        task: 'Rompe las raíces del final y sigue a los monstruos (J)',
        done: { event: 'exit' },
      },
      {
        // Final del nivel: la Bestia. Por ahora se cuenta; la persecución jugable llega con el
        // arte de la camioneta.
        id: 'bestia',
        time: 'dia',
        talk: [
          { text: 'Al otro lado del bosque, el camino de tierra bajaba hasta el valle. Al amanecer, Inti vio a los monstruos subir a Killa a una Bestia roja que rugía.' },
          { text: 'Corrió detrás de ella hasta que se le acabaron las piernas. La Bestia se perdió en el camino, y solo dejó en el barro una serpiente de escamas cuadradas.' },
          { speaker: I, text: 'Se la tragó la Bestia. Entonces vamos a buscar a la Bestia.' },
        ],
      },
    ],
  },
];

export default {
  ...nivel00,
  id: 1,
  name: 'La Bestia',
  days: DAYS,

  // Sin la abuelita: ya no está.
  grandma: null,

  // El rastro de Killa (orden 1 de Yana): hacia adelante, hasta la salida.
  scent: { to: nivel00.barrier?.exitX ?? nivel00.width - 200 },

  // Inti ya lleva el azadón; más piedras para la waraka.
  pickups: [
    ...nivel00.pickups.filter((p) => p.type !== 'azadon' && !p.fromDay),
    { id: 'n1-piedra-1', type: 'piedras', piece: 'rocas.piedraA', x: 3150, h: 26 },
    { id: 'n1-piedra-2', type: 'piedras', piece: 'rocas.piedraB', x: 4120, h: 26 },
    { id: 'n1-piedra-3', type: 'piedras', piece: 'rocas.piedraC', x: 7230, h: 26 },
    { id: 'n1-piedra-4', type: 'piedras', piece: 'rocas.piedraA', x: 7330, h: 26 },
  ],

  /**
   * Enemigos (systems/Enemies.js): solo andan de noche, cada uno en su tramo (from–to), sin
   * cruzar quebradas ni subir rocas. `pack`: cuando huyen todos los de una manada, la historia
   * avanza y esa manada no vuelve.
   */
  enemies: [
    { id: 'lobo-1', pack: 'bosque', x: 4450, from: 4000, to: 5180 },
    { id: 'lobo-2', pack: 'bosque', x: 4750, from: 4000, to: 5180 },
    { id: 'lobo-3', pack: 'bosque', x: 5050, from: 4000, to: 5180 },
    { id: 'lobo-viejo', pack: 'viejo', kind: 'loboViejo', x: 7900, from: 7150, to: 8120 },
  ],

  // Al terminar: el nivel 2 aún no existe.
  after: { banner: 'Continuará…' },
};
