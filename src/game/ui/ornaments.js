import { COLOR } from '../config/palette.js';

// Adornos andinos del menú (referencia: docs/arte/referencias/menu_referencia.webp).
// Todo se dibuja con trazos crema y dorado sobre Graphics, sin imágenes.

const LINE = COLOR.CREAM;
const ACCENT = COLOR.GOLD;

/** Rombo escalonado (motivo de chakana) con rombo interior y punto central. */
export function drawDiamond(g, x, y, size, { fill = COLOR.INK, alpha = 1 } = {}) {
  const outer = [
    { x, y: y - size },
    { x: x + size, y },
    { x, y: y + size },
    { x: x - size, y },
  ];
  g.fillStyle(fill, 0.85 * alpha);
  g.fillPoints(outer, true);
  g.lineStyle(2.5, LINE, alpha);
  g.strokePoints(outer, true);

  const s = size * 0.55;
  g.lineStyle(2, ACCENT, alpha);
  g.strokePoints(
    [
      { x, y: y - s },
      { x: x + s, y },
      { x, y: y + s },
      { x: x - s, y },
    ],
    true,
  );
  g.fillStyle(LINE, alpha);
  g.fillRect(x - 2.5, y - 2.5, 5, 5);
}

/** Separador: dos líneas finas con un rombo en el centro. */
export function drawSeparator(g, x, y, halfWidth, alpha = 0.9) {
  g.lineStyle(2, LINE, alpha);
  g.lineBetween(x - halfWidth, y, x - 18, y);
  g.lineBetween(x + 18, y, x + halfWidth, y);
  g.fillStyle(LINE, alpha);
  g.fillCircle(x - halfWidth, y, 3);
  g.fillCircle(x + halfWidth, y, 3);
  drawDiamond(g, x, y, 13, { alpha });
}

/**
 * Motivo escalonado a un lado del título (como los peldaños de una chakana).
 * side = -1 a la izquierda (los peldaños miran hacia el título), 1 a la derecha.
 */
export function drawStepMotif(g, x, y, side, scale = 1) {
  const s = scale;
  const d = side; // dirección hacia afuera
  g.lineStyle(3, LINE, 0.95);
  // Línea que se aleja del título
  g.lineBetween(x, y + 14 * s, x + d * 78 * s, y + 14 * s);
  // Peldaños
  g.strokePoints(
    [
      { x: x + d * 8 * s, y: y + 14 * s },
      { x: x + d * 8 * s, y: y - 2 * s },
      { x: x + d * 30 * s, y: y - 2 * s },
      { x: x + d * 30 * s, y: y - 18 * s },
      { x: x + d * 52 * s, y: y - 18 * s },
    ],
    false,
  );
  // Pequeño escalón interior dorado
  g.lineStyle(2.5, ACCENT, 0.95);
  g.strokeRect(Math.min(x + d * 16 * s, x + d * 26 * s), y + 2 * s, 10 * s, 8 * s);
}

/** Emblema sobre el título: el Taita Imbabura con nieve y el arco del sol detrás. */
export function drawMountainEmblem(g, x, y, scale = 1) {
  const s = scale;
  // Arco del sol
  g.lineStyle(2.5, LINE, 0.9);
  g.beginPath();
  g.arc(x, y - 6 * s, 46 * s, Math.PI * 1.02, Math.PI * 1.98, false);
  g.strokePath();

  // Montaña
  const mountain = [
    { x: x - 150 * s, y: y + 62 * s },
    { x: x - 70 * s, y: y + 18 * s },
    { x: x - 40 * s, y: y + 24 * s },
    { x, y: y - 22 * s },
    { x: x + 46 * s, y: y + 18 * s },
    { x: x + 80 * s, y: y + 12 * s },
    { x: x + 150 * s, y: y + 62 * s },
  ];
  g.fillStyle(COLOR.INK, 0.9);
  g.fillPoints(mountain, true);
  g.lineStyle(3, LINE, 1);
  g.strokePoints(mountain, false);

  // Nieve de la cumbre
  g.fillStyle(LINE, 1);
  g.fillPoints(
    [
      { x, y: y - 22 * s },
      { x: x + 24 * s, y: y + 1 * s },
      { x: x + 10 * s, y: y - 2 * s },
      { x: x + 2 * s, y: y + 8 * s },
      { x: x - 10 * s, y: y - 1 * s },
      { x: x - 22 * s, y: y + 2 * s },
    ],
    true,
  );
}

/**
 * Marco de la opción elegida: rectángulo de borde dorado sobre fondo oscuro translúcido,
 * con un rombo en cada extremo.
 */
export function drawOptionFrame(g, x, y, width, height) {
  const left = x - width / 2;
  const top = y - height / 2;
  g.fillStyle(COLOR.INK, 0.6);
  g.fillRoundedRect(left, top, width, height, 6);
  g.lineStyle(2.5, ACCENT, 1);
  g.strokeRoundedRect(left, top, width, height, 6);
  g.lineStyle(1.2, LINE, 0.5);
  g.strokeRoundedRect(left + 5, top + 5, width - 10, height - 10, 4);
  drawDiamond(g, left - 4, y, 18);
  drawDiamond(g, left + width + 4, y, 18);
}
