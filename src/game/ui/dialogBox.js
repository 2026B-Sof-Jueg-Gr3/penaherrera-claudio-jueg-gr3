import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH } from '../config/scale.js';
import { textStyle, TEXT_SHADOW } from './theme.js';
import { drawDiamond } from './ornaments.js';

// Cuadro de diálogo de la narrativa (referencia del autor:
// docs/arte/referencias/narrativa_referencia.webp). Panel oscuro con doble borde crema,
// volutas en las esquinas, adorno central arriba, pestaña con el nombre de quien habla y una
// flecha que indica que se puede continuar. Se reutilizará en los diálogos dentro del juego.

export const DIALOG = Object.freeze({
  x: GAME_WIDTH / 2,
  top: 752,
  width: 1400,
  height: 272,
  padX: 110,
  padTop: 50,
});

const LEFT = DIALOG.x - DIALOG.width / 2;
const RIGHT = DIALOG.x + DIALOG.width / 2;
const BOTTOM = DIALOG.top + DIALOG.height;

/** Voluta (espiral corta) en una esquina. sx, sy = 1 o -1 indican hacia dónde se enrolla. */
function curl(g, x, y, sx, sy) {
  g.lineStyle(2.5, COLOR.CREAM, 0.95);
  g.beginPath();
  g.arc(x + 14 * sx, y + 14 * sy, 14, sx > 0 ? Math.PI : 0, sx > 0 ? Math.PI * 2.6 : Math.PI * 1.6, sx < 0);
  g.strokePath();
  g.beginPath();
  g.arc(x + 14 * sx, y + 14 * sy, 6, 0, Math.PI * 2);
  g.strokePath();
  g.fillStyle(COLOR.CREAM, 1);
  g.fillCircle(x + 14 * sx, y + 14 * sy, 2.5);
}

/** Adorno central superior: rombo con dos hojas y líneas que se abren hacia los lados. */
function crest(g, x, y) {
  g.fillStyle(COLOR.INK, 1);
  g.fillRect(x - 120, y - 4, 240, 8);
  g.lineStyle(2, COLOR.CREAM, 0.95);
  g.lineBetween(x - 110, y, x - 34, y);
  g.lineBetween(x + 34, y, x + 110, y);
  g.fillStyle(COLOR.CREAM, 1);
  g.fillCircle(x - 114, y, 3);
  g.fillCircle(x + 114, y, 3);
  // hojas
  g.lineStyle(2, COLOR.CREAM, 0.95);
  g.strokeEllipse(x - 22, y - 8, 26, 12);
  g.strokeEllipse(x + 22, y - 8, 26, 12);
  drawDiamond(g, x, y - 6, 14);
}

/**
 * Crea el cuadro. Devuelve los objetos y dos funciones:
 *   setSpeaker(nombre | null)  muestra u oculta la pestaña del nombre
 *   setContinue(visible)       muestra la flecha de continuar
 */
export function createDialogBox(scene, depth = 10) {
  const frame = scene.add.graphics().setDepth(depth);

  // Panel
  frame.fillStyle(COLOR.INK, 0.9);
  frame.fillRoundedRect(LEFT, DIALOG.top, DIALOG.width, DIALOG.height, 46);
  frame.lineStyle(3, COLOR.CREAM, 0.95);
  frame.strokeRoundedRect(LEFT, DIALOG.top, DIALOG.width, DIALOG.height, 46);
  frame.lineStyle(1.2, COLOR.CREAM, 0.45);
  frame.strokeRoundedRect(LEFT + 10, DIALOG.top + 10, DIALOG.width - 20, DIALOG.height - 20, 38);

  curl(frame, LEFT - 6, DIALOG.top + 26, -1, 1);
  curl(frame, RIGHT + 6, DIALOG.top + 26, 1, 1);
  curl(frame, LEFT - 6, BOTTOM - 54, -1, 1);
  curl(frame, RIGHT + 6, BOTTOM - 54, 1, 1);
  crest(frame, DIALOG.x, DIALOG.top);

  // Pestaña del nombre
  const nameTab = scene.add.graphics().setDepth(depth + 1);
  const nameText = scene.add
    .text(LEFT + 120, DIALOG.top - 2, '', textStyle({ fontSize: '38px' }))
    .setOrigin(0, 0.5)
    .setShadow(...TEXT_SHADOW)
    .setDepth(depth + 2);

  const body = scene.add
    .text(LEFT + DIALOG.padX, DIALOG.top + DIALOG.padTop, '', textStyle({ fontSize: '40px', lineSpacing: 8 }))
    .setDepth(depth + 2);

  // Flecha de continuar (chevron con punto), oscila suavemente.
  const arrow = scene.add.graphics().setDepth(depth + 2);
  arrow.lineStyle(4, COLOR.CREAM, 1);
  arrow.strokePoints([{ x: -16, y: -8 }, { x: 0, y: 8 }, { x: 16, y: -8 }], false);
  arrow.lineStyle(3, COLOR.CREAM, 1);
  arrow.strokePoints([{ x: -7, y: -14 }, { x: 0, y: -6 }, { x: 7, y: -14 }], false);
  arrow.setPosition(DIALOG.x, BOTTOM - 30).setVisible(false);
  scene.tweens.add({ targets: arrow, y: BOTTOM - 22, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  const setSpeaker = (name) => {
    nameTab.clear();
    nameText.setText(name ?? '');
    if (!name) return;
    const w = nameText.width + 96;
    const h = 64;
    const x = LEFT + 72;
    const y = DIALOG.top - h / 2;
    nameTab.fillStyle(COLOR.INK, 1);
    nameTab.fillRoundedRect(x, y, w, h, 16);
    nameTab.lineStyle(3, COLOR.CREAM, 0.95);
    nameTab.strokeRoundedRect(x, y, w, h, 16);
    nameTab.lineStyle(1.2, COLOR.CREAM, 0.45);
    nameTab.strokeRoundedRect(x + 7, y + 7, w - 14, h - 14, 10);
    curl(nameTab, x - 4, y + 8, -1, 1);
    curl(nameTab, x + w + 4, y + 8, 1, 1);
    nameText.setPosition(x + 48, DIALOG.top);
  };

  const setContinue = (visible) => arrow.setVisible(visible);

  const setVisible = (visible) => {
    for (const item of [frame, nameTab, nameText, body, arrow]) item.setVisible(visible);
    if (visible) arrow.setVisible(false);
  };

  return { frame, nameTab, nameText, body, arrow, setSpeaker, setContinue, setVisible };
}

/** Estilo del texto según quien habla: la narradora en cursiva, los personajes en redonda. */
export function lineStyle(isNarration) {
  return textStyle({ fontSize: '40px', lineSpacing: 8, fontStyle: isNarration ? 'italic' : '', color: CSS.CREAM });
}
