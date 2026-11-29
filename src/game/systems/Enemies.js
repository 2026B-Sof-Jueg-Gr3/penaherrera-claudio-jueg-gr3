import Phaser from 'phaser';
import { CSS } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { PARALLAX_DEPTH } from './Parallax.js';
import Lobo from '../objects/Lobo.js';
import SombraPajonal from '../objects/SombraPajonal.js';
import AleteoGrieta from '../objects/AleteoGrieta.js';
import RodadorPiedra from '../objects/RodadorPiedra.js';

// Los enemigos de un nivel (desde el nivel 1). Lee `level.enemies`, crea cada uno y le hace
// llegar los golpes y sustos del juego:
//   'hoe-hit'  golpe de azadón (Combat)             → baja 1 de valor y lo empuja
//   piedra     la piedra lanzada lo toca (Combat)   → baja 1 de valor
//   'scare'    golpe al suelo con el azadón         → aturde
//   'bark'     Yana ladra (orden 2)                 → aturde, sin bajar valor
//   'spit'     Wayra escupe                         → aturde más rato, sin bajar valor
// En el nivel 1 provisional solo andan de noche; donde no hay luz del día (la quebrada), siempre.
// Cuando huyen todos los de una manada, la historia lo sabe ('pack-cleared') y la manada no
// vuelve (se guarda en save.packsCleared).
//
// Clases (los tres enemigos del capítulo 1, diseño del autor):
//   sombra   Sombra del Pajonal (objects/SombraPajonal.js); con `boss`, la Sombra vieja
//   aleteo   Aleteo de la Grieta (objects/AleteoGrieta.js): cuelga de la pared y se lanza
//   rodador  Rodador de Piedra (objects/RodadorPiedra.js): rueda cuesta abajo (`dir`)
//   lobo, loboViejo: los del nivel 1 provisional (objects/Lobo.js)
// Cada definición: { kind, x, y?, from?, to?, dir?, boss?, pack? }.

/** Crea el enemigo de cada clase; `y` es su suelo (o su sitio en la pared, el aleteo). */
function makeEnemy(scene, def, y) {
  if (def.kind === 'sombra') return new SombraPajonal(scene, def, y);
  if (def.kind === 'aleteo') return new AleteoGrieta(scene, { ...def, y });
  if (def.kind === 'rodador') return new RodadorPiedra(scene, def, y);
  return new Lobo(scene, def, y);
}

const FLYING = new Set(['aleteo']);

const HOE_REACH = 150;
const TURN_MS = 900; //  entre un salto de la manada y el siguiente

export default class Enemies {
  /**
   * @param {Phaser.Scene} scene  la escena Game
   * @param {object} level        datos del nivel
   * @param {object} save         la partida
   * @param {{onBite:(wolf)=>void, onPackCleared:(pack:string)=>void}} hooks
   */
  constructor(scene, level, save, hooks) {
    this.scene = scene;
    this.save = save;
    this.hooks = hooks;
    save.packsCleared ??= [];
    this.group = scene.physics.add.group();
    scene.enemyGroup = this.group;
    this.groundY = level.groundY;
    this.list = (level.enemies ?? []).filter((def) => !save.packsCleared.includes(def.pack)).map((def) => this.make(def));
    if (scene.solids) scene.physics.add.collider(this.group, scene.solids, null, (enemy) => !FLYING.has(enemy.def.kind));

    const on = (event, fn) => {
      scene.events.on(event, fn);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(event, fn));
    };
    on('hoe-hit', (hit) => {
      const struck = this.near(hit.x, HOE_REACH, 160, hit.y);
      struck.forEach((w) => w.hit(scene.player.x));
      if (struck.length) hit.landed = true; // Combat: rebote del golpe hacia abajo en el aire
    });
    on('scare', (s) => this.near(s.x, s.radius).forEach((w) => w.scare(s.x, 1.6)));
    on('bark', (b) => this.near(b.x, b.radius).forEach((w) => w.scare(b.x, 1.4, 0))); // solo aturde

    on('spit', (blob) => {
      scene.physics.add.overlap(blob, this.group, (_b, wolf) => {
        if (!blob.active) return;
        wolf.scare(blob.x, 2.2, 0);
        blob.destroy();
      });
    });
    on('enemy-say', (s) => this.say(s));
  }

  /** Crea un enemigo y lo suma al grupo (gravedad, mordida y huida conectadas). */
  make(def) {
    const scene = this.scene;
    const wolf = makeEnemy(scene, def, def.y ?? this.groundY).setDepth(PARALLAX_DEPTH.PLAYER - 0.4);
    this.group.add(wolf);
    // El grupo reinicia la gravedad del cuerpo: se le vuelve a poner a los que caminan.
    if (!FLYING.has(def.kind)) wolf.body.setGravityY(2600);
    wolf.onBite = (w) => this.hooks.onBite(w);
    wolf.onFled = (w) => this.onFled(w);
    return wolf;
  }

  /**
   * Refuerzos en plena pelea (la manada del jefe): aparecen con un humo oscuro y se suman a su
   * manada (la arena no se abre hasta que huyen todos).
   */
  spawn(def) {
    const wolf = this.make(def);
    this.list.push(wolf);
    const scene = this.scene;
    const puff = scene.add.particles(wolf.x, (def.y ?? this.groundY) - 40, '__WHITE', {
      speed: { min: 60, max: 220 },
      scale: { start: 6, end: 0 },
      alpha: { start: 0.55, end: 0 },
      tint: 0x1c1430,
      lifespan: 700,
      emitting: false,
    }).setDepth(wolf.depth + 1);
    puff.explode(26);
    scene.time.delayedCall(900, () => puff.destroy());
    wolf.setAlpha(0);
    scene.tweens.add({ targets: wolf, alpha: 1, duration: 500 });
    scene.events.emit('enemy-spawned', wolf); // (la luz de la sala lo sigue)
    return wolf;
  }

  /** Los que están despiertos a menos de `rx` (y `ry` en alto) de x. */
  near(x, rx, ry = Infinity, y = null) {
    return this.list.filter((w) => w.awake && !w.fled && Math.abs(w.x - x) < rx && (y === null || Math.abs(w.body.center.y - y) < ry));
  }

  /** Una piedra lanzada tocó a un lobo (Combat la conecta con el grupo). */
  stoneHit(wolf, fromX) {
    wolf.hit(fromX);
  }

  onFled(wolf) {
    this.scene.events.emit('sfx', 'derrota', { vol: wolf.def.boss ? 1.3 : 1 });
    this.scene.events.emit('sfx', wolf.def.boss ? 'rugido' : wolf.def.kind === 'sombra' ? 'aullido' : wolf.def.kind === 'aleteo' ? 'aleteo_herido' : 'rodador_herido');
    this.list = this.list.filter((w) => w !== wolf);
    wolf.destroy();
    const pack = wolf.def.pack;
    if (this.list.some((w) => w.def.pack === pack)) return;
    this.save.packsCleared.push(pack);
    this.hooks.onPackCleared(pack);
  }

  /** Lo que gruñe un lobo, encima de él. */
  say({ x, y, text }) {
    const label = this.scene.add
      .text(x, y, text, textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.CREAM }))
      .setOrigin(0.5, 1)
      .setShadow(...TEXT_SHADOW)
      .setDepth(190);
    label.noLight = true;
    this.scene.tweens.add({ targets: label, y: y - 30, alpha: 0, delay: 500, duration: 600, onComplete: () => label.destroy() });
  }

  /** Cada fotograma: despiertan de noche y siguen a Inti (o a la llama, si va montado). */
  update(dt) {
    const scene = this.scene;
    const night = scene.lighting ? scene.lighting.time === 'noche' : true;
    const p = scene.player;
    const fires = (scene.journey?.fogatas ?? []).filter((f) => f.lit).map((f) => f.x);
    // Turno de ataque (skill game-ai, "attack token"): de una manada salta uno a la vez, y
    // después hay un respiro antes del siguiente.
    const now = scene.time.now;
    const mayAttack = () => now > (this.turnFree ?? 0);
    const takeTurn = (w) => {
      this.turn = w;
      this.turnFree = now + TURN_MS;
    };
    for (const wolf of this.list) {
      if (wolf.awake !== night && !wolf.fled) wolf.setActiveWolf(night);
      wolf.update(dt, { inti: p.riding || p, fires, mayAttack, takeTurn });
    }
  }
}
