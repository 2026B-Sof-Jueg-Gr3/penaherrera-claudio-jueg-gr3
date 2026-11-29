import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { FONT, TEXT_SHADOW, textStyle } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { preloadScenery, buildScenery, buildForeground } from '../systems/EscenarioQuebrada.js';
import { hasRoomKit, preloadRoomKit, buildRoomKit, usesAltaGround } from '../systems/KitsSalas.js';
import { usesAltaKit, preloadAltaKit, buildAltaRoom, buildAltaGround, ALTA_ITEMS, ALTA_BREAK, altaKey } from '../systems/KitQuebradaAlta.js';
import Player from '../objects/Player.js';
import Yana from '../objects/Yana.js';
import Wayra from '../objects/Wayra.js';
import { preloadCharacters } from '../objects/characterSprites.js';
import { preloadIntiAttacks } from '../objects/intiAttacks.js';
import { preloadSets } from '../objects/spriteSets.js';
import EscenaBestia, { hasBestiaArt } from '../systems/EscenaBestia.js';
import Sonido from '../systems/Sonido.js';
import LuzQuebrada, { preloadLuz } from '../systems/LuzQuebrada.js';
import ROOMS, { SHORTCUTS, ROWS, START } from '../data/chapters/quebrada.js';
import Combat from '../systems/Combat.js';
import Enemies from '../systems/Enemies.js';
import Health, { MAX_LIFE } from '../systems/Health.js';
import { loadSave } from '../systems/Save.js';
import { zoneOf } from '../objects/territorio.js';
import { preloadLevelArt, pieceTexture } from '../systems/Parallax.js';
import nivel00 from '../data/levels/nivel00.js';
import { roomArt, preloadRoomArt, kitKey, hasKit, EDGES, ITEM_ART, BREAK_ART, HANGING } from '../data/chapters/arteQuebrada.js';

// Capítulo 1 · La quebrada, por SALAS (como Hollow Knight). Paso A + B del plan: el motor de
// salas y las 15 salas hechas con bloques, para jugar el recorrido antes del arte.
//
// Cada sala tiene su tamaño; la cámara sigue a Inti a lo ancho y a lo alto. Los bordes son
// paredes salvo en las salidas: al cruzar una, la pantalla funde a negro y Inti aparece en la
// entrada de la sala vecina (la escena se reinicia con la sala nueva).
//   · Repisas: se atraviesan desde abajo; mantener S un momento para bajar de ellas.
//   · Trepar (W) por las paredes marcadas; algunas suben fuera de la sala, a la de arriba.
//   · Atajos: raíces que se sueltan con E, solo desde un lado; quedan abiertas para siempre.
//   · Agua: Inti sale mojado a la última orilla firme.
//   · Tab: el mapa (solo las salas visitadas). Esc: volver al menú.
// Paso C: agacharse (S en el suelo; bajo un techo bajo no se levanta) y deslizarse en la grava.
// Paso D: la fogata del cruce (E: vida llena, piedras, guardar; ahí se vuelve al desmayarse).
// Enemigos (systems/Enemies.js, diseño del autor): Sombra del Pajonal, Aleteo de la Grieta y
// Rodador de Piedra, con dibujo provisional; vuelven al entrar otra vez a la sala. La Sombra vieja (13) cierra la sala y, al
// huir, no vuelve. Se pelea con el azadón (J), piedras (K), golpe al suelo (S+J) y Yana (1–4).
// Vida: los ovillos del HUD (escena UI, como en el nivel 0). Sin ovillos, Inti se desmaya.
// El avance se guarda aparte (STORE): sala, entrada, visitadas, atajos, vida, piedras, fogata.

const STORE = 'guagua.quebrada.v1';
const DEPTH = { BG: 0, ROCK: 5, LEDGE: 6, PLAYER: 20, CURTAIN: 30, LABEL: 40, HUD: 100, MAP: 200 };
const ROW_COLORS = [0x3d3658, 0x342e4d, 0x2c2742, 0x252138, 0x1d1a2c];
const ROCK = 0x5b5070;
const MOSS = 0xb9a36a;
const DROP_HOLD = 0.18; // segundos manteniendo S para bajar de una repisa
const SLIDE_SPEED = 520; // grava: velocidad del deslizamiento
const MAX_STONES = 5; //   piedras con las que se sale de la fogata

const freshState = () => ({
  room: START.room,
  entry: START.entry,
  visited: [],
  shortcuts: [],
  seen: [],
  defeated: [],
  life: MAX_LIFE,
  piedras: null,
  fogata: null,
  plantas: {}, // plantas recogidas (van al bolso)
  taken: [], //   objetos ya recogidos (no vuelven)
  broken: [], //  ramas, muros y plantas ya rotos (no vuelven)
});

/** Golpes de azadón que aguanta cada cosa que se rompe. */
const BREAK_HITS = { ramas: 2, muro: 4, planta: 1 };

function loadState() {
  try {
    const data = JSON.parse(window.localStorage.getItem(STORE));
    if (data && ROOMS[data.room]) return { ...freshState(), ...data };
  } catch {
    /* partida dañada: se empieza de nuevo */
  }
  return freshState();
}

function saveState(state) {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(state));
  } catch {
    /* sin almacenamiento: la prueba sigue igual */
  }
}

export default class Quebrada extends Phaser.Scene {
  constructor() {
    super('Quebrada');
  }

  /** @param {{room?: string, entry?: string, fresh?: boolean}} data */
  init(data) {
    this.state = data?.fresh ? freshState() : loadState();
    // Lo que trae Inti del nivel 0 (la partida del juego): sus piedras.
    if (this.state.piedras === null) this.state.piedras = loadSave()?.inventory?.piedras ?? 3;
    if (data?.room && ROOMS[data.room]) {
      this.state.room = data.room;
      this.state.entry = data.entry ?? Object.keys(ROOMS[data.room].entries)[0];
    }
    // Cómo se llega: trepando desde la sala de abajo, la llegada sigue en la pared del hoyo.
    this.arrival = { from: data?.from ?? null, climbIn: Boolean(data?.climbIn) };
    this.roomId = this.state.room;
    this.room = ROOMS[this.roomId];
    this.art = roomArt(this.roomId); // las capas pintadas de la sala, o null (sigue con bloques)
    if (!this.room.entries[this.state.entry]) this.state.entry = Object.keys(this.room.entries)[0];
    if (!this.state.visited.includes(this.roomId)) this.state.visited.push(this.roomId);
    saveState(this.state);
  }

  preload() {
    // El kit del nivel 0: los íconos del bolso y los dibujos de lo que se recoge (piedras, plantas…).
    preloadLevelArt(this, nivel00);
    preloadCharacters(this);
    preloadIntiAttacks(this);
    // Los tres enemigos del capítulo, la Bestia roja y los dos caminantes (cuadros del autor).
    preloadSets(this, ['sombra_del_pajonal/', 'aleteo_de_la_grieta/', 'rodador_de_piedra/', 'bestia_roja/', 'dos_caminantes/']);
    // El arte por capas de esta sala (paso E), si ya llegó.
    preloadRoomArt(this, this.roomId);
    preloadScenery(this); // el escenario de fondo por planos y el primer plano (todas las salas)
    preloadLuz(this); // los cielos del capítulo 0 (día, tarde, noche) para las salas de arriba
    // Salas 01–03: el kit «Quebrada alta»; 04 y 05 usan su suelo.
    if (usesAltaKit(this.roomId) || usesAltaGround(this.roomId)) preloadAltaKit(this);
    preloadRoomKit(this, this.roomId); // el kit de la sala del autor (propuesta + montaje), si tiene
  }

  create() {
    const room = this.room;
    this.leaving = false;
    this.mapOpen = false;
    // Sonido: los eventos del juego, la música (peligro si la arena está cerrada) y el ambiente.
    Sonido.attach(this);
    // La sala 14 tiene su propia música («Cambio de Sonido Sala 14»); las demás, la de ambiente.
    // Desde que se llega a la 14, su música sigue toda la partida (15 y de vuelta a otras salas).
    if (this.roomId === '14') this.state.musica14 = true;
    this.musicaSala = this.state.musica14 ? 'sala14' : 'explora';
    Sonido.musica(this.musicaSala);
    Sonido.ambiente({ viento: room.map.row <= 1 ? 0.8 : 0.45, agua: room.water?.length || room.curtain ? 1 : 0 });
    this.dropTime = 0;
    this.dropUntil = 0;
    // La escena se reutiliza de sala en sala: nada de la anterior queda marcado.
    this.finished = false;
    this.bestia = null;
    this.bestiaStarted = false;
    this.wayra = null; // (sala 14: llega con R)
    this.wayraPrompt = null;
    this.warnedKnot = false;
    this.warnedWater = false;
    this.fainting = false;
    this.arenaWalls = null;
    this.rocks = null; // la roca de esta sala, por tipo (bordes curvos del arte)
    this.slideDust = null;

    this.physics.world.setBounds(-600, -800, room.w + 1200, room.h + 1600);
    this.drawBackground();
    this.buildSolids();
    this.drawLabels();

    const entry = room.entries[this.state.entry];
    this.player = new Player(this, entry.x, entry.y).setDepth(DEPTH.PLAYER);
    this.player.climbZones = this.activeClimbs();
    this.player.canCrouch = true; // paso C: agacharse
    this.yana = new Yana(this, entry.x - 50, entry.y, this.player).setDepth(DEPTH.PLAYER - 1);
    for (const body of [this.player, this.yana]) {
      this.physics.add.collider(body, this.solids);
      this.physics.add.collider(body, this.ledges, null, (who, ledge) => this.ledgeHolds(who, ledge));
    }
    this.lastSafe = { x: entry.x, y: entry.y };
    this.levelData = nivel00; // de aquí salen los íconos del bolso (escena Bag)
    this.arriveClimbing();

    const camera = this.cameras.main;
    camera.setBounds(0, 0, room.w, room.h);
    camera.startFollow(this.player, true, 0.12, 0.12, 0, 60);
    camera.setDeadzone(240, 180);
    camera.fadeIn(220, 0, 0, 0);

    this.drawCurtain();
    this.createKnots();
    this.createFogata();
    this.createFight();
    this.createPickups();
    this.createBreakables();
    this.drawTerritories();
    this.createHud();
    this.createEvent();
    // Luz: más oscuro cuanto más hondo; arriba pasa el día (systems/LuzQuebrada.js).
    this.luz = new LuzQuebrada(this, room, this.state, DEPTH, { cielos: Boolean(this.alta), id: this.roomId });
    // La Bestia roja (sala 14): un resplandor rojo intenso para que se note su color en la penumbra.
    if (this.escena?.bestia) this.luz.addFoco(this.escena.bestia, 0xff2a12, 460);
    else if (this.bestia) this.luz.addFoco(this.bestia, 0xff2a12, 460);
    this.lucesDeLaSala();
    this.bringWayra(); // 14 ↔ 15: Wayra pasa con Inti (montado o a su lado)
    // Aviso: con R se llama a la llama (si no hay escena; si la hay, al terminarla).
    if (!this.escena || this.state.seen.includes('bestia')) this.time.delayedCall(1200, () => this.avisoWayra());
  }

  // ---------------------------------------------------------------- el bolso

  /** I (mando: Vista): el bolso, con lo que lleva Inti; la sala queda en pausa debajo. */
  openBag() {
    this.state.piedras = this.inventory.piedras;
    this.scene.launch('Bag', { gameScene: this });
    this.scene.bringToTop('Bag');
    this.scene.pause();
  }

  // ---------------------------------------------------------------- lo que se recoge (E)

  /**
   * Objetos de la sala (`items` en los datos): piedras (para tirar con K), plantas (al bolso:
   * para la fiebre de Killa) y comida (se come al recogerla: un ovillo). Se recogen con E y no
   * vuelven a aparecer.
   */
  createPickups() {
    this.pickups = [];
    for (const it of this.room.items ?? []) {
      if (this.state.taken.includes(it.id)) continue;
      this.addPickup(it);
    }
  }

  addPickup(it) {
    const PIECES = { piedras: 'rocas.piedraB', comida: 'objetosCasa.canasta', Chuquiragua: 'pajonal.chuquiraguaPequena', Valeriana: 'pajonal.pajaPequena', Ortiga: 'primerPlano.helecho' };
    const ref = pieceTexture(this, nivel00, PIECES[it.name ?? it.type] ?? 'rocas.piedraB');
    let h = it.type === 'planta' ? 60 : it.type === 'comida' ? 40 : 30;
    // Con el kit del capítulo 1: piedras, papa, mortiño y cada planta con su dibujo.
    const spec = ITEM_ART[it.type === 'piedras' ? 'piedras' : it.name ?? (it.type === 'comida' ? 'una papa' : it.type)];
    let image;
    const alta = this.alta && ALTA_ITEMS[it.type === 'piedras' ? 'piedras' : it.name ?? (it.type === 'comida' ? 'una papa' : it.type)];
    if (alta && this.textures.exists(altaKey(alta.name))) {
      // Kit «Quebrada alta»: el dibujo apoyado por su pie, al ancho pedido.
      image = this.add.image(it.x, it.y + 4, altaKey(alta.name));
      image.setScale(alta.w / (image.width * alta.cw)).setOrigin(0.5, alta.pie / image.height);
      h = 50;
    } else if (spec && hasKit(this, spec.name)) {
      image = this.add.image(it.x, it.y + 4, kitKey(spec.name)).setOrigin(0.5, 1);
      image.setScale(spec.w / image.width);
      h = image.displayHeight;
    } else if (ref.frame && this.textures.exists(ref.key)) {
      image = this.add.image(it.x, it.y + 4, ref.key).setOrigin(0.5, 1).setScale(h / ref.frame.rect[3]);
    } else image = this.add.circle(it.x, it.y - 14, 14, 0xd9a441);
    image.setDepth(DEPTH.PLAYER - 3);
    this.tweens.add({ targets: image, y: image.y - 5, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const glow = this.add.circle(it.x, it.y - h / 2, 30, 0xffe6a0, 0.18).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.PLAYER - 4);
    this.tweens.add({ targets: glow, alpha: 0.05, duration: 700, yoyo: true, repeat: -1 });
    const LABELS = { piedras: 'E · Recoger piedras', comida: 'E · Comer', planta: `E · Recoger ${it.name}` };
    const prompt = this.add
      .text(it.x, it.y - h - 30, LABELS[it.type] ?? 'E · Recoger', textStyle({ fontSize: '26px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.LABEL)
      .setVisible(false);
    this.pickups.push({ ...it, image, glow, prompt });
    this.luz?.seguir(image, { r: 170, a: 0.75, color: 0xffd98a, glow: 0.5, pulso: true });
  }

  updatePickups() {
    const p = this.player;
    for (const it of this.pickups) {
      if (!it.image.active) continue;
      const near = Math.abs(p.x - it.x) < 90 && Math.abs(p.body.bottom - it.y) < 90;
      it.prompt.setVisible(near);
      if (near && p.controls.justPressed('action')) this.take(it);
    }
  }

  take(it) {
    Sonido.efecto(it.type === 'comida' ? 'comer' : 'recoger');
    const inv = this.inventory;
    if (it.type === 'piedras') {
      inv.piedras += it.count ?? 2;
      this.toast(`Inti guarda ${it.count ?? 2} piedras en el bolso`, 1600);
    } else if (it.type === 'planta') {
      inv.plantas[it.name] = (inv.plantas[it.name] ?? 0) + 1;
      this.toast(`${it.name} para Killa: al bolso`, 1800);
    } else if (it.type === 'comida') {
      this.health.heal(1);
      this.toast(`Inti come ${it.name ?? 'una papa'}: un ovillo más`, 1800);
    }
    if (!it.temporary) this.state.taken.push(it.id);
    this.state.piedras = inv.piedras;
    saveState(this.state);
    const sparkle = this.add.circle(it.x, it.y - 30, 12, 0xffe6a0).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.LABEL);
    this.tweens.add({ targets: sparkle, scale: 4, alpha: 0, duration: 450, onComplete: () => sparkle.destroy() });
    for (const o of [it.image, it.glow, it.prompt]) o.destroy();
  }

  // ---------------------------------------------------------------- lo que se rompe (azadón)

  /**
   * Cosas que se rompen a golpes de azadón (`breakables` en los datos):
   *   ramas   un enredo de ramas que tapa un paso (2 golpes)
   *   muro    roca agrietada que tapa un paso o un rincón (4 golpes)
   *   planta  un arbusto de chuquiragua: suelta una planta para el bolso (1 golpe)
   * Las ramas y los muros son sólidos hasta romperse. Lo roto no vuelve.
   */
  createBreakables() {
    this.breakables = [];
    const kitBreaks = [...(this.kitArt?.breaks ?? [])];
    for (const b of this.room.breakables ?? []) {
      // Con el kit de la sala: lo que tapa el paso es la pieza del kit (se va al romperse).
      if (b.kind !== 'planta' && kitBreaks.length) {
        const img = kitBreaks.shift();
        // La pieza se acomoda a lo que tapa (p. ej. dentro del pasillo de la 07), sin deformarla.
        const sc = (b.h + 14) / img.frame.height;
        img.setOrigin(0.5, 1).setScale(sc).setPosition(b.x + b.w / 2, b.y + b.h + 4);
        if (this.state.broken.includes(b.id)) {
          img.destroy();
          continue;
        }
        const block = this.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h).setVisible(false);
        this.solids.add(block);
        this.breakables.push({ ...b, g: img, block, hits: 0, kitPiece: true });
        continue;
      }
      const art = this.breakArt(b);
      if (this.state.broken.includes(b.id)) {
        if (art) this.breakImage(b, true); // lo roto se queda así (el arbusto cortado, los escombros)
        continue;
      }
      const g = art ? this.breakImage(b, false) : this.add.graphics().setDepth(DEPTH.ROCK + 2);
      if (!art) this.drawBreakable(g, b, 0);
      let block = null;
      if (b.kind !== 'planta') {
        block = this.add.rectangle(b.x + b.w / 2, b.y + b.h / 2, b.w, b.h).setVisible(false);
        this.solids.add(block);
      }
      this.breakables.push({ ...b, g, block, hits: 0 });
    }
    const onHit = (hit) => this.hitBreakable(hit);
    this.events.on('hoe-hit', onHit);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.events.off('hoe-hit', onHit));
  }

  /** El dibujo del kit para algo que se rompe (o null si no está). */
  breakArt(b) {
    const spec = b.kind === 'planta' ? BREAK_ART.planta : b.kind === 'muro' ? BREAK_ART.muro : b.w >= b.h ? BREAK_ART.ramasPiso : BREAK_ART.ramasTunel;
    return hasKit(this, spec.name) ? spec : null;
  }

  /**
   * Lo que se rompe, dibujado: entero o roto. El arbusto y el muro se paran en el suelo; las
   * ramas del piso tapan el hoyo de borde a borde (rotas, caen: no queda nada encima); las del
   * túnel, rotas, quedan tiradas en el suelo. Devuelve la imagen (o null).
   */
  breakImage(b, broken) {
    const spec = this.breakArt(b);
    const alta = this.alta && !broken && ALTA_BREAK[b.kind];
    if (alta && this.textures.exists(altaKey(alta.name))) {
      const img = this.add.image(b.x + b.w / 2, b.y + b.h + 4, altaKey(alta.name));
      img.setScale(alta.w / img.width).setOrigin(0.5, alta.pie / img.height);
      return img.setDepth(DEPTH.LEDGE + 0.7);
    }
    const name = broken ? spec.broken : spec.name;
    if (!name || (broken && spec === BREAK_ART.ramasPiso)) return null;
    const key = kitKey(name);
    const floor = b.y + b.h + 4;
    let image;
    if (spec === BREAK_ART.ramasPiso) {
      image = this.add.image(b.x + b.w / 2, b.y + b.h / 2, key);
      image.setScale((b.w * 1.15) / image.width);
    } else if (spec === BREAK_ART.planta) {
      image = this.add.image(b.x + b.w / 2, floor, key).setOrigin(0.5, 1);
      image.setScale((broken ? 90 : 96) / image.width);
    } else {
      image = this.add.image(b.x + b.w / 2, floor, key).setOrigin(0.5, 1);
      image.setScale(broken ? (b.w * 1.6) / image.width : (b.h * 1.08) / image.height);
    }
    return image.setDepth(DEPTH.LEDGE + 0.7);
  }

  /** El dibujo provisional de cada cosa que se rompe, más agrietado con cada golpe. */
  drawBreakable(g, b, hits) {
    if (!(g instanceof Phaser.GameObjects.Graphics)) {
      // Con dibujo: se sacude con cada golpe.
      this.tweens.add({ targets: g, angle: { from: -6, to: 0 }, duration: 180, ease: 'Back.easeOut' });
      return;
    }
    g.clear();
    const crack = hits / (BREAK_HITS[b.kind] ?? 2);
    if (b.kind === 'muro') {
      g.fillStyle(0x5d5272, 1).fillRect(b.x, b.y, b.w, b.h);
      g.lineStyle(4, 0x2a2236, 1);
      // Grietas: se ven desde el principio (se nota que se puede romper) y crecen con los golpes.
      const n = 2 + Math.round(crack * 5);
      for (let i = 0; i < n; i += 1) {
        const x = b.x + ((i * 37) % b.w);
        g.lineBetween(x, b.y + 6, x + ((i % 2) * 2 - 1) * 18, b.y + b.h * (0.4 + crack * 0.6));
      }
      g.lineStyle(3, 0xb9a36a, 0.6).strokeRect(b.x, b.y, b.w, b.h);
    } else if (b.kind === 'ramas') {
      g.lineStyle(10, 0x6b4a2e, 1);
      const n = Math.max(4, Math.round((b.w + b.h) / 40));
      for (let i = 0; i < n; i += 1) {
        const t = i / n;
        if (b.w > b.h) g.lineBetween(b.x, b.y + b.h * t, b.x + b.w, b.y + b.h * (1 - t));
        else g.lineBetween(b.x + b.w * t, b.y, b.x + b.w * (1 - t), b.y + b.h);
      }
      g.lineStyle(4, 0x9c6b3c, 1 - crack * 0.5);
      g.strokeRect(b.x, b.y, b.w, b.h);
    } else {
      // planta: un arbusto de chuquiragua con flores naranjas
      g.fillStyle(0x4f6b3a, 1).fillEllipse(b.x + b.w / 2, b.y + b.h * 0.6, b.w, b.h * 0.8);
      g.fillStyle(0xf08a2c, 1);
      for (let i = 0; i < 5; i += 1) g.fillCircle(b.x + 12 + ((i * 29) % (b.w - 20)), b.y + 10 + (i % 2) * 18, 9);
    }
  }

  hitBreakable(hit) {
    for (const b of this.breakables) {
      if (!b.g.active) continue;
      const inside = hit.x > b.x - 70 && hit.x < b.x + b.w + 70 && hit.y > b.y - 80 && hit.y < b.y + b.h + 80;
      if (!inside) continue;
      hit.landed = true;
      b.hits += 1;
      this.cameras.main.shake(90, 0.003);
      this.chips(hit.x, hit.y, b.kind);
      Sonido.efecto('golpe', { vol: 0.6 });
      if (b.hits < (BREAK_HITS[b.kind] ?? 2)) {
        this.drawBreakable(b.g, b, b.hits);
        continue;
      }
      // Se rompe: deja de tapar el paso; la planta suelta lo que tenía.
      if (b.block) this.solids.remove(b.block, true, true);
      this.tweens.add({ targets: b.g, alpha: 0, duration: 300, onComplete: () => b.g.destroy() });
      if (this.breakArt(b)) {
        const rest = this.breakImage(b, true);
        if (rest) this.tweens.add({ targets: rest, alpha: { from: 0, to: 1 }, duration: 300 });
      }
      this.state.broken.push(b.id);
      saveState(this.state);
      Sonido.efecto('romper');
      if (b.drop) this.addPickup({ ...b.drop, id: `${b.id}-suelta`, x: b.x + b.w / 2, y: b.y + b.h });
      this.toast(b.kind === 'muro' ? 'El muro cede: hay paso' : b.kind === 'ramas' ? 'Las ramas se quiebran' : 'Del arbusto cae una planta', 1600);
    }
  }

  chips(x, y, kind) {
    const color = kind === 'muro' ? 0x8a7f9c : kind === 'ramas' ? 0xb07a45 : 0x7c9a4a;
    const bits = this.add.particles(x, y, '__WHITE', {
      speedX: { min: -260, max: 260 },
      speedY: { min: -360, max: -80 },
      gravityY: 1200,
      scale: { start: 7, end: 1 },
      tint: color,
      lifespan: 600,
      emitting: false,
    });
    bits.setDepth(DEPTH.LABEL);
    bits.explode(12);
    this.time.delayedCall(800, () => bits.destroy());
  }

  // ---------------------------------------------------------------- territorios de los enemigos

  /**
   * Prueba con bloques: el territorio de cada enemigo, como en Hollow Knight (un recuadro
   * punteado con su nombre y, en los de suelo, dos topes en los bordes). El enemigo no sale de
   * ahí y solo ataca si Inti entra. Cuando llegue el arte de la sala, esto no se dibuja.
   */
  drawTerritories() {
    if (this.art || this.alta || this.kitArt) return;
    const NAMES = { sombra: 'Sombra del Pajonal', aleteo: 'Aleteo de la Grieta', rodador: 'Rodador de Piedra' };
    const COLORS = { sombra: 0x7d7fe0, aleteo: 0xd59ad8, rodador: 0xb9a36a };
    const g = this.add.graphics().setDepth(DEPTH.BG + 1);
    const dashed = (x1, y1, x2, y2) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      for (let d = 0; d < len; d += 28) {
        const a = d / len;
        const b = Math.min(1, (d + 16) / len);
        g.lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
      }
    };
    for (const e of this.room.enemies ?? []) {
      const z = zoneOf(e);
      const color = COLORS[e.kind] ?? 0xffffff;
      g.fillStyle(color, 0.06).fillRect(z.x1, z.y1, z.x2 - z.x1, z.y2 - z.y1);
      g.lineStyle(3, color, 0.55);
      dashed(z.x1, z.y1, z.x2, z.y1);
      dashed(z.x2, z.y1, z.x2, z.y2);
      dashed(z.x2, z.y2, z.x1, z.y2);
      dashed(z.x1, z.y2, z.x1, z.y1);
      if (e.kind !== 'aleteo') {
        // Los topes: hasta aquí llega (como los bordes de las repisas en Hollow Knight).
        g.fillStyle(color, 0.9);
        for (const x of [z.x1, z.x2]) g.fillRect(x - 4, e.y - 70, 8, 70);
      }
      this.add
        .text(z.x1 + 12, z.y1 + 8, `territorio · ${e.boss ? 'Sombra vieja' : NAMES[e.kind] ?? e.kind}`, textStyle({ fontSize: '22px', fontStyle: 'italic', color: CSS.CREAM }))
        .setAlpha(0.6)
        .setDepth(DEPTH.BG + 2);
    }
  }

  // ---------------------------------------------------------------- pelear (vida, azadón, enemigos)

  createFight() {
    // Lo que el HUD del nivel 0 (escena UI) lee de la escena: vida, lo que lleva y el estado.
    this.health = new Health(this.state.life);
    this.inventory = { azadon: true, piedras: this.state.piedras, lena: 0, comida: 0, plantas: this.state.plantas };
    this.survival = { hunger: 0.8, cold: 0, tiredness: 0, exhausted: false };
    this.story = null;
    this.journey = { fogatas: this.room.fogata ? [{ x: this.room.fogata.x, lit: true }] : [] }; // el fuego espanta
    this.health.on('faint', () => this.faint());

    this.combat = new Combat(this, this.player, { inventory: this.inventory, digSpots: [], solids: this.solids, onDig: () => {} });
    const enemies = (this.room.enemies ?? []).map((e) => ({ ...e, pack: e.boss ? 'sombraVieja' : `sala-${this.roomId}` }));
    this.enemies = new Enemies(this, { enemies, groundY: 860 }, { packsCleared: [...this.state.defeated] }, {
      onBite: (enemy) => this.events.emit('hurt', { reason: enemy.def.kind, fromX: enemy.x }),
      onPackCleared: (pack) => {
        if (pack !== 'sombraVieja') return;
        this.state.defeated.push('sombraVieja');
        saveState(this.state);
        this.openArena();
        this.toast('La Sombra vieja huyó aullando. El camino quedó libre.', 3000);
        Sonido.efecto('victoria');
        Sonido.musica(this.musicaSala);
      },
    });

    const onHurt = (hit = {}) => {
      if (hit.reason === 'caida' || this.fainting) return; // en la quebrada las caídas no duelen
      if (!this.health.hurt(this.time.now, hit.reason ?? 'golpe', hit.amount ?? 1)) return;
      this.player.hurtFeedback(hit.fromX);
      this.cameras.main.shake(160, 0.006);
    };
    this.events.on('hurt', onHurt);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.events.off('hurt', onHurt);
      this.scene.stop('UI');
    });
    this.scene.launch('UI', { gameScene: this });
    this.scene.bringToTop('UI');
  }

  /** Órdenes a Yana (1 oler · 2 ladrar · 3 cavar · 4 ven), como en el nivel 0. */
  updateOrders() {
    const c = this.player.controls;
    const orders = { orderSmell: 'oler', orderBark: 'ladrar', orderDig: 'cavar', orderCome: 'ven' };
    for (const [action, order] of Object.entries(orders)) if (c.justPressed(action)) this.yana.command(order);
  }

  /** Grava (paso C): dentro de la zona, Inti se desliza cuesta abajo y levanta polvo. */
  updateSlide() {
    const p = this.player;
    const zone = (this.room.gravel ?? []).find((z) => p.x > z.x && p.x < z.x + z.w && p.body.bottom > z.y && p.body.bottom < z.y + z.h);
    p.slide = zone ? { dir: zone.dir, speed: SLIDE_SPEED } : null;
    if (zone && !this.slideDust) {
      this.slideDust = this.add
        .particles(0, 0, '__WHITE', { speedX: { min: -80, max: -20 }, speedY: { min: -120, max: -40 }, scale: { start: 6, end: 0 }, tint: 0xb9a07a, lifespan: 400, frequency: 40 })
        .setDepth(DEPTH.PLAYER - 2);
    }
    if (this.slideDust) {
      this.slideDust.emitting = Boolean(zone) && (p.body.blocked.down || p.body.touching.down);
      this.slideDust.setPosition(p.x - 20 * (zone?.dir ?? 1), p.body.bottom);
    }
  }

  // ---------------------------------------------------------------- la fogata (paso D)

  createFogata() {
    const f = this.room.fogata;
    this.fogataPrompt = null;
    if (!f) return;
    const glowOnly = (this.art && hasKit(this, 'fogata_base') && hasKit(this, 'brasas')) || Boolean(this.kitArt);
    let flame;
    if (this.kitArt) {
      flame = this.add.image(f.x, f.y - 46, radialTexture(this, 'fogata-llama', 40, 0xffb35a, 1)).setDepth(DEPTH.PLAYER - 2).setBlendMode(Phaser.BlendModes.ADD);
      flame.setScale(0.75, 1.25);
      const core = this.add.image(f.x, f.y - 38, radialTexture(this, 'fogata-nucleo', 22, 0xfff0b0, 1)).setDepth(DEPTH.PLAYER - 1.9).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: core, scaleY: 1.35, scaleX: 0.8, alpha: 0.75, duration: 180, yoyo: true, repeat: -1 });
      const sparks = this.add.particles(f.x, f.y - 40, radialTexture(this, 'chispa', 4, 0xffc070, 1), {
        speedX: { min: -30, max: 30 },
        speedY: { min: -160, max: -70 },
        lifespan: 1100,
        alpha: { start: 1, end: 0 },
        frequency: 140,
        blendMode: 'ADD',
      });
      sparks.setDepth(DEPTH.PLAYER - 1.8);
    } else if (glowOnly) {
      // Con arte: el anillo de piedras y las brasas del autor; el fuego tiembla.
      const base = this.add.image(f.x, f.y + 6, kitKey('fogata_base')).setOrigin(0.5, 1).setDepth(DEPTH.LEDGE + 1);
      base.setScale(130 / base.width);
      const sparks = this.add.image(f.x, f.y - 30, kitKey('brasas')).setOrigin(0.5, 1).setDepth(DEPTH.LEDGE + 2.1).setBlendMode(Phaser.BlendModes.ADD);
      sparks.setScale(90 / sparks.width);
      this.tweens.add({ targets: sparks, y: sparks.y - 14, alpha: 0.4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      flame = this.add.image(f.x, f.y - 34, radialTexture(this, 'fogata-llama', 40, 0xffb35a, 1)).setDepth(DEPTH.LEDGE + 2).setBlendMode(Phaser.BlendModes.ADD);
      flame.setScale(0.9, 1.3);
    } else {
      const g = this.add.graphics().setDepth(DEPTH.LEDGE + 1);
      g.fillStyle(0x6b6478, 1);
      for (const dx of [-46, -24, 0, 24, 46]) g.fillCircle(f.x + dx, f.y - 8, 14); // piedras
      g.fillStyle(0x7a5236, 1).fillRect(f.x - 40, f.y - 24, 80, 10); // leña
      flame = this.add.circle(f.x, f.y - 40, 26, 0xffa64d, 0.95).setDepth(DEPTH.LEDGE + 2).setBlendMode(Phaser.BlendModes.ADD);
    }
    const glow = glowOnly
      ? this.add.image(f.x, f.y - 40, radialTexture(this, 'fogata-luz', 220, 0xffa64d, 0.5)).setAlpha(0.16).setDepth(DEPTH.LEDGE).setBlendMode(Phaser.BlendModes.ADD)
      : this.add.circle(f.x, f.y - 40, 160, 0xffa64d, 0.16).setDepth(DEPTH.LEDGE).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: flame, scaleY: flame.scaleY * (glowOnly ? 1.08 : 1.3), scaleX: flame.scaleX * (glowOnly ? 0.96 : 0.85), duration: 260, yoyo: true, repeat: -1 });
    this.tweens.add({ targets: glow, alpha: 0.24, duration: 900, yoyo: true, repeat: -1 });
    this.fogataPrompt = this.add
      .text(f.x, f.y - 120, 'E · Descansar', textStyle({ fontSize: '30px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.LABEL)
      .setVisible(false);
  }

  updateFogata() {
    const f = this.room.fogata;
    if (!f) return;
    const p = this.player;
    const near = Math.abs(p.x - f.x) < 140 && Math.abs(p.body.bottom - f.y) < 120;
    this.fogataPrompt.setVisible(near);
    if (!near || !p.controls.justPressed('action')) return;
    this.health.fill();
    this.inventory.piedras = Math.max(this.inventory.piedras, MAX_STONES);
    this.state.fogata = { room: this.roomId, entry: 'fogata' };
    this.state.life = this.health.life;
    this.state.piedras = this.inventory.piedras;
    saveState(this.state);
    this.toast('Inti descansa junto al fuego. Partida guardada.', 2400);
    Sonido.efecto('fogata');
  }

  /** Sin ovillos: se desmaya y despierta en la última fogata (o en la entrada del capítulo). */
  faint() {
    if (this.fainting) return;
    this.fainting = true;
    this.leaving = true;
    this.player.setEnabled(false);
    this.player.body.setVelocity(0, 0);
    this.toast('Inti se desmaya…', 1800);
    Sonido.efecto('desmayo');
    const back = this.state.fogata ?? START;
    this.state.room = back.room;
    this.state.entry = back.entry;
    this.state.life = MAX_LIFE;
    this.state.piedras = Math.max(this.inventory.piedras, MAX_STONES);
    saveState(this.state);
    this.time.delayedCall(900, () => {
      this.cameras.main.fadeOut(700, 0, 0, 0);
      this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ room: back.room, entry: back.entry }));
    });
  }

  // ---------------------------------------------------------------- Wayra

  /**
   * En las salas con `wayra` (la 14): la primera vez que se pulsa R, Wayra llega corriendo
   * desde fuera de la pantalla (por detrás de Inti). Desde ahí ella misma atiende la R: venir,
   * montar y desmontar (objects/Wayra.js).
   */
  updateWayra() {
    // Red de seguridad: si la llama cae fuera de la sala, vuelve al último suelo seguro de Inti.
    const w = this.wayra;
    if (w?.body && w.body.top > this.room.h + 100) {
      w.body.reset(this.lastSafe.x, this.lastSafe.y - 120);
      if (this.player.riding === w) this.player.sitOn(w);
    }
    // Cartel sobre la llama: subir (al lado y sin montar).
    if (w?.body && this.wayraPrompt) {
      const near = !this.player.riding && w.state === 'pasta' && Math.abs(w.x - this.player.x) < 170 && Math.abs(w.body.bottom - this.player.body.bottom) < 80;
      this.wayraPrompt.setVisible(near).setPosition(w.x, w.body.top - 20);
    }
    if (!this.room.wayra || this.wayra || this.leaving) return;
    const p = this.player;
    if (!p?.enabled || !p.controls.justPressed('wayra') || p.climbing) return; // (no durante la escena de la Bestia)
    // Sale de la cueva de la izquierda (la boca del túnel): aparece desde la oscuridad del túnel
    // y camina hacia Inti.
    const cave = this.room.wayra.cueva ?? { x: 40, y: 578 };
    const wayra = this.spawnWayra(cave.x, cave.y);
    wayra.setFlipX(false).setAlpha(0);
    this.tweens.add({ targets: wayra, alpha: 1, duration: 700 });
    wayra.onWayraButton(); // ya la llamaron: viene (a veces se hace rogar)
    Sonido.efecto('silbido');
  }

  /**
   * Luz para que se distinga lo importante en la penumbra (como en Hollow Knight): Yana con un
   * halo pequeño; los enemigos con un halo frío (se ven antes de que ataquen); lo que se recoge
   * (piedras, papas, plantas) con un halo cálido que late; lo que se rompe, con uno tenue.
   */
  lucesDeLaSala() {
    const luz = this.luz;
    // Inti y Yana: un halo cálido propio (se distinguen del fondo aunque la sala esté oscura).
    luz.seguir(this.player, { r: 200, a: 0.9, color: 0xffe2b0, glow: 0.45 });
    if (this.yana) luz.seguir(this.yana, { r: 240, a: 0.85, color: 0xffd9a0, glow: 0.4 });
    // Los dos caminantes de la sala 14 (los que se llevan a Killa): halo violeta.
    for (const w of this.escena?.walkers ?? []) luz.seguir(w, { r: 300, a: 0.9, color: 0xc49cff, glow: 0.5 });
    const enemigo = (e) => luz.seguir(e, { r: e.def?.boss ? 340 : 250, a: 0.85, color: e.def?.boss ? 0xb8a0ff : 0x9fc4ff, glow: 0.35 });
    for (const e of this.enemies?.list ?? []) enemigo(e);
    this.events.on('enemy-spawned', enemigo); // los refuerzos de la Sombra vieja
    this.events.once('shutdown', () => this.events.off('enemy-spawned', enemigo));
    for (const it of this.pickups ?? []) luz.seguir(it.image, { r: 170, a: 0.75, color: 0xffd98a, glow: 0.5, pulso: true });
    for (const b of this.breakables ?? []) {
      if (!b.g?.active) continue;
      luz.seguir({ x: b.x + b.w / 2, y: b.y + b.h / 2, get active() { return b.g.active; } }, { r: 160, a: 0.55, color: 0xc9f0a0, glow: 0.3, pulso: true });
    }
  }

  /** «Presiona R para llamar a Wayra» (en las salas donde se la puede llamar y aún no está). */
  avisoWayra() {
    if (!this.room.wayra || this.wayra || this.leaving) return;
    this.toast('Presiona R para llamar a Wayra, la llama', 4000);
  }

  /** Crea a Wayra en (x, y) con su colisión y la cámara que la sigue cuando va montada. */
  spawnWayra(x, y) {
    const p = this.player;
    // (Aparece un poco más arriba y cae al suelo: creada justo en el suelo, su cuerpo quedaba
    // ~40 px dentro de la roca; si Inti la montaba entonces, atravesaba el piso y caía.)
    const wayra = new Wayra(this, x, y - 110, p).setDepth(DEPTH.PLAYER - 0.5);
    // (Sin el borde del mundo: montada sale por las salidas de la sala; las paredes del borde
    // la frenan donde no hay salida.)
    wayra.setCollideWorldBounds(false);
    this.wayra = wayra;
    this.physics.add.collider(wayra, this.solids);
    this.luz?.seguir(wayra, { r: 320, a: 0.9, color: 0xffe6c0, glow: 0.4 }); // Wayra también lleva luz
    this.wayraPrompt = this.add
      .text(0, 0, 'R · Subir a Wayra', textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.CREAM }))
      .setOrigin(0.5, 1)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.LABEL)
      .setVisible(false);
    const follow = (mounted) => this.cameras.main.startFollow(mounted ? wayra : p, true, 0.12, 0.12, 0, 60);
    this.events.on('wayra-mounted', follow);
    this.events.once('shutdown', () => this.events.off('wayra-mounted', follow)); // la escena se reutiliza
    return wayra;
  }

  /**
   * Al llegar de otra sala con Wayra (14 ↔ 15): viene con Inti; si venía montado, sigue montado.
   */
  bringWayra() {
    const w = this.state.wayra;
    this.state.wayra = null;
    if (!w || !this.room.wayra) return;
    const p = this.player;
    // (A la altura de la entrada: el cuerpo de Inti aún no se asentó en este fotograma.)
    const entry = this.room.entries[this.state.entry] ?? { x: p.x, y: p.body.bottom };
    const wayra = this.spawnWayra(entry.x + (w.montada ? 0 : -110), entry.y - 20);
    if (w.montada) {
      wayra.setFlipX(p.flipX);
      p.setVisible(false); // (ya viene montado: Inti no se ve parado ni un instante)
      // Primero se posa en el suelo (un paso de física) y luego Inti va montado, sin la
      // animación de subir. (Montada en el mismo instante, su cuerpo nuevo atravesaba el suelo.)
      this.time.delayedCall(450, () => wayra.active && wayra.finishMount());
    }
  }

  // ---------------------------------------------------------------- sonido

  /** Intensidad de la música (enemigos despiertos cerca) y el fuego de la fogata, por cercanía. */
  updateSound() {
    const p = this.player;
    if (!p) return;
    const cerca = (this.enemies?.list ?? []).filter((e) => e.awake && !e.fled && Math.abs(e.x - p.x) < 800 && Math.abs(e.y - p.y) < 500).length;
    Sonido.setIntensidad(Math.min(1, cerca / 2));
    const f = this.room.fogata;
    if (f) Sonido.fuegoCerca(Math.max(0, 1 - Math.hypot(p.x - f.x, p.body.bottom - f.y) / 900));
  }

  // ---------------------------------------------------------------- la arena del jefe

  /** Al acercarse a la Sombra vieja, raíces cierran la sala hasta que huye. */
  updateArena() {
    const arena = this.room.arena;
    if (!arena || this.arenaWalls || this.state.defeated.includes('sombraVieja')) return;
    if (this.player.x < arena.trigger) return;
    this.arenaWalls = arena.walls.map((w) => {
      const block = this.add.rectangle(w.x + w.w / 2, w.y + w.h / 2, w.w, w.h).setVisible(false);
      this.solids.add(block);
      // Se ve como una maraña de raíces que brota del suelo (no un muro).
      const key = kitKey('atajo_cerrado');
      if (this.textures.exists(key)) {
        const roots = this.add.image(w.x + w.w / 2, w.y + w.h + 30, key).setOrigin(0.5, 1).setDepth(DEPTH.PLAYER + 2);
        roots.setScale((w.h + 60) / roots.height);
        const full = roots.scaleY;
        roots.setScale(roots.scaleX, 0.05);
        this.tweens.add({ targets: roots, scaleY: full, duration: 450, ease: 'Back.easeOut' });
        block.once('destroy', () => this.tweens.add({ targets: roots, scaleY: 0.05, alpha: 0, duration: 450, onComplete: () => roots.destroy() }));
      } else {
        block.setVisible(true).setFillStyle(0x6b4a2e).setStrokeStyle(6, 0x9c6b3c).setDepth(DEPTH.ROCK + 1);
      }
      return block;
    });
    this.cameras.main.shake(300, 0.006);
    this.toast('¡Las raíces cierran el paso! Entre el pasto se encienden dos ojos grandes.', 2600);
    // Refuerzos: los del cierre salen enseguida; los demás, cuando la Sombra vieja está herida.
    this.refuerzos = [...(arena.refuerzos ?? [])];
    this.time.delayedCall(900, () => this.callRefuerzos('cierre'));
    Sonido.efecto('raices');
    Sonido.musica('peligro');
    this.time.delayedCall(700, () => Sonido.efecto('rugido'));
  }

  /** Suelta los refuerzos que tocan (`cuando`: 'cierre' o la fracción de valor de la vieja). */
  callRefuerzos(cuando) {
    if (!this.refuerzos?.length || this.state.defeated.includes('sombraVieja')) return;
    const toca = this.refuerzos.filter((r) => (cuando === 'cierre' ? r.al === 'cierre' : r.herida !== undefined && cuando <= r.herida));
    if (!toca.length) return;
    this.refuerzos = this.refuerzos.filter((r) => !toca.includes(r));
    toca.forEach((r, i) => this.time.delayedCall(i * 350, () => this.enemies.spawn({ ...r.def, pack: 'sombraVieja' })));
    if (cuando !== 'cierre') {
      this.toast('La Sombra vieja aúlla: ¡llegan más de su manada!', 2200);
      Sonido.efecto('aullido');
    }
  }

  /** Durante la pelea: cuando la vieja queda herida, llama a los suyos. */
  updateRefuerzos() {
    if (!this.arenaWalls || !this.refuerzos?.length) return;
    const vieja = this.enemies?.list.find((e) => e.def.boss);
    if (!vieja?.kind?.valor) return;
    this.callRefuerzos(vieja.valor / vieja.kind.valor);
  }

  openArena() {
    for (const block of this.arenaWalls ?? []) {
      this.solids.remove(block);
      this.tweens.add({ targets: block, alpha: 0, duration: 500, onComplete: () => block.destroy() });
    }
  }

  // ---------------------------------------------------------------- la sala

  isOpen(shortcut) {
    return this.state.shortcuts.includes(shortcut);
  }

  activeClimbs() {
    return [...(this.room.climbs ?? []).filter((c) => !c.shortcut || this.isOpen(c.shortcut)), ...this.holeClimbs()];
  }

  /**
   * La pared de cada hoyo del piso (salida hacia abajo con vuelta) se puede trepar: así se sube
   * de la sala de abajo a esta sin cortes, como en Hollow Knight (la quebrada es un solo lugar).
   */
  holeClimbs() {
    const out = [];
    for (const e of this.room.exits) {
      if (e.side !== 'bottom' || e.oneWay || (e.shortcut && !this.isOpen(e.shortcut))) continue;
      const solids = this.room.solids.filter((s) => !s.shortcut);
      const right = solids.find((s) => Math.abs(s.x - e.to) < 4 && s.y < this.room.h);
      const left = solids.find((s) => Math.abs(s.x + s.w - e.from) < 4 && s.y < this.room.h);
      const wall = right ?? left;
      if (!wall) continue;
      const side = right ? 1 : -1; // la pared está a la derecha de Inti (+1) o a la izquierda
      const x = side > 0 ? e.to - 64 : e.from;
      out.push({ x, y: wall.y, w: 64, h: this.room.h - wall.y + 500, side, hole: e });
    }
    return out;
  }

  /** Llegando desde abajo, Inti aparece colgado de la pared del hoyo y sigue subiendo solo. */
  arriveClimbing() {
    if (!this.arrival.climbIn) return;
    const zone = this.holeClimbs().find((z) => z.hole.room === this.arrival.from);
    if (!zone) return;
    const p = this.player;
    p.body.reset(zone.x + zone.w / 2, this.room.h + 70);
    p.climbing = zone;
    p.autoClimb = true;
    this.yana.wait(true); // la perrita aparece arriba cuando Inti ya está de pie sobre el borde
    this.cameras.main.centerOn(p.x, p.y - 200);
  }

  /** Fondo por altura, con la cuadrícula de pantallas (cada una 1920 × 1080). */
  drawBackground() {
    // Kit de la sala del autor (capitulo1/sala_XX): la sala armada tal cual su propuesta.
    this.kitArt = null;
    if (hasRoomKit(this.roomId)) {
      this.kitArt = buildRoomKit(this, this.roomId, DEPTH);
      if (this.kitArt) {
        // 04 y 05: el suelo con las cornisas y columnas del kit «Quebrada alta», entre la roca de
        // fondo de la sala y sus detalles.
        if (usesAltaGround(this.roomId)) buildAltaGround(this, this.room, { ...DEPTH, ROCK: DEPTH.ROCK - 0.6 });
        // Primer plano difuminado con parallax (como en Hollow Knight). Si el kit ya trae sus
        // siluetas, solo las plantas sueltas.
        // (04 y 05 la llevan siempre: tapa el pie de la roca nueva al borde de la pantalla.)
        buildForeground(this, this.room, 60, { franja: !this.kitArt.hasFront || usesAltaGround(this.roomId) });
        this.alta = false;
        this.showRootState();
        return;
      }
    }
    // Salas 01 y 02: el kit «Quebrada alta» las arma enteras (fondo, terreno, raíces, detalles),
    // con o sin el montaje anterior de la sala.
    this.alta = buildAltaRoom(this, this.roomId, this.room, DEPTH);
    if (this.alta) return;
    if (this.art) {
      this.drawRoomArt();
      return;
    }
    const { w, h, map } = this.room;
    const g = this.add.graphics().setDepth(DEPTH.BG);
    g.fillStyle(ROW_COLORS[map.row] ?? ROW_COLORS[0], 1);
    g.fillRect(-600, -800, w + 1200, h + 1600);
    g.lineStyle(2, 0xffffff, 0.05);
    for (let x = GAME_WIDTH; x < w; x += GAME_WIDTH) g.lineBetween(x, 0, x, h);
    for (let y = GAME_HEIGHT; y < h; y += GAME_HEIGHT) g.lineBetween(0, y, w, y);
  }

  /**
   * Las capas pintadas de la sala (montaje del autor): cada una en su origen y con su factor de
   * cámara. Detrás del mundo: el fondo de la altura, la otra orilla, la niebla, los riscos, la
   * pared cercana y la luz. Con el mundo (detrás de Inti): terreno, rastros, raíces, espinas,
   * agua y vegetación. Delante de Inti: la cortina de agua y el primer plano.
   */
  drawRoomArt() {
    const DEPTHS = {
      fondo: DEPTH.BG,
      mundo: DEPTH.ROCK,
      rastros: DEPTH.ROCK + 0.6,
      raices: DEPTH.LEDGE,
      agua: DEPTH.LEDGE + 0.2,
      vegetacion: DEPTH.LEDGE + 0.5,
      cortina: DEPTH.CURTAIN,
      frente: 60, // el primer plano, también delante de los enemigos (≈ 55)
    };
    const { w, h } = this.room;
    // El escenario nuevo por planos (cielo, montañas, riscos, piezas, siluetas desenfocadas)
    // reemplaza los fondos y el primer plano pintados de cada sala; la luz de la sala se queda.
    const scenery = buildScenery(this, this.room, { fondo: DEPTH.BG, frente: 60 });
    this.art.layers.forEach((l, i) => {
      if (scenery && ((l.depth === 'fondo' && l.name !== 'luz_de_grietas') || l.depth === 'frente')) return;
      const key = l.depth === 'mundo' ? this.curvedTerrain(l) : l.key;
      const image = this.add.image(0, 0, key).setScrollFactor(l.f).setDepth(DEPTHS[l.depth] + i * 0.01);
      // Lo que la capa tiene que cubrir con su factor: la pantalla más lo que se mueve la cámara.
      const needX = GAME_WIDTH + Math.max(0, w - GAME_WIDTH) * l.f;
      const needY = GAME_HEIGHT + Math.max(0, h - GAME_HEIGHT) * l.f;
      if (l.encaje === 'cubrir') {
        // Pintura opaca: parejo, lo justo para cubrir todo el recorrido (nunca estirada).
        image.setOrigin(0).setPosition(0, 0).setScale(Math.max(needX / l.w, needY / l.h));
      } else if (l.encaje === 'recorrido') {
        // Parejo, no menos de 0.8 (más nítida), para recorrerse de punta a punta. En las salas de
        // una pantalla se achica hacia la línea del suelo (las paredes lejanas no se hunden).
        const tall = h > GAME_HEIGHT;
        const scale = tall ? Math.max(needX / l.w, needY / l.h, 0.8) : Math.max(needX / l.w, 0.8);
        const pivot = tall ? 0 : 900;
        image.setOrigin(0, pivot / l.h).setPosition(0, pivot).setScale(scale);
      } else if (l.depth === 'frente' && l.h <= 300) {
        // La franja del primer plano viene estirada ≈ 1.9 veces a lo ancho: se le devuelve su
        // proporción (0.55 de ancho) y se repite en espejo, sin costura, hasta cubrir el recorrido.
        const sx = 0.55;
        image.setOrigin(0).setPosition(l.x, l.y).setScale(sx, 1);
        for (let x = l.x + l.w * sx, n = 1; x < needX; x += l.w * sx, n += 1) {
          const copy = this.add.image(x, l.y, key).setOrigin(0).setScale(sx, 1).setFlipX(n % 2 === 1).setScrollFactor(l.f).setDepth(image.depth);
          this.animateLayer(copy, l);
        }
      } else {
        image.setOrigin(0).setPosition(l.x, l.y);
      }
      this.animateLayer(image, l);
    });
    this.placeEdges();
    this.placeDecor();
  }

  /** El movimiento que pide el montaje: la luz late, la niebla respira y se desliza, el agua brilla. */
  animateLayer(image, l) {
    const loop = (props, ms) => this.tweens.add({ targets: image, ...props, duration: ms, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    if (l.anim === 'pulso') {
      image.setAlpha(0.72);
      loop({ alpha: 1 }, 4000);
    } else if (l.anim === 'deriva_y_pulso') {
      image.setAlpha(0.8);
      loop({ alpha: 1 }, 6000);
      loop({ x: image.x + 60 }, 11000);
    } else if (l.anim === 'brillo') {
      image.setAlpha(0.82);
      loop({ alpha: 1 }, 1500);
    }
  }

  // ---------------------------------------------------------------- bordes curvos (arte)
  //
  // El terreno pintado viene en bloques de esquinas rectas. Para que se vea orgánico, con las
  // piezas del autor: las esquinas al aire se recortan en curva y llevan su esquina con musgo;
  // las cornisas sueltas se rehacen con lajas y repisas de bordes redondeados; las rocas
  // angostas llevan un bloque corto redondeado encima; y los techos de roca, la panza curva con
  // musgo y raíces colgando.

  /**
   * La roca de la sala, por tipo (una vez por sala):
   *   masas   tocan el fondo o se apoyan en otra roca (llevan esquinas curvas arriba)
   *   cornisas sueltas y delgadas (≤ 90 px): se rehacen con lajas o una repisa
   *   techos  cuelgan desde arriba: panza redondeada y cosas colgando
   * No cuentan las raíces de atajo ni los escalones de la grava (ya vienen pintados en pendiente).
   */
  rockKinds() {
    if (this.rocks) return this.rocks;
    const { h } = this.room;
    const gravel = this.room.gravel ?? [];
    const inGravel = (r) => gravel.some((g) => r.x >= g.x - 5 && r.x < g.x + g.w && r.y >= g.y - 5 && r.y < g.y + g.h);
    const solids = this.room.solids.filter((r) => !r.shortcut && !inGravel(r));
    const restsOn = (r) => solids.some((t) => t !== r && Math.abs(t.y - (r.y + r.h)) < 3 && t.x < r.x + r.w && t.x + t.w > r.x);
    const kinds = { masas: [], cornisas: [], techos: [] };
    for (const r of solids) {
      const floating = r.y + r.h < h - 1 && !restsOn(r);
      if (floating && r.y <= 0) kinds.techos.push(r);
      else if (floating && r.h <= 90) kinds.cornisas.push(r);
      else kinds.masas.push(r);
    }
    this.rocks = kinds;
    return kinds;
  }

  /**
   * Esquinas de arriba de las masas que quedan al aire (un escalón, el borde de un hueco o de un
   * hoyo), con cuánto baja la pared ahí (`drop`). Las rocas angostas (< 250 px) con las dos
   * esquinas al aire van aparte (`angosta`): llevan un bloque corto entero.
   */
  terrainCorners() {
    const { w, h } = this.room;
    const rocks = this.rockKinds().masas;
    const out = [];
    for (const s of rocks) {
      if (s.y <= 0) continue;
      const left = rocks.find((t) => t !== s && Math.abs(t.x + t.w - s.x) < 3 && t.y < s.y + s.h);
      const right = rocks.find((t) => t !== s && Math.abs(s.x + s.w - t.x) < 3 && t.y < s.y + s.h);
      const floorBelow = Math.min(h, s.y + s.h);
      const openL = s.x > 2 && (!left || left.y > s.y + 4);
      const openR = s.x + s.w < w - 2 && (!right || right.y > s.y + 4);
      const dropL = (left ? left.y : floorBelow) - s.y;
      const dropR = (right ? right.y : floorBelow) - s.y;
      if (openL && openR && s.w < 250) {
        out.push({ side: 'angosta', x: s.x, y: s.y, w: s.w, drop: Math.min(dropL, dropR) });
        continue;
      }
      if (openL) out.push({ side: 'izq', x: s.x, y: s.y, drop: dropL });
      if (openR) out.push({ side: 'der', x: s.x + s.w, y: s.y, drop: dropR });
    }
    return out;
  }

  /**
   * Copia del terreno pintado lista para los bordes curvos: las esquinas cuadradas recortadas en
   * curva, sin las cornisas sueltas (se rehacen con piezas) y con la panza de los techos
   * redondeada. Se hace una vez por sala (queda guardada como textura).
   */
  curvedTerrain(l) {
    const curved = `${l.key}-curvo`;
    if (this.textures.exists(curved)) return curved;
    if (!hasKit(this, EDGES.izq.name)) return l.key;
    const src = this.textures.get(l.key).getSourceImage();
    const canvas = this.textures.createCanvas(curved, src.width, src.height);
    const ctx = canvas.getContext();
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.translate(-l.x, -l.y); // se dibuja en coordenadas de la sala
    /** Quita la punta de una esquina: el cuadrado (con lo que tenga encima) menos un cuarto de círculo. */
    const cutCorner = (x, y, dir, down, R) => {
      // dir: hacia dónde está la roca (+1 derecha); down: +1 esquina de arriba, -1 de abajo
      const cx = x + dir * R;
      const cy = y + down * R;
      const out = y - down * 60;
      ctx.beginPath();
      ctx.moveTo(x - dir * 6, out);
      ctx.lineTo(cx, out);
      ctx.lineTo(cx, y);
      const a0 = down > 0 ? -Math.PI / 2 : Math.PI / 2;
      const a1 = dir > 0 ? Math.PI : 0;
      ctx.arc(cx, cy, R, a0, a1, (dir > 0) === (down > 0));
      ctx.lineTo(x - dir * 6, cy);
      ctx.closePath();
      ctx.fill();
    };
    for (const c of this.terrainCorners()) {
      if (c.side === 'angosta') {
        if (this.columnFor(c)) {
          ctx.fillRect(c.x - 8, c.y - 60, c.w + 16, c.drop + 60); // la columna la reemplaza entera
        } else {
          const R = Math.min(44, c.w / 3);
          cutCorner(c.x, c.y, 1, 1, R);
          cutCorner(c.x + c.w, c.y, -1, 1, R);
        }
      } else cutCorner(c.x, c.y, c.side === 'izq' ? 1 : -1, 1, 44);
    }
    const { w } = this.room;
    for (const r of this.rockKinds().cornisas) ctx.fillRect(r.x - 12, r.y - 50, r.w + 24, r.h + 64);
    for (const r of this.rockKinds().techos) {
      const R = Math.min(70, r.h / 2, r.w / 3);
      if (r.x > 2) cutCorner(r.x, r.y + r.h, 1, -1, R);
      if (r.x + r.w < w - 2) cutCorner(r.x + r.w, r.y + r.h, -1, -1, R);
    }
    canvas.refresh();
    return curved;
  }

  /** La columna de roca que reemplaza a una roca angosta, si su alto alcanza hasta el suelo; o null. */
  columnFor(c) {
    const e = EDGES.columna;
    if (!hasKit(this, e.name)) return null;
    const scale = (c.w * 1.18) / (e.x1 - e.x0);
    return (e.cuerpo - e.musgo) * scale >= c.drop + 4 ? { scale } : null;
  }

  /** Una pieza del kit, con su escala y profundidad de borde (encima del terreno). */
  edgePiece(name, x, y, scale, origin = [0, 0]) {
    return this.add.image(x, y, kitKey(name)).setOrigin(...origin).setScale(scale).setDepth(DEPTH.ROCK + 0.3);
  }

  /** Las piezas curvas del autor sobre el terreno: esquinas, lajas, repisas, bloques y colgantes. */
  placeEdges() {
    if (!hasKit(this, EDGES.izq.name)) return;
    const { w } = this.room;
    // Esquinas de las masas: la esquina con musgo, con la pata hasta el suelo de al lado.
    const s = EDGES.escalaEsquina;
    for (const c of this.terrainCorners()) {
      if (c.side === 'angosta') {
        const col = this.columnFor(c);
        if (col) {
          // Roca angosta: una columna de roca del autor (tope redondeado con musgo), cortada en el suelo.
          const e = EDGES.columna;
          const image = this.edgePiece(e.name, c.x + c.w / 2, c.y - e.musgo * col.scale, col.scale, [0.5, 0]).setFlipX(c.x % 2 === 1);
          image.setCrop(0, 0, image.frame.width, Math.min(image.frame.height, e.musgo + (c.drop + 4) / col.scale));
          continue;
        }
        // Si no alcanza: un bloque corto redondeado encima, un poco más ancho, cortado en el suelo.
        const e = EDGES.corto;
        const scale = (c.w * 1.12) / (e.x1 - e.x0);
        const image = this.edgePiece(e.name, c.x + c.w / 2, c.y - e.musgo * scale, scale, [0.5, 0]);
        image.setCrop(0, 0, image.frame.width, Math.min(image.frame.height, e.musgo + (c.drop + 2) / scale));
        continue;
      }
      const e = EDGES[c.side];
      const image = this.edgePiece(e.name, c.x - e.pata * s, c.y - e.musgo * s, s);
      image.setCrop(0, 0, image.frame.width, Math.min(image.frame.height, Math.ceil(e.musgo + (c.drop + 2) / s)));
    }
    // Cornisas sueltas: cortas (≤ 340 px), una repisa entera; largas, lajas encadenadas que se
    // solapan (bordes y panza irregulares). Las pegadas a la pared de la sala se meten en ella.
    for (const r of this.rockKinds().cornisas) {
      if (r.w <= 340) {
        const e = EDGES.repisa;
        const scale = (r.w * 1.1) / (e.x1 - e.x0);
        this.edgePiece(e.name, r.x + r.w / 2, r.y - e.musgo * scale, scale, [0.5, 0]).setFlipX(r.x % 2 === 1);
        continue;
      }
      const e = EDGES.laja;
      const scale = (r.h + 6) / (e.cuerpo - e.musgo);
      const tile = (e.x1 - e.x0) * scale;
      const from = r.x <= 2 ? r.x - tile * 0.35 : r.x;
      const to = r.x + r.w >= w - 2 ? r.x + r.w + tile * 0.35 : r.x + r.w;
      const n = Math.max(2, Math.ceil((to - from - tile) / (tile * 0.75)) + 1);
      const step = (to - from - tile) / (n - 1);
      for (let i = 0; i < n; i += 1) {
        const image = this.edgePiece(e.name, from + i * step - e.x0 * scale, r.y - e.musgo * scale, scale);
        image.setFlipX(i % 2 === 1);
      }
    }
    // Grava: la tira de grava del autor (en diagonal, ≈ 19°, casi la misma pendiente) a lo largo
    // de la ladera, encima de los escalones de la colisión.
    for (const zone of this.room.gravel ?? []) {
      if (!hasKit(this, 'grava_tira')) break;
      const steps = this.room.solids.filter((r) => r.x >= zone.x - 5 && r.x < zone.x + zone.w && r.y >= zone.y - 5 && r.y < zone.y + zone.h);
      if (steps.length < 2) continue;
      steps.sort((a, b) => a.x - b.x);
      const a = steps[0];
      const b = steps[steps.length - 1];
      const slope = (b.y - a.y) / (b.x + b.w - a.x);
      const down = zone.dir >= 0 ? 1 : -1; // hacia dónde baja la ladera
      for (let x = a.x + 120, i = 0; x < b.x + b.w - 120; x += 380, i += 1) {
        const y = a.y + (x - a.x) * slope;
        this.edgePiece('grava_tira', x, y + 34, 1, [0.5, 0.5]).setFlipX(down > 0).setDepth(DEPTH.ROCK + 0.35 + (i % 2) * 0.01);
      }
    }
    // Techos: costados de roca irregular por los lados, una punta de roca redondeada con goteras
    // en cada esquina de abajo, y musgo y raíces colgando de la panza, cada ≈ 260 px.
    // (Lo que caería dentro de otra roca no se pone: dos techos pueden solaparse, como en la 15.)
    const solids = this.room.solids.filter((x) => !x.shortcut);
    const inside = (r, x, y) => solids.some((o) => o !== r && x > o.x + 4 && x < o.x + o.w - 4 && y > o.y + 4 && y < o.y + o.h - 4);
    this.rockKinds().techos.forEach((r, k) => {
      const bottom = r.y + r.h;
      const sides = [];
      if (r.x > 2) sides.push({ x: r.x, name: 'costado_izquierdo', dir: 1 });
      if (r.x + r.w < w - 2) sides.push({ x: r.x + r.w, name: 'costado_derecho', dir: -1 });
      for (const side of sides) {
        if (!hasKit(this, side.name)) continue;
        for (let y = Math.max(r.y, 0) - 40, i = 0; y < bottom - 120; y += 300, i += 1) {
          if (inside(r, side.x - side.dir * 12, y + 150)) continue;
          this.edgePiece(side.name, side.x + side.dir * 6, y, 0.9, [0.5, 0]).setFlipY(i % 2 === 1);
        }
        if (hasKit(this, 'colgante_roca')) {
          this.edgePiece('colgante_roca', side.x - side.dir * 20, bottom - 60, 0.55, [side.dir > 0 ? 0 : 1, 0]).setFlipX(side.dir < 0);
        }
      }
      // La panza: el borde de abajo del autor (roca irregular con goteras), encadenado y solapado.
      if (hasKit(this, 'borde_inferior')) {
        // De punta a punta de la panza, sin salirse al aire (contra la pared de la sala, sí sigue).
        const tile = 673 * 0.8;
        const from = r.x > 2 ? r.x + tile / 2 - 30 : 0;
        const to = r.x + r.w < w - 2 ? r.x + r.w - tile / 2 + 30 : w + tile / 2;
        for (let x = from, i = 0; x <= Math.max(from, to); x += tile * 0.78, i += 1) {
          if (inside(r, x, bottom + 10)) continue;
          this.edgePiece('borde_inferior', x, bottom - 30, 0.8, [0.5, 0]).setFlipX(i % 2 === 1).setDepth(DEPTH.ROCK + 0.32);
        }
      }
      for (let x = Math.max(r.x, 0) + 90, i = k; x < Math.min(r.x + r.w, w) - 60; x += 240 + ((i * 53) % 70), i += 1) {
        const name = HANGING[i % HANGING.length];
        if (!hasKit(this, name) || inside(r, x, bottom + 10)) continue;
        this.edgePiece(name, x, bottom - 18, 0.42 + ((i * 7) % 3) * 0.06, [0.5, 0]).setFlipX(i % 2 === 0);
      }
    });
  }

  /** Adornos del montaje del autor (la pista de los montañistas, el mechón de Killa…). */
  placeDecor() {
    const handled = /^(barrera_atajo|nudo_atajo|rompible_|recogible_|fogata|fuego)/;
    for (const o of this.art.objects) {
      if (handled.test(o.id)) continue;
      this.fitImage(kitKey(o.archivo.replace(/^kit\/|\.png$/g, '')), o.rect).setDepth(DEPTH.ROCK + 0.7);
    }
  }

  /**
   * Una imagen dentro de un rectángulo del montaje, sin estirarla: escalada por el lado largo
   * del rectángulo y apoyada en su base, centrada.
   */
  fitImage(key, [x, y, rw, rh], grow = 1) {
    const image = this.add.image(x + rw / 2, y + rh, key).setOrigin(0.5, 1);
    const frame = image.frame;
    image.setScale((rh >= rw ? rh / frame.height : rw / frame.width) * grow);
    return image;
  }

  /** Roca, repisas, trepaderas y agua; y las paredes del borde, salvo en las salidas. */
  buildSolids() {
    const room = this.room;
    this.solids = this.physics.add.staticGroup();
    this.ledges = this.physics.add.staticGroup();
    this.shortcutBlocks = [];
    const g = this.add.graphics().setDepth(DEPTH.ROCK);

    for (const s of room.solids) {
      if (s.shortcut && this.isOpen(s.shortcut)) {
        if (!this.kitArt) this.shortcutArt(s.shortcut, true); // con arte: la raíz abierta
        continue;
      }
      const block = this.addBlock(this.solids, s);
      if (s.shortcut) {
        // La raíz que tapa el atajo: un enredo café, para que se reconozca de los dos lados
        // (con arte, el dibujo de la raíz cerrada).
        // (Con kit de sala, la tapa ya está pintada en su estado: ver showRootState.)
        let roots = this.kitArt ? null : this.shortcutArt(s.shortcut, false);
        if (!roots && !this.kitArt) {
          roots = this.add.graphics().setDepth(DEPTH.ROCK + 1);
          roots.fillStyle(0x6b4a2e, 1).fillRect(s.x, s.y, s.w, s.h);
          roots.lineStyle(6, 0x9c6b3c, 1);
          for (let i = 0; i < 6; i += 1) roots.lineBetween(s.x, s.y + (s.h / 6) * i, s.x + s.w, s.y + (s.h / 6) * (i + 1));
        }
        this.shortcutBlocks.push({ id: s.shortcut, block, roots, rect: s });
        continue;
      }
      if (this.art || this.alta || this.kitArt) continue; // con arte, la roca ya está pintada en la capa del terreno
      g.fillStyle(ROCK, 1).fillRect(s.x, s.y, s.w, s.h);
      g.fillStyle(MOSS, 0.9).fillRect(s.x, s.y, s.w, 8); // el borde de arriba, con musgo
    }
    for (const l of room.ledges ?? []) {
      const block = this.addBlock(this.ledges, { ...l, h: 24 });
      block.body.checkCollision.down = false;
      block.body.checkCollision.left = false;
      block.body.checkCollision.right = false;
      if (this.art || this.alta || this.kitArt) continue; // las raíces están pintadas
      g.fillStyle(0x8a6d4a, 1).fillRect(l.x, l.y, l.w, 24);
      g.fillStyle(MOSS, 0.9).fillRect(l.x, l.y, l.w, 6);
    }
    this.drawClimbs();
    for (const wtr of this.art || this.kitArt ? [] : room.water ?? []) {
      this.add.rectangle(wtr.x + wtr.w / 2, wtr.y + wtr.h / 2, wtr.w, wtr.h, 0x3d7fb0, 0.65).setDepth(DEPTH.LEDGE);
    }
    if (!this.art && !this.alta && !this.kitArt) this.drawSpikes(); // con arte, las espinas están pintadas
    this.buildBorders();
  }

  /**
   * Espinas (raíces espinosas y puntas de roca oscura): oscuras con el filo rojizo, para que se
   * distingan del terreno seguro antes de saltar. Lo que hace daño es justo lo que se ve.
   */
  drawSpikes() {
    const g = this.add.graphics().setDepth(DEPTH.LEDGE + 1);
    for (const s of this.room.spikes ?? []) {
      const base = Math.min(14, s.h * 0.3);
      g.fillStyle(0x24182a, 1).fillRect(s.x, s.y + s.h - base, s.w, base);
      const n = Math.max(1, Math.round(s.w / 26));
      const tw = s.w / n;
      for (let i = 0; i < n; i += 1) {
        const x = s.x + i * tw;
        const tip = s.y + (i % 2 ? 6 : 0);
        g.fillStyle(0x2e1f33, 1).fillTriangle(x, s.y + s.h - base, x + tw / 2, tip, x + tw, s.y + s.h - base);
        g.lineStyle(3, 0xc4475a, 0.95).strokeTriangle(x, s.y + s.h - base, x + tw / 2, tip, x + tw, s.y + s.h - base);
      }
    }
  }

  /** Kits de las salas 12 y 06: la raíz del atajo pintada recogida (cerrado) o bajada (abierto). */
  showRootState() {
    const e = this.kitArt?.estados;
    if (!e || (!e.bajada.length && !e.recogida.length)) return;
    const ids = [...(this.room.knots ?? []).map((kn) => kn.shortcut), ...this.room.solids.filter((s) => s.shortcut).map((s) => s.shortcut)];
    const open = ids.some((id) => this.isOpen(id));
    for (const img of e.bajada) img.setVisible(open);
    for (const img of e.recogida) img.setVisible(!open);
  }

  /** El dibujo de la raíz de un atajo (cerrada o abierta) según el montaje de la sala; o null. */
  shortcutArt(id, open) {
    // Kit «Quebrada alta»: la columna de raíces (cerrada o abierta) junto al borde, y cerrada,
    // la raíz enroscada del kit al pie.
    if (this.alta) {
      const r = this.room.solids.find((s) => s.shortcut === id);
      const key = kitKey(open ? 'atajo_abierto' : 'atajo_cerrado');
      if (!r || !this.textures.exists(key)) return null;
      // (Hundida en el sendero: el dibujo está en perspectiva y apoyada en su línea quedaba en el aire.)
      const col = this.add.image(r.x + r.w / 2, r.y + r.h + 26, key).setOrigin(0.5, 1).setDepth(DEPTH.LEDGE + 0.6);
      col.setScale((r.h + 80) / col.height);
      if (!open && this.textures.exists(altaKey('raiz_atajo'))) {
        const curl = this.add.image(r.x + r.w / 2 + (r.x < 100 ? 70 : -70), r.y + r.h + 30, altaKey('raiz_atajo')).setOrigin(0.5, 1).setScale(0.6).setFlipX(r.x < 100).setDepth(DEPTH.LEDGE + 0.65);
        col.once('destroy', () => curl.destroy()); // se va junto con la columna al abrir el atajo
      }
      return col;
    }
    const o = this.art?.objects.find((x) => x.id === 'barrera_atajo');
    const file = o && (open ? o.estadoAlterno : o.archivo);
    if (!file) return null;
    const key = kitKey(file.replace(/^kit\/|\.png$/g, ''));
    if (!this.textures.exists(key)) return null;
    const [x, y, rw, rh] = o.rect;
    const vertical = rh >= rw;
    const image = vertical ? this.fitImage(key, o.rect, 1.04) : this.fitImage(key, [x - rw * 0.05, y, rw * 1.1, rh]);
    return image.setDepth(DEPTH.LEDGE + 0.6);
  }

  addBlock(group, { x, y, w, h }) {
    const block = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    group.add(block);
    return block;
  }

  drawClimbs() {
    this.climbGraphics?.destroy();
    if (this.art || this.alta || this.kitArt) return; // con arte, la pared del hoyo se ve pintada
    const g = this.add.graphics().setDepth(DEPTH.LEDGE);
    for (const c of this.activeClimbs()) {
      // Raíces colgantes: rayas verdes a lo largo de la pared que se trepa.
      const x = c.side > 0 ? c.x + c.w - 14 : c.x + 4;
      g.fillStyle(0x6a9a5a, 0.85);
      for (let y = Math.max(c.y, 0); y < c.y + c.h; y += 36) g.fillRect(x, y, 10, 24);
    }
    this.climbGraphics = g;
  }

  /** Paredes invisibles fuera de la sala, con los huecos de las salidas. */
  buildBorders() {
    const { w, h, exits } = this.room;
    const T = 200;
    const gaps = (side) => exits.filter((e) => e.side === side).map((e) => [e.from, e.to]);
    const segments = (from, to, holes) => {
      const out = [];
      let start = from;
      for (const [a, b] of holes.sort((p, q) => p[0] - q[0])) {
        if (a > start) out.push([start, a]);
        start = Math.max(start, b);
      }
      if (start < to) out.push([start, to]);
      return out;
    };
    for (const [a, b] of segments(-800, h + 800, gaps('left'))) this.addBlock(this.solids, { x: -T, y: a, w: T, h: b - a });
    for (const [a, b] of segments(-800, h + 800, gaps('right'))) this.addBlock(this.solids, { x: w, y: a, w: T, h: b - a });
    for (const [a, b] of segments(-T, w + T, gaps('top'))) this.addBlock(this.solids, { x: a, y: -T - 400, w: b - a, h: T });
    for (const [a, b] of segments(-T, w + T, gaps('bottom'))) this.addBlock(this.solids, { x: a, y: h, w: b - a, h: T });
  }

  /** Las notas del boceto y las flechas de cada salida. */
  drawLabels() {
    if (this.art || this.alta || this.kitArt) return; // las notas del boceto son de la prueba con bloques
    const room = this.room;
    const style = textStyle({ fontSize: '30px', fontStyle: 'italic', color: CSS.CREAM, align: 'center' });
    for (const l of room.labels ?? []) {
      this.add.text(l.x, l.y, l.text, style).setOrigin(0.5, 1).setAlpha(0.75).setShadow(...TEXT_SHADOW).setDepth(DEPTH.LABEL);
    }
    for (const e of room.exits) {
      const target = ROOMS[e.room];
      const arrow = { left: '←', right: '→', top: '↑', bottom: '↓' }[e.side];
      const text = `${arrow} ${e.room} · ${target.name}${e.oneWay ? ' (sin vuelta)' : ''}`;
      const mid = (e.from + e.to) / 2;
      const pos = {
        left: [40, e.to - 150, 0],
        right: [room.w - 40, e.to - 150, 1],
        top: [mid, 60, 0.5],
        bottom: [mid, room.h - 40, 0.5],
      }[e.side];
      this.add
        .text(pos[0], pos[1], text, textStyle({ fontSize: '28px', fontStyle: 'bold', color: CSS.GOLD }))
        .setOrigin(pos[2], 1)
        .setShadow(...TEXT_SHADOW)
        .setDepth(DEPTH.LABEL);
    }
  }

  /** La cortina de agua cae DELANTE de Inti (sala 12). */
  drawCurtain() {
    const c = this.room.curtain;
    if (!c || this.art || this.alta || this.kitArt) return; // con arte, la cortina es una capa (delante de Inti)
    const water = this.add.rectangle(c.x + c.w / 2, c.y + c.h / 2, c.w, c.h, 0x9fd0ff, 0.38).setDepth(DEPTH.CURTAIN);
    this.tweens.add({ targets: water, alpha: 0.5, duration: 700, yoyo: true, repeat: -1 });
  }

  // ---------------------------------------------------------------- repisas

  /** Una repisa sostiene si se cae sobre ella desde arriba y no se está bajando. */
  ledgeHolds(who, ledge) {
    if (who === this.player && this.time.now < this.dropUntil) return false;
    return who.body.velocity.y >= 0 && who.body.bottom <= ledge.body.top + 18;
  }

  updateDrop(dt) {
    const p = this.player;
    const onFloor = p.body.blocked.down || p.body.touching.down;
    if (onFloor && p.controls.isDown('down') && !p.climbing) {
      this.dropTime += dt;
      if (this.dropTime >= DROP_HOLD) {
        this.dropUntil = this.time.now + 280;
        this.dropTime = 0;
      }
    } else this.dropTime = 0;
  }

  // ---------------------------------------------------------------- atajos

  createKnots() {
    this.knots = (this.room.knots ?? [])
      .filter((k) => !this.isOpen(k.shortcut))
      .map((k) => {
        const knot = this.add.container(k.x, k.y - 40).setDepth(DEPTH.LABEL - 1);
        // Con arte: el nudo de raíz del autor, apoyado en el suelo.
        const drawn = (this.art || this.alta || this.kitArt) && hasKit(this, 'nudo_raiz');
        const mark = drawn ? this.add.image(0, 44, kitKey('nudo_raiz')).setOrigin(0.5, 1) : this.add.circle(0, 0, 34, 0x6b4a2e).setStrokeStyle(6, 0x9c6b3c);
        if (drawn) mark.setScale(104 / mark.width);
        if (this.kitArt) mark.setVisible(false); // la raíz está pintada en el kit de la sala
        knot.add(mark);
        knot.add(this.add.text(0, -60, 'E · Soltar la raíz', textStyle({ fontSize: '28px', color: CSS.GOLD })).setOrigin(0.5).setShadow(...TEXT_SHADOW));
        if (drawn) knot.setDepth(DEPTH.LEDGE + 0.8); // el nudo va con el mundo (el aviso igual se lee)
        knot.list[1].setVisible(false);
        return { ...k, knot };
      });
  }

  updateKnots() {
    const p = this.player;
    for (const k of this.knots) {
      if (!k.knot.active) continue;
      const near = Math.abs(p.x - k.x) < 130 && Math.abs(p.body.bottom - k.y) < 160;
      k.knot.list[1].setVisible(near);
      if (near && p.controls.justPressed('action')) this.openShortcut(k);
    }
    // Del otro lado: la raíz está enredada y no se suelta desde aquí.
    for (const s of this.shortcutBlocks) {
      if (SHORTCUTS[s.id].opensFrom === this.roomId || !s.block.active) continue;
      const r = s.rect;
      const near = p.body.right > r.x - 60 && p.body.left < r.x + r.w + 60 && p.body.bottom > r.y - 40 && p.body.top < r.y + r.h + 40;
      if (near && !this.warnedKnot) {
        this.warnedKnot = true;
        this.toast('Raíces enredadas: no se sueltan desde este lado');
        this.time.delayedCall(4000, () => (this.warnedKnot = false));
      }
    }
  }

  openShortcut(k) {
    Sonido.efecto('atajo');
    this.state.shortcuts.push(k.shortcut);
    saveState(this.state);
    this.showRootState();
    k.knot.destroy();
    for (const s of this.shortcutBlocks.filter((b) => b.id === k.shortcut)) {
      s.block.destroy();
      if (s.roots) this.tweens.add({ targets: s.roots, alpha: 0, y: s.roots.y + 40, duration: 600, onComplete: () => s.roots.destroy() });
      const open = this.kitArt ? null : this.shortcutArt(s.id, true);
      if (open) this.tweens.add({ targets: open, alpha: { from: 0, to: 1 }, duration: 600 });
    }
    this.player.climbZones = this.activeClimbs();
    this.drawClimbs();
    this.cameras.main.shake(180, 0.004);
    this.toast(`${SHORTCUTS[k.shortcut].name}: se abrió un atajo`);
  }

  // ---------------------------------------------------------------- salidas

  /** ¿Inti salió por algún borde? Por una salida, pasa a la sala vecina. */
  updateExits() {
    const p = this.player;
    // (Montado, Inti no tiene cuerpo propio: cuenta el de Wayra.)
    const b = p.riding ? p.riding.body : p.body;
    const x = (p.riding ?? p).x;
    // Montado, la salida se toma un poco antes del borde: al galope, pasado el borde ya no hay
    // suelo y la llama caería antes de cambiar de sala.
    const m = p.riding ? -30 : 20;
    const low = p.riding ? 400 : 40; // (y si al galope ya empezó a caer, igual cuenta)
    const { w, h } = this.room;
    // Túneles: la salida se toma al entrar a la cueva (`at`), antes de llegar a la roca del borde.
    const cave = !p.climbing && this.room.exits.find((e) => e.at && ((e.side === 'right' && x > e.at) || (e.side === 'left' && x < e.at)) && b.bottom >= e.from - 20 && b.bottom <= e.to + 40);
    if (cave && !(cave.shortcut && !this.isOpen(cave.shortcut))) {
      this.goTo(cave.room, cave.entry, false);
      return;
    }
    const out = x < -m || x > w + m || b.bottom < 0 || b.top > h;
    if (!out) return;
    const exit = this.room.exits.find((e) => {
      if (e.shortcut && !this.isOpen(e.shortcut)) return false;
      if (e.side === 'left') return x < -m && b.bottom >= e.from - 20 && b.bottom <= e.to + low;
      if (e.side === 'right') return x > w + m && b.bottom >= e.from - 20 && b.bottom <= e.to + low;
      if (e.side === 'top') return b.bottom < 0 && x >= e.from - 40 && x <= e.to + 40;
      return b.top > h && x >= e.from - 40 && x <= e.to + 40;
    });
    if (exit) this.goTo(exit.room, exit.entry, exit.side === 'top');
    else b.reset(this.lastSafe.x, this.lastSafe.y - 1); // se salió por donde no hay salida
  }

  goTo(roomId, entry, climbIn = false) {
    if (this.leaving) return;
    this.leaving = true;
    this.player.setEnabled(false);
    this.player.body.setVelocity(0, 0);
    const conWayra = this.wayra && ROOMS[roomId]?.wayra && (this.player.riding || Math.abs(this.wayra.x - this.player.x) < 600);
    this.state.wayra = conWayra ? { montada: Boolean(this.player.riding) } : null;
    this.state.room = roomId;
    this.state.entry = entry;
    this.state.life = this.health.life;
    this.state.piedras = this.inventory.piedras;
    saveState(this.state);
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ room: roomId, entry, from: this.roomId, climbIn }));
  }

  // ---------------------------------------------------------------- agua y suelo firme

  updateWater() {
    const p = this.player;
    const b = p.body;
    const inWater = (this.room.water ?? []).some((r) => b.right > r.x && b.left < r.x + r.w && b.bottom > r.y + 10 && b.top < r.y + r.h);
    if (inWater) {
      const pool = this.room.water.find((r) => b.right > r.x && b.left < r.x + r.w);
      this.splash(p.x, pool ? pool.y + 6 : b.bottom);
      Sonido.efecto('agua');
      b.reset(this.lastSafe.x, this.lastSafe.y - 1);
      this.tweens.add({ targets: p, alpha: 0.4, duration: 90, yoyo: true, repeat: 3, onComplete: () => p.setAlpha(1) });
      if (!this.warnedWater) {
        this.warnedWater = true;
        this.toast('Inti se mojó: salta de piedra en piedra');
      }
      return;
    }
    // Espinas: quitan un ovillo y devuelven a Inti a la última orilla segura (como en Hollow Knight).
    const onSpikes = (this.room.spikes ?? []).some((r) => b.right > r.x + 6 && b.left < r.x + r.w - 6 && b.bottom > r.y + 8 && b.top < r.y + r.h);
    if (onSpikes && !this.fainting) {
      this.health.invulnerableUntil = 0; // las espinas siempre duelen, aunque acabe de recibir un golpe
      this.health.hurt(this.time.now, 'espinas');
      this.cameras.main.shake(160, 0.006);
      if (this.fainting || this.health.life <= 0) return;
      // Reaparece un poco más atrás del borde (lejos de las espinas) y queda quieto un instante,
      // para que una tecla mantenida no lo vuelva a tirar.
      const spike = (this.room.spikes ?? []).find((r) => b.right > r.x && b.left < r.x + r.w);
      const away = spike ? Math.sign(this.lastSafe.x - (spike.x + spike.w / 2)) || 1 : 0;
      b.reset(this.lastSafe.x + away * 40, this.lastSafe.y - 1);
      p.setEnabled(false);
      this.time.delayedCall(350, () => !this.leaving && p.setEnabled(true));
      this.tweens.add({ targets: p, alpha: 0.35, duration: 90, yoyo: true, repeat: 4, onComplete: () => p.setAlpha(1) });
      return;
    }
    if (b.blocked.down || b.touching.down) this.lastSafe = { x: p.x, y: b.bottom };
    // Yana: si se queda atrás o cae fuera, aparece junto a Inti.
    const y = this.yana;
    if (y?.body?.enable && !y.waiting && (y.body.top > this.room.h || Math.abs(y.x - p.x) > 1400 || Math.abs(y.body.bottom - b.bottom) > 700)) y.appearNear(p);
  }

  /** Salpicón al caer al agua (como en el nivel 0): gotas que saltan y un anillo en la superficie. */
  splash(x, y) {
    const drops = this.add.particles(x, y, radialTexture(this, 'gota', 7, 0xcfe8ff, 1), {
      speedX: { min: -220, max: 220 },
      speedY: { min: -520, max: -220 },
      gravityY: 1400,
      lifespan: 700,
      scale: { start: 1, end: 0.4 },
      emitting: false,
    });
    drops.setDepth(DEPTH.PLAYER + 1);
    drops.explode(22);
    const ring = this.add.ellipse(x, y + 4, 50, 14).setStrokeStyle(4, 0xeaf6ff, 0.9).setDepth(DEPTH.PLAYER + 1);
    this.tweens.add({ targets: ring, scaleX: 4, scaleY: 2, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
    this.time.delayedCall(900, () => drops.destroy());
  }

  // ---------------------------------------------------------------- lo que pasa en la sala

  createEvent() {
    const event = this.room.event;
    this.escena = null;
    this.bestiaAt = this.time.now + 600; // (la escena de la sala 14 empieza al entrar)
    if (event === 'bestia' && !this.state.seen.includes('bestia') && hasBestiaArt()) {
      // Con los cuadros del autor: los dos caminantes, Killa y la Bestia roja (systems/EscenaBestia.js).
      this.escena = new EscenaBestia(this, { x: 3000, groundY: 825, exitX: this.room.w + 700, depth: DEPTH.PLAYER - 2 });
      return;
    }
    if (event === 'bestia' && !this.state.seen.includes('bestia')) {
      // Sin los cuadros: la escena con bloques: la escena de la Bestia con bloques (los dos monstruos, Killa y la Bestia roja).
      this.bestia = this.add.container(2900, 860).setDepth(DEPTH.PLAYER - 2);
      this.bestia.add(this.add.rectangle(0, -110, 460, 220, 0xb3261e).setStrokeStyle(6, 0x3a0e0b));
      this.bestia.add(this.add.circle(200, -120, 18, 0xfff2a8).setVisible(false));
      this.bestia.add(this.add.text(0, -250, 'LA BESTIA (provisional)', textStyle({ fontSize: '30px', color: CSS.CREAM })).setOrigin(0.5));
      this.figures = [2500, 2620].map((x) => this.add.rectangle(x, 860 - 110, 60, 220, 0x8f8aa0).setDepth(DEPTH.PLAYER - 2));
    }
  }

  updateEvent() {
    const p = this.player;
    // Apenas se entra a la sala (medio segundo, con Inti ya en el suelo): la escena de la Bestia.
    const ready = this.time.now > (this.bestiaAt ?? Infinity) && (p.body.blocked.down || p.body.touching.down);
    if (this.escena && !this.bestiaStarted && ready) {
      this.bestiaStarted = true;
      this.state.seen.push('bestia');
      saveState(this.state);
      // Inti se queda mirando: la cámara muestra el recodo y vuelve a él al terminar.
      p.setEnabled(false);
      p.body.setVelocityX(0);
      const camera = this.cameras.main;
      camera.stopFollow();
      camera.pan(2450, camera.midPoint.y, 1200, 'Sine.easeInOut');
      Sonido.musica('escena');
      this.time.delayedCall(2600, () => Sonido.efecto('rugido'));
      this.escena.play(() => {
        Sonido.musica(this.musicaSala);
        this.toast('Se tragó a mi ñaña… Yana, vamos a buscar a la Bestia.', 3500);
        this.time.delayedCall(3800, () => this.avisoWayra());
        camera.pan(p.x, camera.midPoint.y, 900, 'Sine.easeInOut', false, (_c, progress) => {
          if (progress < 1) return;
          camera.startFollow(p, true, 0.12, 0.12, 0, 60);
          p.setEnabled(true);
        });
      });
    }
    if (this.bestia && !this.bestiaStarted && ready) {
      this.bestiaStarted = true;
      this.state.seen.push('bestia');
      saveState(this.state);
      this.toast('Los monstruos suben a Killa a la Bestia… (escena provisional)', 3500);
      this.tweens.add({ targets: this.figures, x: 2860, alpha: 0, delay: 1200, duration: 1200 });
      this.time.delayedCall(2600, () => {
        if (!this.bestia?.active || this.leaving) return; // Inti ya salió de la sala
        this.bestia.list[1].setVisible(true); // se le encienden los ojos
        this.cameras.main.shake(400, 0.006);
      });
      this.tweens.add({ targets: this.bestia, x: this.room.w + 600, delay: 3400, duration: 2200, ease: 'Quad.easeIn' });
    }
    if (this.room.event === 'fin' && !this.finished && p.x > 3400) {
      this.finished = true;
      this.toast('«Yana… vamos a buscar a la Bestia.»', 3200);
      this.player.setEnabled(false);
      this.wayra?.setEnabled?.(false);
      saveState(this.state);
      // Fin de la beta: los créditos, como en el cine (escena Creditos).
      this.time.delayedCall(3400, () => {
        this.cameras.main.fadeOut(1400, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
          this.scene.stop('UI');
          this.scene.start('Creditos');
        });
      });
    }
  }

  // ---------------------------------------------------------------- interfaz

  createHud() {
    const row = ROWS[this.room.map.row] ?? '';
    this.add
      .text(GAME_WIDTH / 2, 36, `${this.roomId} · ${this.room.name}`, textStyle({ fontFamily: FONT.TITLE, fontSize: '44px', color: CSS.CREAM }))
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.HUD);
    this.add
      .text(GAME_WIDTH / 2, 92, `Capítulo 1 · La Bestia · ${row}${this.art || this.alta || this.kitArt ? '' : ' · prueba con bloques'}`, textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.GOLD }))
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.HUD);
    this.add
      .text(GAME_WIDTH - 50, GAME_HEIGHT - 36, 'A D  Caminar    Shift  Correr    Espacio  Saltar    W  Trepar    S  Agacharse / bajar\nJ  Azadón    S+J  Espantar    K  Piedra    1–4  Yana    E  Raíz / fogata    Tab  Mapa    Esc  Menú', textStyle({ fontSize: '24px', color: CSS.CREAM, align: 'right' }))
      .setOrigin(1, 1)
      .setAlpha(0.8)
      .setScrollFactor(0)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.HUD);
    this.toastText = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 200, '', textStyle({ fontSize: '32px', fontStyle: 'italic', color: CSS.CREAM, align: 'center', wordWrap: { width: 1500 } }))
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.HUD)
      .setAlpha(0);
  }

  toast(text, ms = 2400) {
    this.toastText.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.toastText);
    this.tweens.add({ targets: this.toastText, alpha: 0, delay: ms, duration: 500 });
  }

  /** El mapa (Tab): solo las salas visitadas, en su lugar de la quebrada, como en Hollow Knight. */
  toggleMap() {
    this.mapOpen = !this.mapOpen;
    this.player.setEnabled(!this.mapOpen);
    if (this.mapOpen) this.physics.world.pause();
    else this.physics.world.resume();
    this.mapLayer?.destroy();
    this.mapLayer = null;
    if (!this.mapOpen) return;

    const layer = this.add.container(0, 0).setScrollFactor(0).setDepth(DEPTH.MAP);
    this.mapLayer = layer;
    layer.add(this.add.rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, COLOR.INK, 0.92));
    layer.add(this.add.text(GAME_WIDTH / 2, 70, 'La quebrada', textStyle({ fontFamily: FONT.TITLE, fontSize: '64px', color: CSS.CREAM })).setOrigin(0.5, 0));
    const cellW = 330;
    const cellH = 130;
    const gapX = 60;
    const gapY = 50;
    const left = 380;
    const top = 210;
    const pos = (id) => {
      const { col, row } = ROOMS[id].map;
      return { x: left + col * (cellW + gapX), y: top + row * (cellH + gapY) };
    };
    ROWS.forEach((name, row) => {
      layer.add(this.add.text(left - 40, top + row * (cellH + gapY) + cellH / 2, name, textStyle({ fontSize: '26px', color: CSS.GOLD })).setOrigin(1, 0.5));
    });
    const g = this.add.graphics();
    layer.add(g);
    const visited = new Set(this.state.visited);
    // Caminos entre salas visitadas (punteados si el atajo sigue cerrado).
    for (const id of visited) {
      for (const e of ROOMS[id].exits) {
        if (!visited.has(e.room) || e.room < id) continue;
        const a = pos(id);
        const b = pos(e.room);
        const closed = e.shortcut && !this.isOpen(e.shortcut);
        g.lineStyle(6, closed ? 0x9a7fb8 : 0x8fc7b8, closed ? 0.5 : 0.9);
        g.lineBetween(a.x + cellW / 2, a.y + cellH / 2, b.x + cellW / 2, b.y + cellH / 2);
      }
    }
    for (const id of visited) {
      const p = pos(id);
      const current = id === this.roomId;
      g.fillStyle(0x2f2944, 1).fillRoundedRect(p.x, p.y, cellW, cellH, 18);
      g.lineStyle(current ? 6 : 3, current ? COLOR.GOLD : 0xcdbfa0, 1).strokeRoundedRect(p.x, p.y, cellW, cellH, 18);
      layer.add(this.add.text(p.x + 20, p.y + 14, id, textStyle({ fontSize: '26px', color: CSS.GOLD })));
      layer.add(this.add.text(p.x + cellW / 2, p.y + cellH / 2 + 12, ROOMS[id].name, textStyle({ fontSize: '28px', color: CSS.CREAM, align: 'center', wordWrap: { width: cellW - 30 } })).setOrigin(0.5));
      if (current) layer.add(this.add.text(p.x + cellW - 20, p.y + 14, 'Inti', textStyle({ fontSize: '24px', fontStyle: 'italic', color: CSS.GOLD })).setOrigin(1, 0));
      // La fogata: una llamita en la esquina (y un anillo si es donde Inti despierta).
      if (ROOMS[id].fogata) {
        g.fillStyle(0xffa64d, 1).fillTriangle(p.x + 30, p.y + cellH - 18, p.x + 42, p.y + cellH - 46, p.x + 54, p.y + cellH - 18);
        if (this.state.fogata?.room === id) g.lineStyle(3, 0xffa64d, 1).strokeCircle(p.x + 42, p.y + cellH - 30, 22);
      }
    }
    layer.add(this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 70, `Salas visitadas: ${visited.size} de ${Object.keys(ROOMS).length}    ·    Tab: cerrar`, textStyle({ fontSize: '28px', color: CSS.CREAM })).setOrigin(0.5));
  }

  // ---------------------------------------------------------------- cada fotograma

  update(_time, deltaMs) {
    const dt = deltaMs / 1000;
    this.updateSound();
    this.updateWayra();
    this.luz?.update(dt, { inti: this.player.riding ?? this.player, fogata: this.room.fogata });
    this.updateRefuerzos();
    const c = this.player.controls;
    if (c.justPressed('book')) this.toggleMap();
    if (!this.mapOpen && !this.leaving && c.justPressed('bag')) {
      this.openBag();
      return;
    }
    if (this.mapOpen) {
      if (c.justPressed('pause')) this.toggleMap();
      return;
    }
    if (c.justPressed('pause')) {
      this.scene.start('Menu');
      return;
    }
    if (this.leaving || this.finished) return;
    this.updateDrop(dt);
    this.updateSlide();
    this.updateOrders();
    this.combat.update(dt);
    this.enemies.update(dt);
    this.updateKnots();
    this.updateFogata();
    this.updatePickups();
    this.updateArena();
    this.updateWater();
    this.updateEvent();
    this.updateExits();
  }
}
