// Paleta oficial de Guagua (docs/specs/estetica.md §2, GUAGUA_DIRECCION_ARTISTICA.md §5).
// Cada color existe como número (para Graphics y tintes de Phaser) y como texto CSS (para Text).

const HEX = {
  INK: '#151321', //        contornos, siluetas, bandas de pantalla
  SHADOW: '#342844', //     sombras ambientales
  PONCHO: '#202B55', //     poncho de Inti
  ANDEAN_RED: '#C6283F', // bufanda, detalles
  FUCHSIA: '#D92F83', //    textiles de Killa
  TURQUOISE: '#078B9F', //  textiles, agua
  GOLD: '#F2B632', //       luz, bordados, selección en menús
  ORANGE: '#F58235', //     flores, chuquiragua, fuego
  STRAW: '#BFA15D', //      paja seca
  OLIVE: '#75834D', //      vegetación
  EARTH: '#68504A', //      tierra húmeda
  CREAM: '#F3D9B8', //      caras, lana, papel del libro
  CHEEK: '#DB7477', //      mejillas
  MIST: '#8897C0', //       niebla, montañas lejanas
  NIGHT: '#172344', //      cielo nocturno
  MOON: '#B9D3ED', //       luz de luna
};

/** Colores como texto CSS, para estilos de Phaser.Text. */
export const CSS = Object.freeze({ ...HEX });

/** Colores como número 0xRRGGBB, para Graphics, tintes y fondos. */
export const COLOR = Object.freeze(
  Object.fromEntries(Object.entries(HEX).map(([name, hex]) => [name, parseInt(hex.slice(1), 16)])),
);
