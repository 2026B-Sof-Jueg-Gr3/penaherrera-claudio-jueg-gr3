import Phaser from 'phaser';
import { setupArt } from './spriteSets.js';
import { zoneOf, intiInZone, keepInside } from './territorio.js';

// Rodador de Piedra (capítulo 1, diseño del autor): cuerpo bajo con caparazón segmentado gris
// violáceo, manchas de musgo y patas cortas. En reposo parece una piedra redonda.
//
// Vive en su TERRITORIO (objects/territorio.js), en una pendiente, y nunca sale de él. Mientras
// Inti no entra, pasea despacio, descansa o duerme enrollado (y entonces es una piedra más; solo
// despierta si Inti se le acerca mucho).
//
// Ataque (solo con Inti dentro del territorio): raspa el suelo (el aviso), se enrolla y RUEDA
// hacia Inti hasta el borde de su territorio. Rodando, los golpes le rebotan: hay que saltarlo.
// Al terminar se desenrolla y queda quieto un momento: ahí se le golpea. No muere: tiene VALOR.
//
//   PASEA · REPOSO · DUERME    su vida tranquila
//   DESPIERTA                  se desenrolla (dormía hecho bola)
//   RASPA                      raspa el suelo y levanta polvo (el aviso)
//   RUEDA                      enrollado, rueda; si toca a Inti, le quita un ovillo
//   PAUSA                      se desenrolla: la ventana para pegarle
//
// Cuadros del autor: rodador_de_piedra/fotogramas/<animación>/ (reposo, caminar, aviso, enrollarse,
// rodar, desenrollarse, impacto, derrota). Dormido es el último cuadro de «enrollarse». Sin ellos,
// formas provisionales.

const STATE = {
  PASEA: 'pasea',
  REPOSO: 'reposo',
  DUERME: 'duerme',
  DESPIERTA: 'despierta',
  RASPA: 'raspa',
  RUEDA: 'rueda',
  PAUSA: 'pausa',
  ATURDIDO: 'aturdido',
  HUYE: 'huye',
};
const CURLED = new Set([STATE.DUERME, STATE.RASPA, STATE.RUEDA]); // hecho bola: los golpes rebotan
const KIND = { scale: 1, valor: 5, scrape: 0.5, roll: 660, pause: 1.0, walk: 60, cooldown: 0.4, wakeRadius: 300 };
const GRAVITY = 2600;
const ART = 'rodador_de_piedra';
const ANIMS = {
  reposo: { fps: 4, repeat: -1 },
  caminar: { fps: 7, repeat: -1 },
  aviso: { fps: 10, repeat: -1 },
  enrollarse: { fps: 14, repeat: 0 },
  rodar: { fps: 14, repeat: -1 },
  desenrollarse: { fps: 10, repeat: 0 },
  impacto: { fps: 14, repeat: 0 },
  derrota: { fps: 7, repeat: 0 },
  dormido: { folder: 'enrollarse', frames: [4], fps: 1, repeat: 0 },
};
const STATE_ANIM = {
  pasea: 'caminar',
  reposo: 'reposo',
  duerme: 'dormido',
  despierta: 'desenrollarse',
  raspa: 'aviso',
  rueda: 'rodar',
  pausa: 'desenrollarse',
  aturdido: 'impacto',
  huye: 'derrota',
};
/** Caja de choque en pantalla: enrollado (bola) y con las patas afuera. */
const BALL = { width: 64, height: 64 };
const LEGS = { width: 88, height: 50 };
const SHELL = 0x6e6680;
const MOSS = 0x7d8f4a;

function createTextures(scene) {
  if (scene.textures.exists('rodador-bola')) return;
  let g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(SHELL, 1).fillCircle(40, 40, 38);
  g.lineStyle(4, 0x4c4560, 1);
  for (const a of [-0.9, -0.3, 0.3, 0.9]) g.lineBetween(40 + Math.sin(a) * 38, 40 - Math.cos(a) * 38, 40 + Math.sin(a) * 38 * 0.4, 40 + Math.cos(a) * 38);
  g.fillStyle(MOSS, 1).fillEllipse(26, 18, 22, 10).fillEllipse(54, 56, 16, 8);
  g.generateTexture('rodador-bola', 80, 80);
  g.destroy();
  g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x3a3448, 1);
  for (const x of [22, 38, 62, 78]) g.fillRoundedRect(x, 44, 8, 14, 3);
  g.fillStyle(SHELL, 1).fillEllipse(52, 36, 96, 44);
  g.lineStyle(4, 0x4c4560, 1);
  for (const x of [30, 46, 62, 78]) g.lineBetween(x, 16, x - 2, 56);
  g.fillStyle(MOSS, 1).fillEllipse(40, 20, 26, 9).fillEllipse(72, 24, 16, 7);
  g.fillStyle(0x3a3448, 1).fillEllipse(98, 40, 14, 14);
  g.generateTexture('rodador-patas', 108, 60);
  g.destroy();
}

export default class RodadorPiedra extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, def, groundY) {
    createTextures(scene);
    super(scene, def.x, groundY, 'rodador-bola');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.def = def;
    this.kind = KIND;
    this.zone = zoneOf({ ...def, y: groundY });
    this.valor = KIND.valor;
    this.awake = false;
    this.setOrigin(0.5, 1);
    this.art = setupArt(this, ART, ANIMS, { height: 74, body: LEGS, sink: 10 }); // pisa el suelo
    if (this.art) this.feet = { x: this.body.offset.x + this.body.sourceWidth / 2, y: this.body.offset.y + this.body.sourceHeight };
    this.body.setGravityY(GRAVITY).setMaxVelocityY(1100).setDragX(600);
    this.setFlipX((def.dir ?? 1) < 0);
    this.calm(def.duerme ?? Math.random() < 0.5 ? STATE.DUERME : STATE.REPOSO);
    this.setActiveWolf(false);
  }

  /** Enrollado (bola) o con las patas afuera: cambia la caja de choque (y el dibujo provisional). */
  shape(legs) {
    if (this.art) {
      const size = legs ? LEGS : BALL;
      const bw = size.width / this.art;
      const bh = size.height / this.art;
      this.body.setSize(bw, bh, false).setOffset(this.feet.x - bw / 2, this.feet.y - bh);
      return;
    }
    this.setTexture(legs ? 'rodador-patas' : 'rodador-bola');
    if (legs) this.body.setSize(90, 40).setOffset(8, 20);
    else this.body.setSize(70, 70).setOffset(5, 10);
  }

  setActiveWolf(on) {
    this.awake = on;
    this.setVisible(on);
    this.body.enable = on;
  }

  get fled() {
    return this.state === STATE.HUYE;
  }

  // ---------------------------------------------------------------- vida tranquila

  calm(state) {
    this.state = state;
    this.shape(state !== STATE.DUERME);
    if (state === STATE.PASEA) {
      this.goal = Phaser.Math.Between(this.zone.x1 + 30, this.zone.x2 - 30);
      this.timer = Phaser.Math.FloatBetween(3, 6);
    } else if (state === STATE.REPOSO) this.timer = Phaser.Math.FloatBetween(2, 5);
    else this.timer = Phaser.Math.FloatBetween(7, 12);
  }

  nextCalm() {
    if (this.state === STATE.DUERME) {
      this.enter(STATE.DESPIERTA, 0.4);
      return;
    }
    const r = Math.random();
    this.calm(r < 0.45 ? STATE.PASEA : r < 0.75 ? STATE.REPOSO : STATE.DUERME);
  }

  // ---------------------------------------------------------------- golpes y sustos

  hit(fromX, amount = 1) {
    if (!this.awake || this.fled) return;
    this.scene.events.emit('sfx', 'rodador_herido');
    if (CURLED.has(this.state)) {
      // Enrollado, el golpe rebota. Si dormía, se despierta.
      this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 90, text: '¡tonc!' });
      if (this.state === STATE.DUERME) {
        this.alert = true;
        this.enter(STATE.DESPIERTA, 0.4);
      }
      return;
    }
    this.valor -= amount;
    this.setTintFill(0xfff4d6);
    this.scene.time.delayedCall(90, () => this.active && this.clearTint());
    this.body.setVelocityX((Math.sign(this.x - fromX) || 1) * 220);
    if (this.valor <= 0) this.flee(fromX);
    else this.alert = true;
  }

  scare(fromX, seconds = 1.5, amount = 1) {
    if (!this.awake || this.fled || CURLED.has(this.state)) return;
    const now = this.scene.time.now;
    if (amount === 0 && now < (this.scareImmune ?? 0)) return;
    if (amount === 0) this.scareImmune = now + (seconds + 2.5) * 1000;
    this.valor -= amount;
    if (this.valor <= 0) {
      this.flee(fromX);
      return;
    }
    this.enter(STATE.ATURDIDO, seconds);
  }

  flee(fromX) {
    this.state = STATE.HUYE;
    this.fleeDir = Math.sign(this.x - fromX) || 1;
    this.shape(true);
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 70, text: '*se escabulle*' });
    this.scene.tweens.add({ targets: this, alpha: 0, delay: 300, duration: 900 });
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
    if (!this.active || !this.awake) return;
    const t = world.inti;
    const dx = t.x - this.x;
    const inside = intiInZone(this.zone, t);
    const onFloor = this.body.blocked.down || this.body.touching.down;
    this.timer -= dt;
    this.cooldown = Math.max(0, (this.cooldown ?? 0) - dt);

    switch (this.state) {
      case STATE.HUYE:
        this.body.setVelocityX(this.fleeDir * 300);
        this.animate();
        return;

      // --- su vida, mientras Inti no está
      case STATE.PASEA: {
        const stuck = this.body.blocked.left || this.body.blocked.right;
        this.body.setVelocityX(Math.sign(this.goal - this.x) * KIND.walk);
        this.setFlipX(this.goal < this.x);
        if (Math.abs(this.goal - this.x) < 10 || stuck || this.timer <= 0) this.nextCalm();
        if (inside) this.notice(dx);
        break;
      }
      case STATE.REPOSO:
        if (onFloor) this.body.setVelocityX(0);
        if (this.timer <= 0) this.nextCalm();
        if (inside) this.notice(dx);
        break;
      case STATE.DUERME:
        if (onFloor) this.body.setVelocityX(0);
        if (this.timer <= 0) this.nextCalm();
        // Dormido es una piedra: solo despierta con Inti muy cerca (se le puede pasar de largo).
        if (inside && Math.abs(dx) < KIND.wakeRadius) {
          this.alert = true;
          this.enter(STATE.DESPIERTA, 0.4);
        }
        break;
      case STATE.DESPIERTA:
        this.shape(true);
        if (onFloor) this.body.setVelocityX(0);
        if (this.timer <= 0) {
          if (this.alert && inside) this.notice(dx);
          else this.calm(STATE.REPOSO);
          this.alert = false;
        }
        break;

      // --- Inti en su territorio
      case STATE.RASPA:
        this.body.setVelocityX(Math.sin(this.scene.time.now / 25) * 60); // raspa: tiembla
        if (Math.random() < 0.25) this.dust(2);
        if (this.timer <= 0) {
          this.shape(false);
          this.enter(STATE.RUEDA, 3);
          this.bit = false;
          this.setFlipX(this.rollDir < 0);
          if (this.art) this.play(`${ART}:enrollarse`); // se enrolla y luego rueda
        }
        break;
      case STATE.RUEDA: {
        this.body.setVelocityX(this.rollDir * KIND.roll);
        if (!this.art) this.angle += this.rollDir * 900 * dt; // rueda (los cuadros del autor ya giran)
        if (!this.bit && t.body && Phaser.Geom.Intersects.RectangleToRectangle(this.body, t.body)) {
          this.bit = true;
          this.onBite?.(this);
        }
        const atEdge = (this.rollDir < 0 && this.x <= this.zone.x1 + 4) || (this.rollDir > 0 && this.x >= this.zone.x2 - 4);
        if (this.timer <= 0 || this.body.blocked.left || this.body.blocked.right || atEdge) {
          this.setAngle(0);
          this.body.setVelocityX(0);
          this.shape(true);
          this.enter(STATE.PAUSA, KIND.pause);
        }
        break;
      }
      case STATE.PAUSA:
        // Desenrollado y quieto: el momento de pegarle.
        if (onFloor) this.body.setVelocityX(0);
        if (this.timer <= 0) {
          this.cooldown = KIND.cooldown;
          if (inside) this.calm(STATE.REPOSO);
          else this.calm(STATE.PASEA);
        }
        break;
      case STATE.ATURDIDO:
        if (onFloor) this.body.setVelocityX(0);
        this.setAngle(Math.sin(this.scene.time.now / 60) * 6);
        if (this.timer <= 0) {
          this.setAngle(0);
          this.calm(STATE.REPOSO);
        }
        break;
      default:
        break;
    }
    keepInside(this, this.zone);
    this.animate();
  }

  /** Ve a Inti en su territorio: raspa el suelo y va a rodar hacia él. */
  notice(dx) {
    if (this.cooldown > 0) return;
    this.rollDir = Math.sign(dx) || 1;
    this.setFlipX(this.rollDir < 0);
    this.enter(STATE.RASPA, KIND.scrape);
    this.dust(14);
  }

  /** La animación del estado (con los cuadros del autor). Al rodar, primero se enrolla. */
  animate() {
    if (!this.art) return;
    const current = this.anims.currentAnim?.key;
    if (this.state === STATE.RUEDA && current === `${ART}:enrollarse` && this.anims.isPlaying) return;
    const key = `${ART}:${STATE_ANIM[this.state] ?? 'reposo'}`;
    if (current !== key) this.play(key);
  }

  dust(n) {
    const dust = this.scene.add.particles(this.x - (this.rollDir ?? 1) * 30, this.body.bottom - 4, '__WHITE', {
      speedX: { min: -80, max: 80 },
      speedY: { min: -140, max: -40 },
      scale: { start: 5, end: 0 },
      tint: 0xb9a07a,
      lifespan: 450,
      emitting: false,
    });
    dust.setDepth(this.depth + 1);
    dust.explode(n);
    this.scene.time.delayedCall(600, () => dust.destroy());
  }
}
