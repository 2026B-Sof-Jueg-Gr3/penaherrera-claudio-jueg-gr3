import Phaser from 'phaser';

// Tipografía del juego (estetica.md §7, E-1). Va dentro del juego: no depende de internet.
import '@fontsource/alegreya/400.css';
import '@fontsource/alegreya/400-italic.css';
import '@fontsource/alegreya/700.css';
import '@fontsource/alegreya-sc/400.css';
import '@fontsource/alegreya-sc/700.css';

import { CSS } from './config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from './config/scale.js';
import Preload from './scenes/Preload.js';
import Menu from './scenes/Menu.js';
import Controls from './scenes/Controls.js';
import Intro from './scenes/Intro.js';
import Game from './scenes/Game.js';
import UI from './scenes/UI.js';
import GameOver from './scenes/GameOver.js';
import Bag from './scenes/Bag.js';
import Talk from './scenes/Talk.js';
import Quebrada from './scenes/Quebrada.js';
import Creditos from './scenes/Creditos.js';
import Sonido from './systems/Sonido.js';

// Configuración del juego (estetica.md §1, flujo.md §1).
// Escenas: carga, menú, controles, narrativa, nivel, interfaz del nivel y desmayo.
const config = {
  type: Phaser.AUTO, // WebGL; Canvas solo si el navegador no tiene WebGL
  parent: 'game',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: CSS.INK,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  render: {
    antialias: true,
    pixelArt: false, // arte dibujado a mano, no pixel art
  },
  input: {
    gamepad: true,
  },
  physics: {
    default: 'arcade',
    arcade: { gravity: { x: 0, y: 0 }, fps: 60, debug: false },
  },
  scene: [Preload, Menu, Controls, Intro, Game, UI, Bag, Talk, GameOver, Quebrada, Creditos],
};

const game = new Phaser.Game(config);
Sonido.init(); // música, ambiente y efectos andinos (systems/Sonido.js); M: silencio

// Solo en desarrollo: acceso desde la consola del navegador para depurar (`__GUAGUA__.scene…`).
if (import.meta.env.DEV) {
  window.__GUAGUA__ = game;
  window.__SONIDO__ = Sonido;
}

export default game;
