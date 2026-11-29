import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { CHARACTER_HEIGHT } from '../config/scale.js';
import { PLAYER_BINDINGS } from '../config/controls.js';
import { MOVE } from '../config/movement.js';
import { InputController } from '../systems/Input.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { hasSprites, setupCharacterSprite, spriteMetrics, FEET_SINK } from './characterSprites.js';

// Wayra, la llama vieja y terca (personajes.md §5–6, mecanicas.md §4).
//   Sin jinete: se queda cerca de su lugar mascando paja; si Inti la llama (R), va hacia él,
//   a veces después de hacerse rogar.
//   Montada: galope más rápido que correr, salto largo (cruza huecos que Inti no puede),
//   escupir con el botón del azadón. No trepa.
//
// Fase 6: con los sprites del autor se anima (objects/characterSprites.js): sola usa
// personajes/wayra; montada, personajes/wayra_montada, donde Inti ya va dibujado encima.
// Subir y bajar se animan con personajes/wayra_subir (Inti trepa al lomo y se baja).
// Sin sprites usa la figura provisional.

const STATE = Object.freeze({ IDLE: 'pasta', CALLED: 'llamada', MOUNTED: 'montada', CLIMBING_ON: 'subiendo', CLIMBING_OFF: 'bajando' });
const WALK = 300;
const GALLOP = 560; //            mecanicas.md §7
const JUMP_VELOCITY = -920; //    ≈ 1.15 H de alto, pero recorre ≈ 4.5 H a galope
const GRAVITY = 2600;
const MOUNT_RANGE = 170;
const BODY = { width: 110, height: 150 }; // personajes.md §5

function createProvisionalTexture(scene) {
  const key = 'wayra-provisional';
  if (scene.textures.exists(key)) return key;
  const w = 300;
  const h = CHARACTER_HEIGHT.WAYRA * 2; // 372
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const wool = COLOR.SHADOW; //   cuerpo violeta oscuro (P-2)
  const cream = COLOR.CREAM; //   cuello y cabeza crema
  const ink = COLOR.INK;
  // Patas
  g.fillStyle(0x221b30, 1);
  g.fillRect(70, 250, 20, 116);
  g.fillRect(170, 250, 20, 116);
  g.fillStyle(wool, 1);
  g.fillRect(52, 250, 22, 118);
  g.fillRect(150, 250, 22, 118);
  g.fillStyle(ink, 1);
  [52, 70, 150, 170].forEach((x) => g.fillRect(x, 356, 22, 12));
  // Cuerpo lanudo y cola
  g.fillStyle(wool, 1);
  g.fillEllipse(120, 236, 200, 92);
  g.fillCircle(24, 222, 18);
  g.lineStyle(5, ink, 1);
  g.strokeEllipse(120, 236, 200, 92);
  // Cuello largo
  g.fillStyle(cream, 1);
  g.fillPoints([{ x: 178, y: 220 }, { x: 196, y: 90 }, { x: 236, y: 90 }, { x: 222, y: 230 }], true);
  g.strokePoints([{ x: 178, y: 220 }, { x: 196, y: 90 }, { x: 236, y: 90 }, { x: 222, y: 230 }], true);
  // Cabeza, hocico alargado y orejas largas curvas
  g.fillEllipse(222, 72, 58, 44);
  g.fillEllipse(258, 82, 52, 28);
  g.strokeEllipse(222, 72, 58, 44);
  g.strokeEllipse(258, 82, 52, 28);
  g.fillPoints([{ x: 200, y: 56 }, { x: 196, y: 8 }, { x: 214, y: 50 }], true);
  g.fillPoints([{ x: 222, y: 52 }, { x: 228, y: 4 }, { x: 236, y: 54 }], true);
  g.strokePoints([{ x: 200, y: 56 }, { x: 196, y: 8 }, { x: 214, y: 50 }], true);
  g.strokePoints([{ x: 222, y: 52 }, { x: 228, y: 4 }, { x: 236, y: 54 }], true);
  // Ojo negro pequeño, expresión de desprecio
  g.fillStyle(ink, 1);
  g.fillEllipse(236, 66, 8, 6);
  g.lineStyle(3, ink, 1);
  g.lineBetween(228, 58, 244, 61);
  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

export default class Wayra extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y  línea del suelo
   * @param {import('./Player.js').default} inti
   */
  constructor(scene, x, y, inti) {
    const animated = hasSprites(scene, 'wayra');
    super(scene, x, y, animated ? 'wayra-espera-1' : createProvisionalTexture(scene));
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.inti = inti;
    this.home = x;
    this.animated = animated;
    this.ridden = animated && hasSprites(scene, 'wayra_montada'); // ¿hay cuadros de Inti montado?
    this.climbable = this.ridden && hasSprites(scene, 'wayra_subir'); //   ¿y de subir y bajar?
    if (animated) {
      setupCharacterSprite(this, 'wayra', BODY);
      this.play('wayra-pastorear');
    } else {
      this.setOrigin(0.5, 1).setScale(0.5);
      this.body.setSize(BODY.width * 2, BODY.height * 2).setOffset(20, 372 - BODY.height * 2);
    }
    this.body.setGravityY(GRAVITY).setMaxVelocityY(MOVE.MAX_FALL_SPEED);
    this.body.pushable = false; // Inti no la mueve por chocar con ella
    this.setCollideWorldBounds(true);
    this.setFlipX(true);

    this.controls = new InputController(scene, PLAYER_BINDINGS);
    this.state = STATE.IDLE;
    this.tick = 0;
    this.lastPressTick = -1e9;
    this.lastGroundTick = -1e9;
    this.wanderTime = 0;
    this.enabled = true;

    this.label = scene.add
      .text(x, y, '', textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.CREAM }))
      .setOrigin(0.5, 1)
      .setShadow(...TEXT_SHADOW)
      .setDepth(190) // encima del escenario (rocas, árboles)
      .setAlpha(0);

    scene.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.readInput, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.physics?.world?.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this);
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.readInput, this);
    });
  }

  get mounted() {
    return this.state === STATE.MOUNTED;
  }

  /** Cada fotograma: R llama, monta o desmonta; los saltos se guardan para el paso de física. */
  readInput() {
    if (!this.enabled) return;
    if (this.controls.justPressed('wayra')) this.onWayraButton();
    if (!this.mounted) return;
    if (this.controls.justPressed('jump')) this.lastPressTick = this.tick;
    if (this.controls.justPressed('hoe')) this.spit();
  }

  onWayraButton() {
    if (this.state === STATE.CLIMBING_ON || this.state === STATE.CLIMBING_OFF) return; // a medio subir o bajar
    if (this.mounted) {
      this.dismount();
      return;
    }
    if (this.inti.climbing) return;
    const near = Math.abs(this.x - this.inti.x) < MOUNT_RANGE && Math.abs(this.body.bottom - this.inti.body.bottom) < 80;
    if (near) {
      // (Solo con las patas en el suelo: montarla en el aire la hacía atravesar el piso.)
      if (!(this.body.blocked.down || this.body.touching.down)) return;
      this.mount();
    } else {
      // Terca: una de cada tres veces se hace rogar un momento.
      const delay = Phaser.Math.Between(0, 2) === 0 ? 900 : 0;
      this.say(delay ? '*te mira con desprecio*' : '*viene*');
      this.scene.time.delayedCall(delay, () => {
        // (Solo si sigue pastando: si Inti ya empezó a subirse, la llamada tardía ya no cuenta.)
        if (this.state === STATE.IDLE) {
          this.state = STATE.CALLED;
          this.bestGap = undefined;
          this.stuckTime = 0;
        }
      });
    }
  }

  /**
   * Inti sube. Con la hoja de subir: la llama se queda quieta con Inti a su cola (se voltea si
   * hace falta) y la secuencia se reproduce al revés (de parado al lado a montado); al
   * terminar, galopa con los cuadros de montada.
   */
  /**
   * Cambia de hoja de cuadros sin mover las patas: el cuerpo nuevo queda con su pie donde estaba
   * el anterior. (Las hojas de subir y de montada tienen otro tamaño de cuadro y el cuerpo se
   * hundía en la roca; en el suelo de la quebrada eso la hacía atravesar el piso.)
   */
  setSheet(character, feet = this.body.bottom) {
    setupCharacterSprite(this, character, BODY);
    // Primero el cuadro de la hoja nueva (el cuerpo se mide sobre el cuadro que se ve: con el
    // último cuadro de la hoja anterior quedaba corrido).
    if (this.scene.anims.exists(`${character}-espera`)) this.play(`${character}-espera`, true);
    // El dibujo pisa FEET_SINK px por debajo del cuerpo (setupCharacterSprite): con los pies del
    // dibujo ahí, el cuerpo queda apoyado justo en `feet`.
    this.body.reset(this.x, feet + FEET_SINK);
  }

  /** Mientras sube o baja Inti, el cuerpo de la llama queda quieto (sin caer ni chocar). */
  holdBody(on) {
    if (on) {
      this.feet = this.body.bottom;
      this.body.setVelocity(0, 0);
      this.body.enable = false;
    } else {
      this.body.enable = true;
    }
  }

  mount() {
    this.say('');
    this.body.setVelocityX(0);
    if (!this.climbable) {
      this.finishMount();
      return;
    }
    this.setFlipX(this.inti.x > this.x); // Inti queda del lado de la cola
    this.state = STATE.CLIMBING_ON;
    this.holdBody(true);
    setupCharacterSprite(this, 'wayra_subir', BODY);
    this.inti.setRiding(this); // desde ya: Inti va dibujado en los cuadros de la llama
    this.anims.timeScale = 1; // a su ritmo (no al del paso lento de cuando pasta)
    this.play('wayra_subir-subir');
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.finishMount());
  }

  finishMount() {
    const feet = this.body.enable ? this.body.bottom : this.feet;
    this.state = STATE.MOUNTED;
    this.holdBody(false);
    // Con los cuadros de montada, Inti va dibujado en ellos: su propio sprite se esconde.
    if (this.ridden) this.setSheet('wayra_montada', feet);
    if (!this.inti.riding) this.inti.setRiding(this);
    this.scene.events.emit('wayra-mounted', true);
  }

  /** Inti se baja: la secuencia de bajar y, al terminar, Inti aparece donde quedó en el dibujo. */
  dismount() {
    this.body.setVelocityX(0);
    if (!this.climbable) {
      this.finishDismount();
      return;
    }
    this.state = STATE.CLIMBING_OFF;
    this.holdBody(true);
    setupCharacterSprite(this, 'wayra_subir', BODY);
    this.anims.timeScale = 1; // a su ritmo (no al del paso lento de cuando pasta)
    this.play('wayra_subir-bajar');
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => this.finishDismount(this.dropPoint()));
  }

  finishDismount(dropX) {
    const feet = this.body.enable ? this.body.bottom : this.feet;
    this.state = STATE.IDLE;
    this.home = this.x;
    this.holdBody(false);
    if (this.ridden) this.setSheet('wayra', feet);
    this.inti.setRiding(null, dropX);
    this.scene.events.emit('wayra-mounted', false);
  }

  /** Dónde está Inti, parado junto a la cola, en el último cuadro de bajar. */
  dropPoint() {
    const m = spriteMetrics(this.scene, 'wayra_subir');
    const intiX = m.left + (m.right - m.left) * 0.2; // Inti ocupa la quinta parte de la cola
    return this.x + (intiX - m.centerX) * m.scale * (this.flipX ? -1 : 1);
  }

  // ---------------------------------------------------------------- física

  step(delta) {
    if (!this.enabled || !this.body) return;
    this.tick += 1;
    const onFloor = this.body.blocked.down || this.body.touching.down;
    if (onFloor && this.body.velocity.y >= 0) this.lastGroundTick = this.tick;

    if (this.state === STATE.CLIMBING_ON || this.state === STATE.CLIMBING_OFF) {
      this.body.setVelocityX(0); // quieta mientras Inti sube o baja (la animación manda)
      this.label.setPosition(this.x, this.y - 200);
      return;
    }
    if (this.mounted) this.stepMounted(onFloor);
    else if (this.state === STATE.CALLED) this.stepCalled(delta);
    else this.stepIdle(delta);
    this.pickAnimation(onFloor);

    this.label.setPosition(this.x, this.y - 200);
  }

  stepMounted(onFloor) {
    const dir = (this.controls.isDown('right') ? 1 : 0) - (this.controls.isDown('left') ? 1 : 0);
    const gallop = this.controls.keys.run.some((key) => key.isDown) || this.inti.padRunToggle;
    const target = dir * (gallop ? GALLOP : WALK);
    const accel = onFloor ? 3200 : 1600;
    let vx = this.body.velocity.x;
    vx = vx < target ? Math.min(vx + accel / 60, target) : Math.max(vx - accel / 60, target);
    this.body.setVelocityX(vx);
    if (dir !== 0) this.setFlipX(dir < 0);

    // Salto largo con margen de borde y salto recordado, como el de Inti.
    if (this.tick - this.lastPressTick <= MOVE.BUFFER_TICKS && this.tick - this.lastGroundTick <= MOVE.COYOTE_TICKS) {
      this.body.setVelocityY(JUMP_VELOCITY);
      this.lastPressTick = -1e9;
      this.lastGroundTick = -1e9;
    }
  }

  stepCalled(dt) {
    const dx = this.inti.x - this.x;
    const dy = Math.abs(this.body.bottom - this.inti.body.bottom);
    if (Math.abs(dx) < 120 && dy < 60) {
      this.state = STATE.IDLE;
      this.home = this.x;
      this.body.setVelocityX(0);
      this.bestGap = undefined;
      return;
    }
    this.body.setVelocityX(Math.sign(dx) * WALK);
    this.setFlipX(dx < 0);
    // No trepa: si se topa con algo alto, salta.
    if ((this.body.blocked.left || this.body.blocked.right) && this.body.blocked.down) this.body.setVelocityY(JUMP_VELOCITY);

    // Guarda contra atascos (como Yana, skill game-ai): si en 2.5 s no se acerca, o si Inti
    // está muy lejos o en lo alto de una roca, la llama "da la vuelta por otro camino" y
    // aparece junto a él.
    const gap = Math.abs(dx) + dy;
    if (this.bestGap === undefined || gap < this.bestGap - 30) {
      this.bestGap = gap;
      this.stuckTime = 0;
    } else {
      this.stuckTime = (this.stuckTime ?? 0) + dt;
    }
    if (this.stuckTime > 2.5 || Math.abs(dx) > 1600) this.arriveByAnotherWay();
  }

  /** Se desvanece y aparece detrás de Inti, en el suelo donde él está. */
  arriveByAnotherWay() {
    if (this.arriving) return;
    this.arriving = true;
    this.body.setVelocityX(0);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      duration: 220,
      onComplete: () => {
        const side = this.inti.flipX ? 1 : -1; // detrás de Inti
        this.body.reset(this.inti.x + side * 130, this.inti.body.bottom - 2);
        this.setFlipX(this.inti.x < this.x);
        this.state = STATE.IDLE;
        this.home = this.x;
        this.bestGap = undefined;
        this.stuckTime = 0;
        this.say('*llega por otro camino*');
        this.scene.tweens.add({ targets: this, alpha: 1, duration: 260, onComplete: () => (this.arriving = false) });
      },
    });
  }

  /** Mastica y da algún paso cerca de su lugar. */
  stepIdle(dt) {
    this.wanderTime -= dt;
    if (this.wanderTime <= 0) {
      this.wanderTime = Phaser.Math.FloatBetween(2.5, 5);
      const goal = this.home + Phaser.Math.Between(-60, 60);
      this.wanderGoal = goal;
    }
    const dx = (this.wanderGoal ?? this.x) - this.x;
    if (Math.abs(dx) > 8) {
      this.body.setVelocityX(Math.sign(dx) * 70);
      this.setFlipX(dx < 0);
    } else {
      this.body.setVelocityX(0);
    }
  }

  /** Animación según lo que hace: en el aire, galope, paso, quieta o pastando. */
  pickAnimation(onFloor) {
    if (!this.animated) return;
    const set = this.mounted && this.ridden ? 'wayra_montada' : 'wayra';
    const speed = Math.abs(this.body.velocity.x);
    let name;
    let rate = 1;
    if (!onFloor) name = this.body.velocity.y < 0 ? 'saltar' : 'caer';
    else if (speed > WALK + 40) name = 'correr';
    else if (speed > 20) {
      name = 'caminar';
      rate = Math.max(0.4, speed / WALK); // el paso lento de cuando pasta va a su ritmo
    } else name = this.state === STATE.IDLE ? 'pastorear' : 'espera';
    if (name === 'pastorear' && !this.scene.anims.exists('wayra-pastorear')) name = 'espera';
    this.anims.timeScale = rate;
    const key = `${set}-${name}`;
    if (this.anims.currentAnim?.key !== key) this.play(key);
  }

  // ---------------------------------------------------------------- escupir

  /** Escupitajo que vuela en arco (más adelante aturde animales). */
  spit() {
    const dir = this.flipX ? -1 : 1;
    const blob = this.scene.add
      .image(this.x + dir * 70, this.y - 170, radialTexture(this.scene, 'escupitajo', 10, COLOR.CREAM, 1))
      .setDepth(this.depth + 2);
    this.scene.physics.add.existing(blob);
    blob.body.setVelocity(dir * 700 + this.body.velocity.x, -260).setGravityY(1400).setCircle(8);
    this.scene.time.delayedCall(900, () => blob.destroy());
    this.scene.events.emit('spit', blob); // aturde a los enemigos que toque (Enemies)
    this.say('*ptuí*');
  }

  say(text) {
    this.label.setText(text).setAlpha(text ? 1 : 0);
    this.scene.tweens.killTweensOf(this.label);
    if (text) this.scene.tweens.add({ targets: this.label, alpha: 0, delay: 1300, duration: 400 });
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.lastPressTick = -1e9;
  }
}
