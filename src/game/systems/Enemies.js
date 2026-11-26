import Phaser from 'phaser';
import { CSS } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { PARALLAX_DEPTH } from './Parallax.js';
import Lobo from '../objects/Lobo.js';

// Los enemigos de un nivel (desde el nivel 1). Lee `level.enemies`, crea cada uno y le hace
// llegar los golpes y sustos del juego:
//   'hoe-hit'  golpe de azadón (Combat)             → baja 1 de valor y lo empuja
//   piedra     la piedra lanzada lo toca (Combat)   → baja 1 de valor
//   'scare'    golpe al suelo con el azadón         → aturde
//   'bark'     Yana ladra (orden 2)                 → aturde, sin bajar valor
//   'spit'     Wayra escupe                         → aturde más rato, sin bajar valor
// Solo andan de noche. Cuando huyen todos los de una manada, la historia lo sabe
// ('pack-cleared') y la manada no vuelve (se guarda en save.packsCleared).

const HOE_REACH = 150;
const TURN_MS = 2200; // entre un salto de la manada y el siguiente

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
    this.list = (level.enemies ?? [])
      .filter((def) => !save.packsCleared.includes(def.pack))
      .map((def) => {
        const wolf = new Lobo(scene, def, level.groundY).setDepth(PARALLAX_DEPTH.PLAYER - 0.4);
        this.group.add(wolf);
        wolf.body.setGravityY(2600); // el grupo no le quita la gravedad propia
        wolf.onBite = (w) => hooks.onBite(w);
        wolf.onFled = (w) => this.onFled(w);
        return wolf;
      });
    if (scene.solids) scene.physics.add.collider(this.group, scene.solids);

    const on = (event, fn) => {
      scene.events.on(event, fn);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(event, fn));
    };
    on('hoe-hit', (hit) => this.near(hit.x, HOE_REACH, 160, hit.y).forEach((w) => w.hit(scene.player.x)));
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

  /** Los que están despiertos a menos de `rx` (y `ry` en alto) de x. */
  near(x, rx, ry = Infinity, y = null) {
    return this.list.filter((w) => w.awake && !w.fled && Math.abs(w.x - x) < rx && (y === null || Math.abs(w.y - 40 - y) < ry));
  }

  /** Una piedra lanzada tocó a un lobo (Combat la conecta con el grupo). */
  stoneHit(wolf, fromX) {
    wolf.hit(fromX);
  }

  onFled(wolf) {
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
    const night = scene.lighting?.time === 'noche';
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
