import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { COLOR } from '../config/palette.js';
import { MENU_BINDINGS, PLAYER_BINDINGS } from '../config/controls.js';
import { InputController } from '../systems/Input.js';
import { createDialogBox, lineStyle, DIALOG } from '../ui/dialogBox.js';

// Conversación dentro del juego (Fase 7): el mismo cuadro de diálogo de la narrativa, encima
// del nivel, que queda en pausa debajo. Las líneas se escriben letra por letra; Acción, Enter o
// Espacio completan la línea o pasan a la siguiente. Al terminar, se reanuda el juego y se
// llama a `onDone`.
//
// Datos de entrada: { gameScene, lines: [{ speaker?, text }], onDone? }
//   speaker: nombre de quien habla (sin speaker, es la voz que narra, en cursiva).

const CHARS_PER_SECOND = 45;

export default class Talk extends Phaser.Scene {
  constructor() {
    super('Talk');
  }

  init(data) {
    this.gameScene = data.gameScene;
    this.lines = data.lines ?? [];
    this.onDone = data.onDone ?? null;
  }

  create() {
    this.closing = false; // la escena se reutiliza: cada conversación empieza abierta
    this.controls = new InputController(this, { ...MENU_BINDINGS, action: PLAYER_BINDINGS.action, jump: PLAYER_BINDINGS.jump });
    // Dentro del juego el cuadro va ARRIBA (en la narrativa va abajo): así no tapa a quienes
    // hablan. Es el mismo cuadro; la cámara de esta escena lo sube.
    const lift = DIALOG.top - 70;
    this.cameras.main.setScroll(0, lift);
    // Un velo suave arriba para que el cuadro se lea sobre cualquier cielo.
    const veil = this.add.graphics();
    veil.fillGradientStyle(COLOR.INK, COLOR.INK, COLOR.INK, COLOR.INK, 0.6, 0.6, 0, 0);
    veil.fillRect(0, lift, GAME_WIDTH, GAME_HEIGHT * 0.45);
    this.dialog = createDialogBox(this, 10);
    this.index = -1;
    this.next();
  }

  /** Pasa a la siguiente línea, o termina. */
  next() {
    this.index += 1;
    if (this.index >= this.lines.length) {
      this.finish();
      return;
    }
    const line = this.lines[this.index];
    this.dialog.setSpeaker(line.speaker ?? null);
    this.dialog.setContinue(false);
    this.dialog.body.setStyle({ ...lineStyle(!line.speaker), wordWrap: { width: 1180 } });
    this.fullText = line.text;
    this.shown = 0;
    this.dialog.body.setText('');
  }

  update(_time, delta) {
    if (this.closing) return;
    const c = this.controls;
    const pressed = c.justPressed('confirm') || c.justPressed('action') || c.justPressed('jump');
    if (this.shown < this.fullText.length) {
      this.shown = pressed ? this.fullText.length : this.shown + (CHARS_PER_SECOND * delta) / 1000;
      this.dialog.body.setText(this.fullText.slice(0, Math.floor(this.shown)));
      if (this.shown >= this.fullText.length) this.dialog.setContinue(true);
      return;
    }
    if (pressed) this.next();
  }

  finish() {
    this.closing = true;
    const game = this.gameScene;
    const done = this.onDone;
    game.scene.resume();
    this.scene.stop();
    done?.();
  }
}
