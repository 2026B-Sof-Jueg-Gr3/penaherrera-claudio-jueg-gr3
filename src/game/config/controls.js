// Mapa de controles (docs/specs/mecanicas.md, aprobado).
// Cada acción lista sus teclas (nombres de Phaser.Input.Keyboard.KeyCodes)
// y sus botones de mando (índices del mapeo estándar de la Gamepad API).

/** Índices de botones del mapeo estándar (mando tipo Xbox). */
export const PAD = Object.freeze({
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  VIEW: 8,
  START: 9,
  LS: 10,
  RS: 11,
  UP: 12,
  DOWN: 13,
  LEFT: 14,
  RIGHT: 15,
});

/** Navegación de menús (mecanicas.md §2, "Menús"). */
export const MENU_BINDINGS = Object.freeze({
  up: { keys: ['UP', 'W'], pad: [PAD.UP], stick: 'up' },
  down: { keys: ['DOWN', 'S'], pad: [PAD.DOWN], stick: 'down' },
  left: { keys: ['LEFT', 'A'], pad: [PAD.LEFT], stick: 'left' },
  right: { keys: ['RIGHT', 'D'], pad: [PAD.RIGHT], stick: 'right' },
  confirm: { keys: ['ENTER', 'SPACE'], pad: [PAD.A] },
  back: { keys: ['ESC'], pad: [PAD.B] },
  // Pantalla de Controles: alternar entre la vista de teclado y la de mando.
  switchDevice: { keys: ['T'], pad: [PAD.Y] },
});

/**
 * Lo que se muestra en la pantalla de Controles (flujo.md §2, mecanicas.md).
 * Cada fila: acción, descripción breve y sus teclas / botones tal como se dibujan.
 * Teclas: texto de la tecla. Mando: A B X Y LB RB LT RT START VIEW, 'LS' (stick), 'LS-CLICK', 'DPAD-UP'.
 */
export const CONTROLS_PAGES = [
  {
    title: 'Inti a pie',
    rows: [
      { label: 'Moverse', keys: ['A', 'D'], pad: ['LS'] },
      { label: 'Correr', note: 'mantener', keys: ['Shift'], pad: ['LS-CLICK'] },
      { label: 'Saltar', keys: ['Espacio'], pad: ['A'] },
      { label: 'Trepar / bajar', keys: ['W', 'S'], pad: ['LS'] },
      { label: 'Acción', note: 'recoger, hablar, empujar, fogata', keys: ['E'], pad: ['B'] },
      { label: 'Azadón', note: 'romper, cavar', keys: ['J'], pad: ['X'] },
      { label: 'Espantar', note: 'golpe al suelo', keys: ['S', 'J'], pad: ['LS', 'X'], combo: true },
      { label: 'Lanzar piedra', note: 'mantener y soltar', keys: ['K'], pad: ['RT'] },
      { label: 'Poncho', note: 'mantener', keys: ['L'], pad: ['LB'] },
      { label: 'Mirar bien', note: 'mantener', keys: ['Q'], pad: ['LT'] },
      { label: 'Cantar', note: 'mantener', keys: ['C'], pad: ['DPAD-UP'] },
      { label: 'Llamar o montar a Wayra', keys: ['R'], pad: ['Y'] },
      { label: 'Abrir el bolso', note: 'lo que lleva Inti', keys: ['I'], pad: ['VIEW'] },
      { label: 'Libro de cuentos', keys: ['Tab'], pad: ['VIEW'] },
      { label: 'Pausa', keys: ['Esc'], pad: ['START'] },
    ],
  },
  {
    title: 'Montado en Wayra',
    rows: [
      { label: 'Moverse', keys: ['A', 'D'], pad: ['LS'] },
      { label: 'Galopar', note: 'mantener', keys: ['Shift'], pad: ['LS-CLICK'] },
      { label: 'Salto largo', note: 'grietas y riachuelos', keys: ['Espacio'], pad: ['A'] },
      { label: 'Escupir', note: 'aturde unos segundos', keys: ['J'], pad: ['X'] },
      { label: 'Desmontar', keys: ['R'], pad: ['Y'] },
    ],
    notes: [
      'Wayra carga sola la leña, las plantas y las piedras pesadas.',
      'Wayra no trepa: algunos caminos son solo a pie.',
    ],
  },
  {
    title: 'Órdenes a Yana',
    rows: [
      { label: 'Oler', note: 'muestra el hilo de luz morada', keys: ['1'], pad: ['RB', 'LS-UP'], combo: true },
      { label: 'Ladrar', note: 'espanta y avisa peligros', keys: ['2'], pad: ['RB', 'LS-RIGHT'], combo: true },
      { label: 'Cavar', note: 'raíces, objetos, pasar bajo cercas', keys: ['3'], pad: ['RB', 'LS-DOWN'], combo: true },
      { label: 'Ven', note: 'Yana corre hasta Inti', keys: ['4'], pad: ['RB', 'LS-LEFT'], combo: true },
      { label: 'Abrazar a Yana', note: 'junto a ella; quita el frío', keys: ['E'], pad: ['B'] },
    ],
    notes: [
      'Con mando: mantén RB para abrir la rueda y elige la orden con el stick.',
      'En la niebla, Yana camina delante para guiarte.',
    ],
  },
  {
    title: 'Killa',
    rows: [
      { label: 'Caminar', note: 'despacio', keys: ['A', 'D'], pad: ['LS'] },
      { label: 'Mirar, hablar, elegir', keys: ['E'], pad: ['B'] },
      { label: 'Esconderse', note: 'mantener', keys: ['L'], pad: ['LB'] },
    ],
    notes: ['Killa es pequeña y está enferma: no corre ni salta.'],
  },
];

/** Inti a pie (mecanicas.md §2). Se usará desde la Fase 2. */
export const PLAYER_BINDINGS = Object.freeze({
  left: { keys: ['A', 'LEFT'], pad: [PAD.LEFT], stick: 'left' },
  right: { keys: ['D', 'RIGHT'], pad: [PAD.RIGHT], stick: 'right' },
  up: { keys: ['W', 'UP'], pad: [PAD.UP], stick: 'up' },
  down: { keys: ['S', 'DOWN'], pad: [PAD.DOWN], stick: 'down' },
  run: { keys: ['SHIFT'], pad: [PAD.LS] }, // mando: activa y desactiva (M-2)
  jump: { keys: ['SPACE'], pad: [PAD.A] },
  action: { keys: ['E'], pad: [PAD.B] },
  hoe: { keys: ['J'], pad: [PAD.X] }, //       azadón; montado: escupir (M-4)
  stone: { keys: ['K'], pad: [PAD.RT] }, //    mantener para cargar, soltar para lanzar (M-3)
  poncho: { keys: ['L'], pad: [PAD.LB] },
  lookClosely: { keys: ['Q'], pad: [PAD.LT] }, // "Mirar bien"
  sing: { keys: ['C'], pad: [PAD.UP] },
  wayra: { keys: ['R'], pad: [PAD.Y] },
  yanaWheel: { keys: [], pad: [PAD.RB] },
  orderSmell: { keys: ['ONE'], pad: [] },
  orderBark: { keys: ['TWO'], pad: [] },
  orderDig: { keys: ['THREE'], pad: [] },
  orderCome: { keys: ['FOUR'], pad: [] },
  pause: { keys: ['ESC'], pad: [PAD.START] },
  bag: { keys: ['I'], pad: [PAD.VIEW] }, //    abrir el bolso (inventario)
  book: { keys: ['TAB'], pad: [PAD.VIEW] }, //   el Libro de cuentos irá dentro del bolso en el mando
});
