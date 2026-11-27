// Narrativa «Las malas lunas» (docs/guion_cambio_niveles_1_2.md): se cuenta al terminar el
// Día 2 del nivel 0 y pone al jugador en contexto antes del nivel 1. Reemplaza los días 3–5 y
// los antiguos niveles 1, 2 y 3: la muerte de la abuelita, los dos hermanos solos, los lobos,
// la fiebre de Killa, Inti perdido en el bosque y los monstruos que se la llevan.
//
// Lo cuenta Killa ya grande, como el prólogo. Las 10 escenas y sus ilustraciones son la
// propuesta del autor; las frases de los personajes vienen del guion (Guagua.docx, escenas 8 a
// 12) y lo que narra Killa es nuevo. Mismo formato que intro.js.
// Ilustraciones: src/assets/narrativa/malas_lunas/malas-01 … malas-10 (.webp); si falta alguna,
// se dibuja el fondo provisional con `mood` y `scene` (ui/backdrop.js).

import { SPEAKERS } from './intro.js';

const FOUND = import.meta.glob('../../../assets/narrativa/malas_lunas/*.{png,jpg,jpeg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const image = (key) => {
  const match = Object.entries(FOUND).find(([file]) => file.split('/').pop().replace(/\.\w+$/, '') === key);
  return { key, path: match ? match[1] : null };
};

const { ABUELITA, INTI, KILLA } = SPEAKERS;

export default {
  id: 'malasLunas',

  // Las 10 escenas de la propuesta del autor (2026-11-26), cada una con su ilustración:
  //   1 la despedida de la abuelita · 2 las malas lunas · 3 la última papa
  //   4 Killa amanece con fiebre · 5 Inti promete volver · 6 las plantas del bosque de papel
  //   7 la niebla borra el camino · 8 Inti vuelve a la casa · 9 la cama vacía
  //   10 los monstruos se llevan a Killa
  scenes: [
    { type: 'title', title: 'GUAGUA', text: 'Las malas lunas' },
    {
      // 1 · La despedida de la abuelita (escenas 7, 8 y 9 del guion).
      ...image('malas-01'),
      mood: 'dia',
      lines: [
        { text: 'Ese invierno llegó la helada, y la abuelita se fue apagando despacito. Una noche llamó a mi ñaño a su cama.' },
        { speaker: ABUELITA, text: 'Ustedes saben sembrar. Saben dar de comer a los animales. Saben qué hierba es para el dolor de barriga y cuál es para la fiebre. Con eso se vive aquí arriba.' },
        { speaker: ABUELITA, text: 'Si un día bajan y tienen miedo, busquen al de blanco.' },
        { text: 'Al amanecer ya no respiraba. La abuelita se había muerto.' },
        { text: 'La enterramos junto a la casa. Yo le puse flores de chuquiragua, e Inti se quedó con su sombrero en las manos. Muy alto, un cóndor dio una vuelta sobre nosotros.' },
        { speaker: KILLA, text: '¿Se la lleva?' },
        { speaker: INTI, text: 'El cóndor lleva a los que se van al otro lado del cerro. Para que no se pierdan.' },
      ],
    },
    {
      // 2 · Las malas lunas (escena 10).
      ...image('malas-02'),
      mood: 'amanecer',
      lines: [
        { text: 'Desde ese día solo quedamos los dos. Mi ñaño tenía diez años, y yo seis.' },
        { text: 'Inti hacía todo lo que hacía la abuelita: cavaba la chacra, cuidaba los animales, traía leña. Pero la helada quemaba las papas, y salían negras de la tierra.' },
        { text: 'De noche bajaban los lobos, sombras con ojos amarillos. Se comieron los borregos, después la vaca, después los cuyes. Al final solo quedaron Wayra en el corral y Yana en la puerta.' },
      ],
    },
    {
      // 3 · La última papa (escena 10).
      ...image('malas-03'),
      mood: 'fogon',
      lines: [
        { text: 'Una noche solo nos quedaba una papa. Inti la asó en el fogón y la partió a la mitad.' },
        { text: 'Después me pasó su mitad, despacito, cuando creyó que yo no miraba. Él se quedó con la cáscara, y se la dio a Yana.' },
      ],
    },
    {
      // 4 · Killa amanece con fiebre (escena 11).
      ...image('malas-04'),
      mood: 'amanecer',
      lines: [
        { text: 'A la mañana siguiente amanecí temblando. Inti me puso la mano en la frente y la quitó rápido, como si quemara.' },
        { speaker: KILLA, text: 'Ñaño. Tengo frío. Pero también tengo calor.' },
        { text: 'Me tapó con todas las cobijas, con los pellones y con su poncho. Pero la fiebre no bajaba.' },
      ],
    },
    {
      // 5 · Inti promete volver (escena 11): por qué sale.
      ...image('malas-05'),
      mood: 'amanecer',
      lines: [
        { text: 'Buscó los remedios de la abuelita, pero los frascos estaban vacíos.' },
        { speaker: INTI, text: 'Chuquiragua para la fiebre. Valeriana para dormir. Ortiga para la sangre.' },
        { text: 'Esas plantas crecían al otro lado del bosque de polylepis, donde la abuelita nunca nos dejaba entrar solos. Sin ellas, la fiebre no se iba a ir.' },
        { speaker: INTI, text: 'Ya vengo, ñañita. Antes de que se esconda el sol.' },
        { speaker: KILLA, text: '¿Vas a entrar solo donde el Chuzalongo?' },
        { speaker: INTI, text: 'No voy solo. Voy con Yana.' },
      ],
    },
    {
      // 6 · Las plantas del bosque de papel (escena 12).
      ...image('malas-06'),
      mood: 'dia',
      lines: [
        { text: 'El bosque de papel tenía árboles retorcidos, con la corteza roja que se pelaba como papel. Yana olía el camino delante de él.' },
        { text: 'Entre el musgo, Inti encontró las flores naranjas de la chuquiragua y la valeriana blanca. Las juntó una por una.' },
      ],
    },
    {
      // 7 · La niebla borra el camino (escena 12).
      ...image('malas-07'),
      mood: 'atardecer',
      lines: [
        { text: 'Pero cuando levantó la cabeza, el camino ya no estaba. La niebla lo había borrado, y los árboles parecían haberse movido.' },
        { text: 'Entre los troncos, por un segundo, algo pequeño con un sombrero enorme lo miró. O era una rama.' },
        { speaker: INTI, text: 'Chuzalongo, déjame ir. Mi ñaña está enferma.' },
        { text: 'Nadie le contestó. Dio vueltas y vueltas hasta que se hizo de noche.' },
      ],
    },
    {
      // 8 · Inti vuelve a la casa (nuevo).
      ...image('malas-08'),
      mood: 'amanecer',
      lines: [
        { text: 'Recién al otro amanecer encontró la salida. Corrió cerro arriba con las plantas apretadas en la mano, y Yana corría delante.' },
        { text: 'La puerta de la casa estaba abierta. Del techo no salía humo.' },
      ],
    },
    {
      // 9 · La cama vacía (nuevo).
      ...image('malas-09'),
      mood: 'amanecer',
      lines: [
        { speaker: INTI, text: '¿Killa?' },
        { text: 'La cama estaba vacía y las cobijas, en el suelo. Las plantas se le resbalaron de la mano.' },
        { text: 'Yana olfateó el umbral, gruñó bajito, y se quedó mirando el sendero que bajaba del cerro.' },
      ],
    },
    {
      // 10 · Los monstruos se llevan a Killa (nuevo).
      ...image('malas-10'),
      mood: 'atardecer',
      lines: [
        { text: 'Inti salió corriendo. Y desde la ladera los vio: dos monstruos altos que bajaban por el sendero. Tenían ojos de vidrio que brillaban, y caminaban con cuatro patas.' },
        { text: 'Uno de ellos me llevaba envuelta en una piel dorada. Solo se veía mi chullo rojo.' },
        { speaker: INTI, text: '¡Killa! ¡KILLA!' },
        { text: 'El viento se llevó su grito. Los monstruos no se dieron la vuelta, y la niebla se los tragó.' },
        { text: 'Y mi ñaño, que nunca había bajado del cerro, bajó a buscarme.' },
      ],
    },
    { type: 'title', title: 'GUAGUA', text: 'Capítulo 1 · La Bestia' },
  ],

  // Al terminar: el Capítulo 1 · La Bestia, la quebrada por salas (scenes/Quebrada.js), desde la
  // entrada. La partida ya quedó guardada en el nivel 1 al empezar esta narrativa.
  next: { scene: 'Quebrada', data: { fresh: true }, fallback: { scene: 'Menu', data: {} } },
};
