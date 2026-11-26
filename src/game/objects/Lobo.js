import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { radialTexture } from '../ui/textures.js';

// Las sombras de ojos amarillos (nivel 1 · Tras los monstruos): los lobos de páramo, como los
// ve Inti. No mueren: tienen VALOR en vez de vida (docs/guion_cambio_niveles_1_2.md §5). Cada
// golpe se lo baja; sin valor, huyen aullando y no vuelven.
//
// Decide con una máquina de estados pequeña (skill game-ai):
//   RONDA   se pasea por su tramo, despacio
//   ACECHO  Inti está cerca: se le acerca corriendo
//   AGAZAPA se encoge un instante antes de saltar (el aviso para esquivar)
//   SALTO   se lanza hacia Inti; si lo toca, le quita un ovillo
//   RESPIRO después del salto, unos momentos quieto (la ventana para pegarle)
//   ATURDIDO por el ladrido de Yana, el escupitajo de Wayra o el golpe al suelo
//   HUYE    sin valor: corre lejos y se desvanece
// El fuego lo asusta: no se acerca a una fogata prendida.
//
// El dibujo es PROVISIONAL (una silueta oscura con dos ojos que brillan) hasta que llegue el
// arte del autor: la sombra (capa de cuento) y el zorro de páramo flaco (capa real).

const STATE = { RONDA: 'ronda', ACECHO: 'acecho', AGAZAPA: 'agazapa', SALTO: 'salto', RESPIRO: 'respiro', ATURDIDO: 'aturdido', HUYE: 'huye' };

const KINDS = {
  lobo: { scale: 1, valor: 3, speed: 300, prowl: 70, sight: 620, lunge: 640, windup: 0.45, rest: 0.8 },
  loboViejo: { scale: 1.55, valor: 9, speed: 340, prowl: 60, sight: 760, lunge: 760, windup: 0.4, rest: 0.6 },
};

const GRAVITY = 2600;
const FIRE_FEAR = 300; // px: no se acerca más a una fogata prendida

/** Silueta provisional del lobo (de perfil, mirando a la derecha). */
function createWolfTexture(scene) {
  if (scene.textures.exists('lobo-sombra')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const body = 0x1d1a2c;
  g.fillStyle(body, 1);
  g.fillEllipse(78, 52, 112, 46); //                                   lomo
  g.fillTriangle(20, 40, 0, 26, 30, 58); //                              cola
  g.fillEllipse(140, 38, 46, 34); //                                    cabeza
  g.fillTriangle(156, 36, 186, 46, 156, 54); //                          hocico
  g.fillTriangle(126, 28, 132, 2, 144, 24); //                           oreja
  g.fillTriangle(140, 26, 150, 4, 156, 26); //                           oreja
  for (const x of [40, 58, 104, 122]) g.fillRoundedRect(x, 62, 12, 38, 5); // patas
  // Pelo erizado en el lomo
  for (let i = 0; i < 7; i += 1) g.fillTriangle(40 + i * 12, 34, 46 + i * 12, 20, 52 + i * 12, 34);
  g.lineStyle(3, COLOR.INK, 0.8);
  g.strokeEllipse(78, 52, 112, 46);
  g.generateTexture('lobo-sombra', 190, 102);
  g.destroy();
}

export default class Lobo extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {{id:string, pack:string, kind?:string, x:number, from:number, to:number}} def
   * @param {number} groundY
   */
  constructor(scene, def, groundY) {
    createWolfTexture(scene);
    super(scene, def.x, groundY, 'lobo-sombra');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.def = def;
    this.kind = KINDS[def.kind] ?? KINDS.lobo;
    this.valor = this.kind.valor;
    this.state = STATE.RONDA;
    this.timer = 0;
    this.goal = def.x;
    this.awake = false;

    this.setOrigin(0.5, 1).setScale(this.kind.scale);
    this.body.setSize(150, 70).setOffset(20, 32);
    this.body.setGravityY(GRAVITY).setMaxVelocityY(1100).setDragX(1400);

    // Los ojos: dos puntos que brillan (no los oscurece la noche).
    const eye = radialTexture(scene, 'ojo-lobo', 9, COLOR.GOLD, 1);
    this.eyes = scene.add.container(0, 0);
    for (const dx of [0, 14]) this.eyes.add(scene.add.image(dx, 0, eye).setBlendMode(Phaser.BlendModes.ADD));
    this.eyes.noLight = true;
    this.setActiveWolf(false);
  }

  /** Despierta o duerme (solo andan de noche). */
  setActiveWolf(on) {
    this.awake = on;
    this.setVisible(on);
    this.eyes.setVisible(on);
    this.body.enable = on;
  }

  get fled() {
    return this.state === STATE.HUYE;
  }

  // ---------------------------------------------------------------- golpes y sustos

  /** Un golpe (azadón o piedra): baja el valor, lo empuja y lo hace brillar. */
  hit(fromX, amount = 1) {
    if (!this.awake || this.fled) return;
    this.valor -= amount;
    const dir = Math.sign(this.x - fromX) || 1;
    this.body.setVelocity(dir * 420, -260);
    this.setTintFill(0xfff4d6);
    this.scene.time.delayedCall(90, () => this.active && this.clearTint());
    this.say('¡Grr!');
    if (this.valor <= 0) this.flee(fromX);
    else this.enter(STATE.RESPIRO, 0.45);
  }

  /** Susto sin golpe (ladrido, escupitajo, golpe al suelo): queda aturdido y pierde valor. */
  scare(fromX, seconds = 1.5, amount = 1) {
    if (!this.awake || this.fled) return;
    // Un susto sin golpe no se puede repetir enseguida: se acostumbra un rato (sin esto, ladrar
    // sin parar lo dejaría aturdido para siempre).
    const now = this.scene.time.now;
    if (amount === 0 && now < (this.scareImmune ?? 0)) return;
    if (amount === 0) this.scareImmune = now + (seconds + 2.5) * 1000;
    this.valor -= amount;
    const dir = Math.sign(this.x - fromX) || 1;
    this.body.setVelocity(dir * 260, -160);
    if (this.valor <= 0) {
      this.flee(fromX);
      return;
    }
    this.enter(STATE.ATURDIDO, seconds);
    this.say('*gime*');
  }

  flee(fromX) {
    this.state = STATE.HUYE;
    this.fleeDir = Math.sign(this.x - fromX) || 1;
    this.say('¡Auuuu!');
    this.scene.tweens.add({ targets: [this, this.eyes], alpha: 0, delay: 500, duration: 900 });
    this.scene.time.delayedCall(1500, () => {
      this.body.enable = false;
      this.onFled?.(this);
    });
  }

  enter(state, seconds = 0) {
    this.state = state;
    this.timer = seconds;
  }

  say(text) {
    this.scene.events.emit('enemy-say', { x: this.x, y: this.y - 90 * this.kind.scale, text });
  }

  // ---------------------------------------------------------------- cada fotograma

  /**
   * @param {number} dt segundos
   * @param {{inti:object, fires:number[], mayAttack:(w)=>boolean, takeTurn:(w)=>void}} world
   *        Inti (o la llama si va montado), las fogatas prendidas y el turno de ataque
   */
  update(dt, world) {
    if (!this.active) return;
    this.eyes.setPosition(this.x + (this.flipX ? -1 : 1) * 54 * this.kind.scale, this.y - 66 * this.kind.scale);
    this.eyes.setScale(this.kind.scale);
    this.eyes.each((e, i) => (e.x = (this.flipX ? -1 : 1) * i * 14));
    if (!this.awake) return;
    const k = this.kind;
    const target = world.inti;
    const dx = target.x - this.x;
    const dist = Math.abs(dx);
    const onFloor = this.body.blocked.down || this.body.touching.down;
    this.timer -= dt;

    if (this.state === STATE.HUYE) {
      this.body.setVelocityX(this.fleeDir * 600);
      this.setFlipX(this.fleeDir < 0);
      return;
    }

    // El fuego: retrocede si está cerca de una fogata prendida.
    const fire = world.fires.find((fx) => Math.abs(fx - this.x) < FIRE_FEAR);
    if (fire !== undefined && this.state !== STATE.ATURDIDO) {
      const away = Math.sign(this.x - fire) || 1;
      this.body.setVelocityX(away * k.speed);
      this.setFlipX(away < 0);
      this.enter(STATE.RONDA);
      return;
    }

    switch (this.state) {
      case STATE.RONDA: {
        if (dist < k.sight && this.inRange(target.x)) {
          this.enter(STATE.ACECHO);
          this.say('*gruñe*');
          break;
        }
        if (Math.abs(this.goal - this.x) < 20) this.goal = Phaser.Math.Between(this.def.from + 40, this.def.to - 40);
        this.walk(Math.sign(this.goal - this.x), k.prowl);
        break;
      }
      case STATE.ACECHO: {
        if (dist > k.sight * 1.3 || !this.inRange(target.x)) {
          this.enter(STATE.RONDA);
          break;
        }
        // La manada ataca por turnos: el que no tiene el turno ronda a cierta distancia.
        if (dist < 360 && !world.mayAttack(this)) {
          this.walk(dist < 300 ? -Math.sign(dx) : 0, k.prowl * 1.5);
          this.setFlipX(dx < 0);
          break;
        }
        if (dist < 260 && onFloor) {
          world.takeTurn(this);
          this.body.setVelocityX(0);
          this.setFlipX(dx < 0);
          this.enter(STATE.AGAZAPA, k.windup);
          this.setScale(k.scale * 1.08, k.scale * 0.86); // se encoge: va a saltar
          break;
        }
        this.walk(Math.sign(dx), k.speed);
        break;
      }
      case STATE.AGAZAPA:
        this.body.setVelocityX(0);
        if (this.timer <= 0) {
          this.setScale(k.scale);
          const dir = this.flipX ? -1 : 1;
          this.body.setVelocity(dir * k.lunge, -520);
          this.enter(STATE.SALTO, 0.6);
          this.bit = false;
        }
        break;
      case STATE.SALTO:
        if (!this.bit && this.touches(target)) {
          this.bit = true;
          this.onBite?.(this);
        }
        if ((onFloor && this.timer < 0.45) || this.timer <= 0) this.enter(STATE.RESPIRO, k.rest);
        break;
      case STATE.RESPIRO:
      case STATE.ATURDIDO:
        if (onFloor) this.body.setVelocityX(this.body.velocity.x * 0.85);
        this.setAngle(this.state === STATE.ATURDIDO ? Math.sin(this.scene.time.now / 60) * 4 : 0);
        if (this.timer <= 0) {
          this.setAngle(0);
          this.enter(STATE.ACECHO);
        }
        break;
      default:
        break;
    }
    // No sale de su tramo (las quebradas y las rocas lo cierran).
    if (this.x < this.def.from) this.body.setVelocityX(Math.max(0, this.body.velocity.x));
    if (this.x > this.def.to) this.body.setVelocityX(Math.min(0, this.body.velocity.x));
  }

  inRange(x) {
    return x > this.def.from - 200 && x < this.def.to + 200;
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
    super.destroy(fromScene);
  }
}
