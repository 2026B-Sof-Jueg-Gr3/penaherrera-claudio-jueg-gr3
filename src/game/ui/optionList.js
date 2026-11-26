import Phaser from 'phaser';
import { CSS } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from './theme.js';
import { drawOptionFrame, drawSeparator } from './ornaments.js';

// Lista de opciones con el estilo del menú principal: textos crema, la opción elegida dentro
// del marco dorado con rombos, separadores arriba y abajo, y soporte de ratón.
// Se usa en la pausa y en las confirmaciones.

/**
 * @param {Phaser.Scene} scene
 * @param {{x: number, y: number, labels: string[], step?: number, frameWidth?: number, depth?: number,
 *          onConfirm: (index: number) => void}} options
 * @returns {{container: Phaser.GameObjects.Container, move: (step: number) => void,
 *            confirm: () => void, select: (index: number) => void, selected: () => number}}
 */
export function createOptionList(scene, { x, y, labels, step = 74, frameWidth = 430, depth = 0, onConfirm }) {
  const container = scene.add.container(0, 0).setDepth(depth).setScrollFactor(0);
  const last = y + step * (labels.length - 1);

  const lines = scene.add.graphics();
  drawSeparator(lines, x, y - 70, 120);
  drawSeparator(lines, x, last + 68, 120);
  const frame = scene.add.graphics();
  container.add([lines, frame]);

  let selected = 0;
  const texts = labels.map((label, index) => {
    const text = scene.add
      .text(x, y + index * step, label, textStyle({ fontSize: '46px' }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setInteractive({ useHandCursor: true });
    text.on('pointerover', () => {
      if (container.visible) select(index);
    });
    text.on('pointerdown', () => {
      if (!container.visible) return;
      select(index);
      onConfirm(index);
    });
    container.add(text);
    return text;
  });

  function select(index) {
    selected = index;
    texts.forEach((text, i) => text.setColor(i === index ? '#FFF4E0' : CSS.CREAM).setAlpha(i === index ? 1 : 0.8));
    frame.clear();
    drawOptionFrame(frame, x, texts[index].y, frameWidth, 64);
  }

  select(0);
  return {
    container,
    select,
    selected: () => selected,
    move: (delta) => select(Phaser.Math.Wrap(selected + delta, 0, labels.length)),
    confirm: () => onConfirm(selected),
  };
}
