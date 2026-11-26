import Phaser from 'phaser';
import { CSS, COLOR } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { hasSprites, createAnims, spriteMetrics } from './characterSprites.js';

// La abuelita, Mama Tránsito (personajes.md, nivel 0). Por ahora anda despacio entre la puerta
// de la casa y la fogata, se detiene a ratos y, cuando Inti se acerca, lo mira. Con Acción
// dice una frase (los diálogos completos y las tareas de cada día llegan en la Fase 7).
// No tiene física: camina sobre la línea del suelo.

const SPEED = 55; //       paso tranquilo
const NEAR = 170; //       a esta distancia deja de caminar y mira a Inti
const TALK_TIME = 3.6; //  segundos que dura cada frase

const LINES = [
  'Ya despertaste, guagua. El sol ya está calentando la chacra.',
  'Antes que caiga la tarde, trae leña para el fogón.',
  'La Yana te sigue a todas partes. Cuídala, que ella también te cuida.',
  'Esa llama es terca como tu abuelo. Háblale bonito y te lleva.',
  'Si cae granizo, tápate con el poncho, guagua.',
];

export default class Grandma extends Phaser.GameObjects.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {{x:number, from:number, to:number}} def  dónde empieza y entre qué x camina
   * @param {number} groundY
   * @param {import('./Player.js').default} inti
   */
  constructor(scene, def, groundY, inti) {
    const animated = hasSprites(scene, 'abuelita');
    super(scene, def.x, groundY + 14, animated ? 'abuelita-espera-1' : '__WHITE');
    scene.add.existing(this);
    this.def = def;
    this.inti = inti;
    this.animated = animated;
    this.lineIndex = 0;
    this.talkTime = 0;
    this.pause = 2;
    this.goal = def.x;
    if (animated) {
      createAnims(scene, 'abuelita');
      const m = spriteMetrics(scene, 'abuelita');
      this.setOrigin(m.centerX / m.width, m.bottom / m.height).setScale(m.scale);
      this.play('abuelita-espera');
    } else {
      this.setOrigin(0.5, 1).setDisplaySize(60, 130).setTint(COLOR.SHADOW); // provisional
    }

    // Globo de texto sobre su cabeza.
    this.bubble = scene.add
      .text(def.x, groundY - 170, '', textStyle({ fontSize: '30px', fontStyle: 'italic', color: CSS.CREAM, align: 'center', wordWrap: { width: 520 } }))
      .setOrigin(0.5, 1)
      .setShadow(...TEXT_SHADOW)
      .setDepth(190) // encima del escenario, como el aviso de Acción
      .setAlpha(0);
    this.bubble.noLight = true; // la luz de la noche no lo oscurece
  }

  /** Camina hasta `x` y se queda ahí (la historia la lleva a la chacra, a la fogata…). */
  stay(x) {
    this.staying = x;
    this.goal = x;
    this.pause = 0;
  }

  /**
   * Se adelanta a un lugar lejano (p. ej. el filo del bosque): se desvanece y aparece allá, para
   * no cruzar a pie las quebradas. Se queda en ese lugar como con stay().
   */
  goTo(x) {
    this.stay(x);
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.chain({
      targets: this,
      tweens: [
        { alpha: 0, duration: 600 },
        { alpha: 1, duration: 600, onStart: () => (this.x = x) },
      ],
    });
  }

  /** Vuelve a pasear entre la puerta y la fogata. */
  wander() {
    this.staying = null;
  }

  /** Dice `text` (o la siguiente frase suelta) y señala mientras habla. */
  talk(text) {
    const line = text ?? LINES[this.lineIndex % LINES.length];
    if (!text) this.lineIndex += 1;
    this.talkTime = TALK_TIME;
    this.bubble.setText(`«${line}»`).setAlpha(1);
    this.scene.tweens.killTweensOf(this.bubble);
    this.scene.tweens.add({ targets: this.bubble, alpha: 0, delay: TALK_TIME * 1000 - 500, duration: 500 });
    if (this.animated) this.play('abuelita-hablar');
    this.faceInti();
  }

  faceInti() {
    // El dibujo de hablar y el de espera miran un poco a la izquierda; el de caminar, a la derecha.
    const intiRight = this.inti.x > this.x;
    const walking = this.anims.currentAnim?.key === 'abuelita-caminar';
    this.setFlipX(walking ? !intiRight : intiRight);
  }

  /** Cada fotograma (segundos). */
  update(dt) {
    this.bubble.setPosition(this.x, this.y - 165);
    if (this.talkTime > 0) {
      this.talkTime -= dt;
      if (this.talkTime <= 0) this.idle();
      return;
    }
    const near = Math.abs(this.inti.x - this.x) < NEAR && Math.abs(this.inti.y - this.y) < 120;
    if (near) {
      this.idle();
      this.faceInti();
      return;
    }
    // Con un lugar fijo (la historia), camina hasta él y se queda.
    if (this.staying !== null && this.staying !== undefined) {
      const dxs = this.staying - this.x;
      if (Math.abs(dxs) < 6) {
        this.idle();
        return;
      }
      this.x += Math.sign(dxs) * Math.min(Math.abs(dxs), SPEED * 1.6 * dt);
      if (this.animated && this.anims.currentAnim?.key !== 'abuelita-caminar') this.play('abuelita-caminar');
      this.setFlipX(dxs < 0);
      return;
    }
    // Pasea: elige un punto entre la puerta y la fogata, camina hasta él y descansa un rato.
    if (this.pause > 0) {
      this.pause -= dt;
      this.idle();
      return;
    }
    const dx = this.goal - this.x;
    if (Math.abs(dx) < 6) {
      this.pause = Phaser.Math.FloatBetween(3, 7);
      this.goal = Phaser.Math.Between(this.def.from, this.def.to);
      return;
    }
    this.x += Math.sign(dx) * Math.min(Math.abs(dx), SPEED * dt);
    if (this.animated && this.anims.currentAnim?.key !== 'abuelita-caminar') this.play('abuelita-caminar');
    this.setFlipX(dx < 0); // camina mirando a la derecha en el dibujo
  }

  idle() {
    if (this.animated && this.anims.currentAnim?.key !== 'abuelita-espera') this.play('abuelita-espera');
  }
}
