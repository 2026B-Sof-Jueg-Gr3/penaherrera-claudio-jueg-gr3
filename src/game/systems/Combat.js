import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { radialTexture } from '../ui/textures.js';
import { DIRS, ATTACK_DURATIONS, attackAnims, hasIntiAttacks } from '../objects/intiAttacks.js';

// Acciones de Inti hacia el mundo (mecanicas.md §2, adaptación de la waraka al azadón):
//   J            golpe de azadón: rompe y activa; sobre tierra blanda, cava.
//   W / S + J    el golpe va hacia arriba o hacia abajo; con A o D, en diagonal (ocho direcciones,
//                en el suelo y en el aire, con los cuadros del autor y su efecto).
//   S + J        en el suelo: golpe al suelo, una onda que espanta animales (evento 'scare').
//                En el aire: golpe hacia abajo; si da en un enemigo, Inti rebota (como en
//                Hollow Knight) y puede seguir saltando sobre él.
//   mantener K   apuntar una piedra (W/S cambian el ángulo, el arco crece); soltar la lanza.
// Nada se derrota a golpes (mecanicas.md §1): los golpes rompen cosas o asustan.
//
// El azadón es PROVISIONAL (mango de madera y hoja ancha y plana, guía de arte §6).

const HOE_REACH = 90;
const ATTACK_REACH = 105; // px desde el centro de Inti hasta donde llega el golpe dirigido
const POGO_SPEED = -820; //  rebote del golpe hacia abajo en el aire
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
    // El ataque dirigido: el dibujo de Inti golpeando y el efecto, encima de Inti mientras dura.
    this.attackArt = hasIntiAttacks() && player.animated;
    if (this.attackArt) {
      this.attackSprite = scene.add.sprite(0, 0, '__WHITE').setVisible(false);
      this.attackFx = scene.add.sprite(0, 0, '__WHITE').setVisible(false).setBlendMode(Phaser.BlendModes.ADD);
    }
  }

  /** Dirección del golpe según lo que se mantiene: W/S (arriba, abajo) y A/D (diagonal). */
  attackDirection() {
    const c = this.player.controls;
    const up = c.isDown('up');
    const down = c.isDown('down');
    const h = (c.isDown('right') ? 1 : 0) - (c.isDown('left') ? 1 : 0);
    const side = h || (this.player.flipX ? -1 : 1);
    const lr = side > 0 ? 'derecha' : 'izquierda';
    if (up) return h ? `arriba_${lr}` : 'arriba';
    if (down) return h ? `abajo_${lr}` : 'abajo';
    return lr;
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
      const onFloor = p.body.blocked.down || p.body.touching.down;
      const dir = this.attackDirection();
      if (onFloor && dir === 'abajo') this.groundStrike();
      else if (!this.attackArt || (onFloor && (dir === 'derecha' || dir === 'izquierda') && this.wantsToDig())) this.swing();
      else this.directedAttack(onFloor ? 'suelo' : 'aire', dir);
    }
    this.followAttack();
    this.updateThrow(dt);
  }

  /** ¿Delante hay tierra blanda o la chacra? Entonces el golpe es cavar (nivel 0). */
  wantsToDig() {
    const p = this.player;
    const dir = p.flipX ? -1 : 1;
    const spot = this.deps.digSpots.some((s) => !s.dug && Math.abs(s.x - (p.x + dir * 50)) < HOE_REACH);
    const chacra = this.deps.chacra;
    return spot || Boolean(chacra && p.x > chacra.from && p.x < chacra.to);
  }

  /**
   * Golpe en una de las ocho direcciones, con el dibujo del autor. El golpe llega al empezar el
   * segundo cuadro: ahí se avisa 'hoe-hit' en el punto que alcanza. En el aire, hacia abajo, si
   * dio en algo (un enemigo marca `landed`), Inti rebota.
   */
  directedAttack(place, dir) {
    const p = this.player;
    const art = attackAnims(this.scene, place, dir) ?? attackAnims(this.scene, 'suelo', dir);
    if (!art) {
      this.swing();
      return;
    }
    const total = ATTACK_DURATIONS.reduce((a, b) => a + b, 0) / 1000;
    this.busy = total * 0.85;
    this.showAttack(art, dir);
    const [vx, vy] = DIRS[dir];
    this.scene.time.delayedCall(ATTACK_DURATIONS[0], () => {
      const cy = p.body.center.y;
      const hit = { x: p.x + vx * ATTACK_REACH, y: cy + vy * ATTACK_REACH, dir: vx === 0 ? (p.flipX ? -1 : 1) : Math.sign(vx), vertical: vy, landed: false };
      this.scene.events.emit('hoe-hit', hit);
      if (hit.landed) {
        this.scene.cameras.main.shake(70, 0.003);
        if (place === 'aire' && vy > 0) p.body.setVelocityY(POGO_SPEED); // rebote sobre el enemigo
      }
    });
  }

  /** Pone el dibujo del ataque (y su efecto) en lugar de Inti mientras dura. */
  showAttack(art, dir) {
    const p = this.player;
    const flip = (dir === 'arriba' || dir === 'abajo') && p.flipX; // los laterales y diagonales ya vienen dibujados a cada lado
    for (const [sprite, key] of [[this.attackSprite, art.person], [this.attackFx, art.fx]]) {
      sprite.setOrigin(flip ? 1 - art.originX : art.originX, art.originY).setScale(art.scale).setFlipX(flip).setVisible(true).setDepth(p.depth + (sprite === this.attackFx ? 2 : 1));
      sprite.play(key);
    }
    this.attackSprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.endAttack());
    p.setVisible(false);
    this.attacking = true;
    this.followAttack();
  }

  followAttack() {
    if (!this.attacking) return;
    const p = this.player;
    for (const sprite of [this.attackSprite, this.attackFx]) sprite.setPosition(p.x, p.y).setAlpha(p.alpha);
  }

  endAttack() {
    this.attacking = false;
    this.attackSprite?.setVisible(false);
    this.attackFx?.setVisible(false);
    this.player.setVisible(true);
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
    const art = this.attackArt ? attackAnims(this.scene, 'suelo', 'abajo') : null;
    if (art) this.showAttack(art, 'abajo');
    const animated = art ? ATTACK_DURATIONS[0] / 1000 + 0.12 : p.playAction('espantar');
    this.busy = Math.max(0.6, animated);
    if (!animated) this.showHoe(dir, -150, 60, 260);
    this.scene.time.delayedCall(art ? ATTACK_DURATIONS[0] : animated ? 330 : 200, () => {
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
    this.scene.events.emit('sfx', 'piedra'); // el silbido de la piedra al lanzarla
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
