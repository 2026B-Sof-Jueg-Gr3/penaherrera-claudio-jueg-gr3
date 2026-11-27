import Phaser from 'phaser';
import { radialTexture } from '../ui/textures.js';
import { setupArt } from './spriteSets.js';
import { zoneOf, intiInZone, keepInside } from './territorio.js';

// Sombra del Pajonal (capítulo 1, diseño del autor): criatura baja parecida a un pequeño zorro,
// de pelaje índigo, cola larga y dos ojos amarillo tenue.
//
// Vive en su TERRITORIO (objects/territorio.js), como los bichos de Hollow Knight, y nunca sale de
// él. Mientras Inti no entra, hace su vida: pasea, se sienta a descansar o se echa a dormir.
// Dormida, solo despierta si Inti se le acerca mucho o le pega (se le puede pasar de largo).
//
// Ataque (solo con Inti dentro del territorio): la hierba se agita y se agacha (el aviso); luego
// se lanza en LÍNEA RECTA, rasante: Inti puede saltarla y golpearla cuando aterriza, o tirarle una
// piedra mientras prepara el salto. Si Inti sale del territorio, se queda en el borde mirándolo y
// vuelve a lo suyo. No muere: tiene VALOR; sin valor, huye. No se acerca al fuego.
// `boss: true` es la Sombra vieja (más grande y con más valor).
//
// Cuadros del autor: sombra_del_pajonal/fotogramas/<animación>/ (reposo, caminar, correr, aviso,
// embestida, recuperacion, impacto, derrota). Dormir es el último cuadro de «derrota» (echada,
// ojos cerrados) y despertar, «derrota» al revés. Sin cuadros, una figura provisional.

const STATE = {
  PASEA: 'pasea',
  DESCANSA: 'descansa',
  DUERME: 'duerme',
  DESPIERTA: 'despierta',
  ACECHO: 'acecho',
  AVISO: 'aviso',
  EMBESTIDA: 'embestida',
  ATERRIZA: 'aterriza',
  ATURDIDA: 'aturdida',
  VIGILA: 'vigila',
  HUYE: 'huye',
};
const CALM = new Set([STATE.PASEA, STATE.DESCANSA, STATE.DUERME]);

const KINDS = {
  sombra: { scale: 1, valor: 3, walk: 70, speed: 280, dash: 760, dashTime: 0.55, windup: 0.6, rest: 0.9, wakeRadius: 300 },
  vieja: { scale: 1.6, valor: 9, walk: 60, speed: 320, dash: 900, dashTime: 0.6, windup: 0.5, rest: 0.7, wakeRadius: 420 },
};
const GRAVITY = 2600;
const FIRE_FEAR = 300;
const INDIGO = 0x2e2f6e;

const ART = 'sombra_del_pajonal';
const ANIMS = {
  reposo: { fps: 5, repeat: -1 },
  caminar: { fps: 7, repeat: -1 },
  correr: { fps: 12, repeat: -1 },
  aviso: { fps: 8, repeat: 0 },
  embestida: { fps: 12, repeat: -1 },
  recuperacion: { fps: 8, repeat: 0 },
  impacto: { fps: 14, repeat: 0 },
  derrota: { fps: 7, repeat: 0 },
  dormir: { folder: 'derrota', frames: [4], fps: 1, repeat: 0 },
  despertar: { folder: 'derrota', frames: [4, 3, 2, 1], fps: 8, repeat: 0 },
};
/** Animación de cada estado (pasea y acecho dependen de la velocidad). */
const STATE_ANIM = {
  descansa: 'reposo',
  duerme: 'dormir',
  despierta: 'despertar',
  aviso: 'aviso',
  embestida: 'embestida',
  aterriza: 'recuperacion',
  aturdida: 'impacto',
  vigila: 'reposo',
  huye: 'derrota',
};

/** El zorrito índigo, de perfil mirando a la derecha (provisional). */
function createTexture(scene) {
  if (scene.textures.exists('sombra-pajonal')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(INDIGO, 1);
  g.fillPoints([{ x: 60, y: 54 }, { x: 22, y: 50 }, { x: 4, y: 30 }, { x: 10, y: 22 }, { x: 30, y: 40 }, { x: 62, y: 44 }], true);
  g.fillEllipse(88, 56, 72, 32);
  g.fillEllipse(128, 46, 36, 28);
  g.fillTriangle(140, 44, 160, 52, 140, 58);
  g.fillTriangle(116, 36, 120, 12, 132, 32);
  g.fillTriangle(128, 34, 138, 12, 142, 36);
  for (const x of [66, 80, 98, 110]) g.fillRoundedRect(x, 62, 8, 18, 3);
  g.generateTexture('sombra-pajonal', 164, 82);
  g.destroy();
}

/** Mechones de pasto que se agitan delante de la sombra (el aviso). */
function createGrassTexture(scene) {
  if (scene.textures.exists('pasto-mechon')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xb39a55, 1);
  for (let i = 0; i < 7; i += 1) g.fillTriangle(6 + i * 14, 60, 12 + i * 14 + (i % 2 ? 6 : -4), 4 + (i % 3) * 8, 18 + i * 14, 60);
  g.generateTexture('pasto-mechon', 110, 60);
  g.destroy();
}

export default class SombraPajonal extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, def, groundY) {
    createTexture(scene);
    createGrassTexture(scene);
    super(scene, def.x, groundY, 'sombra-pajonal');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.def = def;
    this.kind = KINDS[def.boss ? 'vieja' : 'sombra'];
    this.zone = zoneOf({ ...def, y: groundY });
    this.valor = this.kind.valor;
    this.timer = 0;
    this.awake = false;
    this.setOrigin(0.5, 1).setScale(this.kind.scale);
    this.body.setSize(120, 44).setOffset(28, 36);
    this.body.setGravityY(GRAVITY).setMaxVelocityY(1100).setDragX(1200);
    this.art = setupArt(this, ART, ANIMS, { height: 82 * this.kind.scale, body: { width: 110 * this.kind.scale, height: 46 * this.kind.scale } });

    // Sin cuadros: dos ojos que brillan sobre la figura provisional.
    const eye = radialTexture(scene, 'ojo-sombra', 8, 0xe8d27a, 0.9);
    this.eyes = scene.add.container(0, 0);
    for (const dx of [0, 12]) this.eyes.add(scene.add.image(dx, 0, eye).setBlendMode(Phaser.BlendModes.ADD));
    this.eyes.noLight = true;
    this.eyes.setVisible(!this.art);
    // El pasto que se agita en el aviso.
    this.grass = scene.add.image(def.x, groundY + 4, 'pasto-mechon').setOrigin(0.5, 1).setScale(1.4 * this.kind.scale, 1.2 * this.kind.scale).setVisible(false);
    // Empieza haciendo su vida: unas duermen, otras pasean.
    this.calm(def.duerme ?? Math.random() < 0.4 ? STATE.DUERME : STATE.PASEA);
    this.setActiveWolf(false);
  }

  setActiveWolf(on) {
    this.awake = on;
    this.body.enable = on;
    this.setVisible(on);
    if (!this.art) this.eyes.setVisible(on);
  }

  get fled() {
    return this.state === STATE.HUYE;
  }

  // ---------------------------------------------------------------- vida tranquila

  /** Pasa a uno de sus estados tranquilos, con su duración. */
  calm(state) {
    this.state = state;
    if (state === STATE.PASEA) {
      this.goal = Phaser.Math.Between(this.zone.x1 + 40, this.zone.x2 - 40);
      this.timer = Phaser.Math.FloatBetween(3, 6);
    } else if (state === STATE.DESCANSA) this.timer = Phaser.Math.FloatBetween(2, 4);
    else this.timer = Phaser.Math.FloatBetween(6, 11); // duerme
  }

  /** Lo que hace después de pasear o descansar: sigue paseando, se sienta o se duerme. */
  nextCalm() {
    const r = Math.random();
    if (this.state === STATE.DUERME) this.enter(STATE.DESPIERTA, 0.5); // se despierta solo, sin alarma
    else if (r < 0.45) this.calm(STATE.PASEA);
    else if (r < 0.8) this.calm(STATE.DESCANSA);
    else this.calm(STATE.DUERME);
  }

  // ---------------------------------------------------------------- golpes y sustos

  hit(fromX, amount = 1) {
    if (!this.awake || this.fled) return;
    this.alert = true; // un golpe la despierta y la pone en guardia
    this.valor -= amount;
    const dir = Math.sign(this.x - fromX) || 1;
    this.body.setVelocity(dir * 380, -220);
    this.setTintFill(0xfff4d6);
    this.scene.time.delayedCall(90, () => this.active && this.clearTint());
    if (this.valor <= 0) this.flee(fromX);
    else this.enter(STATE.ATERRIZA, 0.45);
  }

  scare(fromX, seconds = 1.5, amount = 1) {
    if (!this.awake || this.fled) return;
    const now = this.scene.time.now;
    if (amount === 0 && now < (this.scareImmune ?? 0)) return;
    if (amount === 0) this.scareImmune = now + (seconds + 2.5) * 1000;
    this.valor -= amount;
    if (this.valor <= 0) {
      this.flee(fromX);
      return;
    }
    this.body.setVelocity((Math.sign(this.x - fromX) || 1) * 240, -140);
    this.enter(STATE.ATURDIDA, seconds);
  }

  flee(fromX) {
    this.state = STATE.HUYE;
    this.fleeDir = Math.sign(this.x - fromX) || 1;
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 80 * this.kind.scale, text: '¡Auuu!' });
    this.scene.tweens.add({ targets: [this, this.eyes], alpha: 0, delay: 400, duration: 800 });
    this.scene.time.delayedCall(1300, () => {
      this.body.enable = false;
      this.onFled?.(this);
    });
  }

  enter(state, seconds = 0) {
    this.state = state;
    this.timer = seconds;
  }

  // ---------------------------------------------------------------- cada fotograma

  update(dt, world) {
    if (!this.active) return;
    const k = this.kind;
    const face = this.flipX ? -1 : 1;
    this.eyes.setPosition(this.x + face * 44 * k.scale, this.y - 40 * k.scale);
    this.eyes.each((e, i) => (e.x = face * i * 12));
    if (!this.awake) return;
    const t = world.inti;
    const dx = t.x - this.x;
    const dist = Math.abs(dx);
    const inside = intiInZone(this.zone, t);
    const onFloor = this.body.blocked.down || this.body.touching.down;
    this.timer -= dt;
    this.grass.setVisible(this.state === STATE.AVISO).setPosition(this.x + face * 50 * k.scale, this.body.bottom + 4);

    if (this.state === STATE.HUYE) {
      this.body.setVelocityX(this.fleeDir * 600);
      this.setFlipX(this.fleeDir < 0);
      this.animate();
      return;
    }

    // El fuego: se aparta.
    const fire = world.fires.find((fx) => Math.abs(fx - this.x) < FIRE_FEAR);
    if (fire !== undefined && !CALM.has(this.state)) {
      this.walk(Math.sign(this.x - fire) || 1, k.speed);
      this.enter(STATE.VIGILA, 1);
    }

    switch (this.state) {
      // --- su vida, mientras Inti no está
      case STATE.PASEA:
        this.walk(Math.sign(this.goal - this.x), k.walk);
        if (Math.abs(this.goal - this.x) < 12 || this.timer <= 0) this.nextCalm();
        if (inside) this.notice(t);
        break;
      case STATE.DESCANSA:
        this.walk(0, 0);
        if (this.timer <= 0) this.nextCalm();
        if (inside) this.notice(t);
        break;
      case STATE.DUERME:
        this.walk(0, 0);
        if (this.timer <= 0) this.nextCalm();
        // Dormida solo la despierta Inti muy cerca (o un golpe): se le puede pasar de largo.
        if (inside && dist < k.wakeRadius) {
          this.alert = true;
          this.enter(STATE.DESPIERTA, 0.5);
        }
        break;
      case STATE.DESPIERTA:
        this.walk(0, 0);
        if (this.timer <= 0) {
          if (this.alert && inside) this.notice(t);
          else this.calm(STATE.DESCANSA);
          this.alert = false;
        }
        break;

      // --- Inti en su territorio
      case STATE.ACECHO:
        if (!inside) {
          this.enter(STATE.VIGILA, 1.5);
          break;
        }
        if (dist < 360 && onFloor) {
          if (!world.mayAttack(this)) {
            this.walk(dist < 280 ? -Math.sign(dx) : 0, k.speed * 0.4);
            this.setFlipX(dx < 0);
            break;
          }
          world.takeTurn(this);
          this.setFlipX(dx < 0);
          this.walk(0, 0);
          this.enter(STATE.AVISO, k.windup);
          break;
        }
        this.walk(Math.sign(dx), k.speed);
        break;
      case STATE.AVISO:
        // La hierba se agita y la sombra se agacha: va a lanzarse.
        this.walk(0, 0);
        if (!this.art) this.setScale(k.scale * 1.1, k.scale * 0.8);
        this.grass.setAngle(Math.sin(this.scene.time.now / 35) * 10);
        if (this.timer <= 0) {
          if (!this.art) this.setScale(k.scale);
          this.body.setVelocity((this.flipX ? -1 : 1) * k.dash, -160); // recta y rasante: se puede saltar
          this.enter(STATE.EMBESTIDA, k.dashTime);
          this.bit = false;
        }
        break;
      case STATE.EMBESTIDA: {
        this.body.setVelocityX((this.flipX ? -1 : 1) * k.dash);
        if (!this.bit && this.touches(t)) {
          this.bit = true;
          this.onBite?.(this);
        }
        const atEdge = this.x <= this.zone.x1 + 4 || this.x >= this.zone.x2 - 4;
        if (this.timer <= 0 || this.body.blocked.left || this.body.blocked.right || atEdge) {
          this.walk(0, 0);
          this.enter(STATE.ATERRIZA, k.rest);
        }
        break;
      }
      case STATE.ATERRIZA:
      case STATE.ATURDIDA:
        if (onFloor) this.body.setVelocityX(this.body.velocity.x * 0.8);
        this.setAngle(this.state === STATE.ATURDIDA ? Math.sin(this.scene.time.now / 60) * 5 : 0);
        if (this.timer <= 0) {
          this.setAngle(0);
          this.enter(inside ? STATE.ACECHO : STATE.VIGILA, 1.5);
        }
        break;
      case STATE.VIGILA:
        // Inti salió: se queda mirándolo desde su territorio y vuelve a lo suyo.
        this.walk(0, 0);
        this.setFlipX(dx < 0);
        if (inside) this.enter(STATE.ACECHO);
        else if (this.timer <= 0) this.calm(STATE.PASEA);
        break;
      default:
        break;
    }
    keepInside(this, this.zone);
    this.animate();
  }

  /** Ve a Inti en su territorio: gruñe y va por él. */
  notice(t) {
    this.setFlipX(t.x < this.x);
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 80 * this.kind.scale, text: '*gruñe*' });
    this.enter(STATE.ACECHO);
  }

  /** La animación del estado (con los cuadros del autor). */
  animate() {
    if (!this.art) return;
    const vx = Math.abs(this.body.velocity.x);
    const name = STATE_ANIM[this.state] ?? (vx > 180 ? 'correr' : vx > 15 ? 'caminar' : 'reposo');
    const key = `${ART}:${name}`;
    if (this.anims.currentAnim?.key !== key) this.play(key);
  }

  walk(dir, speed) {
    this.body.setVelocityX(dir * speed);
    if (dir) this.setFlipX(dir < 0);
  }

  touches(target) {
    const b = target.body;
    if (!b) return Math.abs(target.x - this.x) < 80;
    return Phaser.Geom.Intersects.RectangleToRectangle(this.body, b);
  }

  destroy(fromScene) {
    this.eyes?.destroy();
    this.grass?.destroy();
    super.destroy(fromScene);
  }
}
