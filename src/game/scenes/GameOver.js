import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { drawSeparator } from '../ui/ornaments.js';

// Desmayo (flujo.md §2): en Guagua no hay Game Over. Cuando el frío, el hambre o los golpes llegan al
// límite, la pantalla se cubre (de escarcha o de oscuridad), aparece una frase de la abuelita y
// Inti despierta en la última fogata (o al inicio del nivel si aún no prendió ninguna).

const PHRASES = {
  frio: [
    'El páramo no perdona al que anda solo de noche, guagua.',
    'Cuando el frío aprieta, se busca el fuego antes que el camino.',
  ],
  golpes: [
    'El que se cae y se levanta, ya sabe dónde no pisar, guagua.',
    'Los golpes también enseñan el camino.',
  ],
  hambre: [
    'Barriga vacía no camina, guagua.',
    'Primero se come, después se sigue.',
  ],
};

export default class GameOver extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data) {
    this.reason = data.reason ?? 'frio';
    this.restart = data.restart; // { level, fogata }
  }

  create() {
    const cover = this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, this.reason === 'frio' ? 0xdfe9f7 : COLOR.INK)
      .setOrigin(0)
      .setAlpha(0);
    const night = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK).setOrigin(0).setAlpha(0);

    const lines = this.add.graphics().setAlpha(0);
    drawSeparator(lines, GAME_WIDTH / 2, GAME_HEIGHT / 2 - 70, 160);
    const phrase = Phaser.Utils.Array.GetRandom(PHRASES[this.reason]);
    const text = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, `«${phrase}»`, textStyle({ fontSize: '42px', fontStyle: 'italic', align: 'center', wordWrap: { width: 1300 } }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setAlpha(0);
    const who = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 80, 'Mama Tránsito', textStyle({ fontSize: '30px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setAlpha(0);

    this.tweens.chain({
      tweens: [
        { targets: cover, alpha: 0.9, duration: 1400, ease: 'Sine.easeIn' },
        { targets: night, alpha: 1, duration: 900 },
        { targets: [lines, text], alpha: 1, duration: 800 },
        { targets: who, alpha: 1, duration: 600 },
        { targets: [lines, text, who], alpha: 0, duration: 700, delay: 2400 },
      ],
      onComplete: () => {
        this.scene.stop('UI');
        this.scene.stop('Game');
        this.scene.start('Game', { ...this.restart, fromFaint: true }); // cierra esta escena
      },
    });
  }
}
