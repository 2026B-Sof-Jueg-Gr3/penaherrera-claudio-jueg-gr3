import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';

// "Mirar bien" (mecanicas.md §6, estetica.md §5): mientras se mantiene Q, cada objeto de doble
// capa pasa de su versión de cuento a la real, en la misma posición; la pantalla se aclara y
// baja la niebla. Dura como máximo ~4 s y luego necesita ~2 s de descanso.
// La fuerza depende del nivel (0.2 en el nivel 1 … 1 en el 13): limita cuánto se ve lo real.

const MAX_HOLD = 4;
const COOLDOWN = 2;

export default class ImaginationLens {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../objects/Player.js').default} player
   * @param {number} strength  0..1
   */
  constructor(scene, player, strength) {
    this.scene = scene;
    this.player = player;
    this.strength = strength;
    this.pairs = [];
    this.amount = 0; //   0 = cuento, 1 = real (antes de aplicar la fuerza)
    this.held = 0;
    this.rest = 0;

    this.veil = scene.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.MOON)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(78)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0);
    this.veil.noLight = true;
  }

  /**
   * Registra un objeto con sus dos capas (dos GameObjects en el mismo lugar).
   * `onlyWhen`: la versión de cuento existe solo cuando devuelve true (p. ej. de noche); si no, se ve la real.
   */
  addPair(story, real, onlyWhen) {
    real.setAlpha(0);
    this.pairs.push({ story, real, onlyWhen, shown: 0 });
  }

  update(dt) {
    const p = this.player;
    const wants = p.controls.isDown('lookClosely') && !p.riding && this.rest <= 0;
    if (wants) {
      this.held += dt;
      if (this.held > MAX_HOLD) {
        this.rest = COOLDOWN;
        this.held = 0;
      }
    } else {
      this.held = 0;
      this.rest = Math.max(0, this.rest - dt);
    }
    p.lookingClosely = wants;

    const target = wants ? 1 : 0;
    this.amount = Phaser.Math.Linear(this.amount, target, Math.min(1, dt * (wants ? 3 : 5)));
    const seen = this.amount * this.strength;
    for (const pair of this.pairs) {
      // Sin cuento (de día, por ejemplo), el objeto real aparece despacio.
      const target = pair.onlyWhen && !pair.onlyWhen() ? 1 : seen;
      pair.shown = pair.onlyWhen ? Phaser.Math.Linear(pair.shown, target, Math.min(1, dt * 4)) : target;
      pair.real.setAlpha(pair.shown);
      pair.story.setAlpha(1 - pair.shown);
    }
    this.veil.setAlpha(this.amount * 0.07);
  }
}
