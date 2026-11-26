// Nivel 0 · La casa de arriba: los días con la abuelita (Fase 7). Cada día es una lista de
// pasos que se cumplen en orden. Los diálogos vienen del guion (Guagua.docx, Acto I).
//
// Cada paso:
//   talk   → conversación que se muestra al empezar el paso (opcional)
//   task   → texto de la tarea que se ve en pantalla mientras está pendiente
//   hint   → lo que dice la abuelita si se le habla durante la tarea
//   done   → qué la cumple: { event: 'dig' | 'poncho' | 'fogata' | 'pickup', id? , type? }
//            sin `done`, el paso termina al cerrar la conversación
//   grandma→ x adonde camina la abuelita al empezar el paso (se queda ahí)
//   time   → hora a la que pasa el día al empezar el paso ('dia' · 'atardecer' · 'noche')
//   rainbow→ true: aparece el arcoíris (cuichig) mientras dura el paso

const A = 'Abuelita';
const I = 'Inti';
const K = 'Killa';

export const DAYS = [
  {
    day: 1,
    title: 'Día 1 · La chacra',
    steps: [
      {
        id: 'despertar',
        time: 'dia',
        grandma: 1500,
        talk: [
          { text: 'Una mañana de niebla, en la casa de arriba.' },
          { speaker: A, text: 'Inti. Ya cantó el gallo dos veces. Al tercer canto, el que sigue durmiendo se queda sin colada.' },
          { speaker: I, text: 'Ñañita. Que no hay colada.' },
          { speaker: K, text: 'Yo ya estoy despierta. Es que los ojos están dormidos.' },
          { text: 'La abuelita se ríe sin hacer ruido.' },
          { speaker: A, text: 'Hoy sembramos la papa. Vamos a la chacra, guagua. Lleva el azadón.' },
        ],
      },
      {
        id: 'azadon',
        task: 'Toma el azadón de la abuelita, junto a la casa (E)',
        hint: 'El azadón está en el suelo, junto a la puerta, guagua.',
        done: { event: 'pickup', type: 'azadon' },
      },
      {
        id: 'cavar',
        task: 'Afloja la tierra de la chacra con el azadón (J)',
        hint: 'Aquí, en la chacra. Dale con el azadón, que la tierra está dura.',
        grandma: 2680, // al borde de la chacra
        done: { event: 'chacra' },
      },
      {
        id: 'arcoiris',
        rainbow: true,
        talk: [
          { text: 'Después de una llovizna, un arcoíris aparece sobre la quebrada. Killa levanta el brazo para señalarlo. La abuelita le agarra la mano en el aire, rápida.' },
          { speaker: A, text: 'Al cuichig no se le señala, guagua.' },
          { speaker: K, text: '¿Por qué?' },
          { speaker: A, text: 'Porque el cuichig vive en las aguas y es celoso. Si le apuntas, se te mete en el cuerpo y te enferma.' },
          { speaker: A, text: 'Hay que mirarlo de reojo, así. Y taparse con el poncho.' },
        ],
        task: 'Tápate con el poncho (mantén L) mientras esté el arcoíris',
        hint: 'De reojo, guagua. Tápate con el poncho hasta que se vaya.',
        done: { event: 'poncho', seconds: 2.5 },
      },
      {
        id: 'lena',
        time: 'atardecer',
        grandma: 1700,
        talk: [
          { speaker: A, text: 'Así, muy bien. Ya se fue. Ahora trae leña para el fogón, que la noche aquí arriba es fría.' },
        ],
        task: 'Trae leña y prende la fogata de la casa (E)',
        hint: 'La leña está junto a la casa. Con ella prende el fuego, guagua.',
        done: { event: 'fogata', id: 'fogata-casa' },
      },
      {
        id: 'cuento-taita',
        time: 'noche',
        talk: [
          { text: 'Los tres alrededor del fogón. Papas con cuero, máchica. Afuera, el viento silba en la paja del techo.' },
          { speaker: K, text: 'Abuelita. El del cuento.' },
          { speaker: A, text: '¿Cuál cuento?' },
          { speaker: K, text: 'El del Taita.' },
          { speaker: A, text: 'El Taita Imbabura es el cerro más viejo. Es el papá de todos los que vivimos en su falda.' },
          { speaker: A, text: 'Cuando está contento, se pone un sombrero de nube blanca. Cuando está bravo, se pone un sombrero negro y manda rayo y granizo.' },
          { speaker: I, text: '¿Y por qué se pone bravo?' },
          { speaker: A, text: 'Porque es enamorado de la Mama Cotacachi, la que tiene el manto de nieve. A veces pelean, como ustedes dos por la cobija. Y cuando pelean, cae granizo.' },
          { speaker: A, text: 'Pero siempre se perdonan. Dicen que en las noches de luna, el Taita la visita, y al otro día la Mama Cotacachi amanece blanquita de nieve nueva.' },
          { speaker: K, text: '¿Y los guaguas de ellos?' },
          { speaker: A, text: 'Los cerros chiquitos. Y nosotros. El Taita cuida a los que se cuidan entre sí. Al que anda solo de noche, ese sí se enoja.' },
          { text: 'Inti mira por la ventanita la silueta negra del cerro, como quien mira a alguien.' },
        ],
      },
    ],
  },
  // Días 2 a 5: pasos 7.2 a 7.5 de la Fase 7 (docs/PLAN_DE_FASES.md).
];
