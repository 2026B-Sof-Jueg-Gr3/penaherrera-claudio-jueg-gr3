import Phaser from 'phaser';
import { radialTexture } from '../ui/textures.js';
import { setupArt } from './spriteSets.js';
import { zoneOf, intiInZone, keepInside, randomIn } from './territorio.js';

// Aleteo de la Grieta (capítulo 1, diseño del autor): criatura alada pequeña, de alas lavanda
// oscuro con bordes cobrizos. Cuelga de las paredes como un pedazo de corteza hasta que abre las
// alas.
//
// Vive en su TERRITORIO (objects/territorio.js), un rectángulo de aire del que nunca sale. Mientras
// Inti no entra, descansa colgado en su grieta o sale a volar por su territorio y vuelve.
//
// Ataque (solo con Inti dentro del territorio): abre las alas, chilla corto y se lanza en
// DIAGONAL hacia donde estaba Inti (no lo persigue: basta un paso atrás para esquivarlo). Tras la
// picada queda cerca del suelo un momento: ahí se le golpea. Luego vuelve a volar y, si Inti
// sigue en su territorio, ataca otra vez; si salió, regresa a su grieta. No muere: tiene VALOR.
//
//   COLGADA   en su grieta, alas plegadas: parece corteza (descansa)
//   PATRULLA  vuela despacio de un punto a otro de su territorio
//   AVISO     abre las alas y chilla
//   PICADA    en diagonal; si toca a Inti, le quita un ovillo
//   ABAJO     queda cerca del suelo: la ventana para pegarle
//   VUELVE    sube a su grieta (o a un punto de su territorio)
//
// Cuadros del autor: aleteo_de_la_grieta/fotogramas/<animación>/ (reposo_plegado, aviso,
// despegue, picada, recuperacion, vuelo, impacto, derrota). Sin ellos, formas provisionales.

const STATE = { COLGADA: 'colgada', PATRULLA: 'patrulla', AVISO: 'aviso', PICADA: 'picada', ABAJO: 'abajo', VUELVE: 'vuelve', ATURDIDA: 'aturdida', HUYE: 'huye' };
const KIND = { scale: 1, valor: 4, windup: 0.4, dive: 780, diveTime: 0.85, low: 0.8, back: 380, patrol: 160, cooldown: 0.5 };
const LAVANDA = 0x4b3b6e;
const COBRE = 0xb8743f;

const ART = 'aleteo_de_la_grieta';
const ANIMS = {
  reposo_plegado: { fps: 4, repeat: -1 },
  despegue: { fps: 10, repeat: 0 },
  aviso: { fps: 10, repeat: 0 },
  picada: { fps: 12, repeat: -1 },
  recuperacion: { fps: 8, repeat: 0 },
  vuelo: { fps: 10, repeat: -1 },
  impacto: { fps: 14, repeat: 0 },
  derrota: { fps: 7, repeat: 0 },
};
const STATE_ANIM = { colgada: 'reposo_plegado', patrulla: 'vuelo', aviso: 'aviso', picada: 'picada', abajo: 'recuperacion', vuelve: 'vuelo', aturdida: 'impacto', huye: 'derrota' };

function createTextures(scene) {
  if (scene.textures.exists('aleteo-cerrado')) return;
  let g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0x6a4a3a, 1);
  g.fillPoints([{ x: 18, y: 4 }, { x: 42, y: 2 }, { x: 50, y: 40 }, { x: 40, y: 84 }, { x: 20, y: 86 }, { x: 10, y: 44 }], true);
  g.lineStyle(3, COBRE, 0.8);
  g.lineBetween(22, 14, 26, 70);
  g.lineBetween(36, 10, 34, 76);
  g.generateTexture('aleteo-cerrado', 60, 90);
  g.destroy();
  g = scene.make.graphics({ x: 0, y: 0 }, false);
  const wing = (pts) => {
    g.fillStyle(LAVANDA, 1).fillPoints(pts, true);
    g.lineStyle(4, COBRE, 1).strokePoints(pts, true);
  };
  wing([{ x: 62, y: 34 }, { x: 8, y: 6 }, { x: 18, y: 30 }, { x: 2, y: 46 }, { x: 30, y: 50 }, { x: 62, y: 50 }]);
  wing([{ x: 78, y: 34 }, { x: 132, y: 6 }, { x: 122, y: 30 }, { x: 138, y: 46 }, { x: 110, y: 50 }, { x: 78, y: 50 }]);
  g.fillStyle(0x2c2340, 1).fillEllipse(70, 42, 26, 36);
  g.generateTexture('aleteo-abierto', 140, 66);
  g.destroy();
}

export default class AleteoGrieta extends Phaser.Physics.Arcade.Sprite {
  constructor(scene, def) {
    createTextures(scene);
    super(scene, def.x, def.y, 'aleteo-cerrado');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.def = def;
    this.kind = KIND;
    this.valor = KIND.valor;
    this.home = { x: def.x, y: def.y }; // su grieta
    // Su territorio: por defecto, un rectángulo alrededor de la grieta.
    this.zone = zoneOf({ ...def, zona: def.zona ?? { x1: def.x - 500, x2: def.x + 500, y1: def.y - 300, y2: def.y + 500 } });
    this.timer = Phaser.Math.FloatBetween(2, 6);
    this.state = STATE.COLGADA;
    this.awake = false;
    this.body.setSize(50, 50).setOffset(5, 20);
    this.art = setupArt(this, ART, ANIMS, { height: 80, body: { width: 56, height: 46 }, ref: 'reposo_plegado', center: true });
    const eye = radialTexture(scene, 'ojo-aleteo', 5, 0xe8d27a, 1);
    this.eyes = scene.add.container(0, 0);
    for (const dx of [-6, 6]) this.eyes.add(scene.add.image(dx, 0, eye).setBlendMode(Phaser.BlendModes.ADD));
    this.eyes.noLight = true;
    this.eyes.setVisible(false);
    this.setActiveWolf(false);
  }

  setActiveWolf(on) {
    this.awake = on;
    this.setVisible(on);
    this.body.enable = on;
  }

  get fled() {
    return this.state === STATE.HUYE;
  }

  /** Sin cuadros: el dibujo provisional cerrado (corteza) o abierto (alas). */
  open(open) {
    if (this.art) return;
    this.setTexture(open ? 'aleteo-abierto' : 'aleteo-cerrado');
    this.eyes.setVisible(open);
  }

  hit(fromX, amount = 1) {
    if (!this.awake || this.fled) return;
    this.scene.events.emit('sfx', 'aleteo_herido');
    this.open(true);
    this.valor -= amount;
    this.body.setVelocity((Math.sign(this.x - fromX) || 1) * 360, -160);
    this.setTintFill(0xfff4d6);
    this.scene.time.delayedCall(90, () => this.active && this.clearTint());
    if (this.valor <= 0) this.flee();
    else this.enter(STATE.ABAJO, 0.6);
  }

  scare(fromX, seconds = 1.5, amount = 1) {
    if (!this.awake || this.fled) return;
    const now = this.scene.time.now;
    if (amount === 0 && now < (this.scareImmune ?? 0)) return;
    if (amount === 0) this.scareImmune = now + (seconds + 2.5) * 1000;
    this.open(true);
    this.valor -= amount;
    if (this.valor <= 0) {
      this.flee();
      return;
    }
    this.enter(STATE.ATURDIDA, seconds);
  }

  flee() {
    this.state = STATE.HUYE;
    this.open(true);
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 50, text: '*chilla y se va*' });
    this.scene.tweens.add({ targets: [this, this.eyes], alpha: 0, delay: 300, duration: 900 });
    this.scene.time.delayedCall(1300, () => {
      this.body.enable = false;
      this.onFled?.(this);
    });
  }

  enter(state, seconds = 0) {
    this.state = state;
    this.timer = seconds;
  }

  /** Vuela hacia (x, y) a `speed`; devuelve la distancia que falta. */
  flyTo(x, y, speed) {
    const dx = x - this.x;
    const dy = y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    this.body.setVelocity((dx / d) * speed, (dy / d) * speed);
    return d;
  }

  update(dt, world) {
    if (!this.active) return;
    this.eyes.setPosition(this.x, this.y - 4);
    if (!this.awake) return;
    const t = world.inti;
    const tb = t.body;
    const ty = tb ? tb.center.y : t.y - 60;
    const inside = intiInZone(this.zone, t);
    this.timer -= dt;

    switch (this.state) {
      case STATE.HUYE:
        this.body.setVelocity(this.x < this.home.x ? -320 : 320, -380);
        this.animate();
        return;

      // --- su vida, mientras Inti no está
      case STATE.COLGADA:
        this.body.setVelocity(0, 0);
        if (inside) this.warn(t, ty);
        else if (this.timer <= 0) {
          // Despega a dar una vuelta por su territorio.
          this.open(true);
          if (this.art) this.play(`${ART}:despegue`);
          this.patrolGoal = randomIn(this.zone);
          this.enter(STATE.PATRULLA, Phaser.Math.FloatBetween(5, 8));
        }
        break;
      case STATE.PATRULLA: {
        const d = this.flyTo(this.patrolGoal.x, this.patrolGoal.y, KIND.patrol);
        if (d < 20) this.patrolGoal = randomIn(this.zone);
        if (inside) this.warn(t, ty);
        else if (this.timer <= 0) this.enter(STATE.VUELVE); // vuelve a colgarse
        break;
      }

      // --- Inti en su territorio
      case STATE.AVISO:
        this.body.setVelocity(0, 0);
        if (this.timer <= 0) {
          const a = Math.atan2(this.target.y - this.y, this.target.x - this.x);
          this.body.setVelocity(Math.cos(a) * KIND.dive, Math.sin(a) * KIND.dive);
          this.enter(STATE.PICADA, KIND.diveTime);
          this.bit = false;
        }
        break;
      case STATE.PICADA:
        if (!this.bit && tb && Phaser.Geom.Intersects.RectangleToRectangle(this.body, tb)) {
          this.bit = true;
          this.onBite?.(this);
        }
        if (this.timer <= 0 || Math.hypot(this.target.x - this.x, this.target.y - this.y) < 40) this.enter(STATE.ABAJO, KIND.low);
        break;
      case STATE.ABAJO:
        // Cerca del suelo, aleteando despacio: es el momento de golpearlo.
        this.body.setVelocity(this.body.velocity.x * 0.85, Math.sin(this.scene.time.now / 200) * 30);
        if (this.timer <= 0) {
          // Si Inti sigue en su territorio, sube a un punto y vuelve a atacar; si no, a su grieta.
          this.patrolGoal = inside ? randomIn({ ...this.zone, y2: Math.min(this.zone.y2, this.y - 120) }) : null;
          this.enter(inside ? STATE.PATRULLA : STATE.VUELVE, inside ? KIND.cooldown + 0.3 : 0);
          this.attackAfter = inside ? KIND.cooldown : 0;
        }
        break;
      case STATE.VUELVE: {
        const d = this.flyTo(this.home.x, this.home.y, KIND.back);
        if (inside && d > 80) this.warn(t, ty);
        else if (d < 18) {
          this.open(false);
          this.setPosition(this.home.x, this.home.y);
          this.enter(STATE.COLGADA, Phaser.Math.FloatBetween(4, 8));
        }
        break;
      }
      case STATE.ATURDIDA:
        this.body.setVelocity(this.body.velocity.x * 0.9, 90);
        this.setAngle(Math.sin(this.scene.time.now / 60) * 10);
        if (this.timer <= 0) {
          this.setAngle(0);
          this.enter(STATE.VUELVE);
        }
        break;
      default:
        break;
    }
    this.attackAfter = Math.max(0, (this.attackAfter ?? 0) - dt);
    keepInside(this, this.zone, { vertical: true });
    this.animate();
  }

  /** Inti en su territorio: abre las alas, chilla y apunta a donde está (dentro del territorio). */
  warn(t, ty) {
    if (this.attackAfter > 0) return;
    this.open(true);
    this.setFlipX(t.x < this.x);
    this.target = { x: Phaser.Math.Clamp(t.x, this.zone.x1, this.zone.x2), y: Phaser.Math.Clamp(ty + 20, this.zone.y1, this.zone.y2) };
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 50, text: '¡Kriii!' });
    this.enter(STATE.AVISO, KIND.windup);
  }

  /** La animación del estado, mirando hacia donde vuela. */
  animate() {
    if (!this.art) return;
    const current = this.anims.currentAnim?.key;
    if (this.state === STATE.PATRULLA && current === `${ART}:despegue` && this.anims.isPlaying) return;
    const key = `${ART}:${STATE_ANIM[this.state] ?? 'vuelo'}`;
    if (current !== key) this.play(key);
    if (this.state !== STATE.COLGADA && Math.abs(this.body.velocity.x) > 20) this.setFlipX(this.body.velocity.x < 0);
  }

  destroy(fromScene) {
    this.eyes?.destroy();
    super.destroy(fromScene);
  }
}
