import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { CHARACTER_HEIGHT } from '../config/scale.js';
import { MOVE } from '../config/movement.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { hasSprites, setupCharacterSprite, animDuration } from './characterSprites.js';

// Yana, el perro negro (personajes.md §4, mecanicas.md §3).
// IA con la estructura de la skill `game-ai`: percibir → decidir → moverse, separados.
//   Percibe: distancia a Inti, si tiene la pared delante, si Inti está más alto.
//   Decide (máquina de estados): SEGUIR · ORDEN (oler, ladrar, cavar, ven).
//   Se mueve: velocidad hacia un punto detrás de Inti; salta paredes y desniveles.
// Guarda contra atascos: si no avanza en 2 s o se aleja demasiado, reaparece junto a Inti.
//
// Fase 6: con los sprites del autor se anima (objects/characterSprites.js); al cumplir una
// orden toma su pose (olfatear, hocico en la tierra, orejas atentas). Sin sprites usa la
// figura provisional.

const STATE = Object.freeze({ FOLLOW: 'seguir', ORDER: 'orden' });
const FOLLOW_DISTANCE = 100; //   personajes.md §4: 80–120 px detrás de Inti
const WALK = 260;
const RUN = 470;
const JUMP_VELOCITY = -1000; //   salta casi tan alto como Inti
const GRAVITY = 3300;
const TELEPORT_DISTANCE = 1100;
const BODY = { width: 56, height: 44 }; // personajes.md §4

function createProvisionalTexture(scene) {
  const key = 'yana-provisional';
  if (scene.textures.exists(key)) return key;
  const w = 150;
  const h = CHARACTER_HEIGHT.YANA * 2; // 120
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const coat = COLOR.INK;
  const shade = COLOR.SHADOW;
  // Cola
  g.lineStyle(10, coat, 1);
  g.beginPath();
  g.moveTo(26, 62);
  g.lineTo(8, 38);
  g.strokePath();
  // Patas (las del fondo, en sombra)
  g.fillStyle(shade, 1);
  g.fillRect(40, 70, 11, 46);
  g.fillRect(96, 70, 11, 46);
  g.fillStyle(coat, 1);
  g.fillRect(30, 70, 12, 48);
  g.fillRect(86, 70, 12, 48);
  // Cuerpo delgado y lanudo
  g.fillEllipse(66, 66, 92, 40);
  g.fillStyle(shade, 1);
  g.fillEllipse(62, 74, 70, 16);
  // Cuello y cabeza
  g.fillStyle(coat, 1);
  g.fillPoints([{ x: 96, y: 52 }, { x: 116, y: 28 }, { x: 124, y: 52 }, { x: 108, y: 70 }], true);
  g.fillEllipse(120, 34, 34, 26);
  g.fillEllipse(138, 40, 22, 14); // hocico
  // Orejas: una erguida y otra caída (personajes.md §4)
  g.fillTriangle(110, 26, 116, 2, 124, 24);
  g.fillTriangle(124, 24, 140, 14, 136, 32);
  // Ojo blanco ovalado sin pupila
  g.fillStyle(COLOR.CREAM, 1);
  g.fillEllipse(126, 32, 7, 10);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

export default class Yana extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y  línea del suelo
   * @param {import('./Player.js').default} inti
   */
  constructor(scene, x, y, inti) {
    const animated = hasSprites(scene, 'yana');
    super(scene, x, y, animated ? 'yana-espera-1' : createProvisionalTexture(scene));
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.inti = inti;
    this.animated = animated;
    this.poseUntil = 0; // mientras dure, manda la pose de la orden (olfatear, cavar, atenta)
    if (animated) {
      setupCharacterSprite(this, 'yana', BODY);
      this.play('yana-espera');
    } else {
      this.setOrigin(0.5, 1).setScale(0.5);
      this.body.setSize(BODY.width * 2, BODY.height * 2).setOffset(20, 32);
    }
    this.body.setGravityY(GRAVITY).setMaxVelocityY(MOVE.MAX_FALL_SPEED);
    this.setCollideWorldBounds(true);

    this.state = STATE.FOLLOW;
    this.order = null;
    this.digSpots = [];
    this.scentTarget = null;
    this.stuckTime = 0;
    this.enabled = true;

    this.label = scene.add
      .text(x, y, '', textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.CREAM }))
      .setOrigin(0.5, 1)
      .setShadow(...TEXT_SHADOW)
      .setDepth(190) // encima del escenario (rocas, árboles)
      .setAlpha(0);

    scene.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.physics?.world?.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this);
    });
  }

  // ---------------------------------------------------------------- percibir

  /** Hechos que usan las decisiones (no se recalculan dentro de cada estado). */
  perceive() {
    const leader = this.inti.leader ?? this.inti; // si Inti va en Wayra, sigue a Wayra
    let behind = leader.flipX ? 1 : -1; // queda del lado contrario a donde mira
    // Si detrás de Inti no hay suelo (un hoyo, el borde por el que trepó), se pone delante.
    const standing = leader.body?.enable && (leader.body.blocked.down || leader.body.touching.down);
    if (standing && !this.groundAt(leader.x + behind * FOLLOW_DISTANCE, leader.body.bottom, 40)) behind = -behind;
    return {
      leader,
      targetX: leader.x + behind * FOLLOW_DISTANCE,
      distance: Math.abs(leader.x - this.x),
      leaderHigher: this.body.bottom - leader.body.bottom > 60,
      onFloor: this.body.blocked.down || this.body.touching.down,
      // "Pared delante" también cuando choca con un objeto que se mueve (la piedra de empujar).
      wallAhead:
        this.body.blocked.left || this.body.blocked.right || this.body.touching.left || this.body.touching.right,
    };
  }

  // ---------------------------------------------------------------- decidir y moverse

  step(delta) {
    if (!this.enabled || !this.body) return;
    if (this.waiting && this.waitForLeader()) return;
    const facts = this.perceive();
    if (this.state === STATE.ORDER) this.runOrder(facts, delta);
    else this.follow(facts, delta);
    this.pickAnimation(facts.onFloor);
    this.label.setPosition(this.x, this.y - 70);
  }

  follow(facts, dt) {
    const dx = facts.targetX - this.x;
    const far = facts.distance > 420;
    let speed = Math.abs(dx) < 24 ? 0 : (far ? RUN : WALK) * Math.sign(dx);
    // Borde delante sin suelo: si Inti no está más abajo ni del otro lado, se queda en la orilla
    // (antes caminaba hacia el hoyo, caía y reaparecía en bucle).
    if (speed !== 0 && facts.onFloor) {
      const dir = Math.sign(speed);
      const ahead = this.x + dir * (this.body.width / 2 + 12);
      if (!this.groundAt(ahead, this.body.bottom, 60)) {
        const leaderBeyond = Math.sign(facts.leader.x - this.x) === dir && facts.distance > 140;
        const leaderBelow = facts.leader.body.bottom > this.body.bottom + 40;
        if (!leaderBeyond && !leaderBelow) speed = 0;
      }
    }
    this.body.setVelocityX(speed);
    if (speed !== 0) this.setFlipX(speed < 0);
    else this.setFlipX(facts.leader.x < this.x);

    // Salta si choca con algo o si Inti está más arriba y cerca.
    const wantsUp = facts.wallAhead || (facts.leaderHigher && facts.distance < 260);
    if (wantsUp && facts.onFloor && speed !== 0) this.body.setVelocityY(JUMP_VELOCITY);

    this.guardAgainstStuck(facts, dt, speed !== 0);
  }

  /**
   * Guarda contra atascos (skill game-ai): si en 2 s no se acerca al menos 30 px a su punto
   * mientras quiere moverse (p. ej. Inti subió a la roca alta), o si está demasiado lejos,
   * aparece junto a Inti.
   */
  guardAgainstStuck(facts, dt, moving) {
    if (facts.distance > TELEPORT_DISTANCE) {
      this.appearNear(facts.leader);
      return;
    }
    const gap = Math.abs(facts.targetX - this.x) + Math.max(0, this.body.bottom - facts.leader.body.bottom);
    if (!moving && gap < 80) {
      this.stuckTime = 0;
      this.bestGap = gap;
      return;
    }
    if (this.bestGap === undefined || gap < this.bestGap - 30) {
      this.bestGap = gap;
      this.stuckTime = 0;
      return;
    }
    this.stuckTime += dt;
    if (this.stuckTime > 2) this.appearNear(facts.leader);
  }

  /** ¿Inti está parado en el suelo (no trepando ni en el aire)? Solo ahí se puede aparecer a su lado. */
  leaderStanding(leader) {
    const b = leader.body;
    return !leader.climbing && Boolean(b?.enable) && (b.blocked.down || b.touching.down);
  }

  /**
   * Espera mientras Inti trepa o va en el aire: se queda quieta abajo (o escondida, si no tiene
   * dónde pararse, como al llegar trepando a otra sala) y aparece a su lado cuando él ya está
   * arriba, de pie. Antes aparecía junto a Inti colgado y caía al vacío en bucle.
   * Devuelve true mientras sigue esperando.
   */
  waitForLeader() {
    const leader = this.inti.leader ?? this.inti;
    if (!this.leaderStanding(leader)) {
      if (this.body.enable) this.body.setVelocityX(0);
      if (this.visible && this.body.enable) this.pickAnimation(this.body.blocked.down || this.body.touching.down);
      return true;
    }
    this.waiting = false;
    this.setVisible(true);
    this.body.enable = true;
    this.appearNear(leader);
    return false;
  }

  /** Se queda esperando a Inti; `hide`: se esconde (sin cuerpo) hasta que él esté de pie. */
  wait(hide = false) {
    this.waiting = true;
    this.state = this.state === STATE.ORDER ? STATE.FOLLOW : this.state;
    this.order = null;
    if (hide) {
      this.setVisible(false);
      this.body.stop();
      this.body.enable = false;
      this.label.setAlpha(0);
    }
  }

  /** ¿Hay suelo firme justo debajo de (x, y)? Mira los cuerpos fijos (rocas, suelo). */
  groundAt(x, y, depth = 10) {
    const half = this.body.width / 4;
    return this.scene.physics.overlapRect(x - half, y + 2, half * 2, depth, false, true).length > 0;
  }

  /** Reaparece detrás de Inti con un pequeño destello (si él está trepando o en el aire, lo espera). */
  appearNear(leader) {
    if (!this.leaderStanding(leader)) {
      // Si está en el suelo, espera ahí; si va cayendo (al vacío, fuera de la sala), se esconde.
      this.wait(!(this.body.blocked.down || this.body.touching.down));
      return;
    }
    // Detrás de Inti si ahí hay suelo; si no (p. ej. detrás queda el hoyo por el que subió),
    // delante, o más cerca; y si no hay dónde, justo donde está él.
    const behind = leader.flipX ? 1 : -1;
    const floorY = leader.body.bottom;
    const spots = [behind * FOLLOW_DISTANCE, -behind * FOLLOW_DISTANCE, behind * 40, -behind * 40];
    const dx = spots.find((d) => this.groundAt(leader.x + d, floorY)) ?? 0;
    this.body.reset(leader.x + dx, floorY - 2);
    this.bestGap = undefined;
    this.stuckTime = 0;
    this.setAlpha(0);
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 300 });
  }

  // ---------------------------------------------------------------- órdenes (mecanicas.md §3)

  /** @param {'oler'|'ladrar'|'cavar'|'ven'} order */
  command(order) {
    if (!this.enabled) return;
    this.state = STATE.ORDER;
    this.order = { name: order, time: 0, done: false };
    if (order === 'cavar') this.order.spot = this.nearestDigSpot();
    this.scene.events.emit('yana-order', order); // la historia (Story) lo escucha
  }

  runOrder(facts, dt) {
    const order = this.order;
    order.time += dt;
    switch (order.name) {
      case 'oler':
        this.body.setVelocityX(0);
        if (!order.done) {
          order.done = true;
          this.say('*olfatea*');
          this.sniffBob();
          this.scene.time.delayedCall(700, () => this.showScentTrail());
        }
        if (order.time > 1.6) this.finishOrder();
        break;
      case 'ladrar':
        this.body.setVelocityX(0);
        if (!order.done) {
          order.done = true;
          this.say('¡Guau, guau!');
          this.barkWaves();
        }
        if (order.time > 1) this.finishOrder();
        break;
      case 'cavar':
        this.runDig(order, dt);
        break;
      case 'ven':
        if (facts.distance > 900) this.appearNear(facts.leader);
        this.state = STATE.FOLLOW; // seguir ya la lleva hasta Inti; corre porque está lejos
        this.say('*corre*');
        break;
      default:
        this.finishOrder();
    }
  }

  finishOrder() {
    this.state = STATE.FOLLOW;
    this.order = null;
  }

  // ---------- cavar

  nearestDigSpot() {
    let best = null;
    for (const spot of this.digSpots) {
      if (spot.dug) continue;
      const d = Math.abs(spot.x - this.inti.x);
      if (d < 320 && (!best || d < Math.abs(best.x - this.inti.x))) best = spot;
    }
    return best;
  }

  runDig(order, dt) {
    const spot = order.spot;
    if (!spot) {
      // Sin tierra blanda cerca: escarba un poco y desiste.
      this.body.setVelocityX(0);
      if (!order.done) {
        order.done = true;
        this.say('*escarba… nada*');
        this.digShake();
      }
      if (order.time > 1) this.finishOrder();
      return;
    }
    const dx = spot.x - this.x;
    if (Math.abs(dx) > 16 && !order.digging) {
      this.body.setVelocityX(Math.sign(dx) * WALK);
      this.setFlipX(dx < 0);
      if ((this.body.blocked.left || this.body.blocked.right) && this.body.blocked.down) this.body.setVelocityY(JUMP_VELOCITY);
      if (order.time > 4) this.finishOrder(); // no pudo llegar
      return;
    }
    this.body.setVelocityX(0);
    if (!order.digging) {
      order.digging = true;
      order.digTime = 0;
      this.say('*cava*');
      this.digShake();
    }
    order.digTime += dt;
    if (order.digTime > 1.3 && !order.done) {
      order.done = true;
      spot.dug = true;
      this.scene.events.emit('yana-dug', spot);
      this.say(spot.item ? `Encontró ${spot.item}` : '*nada*');
    }
    if (order.digTime > 2.2) this.finishOrder();
  }

  // ---------------------------------------------------------------- animación

  /** Animación según lo que hace; una pose de orden manda mientras dura. */
  pickAnimation(onFloor) {
    if (!this.animated) return;
    if (this.scene.time.now < this.poseUntil) return;
    const speed = Math.abs(this.body.velocity.x);
    let name = 'espera';
    if (!onFloor) name = this.body.velocity.y < 0 ? 'saltar' : 'caer';
    else if (speed > WALK + 40) name = 'correr';
    else if (speed > 20) name = 'caminar';
    const key = `yana-${name}`;
    if (this.anims.currentAnim?.key !== key) this.play(key);
  }

  /** Pose de una orden durante `seconds` (o lo que dure su animación). */
  pose(name, seconds) {
    if (!this.animated || !this.scene.anims.exists(`yana-${name}`)) return false;
    this.play(`yana-${name}`);
    const ms = seconds ? seconds * 1000 : animDuration(this.scene, 'yana', name);
    this.poseUntil = this.scene.time.now + ms;
    return true;
  }

  // ---------------------------------------------------------------- efectos

  say(text) {
    this.label.setText(text).setAlpha(1);
    this.scene.tweens.killTweensOf(this.label);
    this.scene.tweens.add({ targets: this.label, alpha: 0, delay: 1400, duration: 400 });
  }

  sniffBob() {
    if (this.pose('olfatear')) return;
    this.scene.tweens.add({ targets: this, angle: this.flipX ? -8 : 8, duration: 140, yoyo: true, repeat: 3 });
  }

  digShake() {
    this.pose('cavar', 1.2);
    this.scene.tweens.add({ targets: this, x: this.x + 4, duration: 60, yoyo: true, repeat: 8 });
    const dirt = this.scene.add.particles(this.x, this.y - 4, radialTexture(this.scene, 'tierra', 6, COLOR.EARTH, 1), {
      speedX: { min: this.flipX ? 60 : -160, max: this.flipX ? 160 : -60 },
      speedY: { min: -260, max: -120 },
      gravityY: 900,
      lifespan: 600,
      quantity: 2,
      frequency: 50,
      duration: 900,
    });
    dirt.setDepth(this.depth + 1);
    this.scene.time.delayedCall(1600, () => dirt.destroy());
  }

  /** Ondas de sonido que salen del hocico (más adelante espantarán animales). */
  barkWaves() {
    this.pose('atenta', 0.9);
    this.scene.events.emit('bark', { x: this.x, y: this.y, radius: 420 }); // espanta a los enemigos (Enemies)
    for (let i = 0; i < 3; i += 1) {
      const ring = this.scene.add.circle(this.x + (this.flipX ? -24 : 24), this.y - 40, 16).setStrokeStyle(4, COLOR.CREAM, 0.9);
      ring.setDepth(this.depth + 1);
      this.scene.tweens.add({
        targets: ring,
        scale: 6,
        alpha: 0,
        delay: i * 180,
        duration: 650,
        onComplete: () => ring.destroy(),
      });
    }
    this.scene.cameras.main.shake(120, 0.002);
  }

  /** El hilo de luz morada del rastro (mecanicas.md §3), hacia el objetivo del nivel. */
  showScentTrail() {
    const target = this.scentTarget ?? this.nearestDigSpot();
    if (!target) {
      this.say('*no huele nada*');
      return;
    }
    const key = radialTexture(this.scene, 'rastro', 14, 0xb56cff, 1);
    const fromX = this.x;
    const fromY = this.y - 20;
    const steps = Math.max(6, Math.round(Math.abs(target.x - fromX) / 40));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const dot = this.scene.add
        .image(fromX + (target.x - fromX) * t, fromY + (target.y - 30 - fromY) * t - Math.sin(t * Math.PI) * 60, key)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(this.depth + 2)
        .setAlpha(0)
        .setScale(0.8 + Math.sin(i) * 0.2);
      this.scene.tweens.add({
        targets: dot,
        alpha: { from: 0, to: 0.9 },
        y: dot.y - 8,
        delay: i * 45,
        duration: 300,
        yoyo: true,
        hold: 1600,
        onComplete: () => dot.destroy(),
      });
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
  }
}
