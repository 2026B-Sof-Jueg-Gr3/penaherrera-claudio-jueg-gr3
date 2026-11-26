// Narrativa «Las malas lunas» (docs/guion_cambio_niveles_1_2.md): se cuenta al terminar el
// Día 2 del nivel 0 y pone al jugador en contexto antes del nivel 1. Reemplaza los días 3–5 y
// los antiguos niveles 1, 2 y 3: la muerte de la abuelita, los dos hermanos solos, los lobos,
// la fiebre de Killa, Inti perdido en el bosque y los monstruos que se la llevan.
//
// Lo cuenta Killa ya grande, como el prólogo. Las frases de los personajes vienen del guion
// (Guagua.docx, escenas 6 a 16); las de Killa narrando y el grito de Inti son nuevas.
// Mismo formato que intro.js. Ilustraciones: src/assets/narrativa/malas_lunas/<key>.png; mientras
// no existan, se dibuja el fondo provisional con `mood` y `scene` (ui/backdrop.js).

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

  scenes: [
    {
      type: 'title',
      title: 'GUAGUA',
      text: 'Las malas lunas',
    },
    {
      // Escena 6: noche de lluvia, los cuentos que dan miedo y la canción de cuna.
      ...image('malas-01'),
      mood: 'fogon',
      lines: [
        { text: 'Esa noche llovió como si el Taita estuviera bravo. Y la abuelita nos contó los cuentos que daban miedo.' },
        { speaker: ABUELITA, text: 'Y si alguna vez van por la quebrada y oyen llorar a una guagua, no la alcen.' },
        { speaker: INTI, text: '¿Aunque esté solita?' },
        { speaker: ABUELITA, text: 'Al Guagua Auca no se le corre detrás. Se le canta, para que se duerma. Y se le deja ir.' },
        { speaker: ABUELITA, text: 'Y cuando pasa la Caja Ronca, tampoco se mira.' },
        { speaker: INTI, text: 'Abuelita, eso es mentira.' },
        { speaker: ABUELITA, text: 'Yo no he dicho que sea verdad. He dicho que no se mira.' },
        { text: 'Después nos cantó su canción de cuna, bajito, hasta que nos dormimos.' },
      ],
    },
    {
      // Escena 7: la helada.
      ...image('malas-02'),
      mood: 'amanecer',
      scene: { house: true, denseMist: true },
      lines: [
        { text: 'Después vino la helada. La abuelita caminaba cada vez más despacio. Se paraba en la cerca a respirar, y cuando Inti la miraba, ella sonreía para que no se preocupe.' },
      ],
    },
    {
      // Escena 8: «busquen al de blanco».
      ...image('malas-03'),
      mood: 'fogon',
      lines: [
        { speaker: ABUELITA, text: 'Inti. Escucha bien, que esto no es cuento.' },
        { speaker: ABUELITA, text: 'Ustedes saben sembrar. Saben dar de comer a los animales. Saben qué hierba es para el dolor de barriga y cuál es para la fiebre. Con eso se vive aquí arriba.' },
        { speaker: ABUELITA, text: 'Pero si algo pasa, si un día tienen que bajar, abajo vive gente que ustedes no conocen. Hay cosas que les van a dar miedo.' },
        { speaker: ABUELITA, text: 'Si un día bajan y tienen miedo, busquen al de blanco.' },
        { text: 'Esa noche la abuelita cerró los ojos. Afuera, solo el viento.' },
      ],
    },
    {
      // Escena 9: el entierro y el cóndor.
      ...image('malas-04'),
      mood: 'dia',
      scene: { denseMist: true },
      lines: [
        { text: 'La enterramos junto a la casa, con una cruz de palo y flores de chuquiragua. Muy alto, un cóndor dio una vuelta sobre nosotros.' },
        { speaker: KILLA, text: '¿Se la lleva?' },
        { speaker: INTI, text: 'El cóndor lleva a los que se van al otro lado del cerro. Para que no se pierdan.' },
      ],
    },
    {
      // Escena 10: las malas lunas. Los dos hermanos solos, sobreviviendo.
      ...image('malas-05'),
      mood: 'atardecer',
      scene: { house: true },
      lines: [
        { text: 'Desde entonces solo quedamos los dos. Inti hacía todo lo que hacía la abuelita: cavaba la chacra, cuidaba los animales, prendía el fogón.' },
        { text: 'Pero el páramo nos fue quitando todo. Las papas salían negras, quemadas por la helada. El maíz se pudría en la mazorca. El pasto del corral se secó.' },
      ],
    },
    {
      // Escena 10: la noche de los lobos.
      ...image('malas-06'),
      mood: 'noche',
      scene: { house: true, denseMist: true },
      grade: 'noche-niebla',
      lines: [
        { text: 'Una noche de niebla llegaron los lobos. Eran sombras con ojos amarillos, muchos ojos. Yana ladraba como loco e Inti salió con una antorcha.' },
        { text: 'Al amanecer faltaban los borregos. Después se fue la vaca. Después, los cuyes. Al final solo quedaron Wayra en el corral y Yana en la puerta.' },
        { text: 'Y una papa, que Inti partió a la mitad. Él me dio su mitad cuando creyó que yo no miraba.' },
      ],
    },
    {
      // Escena 11: la fiebre de Killa.
      ...image('malas-07'),
      mood: 'amanecer',
      scene: { house: true },
      lines: [
        { speaker: KILLA, text: 'Ñaño. Tengo frío. Pero también tengo calor.' },
        { speaker: INTI, text: 'Chuquiragua para la fiebre. Valeriana para dormir. Ortiga para la sangre.' },
        { speaker: INTI, text: 'Ya vengo, ñañita. Antes de que se esconda el sol.' },
        { speaker: KILLA, text: '¿Vas a entrar solo donde el Chuzalongo?' },
        { speaker: INTI, text: 'No voy solo. Voy con Yana.' },
      ],
    },
    {
      // Escena 12: el bosque de papel.
      ...image('malas-08'),
      mood: 'dia',
      scene: { denseMist: true },
      lines: [
        { text: 'Mi ñaño se puso el poncho rojo de la abuelita, se amarró la waraka a la cintura y entró al bosque de papel. Juntó las plantas. Pero cuando levantó la cabeza, el camino ya no estaba.' },
        { speaker: INTI, text: 'Chuzalongo, déjame ir. Mi ñaña está enferma.' },
        { text: 'Nadie le contestó. Se cayó por una pendiente de musgo, y todo se puso negro.' },
      ],
    },
    {
      // Escenas 13 y 14: Killa sola en la puerta.
      ...image('malas-09'),
      mood: 'noche',
      scene: { house: true },
      lines: [
        { speaker: KILLA, text: 'El Chuzalongo lo está haciendo dar vueltas. Pero mi ñaño es más vivo. Ya mismo viene. Ya mismo.' },
      ],
    },
    {
      // Escena 15: los monstruos de cuatro patas.
      ...image('malas-10'),
      mood: 'amanecer',
      scene: { denseMist: true },
      lines: [
        { text: 'Me despertó un ruido: clac, clac, clac. Entraron dos monstruos. No tenían cara. Tenían ojos de vidrio y cuatro patas.' },
        { speaker: KILLA, text: 'Se están disfrazando de gente. Para que no me asuste.' },
        { speaker: KILLA, text: 'Me están envolviendo. Como la abuelita envolvía el queso en hoja de achira. Para guardarme.' },
        { text: 'Quise gritar «¡ñaño!», pero solo me salió tos.' },
      ],
    },
    {
      // Escena 16: lo que Killa no vio (el jugador sabe la verdad; Inti no).
      ...image('malas-11'),
      mood: 'fogon',
      lines: [
        { text: 'Lo que yo no vi, me lo contaron muchos años después.' },
        { speaker: 'Daniela', text: 'Treinta y nueve y medio, por lo menos. Y respira mal.' },
        { speaker: 'Mateo', text: 'Aquí no hay adultos, Dani. Hace tiempo.' },
        { speaker: 'Daniela', text: 'No la podemos dejar.' },
        { text: 'Dejaron una nota en la mesa. Pero en la casa de arriba nadie sabía leer.' },
      ],
    },
    {
      // Nuevo: Inti los ve llevársela. Desde aquí empieza el nivel 1.
      ...image('malas-12'),
      mood: 'amanecer',
      scene: { valleyLights: true },
      lines: [
        { text: 'Mi ñaño despertó con el sol en la cara. Subió al filo del cerro, y desde ahí los vio: dos monstruos que bajaban la montaña, y en sus brazos, envuelta en una piel dorada, iba yo.' },
        { speaker: INTI, text: '¡Killa!' },
        { text: 'El viento se llevó su grito. Y mi ñaño, que nunca había bajado del cerro, bajó.' },
      ],
    },
    {
      type: 'title',
      title: 'GUAGUA',
      text: 'Capítulo 1 · Tras los monstruos',
    },
  ],

  // Al terminar: el nivel 1 (la partida ya se guardó al empezar esta narrativa).
  next: { scene: 'Game', data: { level: 1, continue: true }, fallback: { scene: 'Menu', data: {} } },
};
