import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_SIZE } from '../config/scale.js';
import { textStyle, FONT, TEXT_SHADOW } from '../ui/theme.js';
import { drawDiamond } from '../ui/ornaments.js';

// Carga de recursos con barra de progreso (flujo.md §2), con los adornos del menú:
// una línea fina crema que se llena de dorado y un rombo que avanza en la punta.

const FONTS_TO_WAIT = [
  `400 36px ${FONT.BODY}`,
  `italic 400 36px ${FONT.BODY}`,
  `700 36px ${FONT.BODY}`,
  `400 64px ${FONT.TITLE}`,
  `700 64px ${FONT.TITLE}`,
];

export default class Preload extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    this.createProgressBar();
    // El juego vive en /jugar/: subir un nivel conserva la ruta en local y en GitHub Pages.
    const menuFondo = new URL('../assets/images/provisional/menu-fondo.png', window.location.href).href;
    this.load.image('menu-fondo', menuFondo);
  }

  async create() {
    // Phaser dibuja los textos en un canvas: si la fuente no está lista, saldría Georgia.
    try {
      // (Con tope de 3 s: si una fuente no termina de cargar, el juego no se queda en «Cargando…».)
      await Promise.race([Promise.all(FONTS_TO_WAIT.map((font) => document.fonts.load(font))), new Promise((r) => setTimeout(r, 3000))]);
    } catch {
      // Sin fuentes el juego sigue funcionando con la tipografía de respaldo.
    }
    this.scene.start('Menu');
  }

  createProgressBar() {
    const width = 640;
    const x = (GAME_WIDTH - width) / 2;
    const y = GAME_HEIGHT / 2 + 20;

    this.add
      .text(GAME_WIDTH / 2, y - 60, 'Cargando…', textStyle({ fontSize: `${TEXT_SIZE.HINT}px`, fontStyle: 'italic' }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);

    const bar = this.add.graphics();
    const draw = (value) => {
      bar.clear();
      bar.lineStyle(2, COLOR.CREAM, 0.3);
      bar.lineBetween(x, y, x + width, y);
      bar.lineStyle(3, COLOR.GOLD, 1);
      bar.lineBetween(x, y, x + width * value, y);
      bar.fillStyle(COLOR.CREAM, 0.6);
      bar.fillCircle(x - 8, y, 3);
      bar.fillCircle(x + width + 8, y, 3);
      drawDiamond(bar, x + width * value, y, 12);
    };
    draw(0);
    this.load.on(Phaser.Loader.Events.PROGRESS, draw);
  }
}
