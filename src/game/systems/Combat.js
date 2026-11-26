import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { radialTexture } from '../ui/textures.js';

// Acciones de Inti hacia el mundo (mecanicas.md §2, adaptación de la waraka al azadón):
//   J            golpe de azadón: rompe y activa; sobre tierra blanda, cava.
//   S + J        golpe al suelo: una onda que espanta animales (evento 'scare').
//   mantener K   apuntar una piedra (W/S cambian el ángulo, el arco crece); soltar la lanza.
// Nada se derrota a golpes (mecanicas.md §1): los golpes rompen cosas o asustan.
//
// El azadón es PROVISIONAL (mango de madera y hoja ancha y plana, guía de arte §6).

const HOE_REACH = 90;
const THROW = { minSpeed: 520, maxSpeed: 1250, gravity: 2200, chargeTime: 0.8, minAngle: 15, maxAngle: 70 };

function createHoeTexture(scene) {
  if (scene.textures.exists('azadon')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x7a5236, 1);
  g.fillRoundedRect(0, 8, 150, 10, 4); // mango de madera
  g.lineStyle(3, COLOR.INK, 1);
  g.strokeRoundedRect(0, 8, 150, 10, 4);
  g.fillStyle(0x9aa0aa, 1);
  g.fillPoints([{ x: 140, y: 0 }, { x: 170, y: 6 }, { x: 170, y: 46 }, { x: 140, y: 40 }], true); // hoja ancha y plana
  g.strokePoints([{ x: 140, y: 0 }, { x: 170, y: 6 }, { x: 170, y: 46 }, { x: 140, y: 40 }], true);
  g.generateTexture('azadon', 172, 48);
  g.destroy();
}

export default class Combat {
  /**
   * @param {Phaser.Scene} scene
   * @param {import('../objects/Player.js').default} player
   * @param {{inventory: object, digSpots: object[], solids: Phaser.Physics.Arcade.StaticGroup,
   *          onDig: (spot)=>void}} deps
   */
  constructor(scene, player, deps) {
    this.scene = scene;
    this.player = player;
    this.deps = deps;
    this.busy = 0; //       segundos hasta poder golpear otra vez
    this.aiming = false;
    this.charge = 0;
    this.angle = 40;
    createHoeTexture(scene);
    this.hoe = scene.add.image(0, 0, 'azadon').setOrigin(0.05, 0.3).setVisible(false).setDepth(player.depth + 1);
    this.aimDots = scene.add.graphics().setDepth(player.depth + 2);
  }

  /** Cada fotograma. */
  update(dt) {
    const p = this.player;
    const c = p.controls;
    this.busy = Math.max(0, this.busy - dt);
    this.hoe.setDepth(p.depth + 1);
    if (p.riding || p.climbing || p.ponchoUp) {
      this.cancelAim();
      return;
    }

    // Sin el azadón en el bolso no se cava, ni se golpea, ni se espanta.
    if (c.justPressed('hoe') && !this.deps.inventory?.azadon) {
      if (!this.warnedNoHoe) {
        this.warnedNoHoe = true;
        this.scene.events.emit('toast', 'Inti no tiene el azadón');
        this.scene.time.delayedCall(2500, () => (this.warnedNoHoe = false));
      }
    } else if (c.justPressed('hoe') && this.busy === 0 && !this.aiming) {
      if (c.isDown('down')) this.groundStrike();
      else this.swing();
    }
    this.updateThrow(dt);
  }

  // ---------------------------------------------------------------- azadón

  swing() {
    const p = this.player;
    const dir = p.flipX ? -1 : 1;
    // ¿Tierra blanda delante? Inti cava (mecanicas.md §2).
    const spot = this.deps.digSpots.find((s) => !s.dug && Math.abs(s.x - (p.x + dir * 50)) < HOE_REACH);
    // ¿Dentro de la chacra? Inti afloja la tierra para sembrar.
    const chacra = this.deps.chacra;
    const inChacra = chacra && p.x > chacra.from && p.x < chacra.to;
    // Con sprites, el azadón está dibujado en la animación; sin ellos, el azadón provisional.
    const animated = p.playAction(spot || inChacra ? 'cavar' : 'ataque');
    if (inChacra && !spot) {
      this.scene.time.delayedCall(animated ? 260 : 180, () => {
        this.dirt(p.x + dir * 60, p.body.bottom);
        this.deps.onChacraHit?.();
      });
    }
    this.busy = Math.max(0.35, animated);
    if (!animated) this.showHoe(dir, -110, 20, 220);
    p.squash(1.06, 0.95);
    if (spot) {
      this.scene.time.delayedCall(animated ? 260 : 180, () => {
        this.dirt(spot.x, spot.y);
        spot.hits = (spot.hits ?? 0) + 1;
        if (spot.hits >= 3) this.deps.onDig(spot);
      });
    }
    this.scene.events.emit('hoe-hit', { x: p.x + dir * HOE_REACH * 0.7, y: p.y - 50, dir });
  }

  /** Golpe al suelo: onda que espanta (mecanicas.md §2, "Espantar"). */
  groundStrike() {
    const p = this.player;
    const dir = p.flipX ? -1 : 1;
    const animated = p.playAction('espantar');
    this.busy = Math.max(0.6, animated);
    if (!animated) this.showHoe(dir, -150, 60, 260);
    this.scene.time.delayedCall(animated ? 330 : 200, () => {
      this.dirt(p.x + dir * 70, p.body.bottom);
      this.scene.cameras.main.shake(140, 0.004);
      const ring = this.scene.add.ellipse(p.x + dir * 70, p.body.bottom - 6, 40, 14).setStrokeStyle(4, COLOR.CREAM, 0.9);
      ring.setDepth(p.depth + 1);
      this.scene.tweens.add({ targets: ring, scaleX: 9, scaleY: 3, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
      this.scene.events.emit('scare', { x: p.x, y: p.body.bottom, radius: 360 });
    });
  }

  showHoe(dir, fromAngle, toAngle, duration) {
    const p = this.player;
    this.hoe.setVisible(true).setFlipX(dir < 0).setOrigin(dir > 0 ? 0.05 : 0.95, 0.3);
    const place = () => this.hoe.setPosition(p.x + dir * 10, p.y - 60);
    place();
    this.scene.tweens.addCounter({
      from: fromAngle,
      to: toAngle,
      duration,
      ease: 'Quad.easeIn',
      onUpdate: (tw) => {
        place();
        this.hoe.setAngle(dir * tw.getValue());
      },
      onComplete: () => this.hoe.setVisible(false),
    });
  }

  dirt(x, y) {
    const dirt = this.scene.add.particles(x, y - 4, radialTexture(this.scene, 'tierra', 6, COLOR.EARTH, 1), {
      speedX: { min: -160, max: 160 },
      speedY: { min: -320, max: -140 },
      gravityY: 1000,
      lifespan: 600,
      quantity: 10,
      emitting: false,
    });
    dirt.setDepth(this.player.depth + 1);
    dirt.explode(12);
    this.scene.time.delayedCall(800, () => dirt.destroy());
  }

  // ---------------------------------------------------------------- piedras

  updateThrow(dt) {
    const p = this.player;
    const c = p.controls;
    const inv = this.deps.inventory;
    if (c.isDown('stone') && !this.aiming && this.busy === 0) {
      if (inv.piedras <= 0) {
        if (c.justPressed('stone')) this.scene.events.emit('toast', 'No tienes piedras');
        return;
      }
      this.aiming = true;
      this.charge = 0;
    }
    if (!this.aiming) return;

    this.charge = Math.min(1, this.charge + dt / THROW.chargeTime);
    if (c.isDown('up')) this.angle = Math.min(THROW.maxAngle, this.angle + 60 * dt);
    if (c.isDown('down')) this.angle = Math.max(THROW.minAngle, this.angle - 60 * dt);
    this.drawAim();

    if (!c.isDown('stone')) this.release();
  }

  launchVelocity() {
    const dir = this.player.flipX ? -1 : 1;
    const speed = THROW.minSpeed + (THROW.maxSpeed - THROW.minSpeed) * this.charge;
    const a = Phaser.Math.DegToRad(this.angle);
    return { vx: Math.cos(a) * speed * dir, vy: -Math.sin(a) * speed };
  }

  /** Arco de puntos que crece mientras se carga el lanzamiento. */
  drawAim() {
    const p = this.player;
    const { vx, vy } = this.launchVelocity();
    const x0 = p.x;
    const y0 = p.y - 80;
    this.aimDots.clear();
    for (let i = 1; i <= 14; i += 1) {
      const t = i * 0.05;
      this.aimDots.fillStyle(COLOR.CREAM, 0.85 - i * 0.05);
      this.aimDots.fillCircle(x0 + vx * t, y0 + vy * t + 0.5 * THROW.gravity * t * t, 5 - i * 0.2);
    }
  }

  release() {
    const p = this.player;
    const { vx, vy } = this.launchVelocity();
    this.cancelAim();
    this.deps.inventory.piedras -= 1;
    this.busy = 0.3;
    p.squash(1.08, 0.94);
    const stone = this.scene.add.circle(p.x, p.y - 80, 9, 0x5a5368).setStrokeStyle(3, COLOR.INK);
    stone.setDepth(p.depth + 1);
    this.scene.physics.add.existing(stone);
    stone.body.setCircle(9).setVelocity(vx, vy).setGravityY(THROW.gravity);
    const land = () => {
      if (!stone.active) return;
      this.dirt(stone.x, stone.y + 8);
      this.scene.events.emit('stone-hit', { x: stone.x, y: stone.y });
      stone.destroy();
    };
    this.scene.physics.add.collider(stone, this.deps.solids, land);
    // Desde el nivel 1: la piedra también golpea a los enemigos (systems/Enemies.js).
    if (this.scene.enemyGroup) {
      this.scene.physics.add.overlap(stone, this.scene.enemyGroup, (_s, enemy) => {
        if (!stone.active) return;
        enemy.hit?.(p.x);
        land();
      });
    }
    this.scene.time.delayedCall(3000, land);
    this.scene.events.emit('inventory-changed');
  }

  cancelAim() {
    this.aiming = false;
    this.charge = 0;
    this.aimDots.clear();
  }
}
