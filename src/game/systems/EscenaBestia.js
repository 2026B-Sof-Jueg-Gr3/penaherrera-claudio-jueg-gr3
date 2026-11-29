import Phaser from 'phaser';
import { setupArt, hasSet, setFrame, frameMetrics } from '../objects/spriteSets.js';

// La escena del recodo (capítulo 1, sala 14) con los cuadros del autor: los dos caminantes (el
// ágil y el robusto, que carga a Killa) bajan por el cauce; la Bestia roja salta desde el fondo
// del recodo, les abre la boca y se los traga a los tres (succión y trago); luego se va
// corriendo por la angostura. Inti lo mira desde abajo sin poder hacer nada. No se revela que
// son personas: el jugador ve lo mismo que Inti.
//
// Cuadros: src/assets/personajes/bestia_roja/<animación>/ y
// src/assets/personajes/dos_caminantes/<caminante_agil|caminante_robusto_killa>/<animación>/.
// La Bestia mira a la izquierda (hacia los caminantes): sus cuadros, que miran a la derecha, se
// voltean.

const BESTIA = 'bestia_roja';
const AGIL = 'dos_caminantes/caminante_agil';
const ROBUSTO = 'dos_caminantes/caminante_robusto_killa';

const BESTIA_ANIMS = {
  reposo: { fps: 4, repeat: -1 },
  salto: { folder: 'salto_y_aterrizaje', fps: 7, repeat: 0 },
  succion: { folder: 'succion_y_trago', durations: [600, 450, 650, 450, 600, 500], repeat: 0 },
  carrera: { fps: 12, repeat: -1 },
};
const WALKER_ANIMS = { caminata: { fps: 7, repeat: -1 }, reposo: { fps: 4, repeat: -1 } };

const HEIGHT = { bestia: 290, caminante: 175 }; // los caminantes, del mismo tamaño que en los cuadros de la succión
const WALK_SPEED = 130;

/** ¿Están los cuadros para hacer la escena con el arte del autor? */
export function hasBestiaArt() {
  return hasSet(`${BESTIA}/reposo`) && hasSet(`${BESTIA}/succion_y_trago`) && hasSet(`${AGIL}/caminata`) && hasSet(`${ROBUSTO}/caminata`);
}

export default class EscenaBestia {
  /**
   * @param {Phaser.Scene} scene  la sala (Quebrada)
   * @param {{x:number, groundY:number, exitX:number, depth:number}} opts  dónde se planta la Bestia
   */
  constructor(scene, { x, groundY, exitX, depth }) {
    this.scene = scene;
    this.x = x;
    this.groundY = groundY;
    this.exitX = exitX;
    this.bestia = scene.add.sprite(x, groundY, '__WHITE').setDepth(depth).setVisible(false);
    this.scale = setupArt(this.bestia, BESTIA, BESTIA_ANIMS, { height: HEIGHT.bestia });
    this.bestia.setFlipX(true);
    this.walkers = [AGIL, ROBUSTO].map((base) => {
      const w = scene.add.sprite(0, groundY, '__WHITE').setDepth(depth + 1).setVisible(false);
      w.base = base;
      setupArt(w, base, WALKER_ANIMS, { height: HEIGHT.caminante, ref: 'caminata' });
      return w;
    });
  }

  /**
   * Pone la Bestia con su cuerpo centrado en `x`, sea cual sea el ancho del cuadro (la succión es
   * más ancha porque incluye el remolino). El centro del cuerpo se mide en `refFrame`.
   */
  placeBestia(refFrame) {
    const m = frameMetrics(this.scene, refFrame);
    // El cuadro gira sobre su centro al voltearse: lo que está a la izquierda del centro queda a la derecha.
    const fromCenter = (m.centerX - m.width / 2) * this.scale;
    this.bestia.setOrigin(0.5, m.bottom / m.height);
    this.bestia.x = this.x + (this.bestia.flipX ? 1 : -1) * fromCenter;
  }

  /** Empieza la escena; `onDone` al terminar. */
  play(onDone) {
    const scene = this.scene;
    const [agil, robusto] = this.walkers;
    // Donde los alcanza la succión: delante de la boca de la Bestia (a su izquierda).
    const mouth = this.x - 330;
    agil.setPosition(mouth - 760, this.groundY).setVisible(true).play(`${AGIL}:caminata`);
    robusto.setPosition(mouth - 900, this.groundY).setVisible(true).play(`${ROBUSTO}:caminata`);
    const walkTo = (w, x, then) =>
      scene.tweens.add({ targets: w, x, duration: (Math.abs(x - w.x) / WALK_SPEED) * 1000, onComplete: then });
    walkTo(agil, mouth + 60);
    walkTo(robusto, mouth - 60, () => this.pounce(onDone));
    // La Bestia salta desde el fondo del recodo poco antes de que lleguen.
    scene.time.delayedCall(Math.max(0, ((900 - 260) / WALK_SPEED) * 1000), () => this.leap());
  }

  /** Salta y cae frente a los caminantes; ruge (tiembla la cámara). */
  leap() {
    const scene = this.scene;
    this.placeBestia(setFrame(`${BESTIA}/reposo`, 1));
    const landX = this.bestia.x;
    this.bestia.setVisible(true).setPosition(landX + 520, this.groundY + 260).play(`${BESTIA}:salto`);
    scene.tweens.add({ targets: this.bestia, x: landX, duration: 700, ease: 'Sine.easeOut' });
    scene.tweens.add({
      targets: this.bestia,
      y: this.groundY - 220,
      duration: 350,
      ease: 'Quad.easeOut',
      yoyo: true,
      onYoyo: () => scene.tweens.add({ targets: this.bestia, y: this.groundY, duration: 350, ease: 'Quad.easeIn' }),
      onComplete: () => {
        this.bestia.setY(this.groundY);
        scene.cameras.main.shake(450, 0.008);
        this.bestia.play(`${BESTIA}:reposo`);
      },
    });
  }

  /** Los caminantes se detienen, la Bestia los succiona y se los traga, y se va corriendo. */
  pounce(onDone) {
    const scene = this.scene;
    for (const w of this.walkers) w.play(`${w.base}:reposo`);
    scene.time.delayedCall(500, () => {
      // Los cuadros de la succión ya traen a los dos caminantes con Killa.
      for (const w of this.walkers) w.setVisible(false);
      this.placeBestia(setFrame(`${BESTIA}/succion_y_trago`, 6));
      this.bestia.play(`${BESTIA}:succion`);
      scene.cameras.main.shake(300, 0.004);
      this.bestia.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        this.bestia.setFlipX(false); // se va por la angostura (a la derecha)
        this.placeBestia(setFrame(`${BESTIA}/carrera`, 1));
        this.bestia.play(`${BESTIA}:carrera`);
        scene.tweens.add({
          targets: this.bestia,
          x: this.exitX,
          duration: 1800,
          ease: 'Quad.easeIn',
          onComplete: () => {
            this.bestia.setVisible(false);
            onDone?.();
          },
        });
      });
    });
  }
}
