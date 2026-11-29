import { COLOR, CSS } from '../config/palette.js';
import { textStyle } from './theme.js';
import Sonido from '../systems/Sonido.js';

// Botón de sonido (arriba a la derecha, en el menú y en el juego): abre el panel de sonido del kit
// del autor (volumen general, música y efectos; silenciar y restablecer). Las barritas muestran
// el volumen de la música y, en silencio, el botón se tacha.
const R = 34;

/** Pone el botón en (x, y) de la pantalla. Devuelve el contenedor. */
export function addMusicButton(scene, x, y, depth = 150) {
  const box = scene.add.container(x, y).setDepth(depth).setScrollFactor(0);
  const g = scene.add.graphics();
  const nota = scene.add.text(-9, 1, '♪', textStyle({ fontSize: '34px', color: CSS.CREAM })).setOrigin(0.5);
  const tache = scene.add.graphics();
  box.add([g, nota, tache]);

  const nivel = () => {
    const n = Sonido.niveles;
    return n.muted ? 0 : (n.master * n.music) / 10000;
  };
  const draw = (hover = false) => {
    const v = nivel();
    g.clear();
    g.fillStyle(COLOR.INK, hover ? 0.85 : 0.65).fillCircle(0, 0, R);
    g.lineStyle(3, COLOR.CREAM, hover ? 1 : 0.8).strokeCircle(0, 0, R);
    // Tres barritas: cuántas encendidas según el volumen.
    const on = v >= 0.95 ? 3 : v >= 0.55 ? 2 : v > 0 ? 1 : 0;
    for (let i = 0; i < 3; i += 1) {
      const h = 8 + i * 6;
      g.fillStyle(COLOR.CREAM, i < on ? 1 : 0.25).fillRect(8 + i * 7, 10 - h, 4, h);
    }
    tache.clear();
    if (v === 0) tache.lineStyle(4, 0xc4475a, 1).lineBetween(-20, -20, 20, 20); // sin música
  };
  draw();

  const hit = scene.add.circle(0, 0, R + 6, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
  box.add(hit);
  hit.on('pointerover', () => draw(true));
  hit.on('pointerout', () => draw(false));
  hit.on('pointerdown', (pointer, lx, ly, event) => {
    event?.stopPropagation?.();
    Sonido.efecto('ui');
    Sonido.toggleMenu();
  });
  // Se redibuja cuando cambian los volúmenes (desde el panel o con M).
  const off = Sonido.onChange(() => box.active && draw());
  scene.events.once('shutdown', off);
  return box;
}
