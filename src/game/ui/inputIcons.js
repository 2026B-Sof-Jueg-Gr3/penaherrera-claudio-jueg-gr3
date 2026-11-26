import { COLOR, CSS } from '../config/palette.js';
import { textStyle, FONT } from './theme.js';

// Íconos de teclas y botones de mando, dibujados a mano con la paleta del juego.
// Cada función devuelve un Container cuyo origen es el centro del ícono y guarda su ancho
// en `container.iconWidth` para poder ponerlos en fila.

const FACE_BUTTON_COLOR = {
  A: COLOR.OLIVE,
  B: COLOR.ANDEAN_RED,
  X: COLOR.TURQUOISE,
  Y: COLOR.GOLD,
};

const PILL_LABEL = { LB: 'LB', RB: 'RB', LT: 'LT', RT: 'RT', START: 'Start', VIEW: 'View' };

/** Tecla de teclado: tecla clara con borde de tinta y sombra inferior. */
export function keyCap(scene, label) {
  const text = scene.add
    .text(0, -2, label, textStyle({ fontSize: '28px', fontStyle: 'bold', color: CSS.INK }))
    .setOrigin(0.5);
  const width = Math.max(56, text.width + 28);
  const height = 52;
  const g = scene.add.graphics();
  g.fillStyle(COLOR.INK, 1);
  g.fillRoundedRect(-width / 2, -height / 2 + 5, width, height, 9);
  g.fillStyle(0xfff4e0, 1);
  g.fillRoundedRect(-width / 2, -height / 2, width, height - 4, 9);
  g.lineStyle(3, COLOR.INK, 1);
  g.strokeRoundedRect(-width / 2, -height / 2, width, height - 4, 9);
  const icon = scene.add.container(0, 0, [g, text]);
  icon.iconWidth = width;
  return icon;
}

/** Botón de mando según su identificador (ver CONTROLS_PAGES en config/controls.js). */
export function padButton(scene, id) {
  if (FACE_BUTTON_COLOR[id] !== undefined) return faceButton(scene, id);
  if (PILL_LABEL[id]) return pill(scene, PILL_LABEL[id]);
  if (id === 'DPAD-UP') return dpad(scene);
  if (id.startsWith('LS')) return stick(scene, id);
  return pill(scene, id);
}

function faceButton(scene, letter) {
  const r = 26;
  const g = scene.add.graphics();
  g.fillStyle(COLOR.INK, 1);
  g.fillCircle(0, 4, r);
  g.fillStyle(FACE_BUTTON_COLOR[letter], 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(3, COLOR.INK, 1);
  g.strokeCircle(0, 0, r);
  const text = scene.add
    .text(0, -1, letter, textStyle({ fontFamily: FONT.TITLE, fontSize: '30px', fontStyle: 'bold', color: CSS.CREAM }))
    .setOrigin(0.5)
    .setShadow(0, 2, CSS.INK, 2, false, true);
  const icon = scene.add.container(0, 0, [g, text]);
  icon.iconWidth = r * 2;
  return icon;
}

function pill(scene, label) {
  const text = scene.add
    .text(0, -1, label, textStyle({ fontSize: '24px', fontStyle: 'bold', color: CSS.CREAM }))
    .setOrigin(0.5);
  const width = Math.max(64, text.width + 26);
  const height = 40;
  const g = scene.add.graphics();
  g.fillStyle(COLOR.SHADOW, 1);
  g.fillRoundedRect(-width / 2, -height / 2, width, height, 18);
  g.lineStyle(3, COLOR.INK, 1);
  g.strokeRoundedRect(-width / 2, -height / 2, width, height, 18);
  const icon = scene.add.container(0, 0, [g, text]);
  icon.iconWidth = width;
  return icon;
}

/** Stick izquierdo. Variantes: LS (mover), LS-CLICK (pulsar), LS-UP/RIGHT/DOWN/LEFT (dirección). */
function stick(scene, id) {
  const r = 26;
  const g = scene.add.graphics();
  g.fillStyle(COLOR.SHADOW, 1);
  g.fillCircle(0, 0, r);
  g.lineStyle(3, COLOR.INK, 1);
  g.strokeCircle(0, 0, r);
  g.fillStyle(COLOR.MIST, 1);
  g.fillCircle(0, 0, r * 0.55);
  g.strokeCircle(0, 0, r * 0.55);

  const arrows = {
    'LS-UP': [[0, -r - 10], [-7, -r - 1], [7, -r - 1]],
    'LS-DOWN': [[0, r + 10], [-7, r + 1], [7, r + 1]],
    'LS-LEFT': [[-r - 10, 0], [-r - 1, -7], [-r - 1, 7]],
    'LS-RIGHT': [[r + 10, 0], [r + 1, -7], [r + 1, 7]],
  };
  g.fillStyle(COLOR.ANDEAN_RED, 1);
  if (arrows[id]) {
    const [a, b, c] = arrows[id];
    g.fillTriangle(a[0], a[1], b[0], b[1], c[0], c[1]);
  } else if (id === 'LS') {
    for (const [a, b, c] of Object.values(arrows)) g.fillTriangle(a[0], a[1], b[0], b[1], c[0], c[1]);
  }

  const items = [g];
  const label = scene.add
    .text(0, -1, id === 'LS-CLICK' ? 'L3' : 'L', textStyle({ fontSize: '20px', fontStyle: 'bold', color: CSS.INK }))
    .setOrigin(0.5);
  items.push(label);

  const icon = scene.add.container(0, 0, items);
  icon.iconWidth = r * 2 + (id === 'LS' || arrows[id] ? 22 : 0);
  return icon;
}

/** Cruceta con la flecha de arriba resaltada. */
function dpad(scene) {
  const arm = 16;
  const len = 22;
  const g = scene.add.graphics();
  g.fillStyle(COLOR.SHADOW, 1);
  g.lineStyle(3, COLOR.INK, 1);
  g.fillRect(-arm / 2, -len - arm / 2, arm, len * 2 + arm);
  g.fillRect(-len - arm / 2, -arm / 2, len * 2 + arm, arm);
  g.strokeRect(-arm / 2, -len - arm / 2, arm, len * 2 + arm);
  g.strokeRect(-len - arm / 2, -arm / 2, len * 2 + arm, arm);
  g.fillStyle(COLOR.GOLD, 1);
  g.fillRect(-arm / 2 + 2, -len - arm / 2 + 2, arm - 4, len - 2);
  const icon = scene.add.container(0, 0, [g]);
  icon.iconWidth = len * 2 + arm;
  return icon;
}

/**
 * Fila de íconos centrada en x. `combo` dibuja "+" entre ellos (pulsar a la vez);
 * si no, van uno junto al otro (cualquiera de los dos).
 */
export function iconRow(scene, x, y, icons, combo = false, plusColor = CSS.INK) {
  const gap = 12;
  const plus = combo ? 26 : 0;
  const total = icons.reduce((sum, icon) => sum + icon.iconWidth, 0) + (icons.length - 1) * (gap + plus);
  const row = scene.add.container(x, y);
  let cursor = -total / 2;
  icons.forEach((icon, index) => {
    icon.setPosition(cursor + icon.iconWidth / 2, 0);
    row.add(icon);
    cursor += icon.iconWidth + gap;
    if (combo && index < icons.length - 1) {
      row.add(
        scene.add
          .text(cursor + plus / 2 - gap / 2, -2, '+', textStyle({ fontSize: '30px', fontStyle: 'bold', color: plusColor }))
          .setOrigin(0.5),
      );
      cursor += plus;
    }
  });
  row.rowWidth = total;
  return row;
}
