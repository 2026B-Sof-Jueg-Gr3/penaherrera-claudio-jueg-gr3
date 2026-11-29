import Phaser from 'phaser';
import { CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { textStyle, TEXT_SHADOW, applyTitleGradient } from '../ui/theme.js';
import { createFireflies } from '../ui/fireflies.js';
import { AUTOR, APOYO_IA, SONIDO } from '../data/creditos.js';

// Créditos del final de la beta (al terminar la sala 15), como en el cine: todo oscuro y los
// créditos suben despacio (el nombre del autor una vez y las IA que se usaron de apoyo). Al
// terminar, el poscrédito: GUAGUA · Capítulo 1, «la historia continuará» y el agradecimiento por
// jugar la beta. La música de la sala 14 sigue sonando. Mantener Enter acelera; al final,
// cualquier tecla (o clic) vuelve al menú.

// (Los créditos salen de data/creditos.js, los mismos que en el menú.)
const LINEAS = [
  { t: 'GUAGUA', titulo: true },
  { t: 'Capítulo 1 · La Bestia', sub: true },
  { gap: 160 },
  { t: AUTOR.rol, rol: true },
  { t: AUTOR.nombre },
  { gap: 90 },
  { t: APOYO_IA.rol, rol: true },
  { t: APOYO_IA.nombre },
  { gap: 110 },
  { t: 'Música y efectos de sonido', rol: true },
  { gap: 10 },
  ...SONIDO.flatMap((c, k) => [
    { t: `${c.tipo}: ${c.obra}`, chico: true },
    { t: c.autor, nota: true, fin: k === SONIDO.length - 1 },
    { gap: 22 },
  ]),
];

/** El poscrédito: lo que queda en pantalla al terminar. */
const POSCREDITO = [
  { t: 'GUAGUA', titulo: true },
  { t: 'Capítulo 1 · La Bestia', sub: true },
  { gap: 70 },
  { t: 'La historia de Inti continuará…', grande: true },
  { gap: 26 },
  { t: 'El juego sigue en desarrollo.' },
  { gap: 50 },
  { t: '¡Gracias por jugar la beta!', grande: true },
];

const VELOCIDAD = 55; // px por segundo (más rápido manteniendo Enter)

export default class Creditos extends Phaser.Scene {
  constructor() {
    super('Creditos');
  }

  create() {
    this.cameras.main.setBackgroundColor('#000000');
    this.cameras.main.fadeIn(1200, 0, 0, 0);
    createFireflies(this, { count: 5, depth: 1, zones: [[0.02, 0.15], [0.85, 0.98]], topY: GAME_HEIGHT * 0.35 });

    // La columna de créditos, que empieza debajo de la pantalla y sube.
    this.col = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT + 80).setDepth(5);
    let y = 0;
    for (const l of LINEAS) {
      if (l.gap) {
        y += l.gap;
        continue;
      }
      const size = l.titulo ? '120px' : l.rol ? '26px' : l.sub ? '34px' : l.chico ? '30px' : l.nota ? '24px' : '38px';
      const color = l.rol || l.sub ? '#C9A46A' : l.nota ? '#B9AFC9' : CSS.CREAM;
      const text = this.add
        .text(0, y, l.t, textStyle({ fontSize: size, color, fontStyle: l.rol || l.sub || l.nota ? 'italic' : 'normal', align: 'center', wordWrap: { width: 1400 } }))
        .setOrigin(0.5, 0)
        .setShadow(...TEXT_SHADOW);
      if (l.titulo) applyTitleGradient(text);
      if (l.fin) this.ultimo = text;
      this.col.add(text);
      y += text.height + (l.rol ? 6 : l.chico ? 4 : 18);
    }
    this.alto = y;
    this.terminado = false;
    this.parado = false; // (la escena se reutiliza: todo de nuevo)
    this.saliendo = false;

    this.input.keyboard.on('keydown-ENTER', () => (this.rapido = true));
    this.input.keyboard.on('keyup-ENTER', () => (this.rapido = false));
    const salir = () => this.terminado && this.salir();
    this.input.keyboard.on('keydown', salir);
    this.input.on('pointerdown', salir);
  }

  update(_t, deltaMs) {
    if (this.parado) return;
    const dt = deltaMs / 1000;
    this.col.y -= VELOCIDAD * (this.rapido ? 5 : 1) * dt;
    // Se detiene cuando el último aviso queda en el centro de la pantalla.
    const centro = this.col.y + this.ultimo.y + this.ultimo.height / 2;
    if (centro <= GAME_HEIGHT / 2 && !this.parado) {
      this.parado = true;
      this.time.delayedCall(this.rapido ? 600 : 2600, () => this.poscredito());
    }
  }

  /** Se va la columna de créditos y aparece, en el centro, el poscrédito. */
  poscredito() {
    this.tweens.add({ targets: this.col, alpha: 0, duration: 1400 });
    const box = this.add.container(GAME_WIDTH / 2, 0).setDepth(6).setAlpha(0);
    let y = 0;
    for (const l of POSCREDITO) {
      if (l.gap) {
        y += l.gap;
        continue;
      }
      const size = l.titulo ? '120px' : l.grande ? '44px' : l.sub ? '32px' : '32px';
      const color = l.sub ? '#C9A46A' : CSS.CREAM;
      const text = this.add
        .text(0, y, l.t, textStyle({ fontSize: size, color, fontStyle: l.sub || (!l.titulo && !l.grande) ? 'italic' : 'normal', align: 'center' }))
        .setOrigin(0.5, 0)
        .setShadow(...TEXT_SHADOW);
      if (l.titulo) applyTitleGradient(text);
      box.add(text);
      y += text.height + 14;
    }
    box.y = (GAME_HEIGHT - y) / 2 - 20;
    this.tweens.add({
      targets: box,
      alpha: 1,
      delay: 1200,
      duration: 1800,
      onComplete: () => {
        this.terminado = true;
        this.add
          .text(GAME_WIDTH / 2, GAME_HEIGHT - 80, 'Pulsa cualquier tecla para volver al menú', textStyle({ fontSize: '24px', fontStyle: 'italic', color: CSS.CREAM }))
          .setOrigin(0.5)
          .setAlpha(0.6);
      },
    });
  }

  salir() {
    if (this.saliendo) return;
    this.saliendo = true;
    this.cameras.main.fadeOut(900, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Menu'));
  }
}
