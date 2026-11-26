// Escala común del juego (docs/specs/personajes.md §1 y estetica.md §1).

/** Resolución lógica: todo el juego se diseña sobre 1920 × 1080 y Phaser lo adapta a la ventana. */
export const GAME_WIDTH = 1920;
export const GAME_HEIGHT = 1080;

/** H: altura de Inti de pie, con sombrero y sin el azadón. Base de todas las medidas. */
export const H = 120;

/** Altura en pantalla de cada personaje, en píxeles (personajes.md §1). */
export const CHARACTER_HEIGHT = Object.freeze({
  INTI: H,
  KILLA: Math.round(0.76 * H),
  YANA: Math.round(0.5 * H),
  WAYRA: Math.round(1.55 * H),
  INTI_MOUNTED: 2 * H,
});

/** Los sprites se dibujan al doble y se muestran a esta escala para verse nítidos. */
export const SPRITE_SCALE = 0.5;

/** Tamaños de texto mínimos sobre 1080 de alto (estetica.md §7). */
export const TEXT_SIZE = Object.freeze({
  HINT: 28,
  BODY: 36,
  OPTION: 44,
  TITLE: 64,
});
