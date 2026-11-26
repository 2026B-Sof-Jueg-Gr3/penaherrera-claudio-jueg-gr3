import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';

// Estilo visual común de todas las pantallas (menú, créditos, controles, narrativa):
// textos crema y dorado sobre la ilustración, con sombra de tinta (decisión del autor).

export const FONT = Object.freeze({
  BODY: '"Alegreya", Georgia, serif',
  TITLE: '"Alegreya SC", Georgia, serif',
});

/** Sombra de tinta para textos claros sobre ilustraciones: [x, y, color, desenfoque, trazo, relleno]. */
export const TEXT_SHADOW = Object.freeze([0, 3, CSS.INK, 8, true, true]);

/** Estilo de texto con la tipografía del juego y nitidez extra en pantallas densas. */
export function textStyle(overrides = {}) {
  return {
    fontFamily: FONT.BODY,
    fontSize: '36px',
    color: CSS.CREAM,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    ...overrides,
  };
}

/** Relleno degradado crema → dorado para los títulos grandes. */
export function applyTitleGradient(text) {
  const gradient = text.context.createLinearGradient(0, 0, 0, text.height);
  gradient.addColorStop(0.15, '#FFF4E0');
  gradient.addColorStop(0.6, CSS.CREAM);
  gradient.addColorStop(1, CSS.GOLD);
  text.setFill(gradient);
  if (text.scene.game.renderer.type === Phaser.WEBGL) text.postFX.addGlow(COLOR.GOLD, 1.2, 0, false, 0.1, 14);
  return text;
}

/**
 * Transición de tinta (estetica.md §7, flujo.md §5): una mancha de tinta irregular cubre
 * o descubre la pantalla.
 *   mode 'cover'   → la pantalla queda en tinta y luego se llama a onDone.
 *   mode 'reveal'  → empieza en tinta y se aclara.
 */
export function inkTransition(scene, { mode = 'cover', duration = 400, onDone } = {}) {
  const g = scene.add.graphics().setDepth(10000).setScrollFactor(0);
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2;
  const maxRadius = Math.hypot(cx, cy) * 1.25;

  const rnd = new Phaser.Math.RandomDataGenerator([String(Date.now())]);
  const blots = Array.from({ length: 9 }, (_, i) => ({
    angle: (i / 9) * Math.PI * 2 + rnd.realInRange(-0.3, 0.3),
    distance: rnd.realInRange(0.15, 0.4),
    size: rnd.realInRange(0.55, 0.8),
  }));

  const draw = (t) => {
    g.clear();
    g.fillStyle(COLOR.INK, 1);
    g.fillCircle(cx, cy, maxRadius * t);
    for (const blot of blots) {
      const d = maxRadius * blot.distance * t;
      g.fillCircle(cx + Math.cos(blot.angle) * d, cy + Math.sin(blot.angle) * d, maxRadius * blot.size * t);
    }
  };

  const from = mode === 'cover' ? 0 : 1;
  const to = mode === 'cover' ? 1 : 0;
  draw(from);

  scene.tweens.addCounter({
    from,
    to,
    duration,
    ease: mode === 'cover' ? 'Quad.easeIn' : 'Quad.easeOut',
    onUpdate: (tween) => draw(tween.getValue()),
    onComplete: () => {
      if (mode === 'reveal') g.destroy();
      onDone?.(g);
    },
  });
  return g;
}
