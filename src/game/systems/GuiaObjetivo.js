import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';

// Guía del capítulo 0: un triángulo dorado que flota y late sobre dónde hay que ir o qué hay que
// hacer en la tarea pendiente de la historia (el azadón, la chacra, la fogata, la llama, Yana, la
// tierra blanda, la leña, la vuelta a casa, las raíces del final). Si el objetivo está fuera de
// la pantalla, una flecha en el borde señala hacia dónde ir.
//
// El objetivo sale de la tarea (`step.done` en data/stories/nivel00Dias.js) y de los datos del
// nivel (recogibles, fogatas, chacra, tierra blanda, barrera). Las tareas sin lugar (taparse con
// el poncho) no muestran guía.

const ORO = 0xf2b85a;

/** Textura del triángulo (apuntando hacia abajo), con borde oscuro y brillo. */
function trianguloTexture(scene) {
  const key = 'guia-triangulo';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x1a1326, 0.85).fillTriangle(4, 6, 60, 6, 32, 54);
  g.fillStyle(ORO, 1).fillTriangle(10, 10, 54, 10, 32, 46);
  g.fillStyle(0xfff1c6, 0.9).fillTriangle(16, 13, 34, 13, 25, 28);
  g.generateTexture(key, 64, 60);
  g.destroy();
  return key;
}

export default class GuiaObjetivo {
  /** @param {Phaser.Scene} scene  la escena Game (usa journey.story, levelData, player, yana, wayra) */
  constructor(scene) {
    this.scene = scene;
    const key = trianguloTexture(scene);
    this.halo = scene.add.circle(0, 0, 34, ORO, 0.22).setBlendMode(Phaser.BlendModes.ADD).setDepth(180).setVisible(false);
    this.marca = scene.add.image(0, 0, key).setOrigin(0.5, 1).setDepth(181).setVisible(false);
    // Flecha al borde de la pantalla (el triángulo girado hacia el objetivo).
    this.borde = scene.add.image(0, 0, key).setScrollFactor(0).setDepth(181).setScale(0.8).setVisible(false);
    this.t = 0;
  }

  /** Dónde está el objetivo de la tarea pendiente: { x, y } en el mundo, o null. */
  objetivo() {
    const scene = this.scene;
    const story = scene.journey?.story;
    if (!story?.active || !story.waiting) return null;
    const done = story.step?.done;
    if (!done) return null;
    const level = scene.levelData ?? {};
    const ground = level.groundY ?? 820;
    const save = scene.journey?.save ?? {};
    const sobre = (x, alto = 150) => ({ x, y: ground - alto });
    switch (done.event) {
      case 'pickup': {
        const def = (level.pickups ?? []).find((p) => (done.id ? p.id === done.id : p.type === done.type));
        return def ? sobre(def.x, 90) : null;
      }
      case 'chacra':
        return level.chacra ? sobre((level.chacra.from + level.chacra.to) / 2, 120) : null;
      case 'fogata': {
        const f = (level.fogatas ?? []).find((x) => x.id === done.id);
        return f ? sobre(f.x, 120) : null;
      }
      case 'mount':
        return scene.wayra ? { x: scene.wayra.x, y: scene.wayra.y - 250 } : null;
      case 'yana-order':
        return scene.yana ? { x: scene.yana.x, y: scene.yana.y - 130 } : null;
      case 'yana-dig': {
        // La tierra blanda sin cavar más cercana a donde pide la tarea.
        const spots = (scene.digSpots ?? []).filter((s) => !(save.dug ?? []).includes(s.x) && Math.abs(s.x - (done.near ?? 0)) < (done.range ?? 1000));
        spots.sort((a, b) => Math.abs(a.x - (done.near ?? 0)) - Math.abs(b.x - (done.near ?? 0)));
        return spots[0] ? sobre(spots[0].x, 90) : null;
      }
      case 'reach':
        return sobre(done.to !== undefined ? done.to - 120 : done.from + 120, 160);
      case 'exit':
        return level.barrier ? sobre(level.barrier.x, 260) : null;
      default:
        return null; // (el poncho: no hay lugar al que ir)
    }
  }

  update(dt) {
    this.t += dt;
    const o = this.objetivo();
    const cam = this.scene.cameras.main;
    if (!o) {
      this.marca.setVisible(false);
      this.halo.setVisible(false);
      this.borde.setVisible(false);
      return;
    }
    const v = cam.worldView;
    const bob = Math.sin(this.t * 3.2) * 10;
    const pulso = 0.85 + Math.sin(this.t * 4.4) * 0.15;
    const dentro = o.x > v.x + 40 && o.x < v.right - 40 && o.y > v.y && o.y < v.bottom;
    // Sobre el objetivo (si está en pantalla): el triángulo que sube y baja, con su halo.
    this.marca.setVisible(dentro).setPosition(o.x, o.y + bob).setScale(pulso * 1.35);
    this.halo.setVisible(dentro).setPosition(o.x, o.y + bob - 38).setScale(pulso * 1.6).setAlpha(0.18 + (pulso - 0.85) * 0.8);
    // Fuera de la pantalla: la flecha en el borde, girada hacia el objetivo.
    if (!dentro) {
      const derecha = o.x >= v.centerX;
      const y = Phaser.Math.Clamp((o.y - v.y) * (GAME_HEIGHT / v.height), 140, GAME_HEIGHT - 160);
      this.borde
        .setVisible(true)
        .setPosition(derecha ? GAME_WIDTH - 60 + Math.sin(this.t * 4) * 6 : 60 - Math.sin(this.t * 4) * 6, y)
        .setAngle(derecha ? -90 : 90);
    } else this.borde.setVisible(false);
  }
}
