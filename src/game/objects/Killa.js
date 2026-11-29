import Phaser from 'phaser';
import { hasSprites, createAnims, spriteMetrics, FEET_SINK } from './characterSprites.js';

// Killa (6 años), la hermana de Inti (personajes.md). En el nivel 0 anda pegada a la abuelita:
// la sigue a unos pasos, corre cuando se queda atrás y, quieta, de vez en cuando juega con su
// bastón (destello de estrellas). No tiene física: camina sobre la línea del suelo.
// Sus cuadros de magia (arco de luna) quedan listos para los interludios en que se juega con ella.

const FOLLOW = 85; //   distancia detrás de la abuelita
/**
 * Killa no sale del espacio de la casa (del corral a la fogata, nivel00.js): si la abuelita se va
 * más lejos (a la chacra, al bosque…), Killa se queda en el borde, jugando con su bastón.
 */
const HOUSE = { from: 480, to: 1880 };
const WALK = 70;
const RUN = 190;

export default class Killa extends Phaser.GameObjects.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('./Grandma.js').default} grandma  a quién sigue
   * @param {number} groundY
   */
  constructor(scene, grandma, groundY) {
    super(scene, grandma.x - FOLLOW, groundY + FEET_SINK, 'killa-espera-1');
    scene.add.existing(this);
    this.grandma = grandma;
    this.play_ = 4; // segundos hasta jugar con el bastón
    createAnims(scene, 'killa');
    const m = spriteMetrics(scene, 'killa');
    this.setOrigin(m.centerX / m.width, m.bottom / m.height).setScale(m.scale);
    this.play('killa-espera');
  }

  static available(scene) {
    return hasSprites(scene, 'killa');
  }

  /** Cada fotograma (segundos). */
  update(dt) {
    const g = this.grandma;
    // Se queda del lado de atrás de la abuelita según hacia dónde mira ella.
    const behind = g.flipX ? 1 : -1;
    const target = Phaser.Math.Clamp(g.x + behind * FOLLOW, HOUSE.from, HOUSE.to);
    const dx = target - this.x;
    if (Math.abs(dx) > 10) {
      const speed = Math.abs(dx) > 260 ? RUN : WALK;
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      this.setFlipX(dx < 0);
      this.anims.timeScale = speed === RUN ? 1 : 0.55;
      if (this.anims.currentAnim?.key !== 'killa-correr') this.play('killa-correr');
      this.play_ = Phaser.Math.FloatBetween(4, 8);
      return;
    }
    // Quieta: mira hacia donde mira la abuelita y, a ratos, juega con su bastón.
    this.setFlipX(g.flipX);
    this.anims.timeScale = 1;
    const busy = this.anims.currentAnim?.key === 'killa-magia_estrellas' && this.anims.isPlaying;
    if (busy) return;
    this.play_ -= dt;
    if (this.play_ <= 0) {
      this.play_ = Phaser.Math.FloatBetween(6, 11);
      this.play('killa-magia_estrellas');
      return;
    }
    if (this.anims.currentAnim?.key !== 'killa-espera') this.play('killa-espera');
  }
}
