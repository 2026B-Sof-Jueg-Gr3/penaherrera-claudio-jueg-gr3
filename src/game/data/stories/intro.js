// Prólogo del juego (docs/specs/intro.md). Lo cuenta Killa ya grande, y en algunas escenas
// hablan los personajes con frases del guion. No revela la muerte de la abuelita ni la fiebre
// de Killa (N-2).
//
// Una historia es una lista de escenas. Cada escena tiene una ilustración y varias líneas:
//   { text }                    narración (Killa ya grande, en cursiva, sin nombre)
//   { speaker: 'Nombre', text } diálogo, con la pestaña del nombre
// `grade` (opcional) cambia la luz de la ilustración, p. ej. 'noche-niebla' convierte un
// atardecer en noche con niebla (ver Intro.applyGrade).
//
// Ilustraciones: src/assets/narrativa/prologo/<key>.png. Basta con copiar el archivo ahí y el
// juego lo detecta solo. Mientras no exista, se dibuja un fondo provisional con el ambiente de
// `mood` y los detalles de `scene` (ver ui/backdrop.js).
// Los textos para generar cada ilustración están en docs/arte/prompts_narrativa.md.

const FOUND = import.meta.glob('../../../assets/narrativa/prologo/*.{png,jpg,jpeg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
});
const image = (key) => {
  const match = Object.entries(FOUND).find(([file]) => file.split('/').pop().replace(/\.\w+$/, '') === key);
  return { key, path: match ? match[1] : null };
};

export const SPEAKERS = Object.freeze({
  ABUELITA: 'Mama Tránsito',
  INTI: 'Inti',
  KILLA: 'Killa',
});
const { ABUELITA, INTI, KILLA } = SPEAKERS;

export default {
  id: 'intro',

  scenes: [
    {
      ...image('prologo-01'),
      mood: 'amanecer',
      scene: { denseMist: true },
      lines: [
        { text: 'Cuando yo era guagua, el mundo terminaba donde terminaba el cerro.' },
        { text: 'Arriba, a cuatro mil metros, solo estábamos nosotros.' },
      ],
    },
    {
      ...image('prologo-02'),
      mood: 'dia',
      scene: { house: true },
      lines: [
        {
          text: 'La abuelita Tránsito, mi ñaño Inti y yo. Y Yana, un perro negro que no se separaba de él, y Wayra, una llama vieja que no quería a nadie.',
        },
      ],
    },
    {
      ...image('prologo-03'),
      mood: 'atardecer',
      scene: { valleyLights: true },
      lines: [
        { text: 'Abajo, decía la abuelita, vivía otra gente. Nosotros nunca la habíamos visto.' },
        { speaker: KILLA, text: 'Ñaño, ¿esas lucecitas de abajo son fogones?' },
        { speaker: INTI, text: 'No sé. Los fogones no se quedan quietos.' },
      ],
    },
    {
      ...image('prologo-04'),
      mood: 'fogon',
      lines: [
        { text: 'Cada noche, junto al fogón, la abuelita nos contaba quién cuidaba la montaña.' },
        {
          speaker: ABUELITA,
          text: 'El Taita Imbabura es el cerro más viejo. Es el papá de todos los que vivimos en su falda. Cuando está contento, se pone un sombrero de nube blanca. Cuando está bravo, manda granizo y trueno.',
        },
        { speaker: INTI, text: '¿Y por qué se pone bravo?' },
        {
          speaker: ABUELITA,
          text: 'El Taita cuida a los que se cuidan entre sí. Al que anda solo de noche, a ese sí se le enoja.',
        },
      ],
    },
    {
      ...image('prologo-05'),
      mood: 'dia',
      scene: { rainbow: true },
      lines: [
        { text: 'Y nos daba reglas.' },
        { speaker: ABUELITA, text: 'Al cuichig no se le señala, guagua.' },
        { speaker: KILLA, text: '¿Por qué?' },
        {
          speaker: ABUELITA,
          text: 'Porque es celoso. Si le apuntas, se te mete en el cuerpo y te enferma. Hay que mirarlo de reojo, así. Y taparse con el poncho.',
        },
        { text: 'Al bosque no se entra solo. Y al que llora en la quebrada se le canta, para que se duerma, y se le deja ir.' },
      ],
    },
    {
      ...image('prologo-06'),
      mood: 'atardecer',
      scene: { house: true },
      lines: [{ text: 'Inti se sabía todas las reglas de memoria. Las cumplía como se cumple una promesa.' }],
    },
    {
      ...image('prologo-07'),
      mood: 'noche',
      scene: { house: true, denseMist: true },
      // La ilustración es de atardecer: se pasa a noche y se le añade niebla que baja.
      grade: 'noche-niebla',
      lines: [{ text: 'Ninguno de los dos sabía que un día esos cuentos serían lo único que él tendría para encontrarme.' }],
    },
    {
      ...image('prologo-08'),
      mood: 'amanecer',
      scene: { denseMist: true },
      lines: [
        {
          text: 'Esta es la historia de ese viaje. Y empieza como empezaban todos los cuentos de la abuelita: una mañana de niebla, en la casa de arriba.',
        },
      ],
    },
    {
      type: 'title',
      title: 'GUAGUA',
      text: 'Capítulo 0 · La casa de arriba',
    },
  ],

  // Al terminar: el nivel 0. Mientras la escena Game no exista (paso 1.5), se vuelve al menú.
  next: { scene: 'Game', data: { level: 0 }, fallback: { scene: 'Menu', data: { select: 'newGame' } } },
};
