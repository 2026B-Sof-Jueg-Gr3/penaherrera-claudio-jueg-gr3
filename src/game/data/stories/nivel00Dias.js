// Nivel 0 · La casa de arriba: los días con la abuelita (Fase 7). Cada día es una lista de
// pasos que se cumplen en orden. Los diálogos vienen del guion (Guagua.docx, Acto I).
//
// Cada paso:
//   talk   → conversación que se muestra al empezar el paso (opcional)
//   task   → texto de la tarea que se ve en pantalla mientras está pendiente
//   hint   → lo que dice la abuelita si se le habla durante la tarea
//   done   → qué la cumple: { event, id?, type?, … } — los eventos están en systems/Story.js
//            ('chacra' · 'dig' · 'poncho' · 'fogata' · 'pickup' · 'mount' · 'yana-order' ·
//            'yana-dig' · 'reach'); sin `done`, el paso termina al cerrar la conversación
//   grandma→ x adonde camina la abuelita al empezar el paso (se queda ahí)
//   grandmaGo → x lejana adonde la abuelita se adelanta (se desvanece y aparece allá)
//   give   → lo que la abuelita le da a Inti al terminar la conversación ({ lena: 1 })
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
  {
    // Paso 7.2. El guion no tiene diálogos para la mañana del corral (escena 1: el corral con
    // borregos, una vaca y la llama; Yana en la puerta): la abuelita da las tareas con sus
    // frases sueltas de siempre (objects/Grandma.js). La escena 5 va tal cual del guion. El
    // guion no tiene cuento para esta noche: el día se cierra junto al fogón, sin cuento.
    day: 2,
    title: 'Día 2 · El corral',
    steps: [
      {
        id: 'manana',
        time: 'dia',
        grandma: 780, // junto al corral
        talk: [
          { text: 'Otra mañana en la casa de arriba. En el corral, los borregos, la vaca y la llama. Yana duerme enroscada en la puerta.' },
          { speaker: A, text: 'Esa llama es terca como tu abuelo. Háblale bonito y te lleva.' },
        ],
      },
      {
        id: 'wayra',
        task: 'Monta a Wayra en el corral (R junto a la llama)',
        hint: 'Acércate despacito a la Wayra y súbete, guagua (R).',
        done: { event: 'mount' },
      },
      {
        id: 'yana-oler',
        talk: [{ speaker: A, text: 'La Yana te sigue a todas partes. Cuídala, que ella también te cuida.' }],
        task: 'Pide a Yana que olfatee (1)',
        hint: 'Dile a la Yana que huela (1). Ella sabe dónde hay algo enterrado.',
        done: { event: 'yana-order', type: 'oler' },
      },
      {
        id: 'yana-cavar',
        task: 'Lleva a Yana a la tierra blanda, detrás del corral, y pídele que cave (3)',
        hint: 'Detrás del corral la tierra está blanda. Que la Yana cave ahí (3).',
        done: { event: 'yana-dig', near: 240, range: 900 },
      },
      {
        id: 'bosque',
        time: 'atardecer',
        grandmaGo: 4440, // la abuelita se adelanta al filo del bosque
        task: 'Ve al filo del bosque y junta leña (E)',
        hint: 'Ahí, la leña seca, entre los árboles de papel.',
        done: { event: 'pickup', id: 'lena-bosque' },
      },
      {
        id: 'chuzalongo',
        talk: [
          { text: 'El borde de un bosque de árboles retorcidos, de corteza roja que se pela como papel. Adentro, niebla. Killa da unos pasos para entrar, curiosa. La abuelita la llama desde lejos, cargando un atado de leña.' },
          { speaker: A, text: '¡Killa! Ahí no.' },
          { speaker: K, text: '¿Por qué, abuelita? Son árboles de papel.' },
          { speaker: A, text: 'Ahí vive el Chuzalongo. Es chiquito como ustedes, pero viejo como el cerro. Tiene un sombrero grandísimo y los pies al revés.' },
          { speaker: A, text: 'Le gusta jugar con los guaguas que entran solos: les cambia los caminos de lugar, les hace dar vueltas y vueltas hasta que se hace de noche.' },
          { speaker: I, text: '¿Y cómo se le gana?' },
          { text: 'La abuelita le entrega la leña.' },
          { speaker: A, text: 'No entrando solo.' },
        ],
        give: { lena: 1 },
      },
      {
        id: 'volver',
        grandmaGo: 1700, // vuelve a casa por delante
        task: 'Vuelve a casa con la leña',
        hint: 'A la casa, guagua, que ya oscurece.',
        done: { event: 'reach', to: 1900 },
      },
      {
        id: 'fogon',
        time: 'noche',
        task: 'Descansa junto al fogón de la casa (E)',
        hint: 'Ven al fuego, guagua. Descansa.',
        done: { event: 'fogata', id: 'fogata-casa', again: true },
      },
      {
        // Cierre del nivel 0: romper las raíces del final y seguir el camino. Al pasarlas se
        // cuenta la narrativa «Las malas lunas» y empieza el nivel 1 (level.after).
        id: 'raices',
        talk: [{ text: 'Esa noche Inti no podía dormir. Al final del camino, las raíces del árbol viejo cerraban el paso, y del otro lado soplaba un viento que olía a lejos.' }],
        task: 'Rompe las raíces al final del camino y sigue adelante (J)',
        hint: 'Mañana será otro día, guagua.',
        done: { event: 'exit' },
      },
    ],
  },
  // Días 3 a 5: se cuentan en la narrativa «Las malas lunas» (data/stories/malasLunas.js).
];
