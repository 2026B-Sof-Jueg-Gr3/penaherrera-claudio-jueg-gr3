import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { FONT, TEXT_SHADOW, textStyle } from '../ui/theme.js';
import Player from '../objects/Player.js';
import Yana from '../objects/Yana.js';
import { preloadCharacters } from '../objects/characterSprites.js';
import { preloadIntiAttacks } from '../objects/intiAttacks.js';
import { preloadSets } from '../objects/spriteSets.js';
import EscenaBestia, { hasBestiaArt } from '../systems/EscenaBestia.js';
import ROOMS, { SHORTCUTS, ROWS, START } from '../data/chapters/quebrada.js';
import Combat from '../systems/Combat.js';
import Enemies from '../systems/Enemies.js';
import Health, { MAX_LIFE } from '../systems/Health.js';
import { loadSave } from '../systems/Save.js';
import { zoneOf } from '../objects/territorio.js';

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

const freshState = () => ({ room: START.room, entry: START.entry, visited: [], shortcuts: [], seen: [], defeated: [], life: MAX_LIFE, piedras: null, fogata: null });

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
    this.roomId = this.state.room;
    this.room = ROOMS[this.roomId];
    if (!this.room.entries[this.state.entry]) this.state.entry = Object.keys(this.room.entries)[0];
    if (!this.state.visited.includes(this.roomId)) this.state.visited.push(this.roomId);
    saveState(this.state);
  }

  preload() {
    preloadCharacters(this);
    preloadIntiAttacks(this);
    // Los tres enemigos del capítulo, la Bestia roja y los dos caminantes (cuadros del autor).
    preloadSets(this, ['sombra_del_pajonal/', 'aleteo_de_la_grieta/', 'rodador_de_piedra/', 'bestia_roja/', 'dos_caminates/']);
  }

  create() {
    const room = this.room;
    this.leaving = false;
    this.mapOpen = false;
    this.dropTime = 0;
    this.dropUntil = 0;
    // La escena se reutiliza de sala en sala: nada de la anterior queda marcado.
    this.finished = false;
    this.bestia = null;
    this.bestiaStarted = false;
    this.warnedKnot = false;
    this.warnedWater = false;
    this.fainting = false;
    this.arenaWalls = null;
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

    const camera = this.cameras.main;
    camera.setBounds(0, 0, room.w, room.h);
    camera.startFollow(this.player, true, 0.12, 0.12, 0, 60);
    camera.setDeadzone(240, 180);
    camera.fadeIn(220, 0, 0, 0);

    this.drawCurtain();
    this.createKnots();
    this.createFogata();
    this.createFight();
    this.drawTerritories();
    this.createHud();
    this.createEvent();
  }

  // ---------------------------------------------------------------- territorios de los enemigos

  /**
   * Prueba con bloques: el territorio de cada enemigo, como en Hollow Knight (un recuadro
   * punteado con su nombre y, en los de suelo, dos topes en los bordes). El enemigo no sale de
   * ahí y solo ataca si Inti entra. Cuando llegue el arte de la sala, esto no se dibuja.
   */
  drawTerritories() {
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
    this.inventory = { azadon: true, piedras: this.state.piedras, lena: 0, comida: 0, plantas: {} };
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
    const g = this.add.graphics().setDepth(DEPTH.LEDGE + 1);
    g.fillStyle(0x6b6478, 1);
    for (const dx of [-46, -24, 0, 24, 46]) g.fillCircle(f.x + dx, f.y - 8, 14); // piedras
    g.fillStyle(0x7a5236, 1).fillRect(f.x - 40, f.y - 24, 80, 10); // leña
    const flame = this.add.circle(f.x, f.y - 40, 26, 0xffa64d, 0.95).setDepth(DEPTH.LEDGE + 2).setBlendMode(Phaser.BlendModes.ADD);
    const glow = this.add.circle(f.x, f.y - 40, 160, 0xffa64d, 0.16).setDepth(DEPTH.LEDGE).setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: flame, scaleY: 1.3, scaleX: 0.85, duration: 260, yoyo: true, repeat: -1 });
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
  }

  /** Sin ovillos: se desmaya y despierta en la última fogata (o en la entrada del capítulo). */
  faint() {
    if (this.fainting) return;
    this.fainting = true;
    this.leaving = true;
    this.player.setEnabled(false);
    this.player.body.setVelocity(0, 0);
    this.toast('Inti se desmaya…', 1800);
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

  // ---------------------------------------------------------------- la arena del jefe

  /** Al acercarse a la Sombra vieja, raíces cierran la sala hasta que huye. */
  updateArena() {
    const arena = this.room.arena;
    if (!arena || this.arenaWalls || this.state.defeated.includes('sombraVieja')) return;
    if (this.player.x < arena.trigger) return;
    this.arenaWalls = arena.walls.map((w) => {
      const block = this.add.rectangle(w.x + w.w / 2, w.y + w.h / 2, w.w, w.h, 0x6b4a2e).setStrokeStyle(6, 0x9c6b3c).setDepth(DEPTH.ROCK + 1);
      this.solids.add(block);
      return block;
    });
    this.cameras.main.shake(300, 0.006);
    this.toast('¡Las raíces cierran el paso! Entre el pasto se encienden dos ojos grandes.', 2600);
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
    return (this.room.climbs ?? []).filter((c) => !c.shortcut || this.isOpen(c.shortcut));
  }

  /** Fondo por altura, con la cuadrícula de pantallas (cada una 1920 × 1080). */
  drawBackground() {
    const { w, h, map } = this.room;
    const g = this.add.graphics().setDepth(DEPTH.BG);
    g.fillStyle(ROW_COLORS[map.row] ?? ROW_COLORS[0], 1);
    g.fillRect(-600, -800, w + 1200, h + 1600);
    g.lineStyle(2, 0xffffff, 0.05);
    for (let x = GAME_WIDTH; x < w; x += GAME_WIDTH) g.lineBetween(x, 0, x, h);
    for (let y = GAME_HEIGHT; y < h; y += GAME_HEIGHT) g.lineBetween(0, y, w, y);
  }

  /** Roca, repisas, trepaderas y agua; y las paredes del borde, salvo en las salidas. */
  buildSolids() {
    const room = this.room;
    this.solids = this.physics.add.staticGroup();
    this.ledges = this.physics.add.staticGroup();
    this.shortcutBlocks = [];
    const g = this.add.graphics().setDepth(DEPTH.ROCK);

    for (const s of room.solids) {
      if (s.shortcut && this.isOpen(s.shortcut)) continue;
      const block = this.addBlock(this.solids, s);
      if (s.shortcut) {
        // La raíz que tapa el atajo: un enredo café, para que se reconozca de los dos lados.
        const roots = this.add.graphics().setDepth(DEPTH.ROCK + 1);
        roots.fillStyle(0x6b4a2e, 1).fillRect(s.x, s.y, s.w, s.h);
        roots.lineStyle(6, 0x9c6b3c, 1);
        for (let i = 0; i < 6; i += 1) roots.lineBetween(s.x, s.y + (s.h / 6) * i, s.x + s.w, s.y + (s.h / 6) * (i + 1));
        this.shortcutBlocks.push({ id: s.shortcut, block, roots, rect: s });
        continue;
      }
      g.fillStyle(ROCK, 1).fillRect(s.x, s.y, s.w, s.h);
      g.fillStyle(MOSS, 0.9).fillRect(s.x, s.y, s.w, 8); // el borde de arriba, con musgo
    }
    for (const l of room.ledges ?? []) {
      const block = this.addBlock(this.ledges, { ...l, h: 24 });
      block.body.checkCollision.down = false;
      block.body.checkCollision.left = false;
      block.body.checkCollision.right = false;
      g.fillStyle(0x8a6d4a, 1).fillRect(l.x, l.y, l.w, 24);
      g.fillStyle(MOSS, 0.9).fillRect(l.x, l.y, l.w, 6);
    }
    this.drawClimbs();
    for (const wtr of room.water ?? []) {
      this.add.rectangle(wtr.x + wtr.w / 2, wtr.y + wtr.h / 2, wtr.w, wtr.h, 0x3d7fb0, 0.65).setDepth(DEPTH.LEDGE);
    }
    this.buildBorders();
  }

  addBlock(group, { x, y, w, h }) {
    const block = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    group.add(block);
    return block;
  }

  drawClimbs() {
    this.climbGraphics?.destroy();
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
    if (!c) return;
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
        knot.add(this.add.circle(0, 0, 34, 0x6b4a2e).setStrokeStyle(6, 0x9c6b3c));
        knot.add(this.add.text(0, -60, 'E · Soltar la raíz', textStyle({ fontSize: '28px', color: CSS.GOLD })).setOrigin(0.5).setShadow(...TEXT_SHADOW));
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
    this.state.shortcuts.push(k.shortcut);
    saveState(this.state);
    k.knot.destroy();
    for (const s of this.shortcutBlocks.filter((b) => b.id === k.shortcut)) {
      s.block.destroy();
      this.tweens.add({ targets: s.roots, alpha: 0, y: 40, duration: 600, onComplete: () => s.roots.destroy() });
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
    const b = p.body;
    const { w, h } = this.room;
    const out = p.x < -20 || p.x > w + 20 || b.bottom < 0 || b.top > h;
    if (!out) return;
    const exit = this.room.exits.find((e) => {
      if (e.shortcut && !this.isOpen(e.shortcut)) return false;
      if (e.side === 'left') return p.x < -20 && b.bottom >= e.from - 20 && b.bottom <= e.to + 40;
      if (e.side === 'right') return p.x > w + 20 && b.bottom >= e.from - 20 && b.bottom <= e.to + 40;
      if (e.side === 'top') return b.bottom < 0 && p.x >= e.from - 40 && p.x <= e.to + 40;
      return b.top > h && p.x >= e.from - 40 && p.x <= e.to + 40;
    });
    if (exit) this.goTo(exit.room, exit.entry);
    else b.reset(this.lastSafe.x, this.lastSafe.y - 1); // se salió por donde no hay salida
  }

  goTo(roomId, entry) {
    if (this.leaving) return;
    this.leaving = true;
    this.player.setEnabled(false);
    this.player.body.setVelocity(0, 0);
    this.state.room = roomId;
    this.state.entry = entry;
    this.state.life = this.health.life;
    this.state.piedras = this.inventory.piedras;
    saveState(this.state);
    this.cameras.main.fadeOut(180, 0, 0, 0);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.restart({ room: roomId, entry }));
  }

  // ---------------------------------------------------------------- agua y suelo firme

  updateWater() {
    const p = this.player;
    const b = p.body;
    const inWater = (this.room.water ?? []).some((r) => b.right > r.x && b.left < r.x + r.w && b.bottom > r.y + 10 && b.top < r.y + r.h);
    if (inWater) {
      b.reset(this.lastSafe.x, this.lastSafe.y - 1);
      this.tweens.add({ targets: p, alpha: 0.4, duration: 90, yoyo: true, repeat: 3, onComplete: () => p.setAlpha(1) });
      if (!this.warnedWater) {
        this.warnedWater = true;
        this.toast('Inti se mojó: salta de piedra en piedra');
      }
      return;
    }
    if (b.blocked.down || b.touching.down) this.lastSafe = { x: p.x, y: b.bottom };
    // Yana: si se queda atrás o cae fuera, aparece junto a Inti.
    const y = this.yana;
    if (y?.body && (y.body.top > this.room.h || Math.abs(y.x - p.x) > 1400 || Math.abs(y.body.bottom - b.bottom) > 700)) y.appearNear(p);
  }

  // ---------------------------------------------------------------- lo que pasa en la sala

  createEvent() {
    const event = this.room.event;
    this.escena = null;
    if (event === 'bestia' && !this.state.seen.includes('bestia') && hasBestiaArt()) {
      // Con los cuadros del autor: los dos caminantes, Killa y la Bestia roja (systems/EscenaBestia.js).
      this.escena = new EscenaBestia(this, { x: 3000, groundY: 860, exitX: this.room.w + 700, depth: DEPTH.PLAYER - 2 });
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
    if (this.escena && !this.bestiaStarted && p.x > 1300) {
      this.bestiaStarted = true;
      this.state.seen.push('bestia');
      saveState(this.state);
      // Inti se queda mirando: la cámara muestra el recodo y vuelve a él al terminar.
      p.setEnabled(false);
      p.body.setVelocityX(0);
      const camera = this.cameras.main;
      camera.stopFollow();
      camera.pan(2450, camera.midPoint.y, 1200, 'Sine.easeInOut');
      this.escena.play(() => {
        this.toast('Se tragó a mi ñaña… Yana, vamos a buscar a la Bestia.', 3500);
        camera.pan(p.x, camera.midPoint.y, 900, 'Sine.easeInOut', false, (_c, progress) => {
          if (progress < 1) return;
          camera.startFollow(p, true, 0.12, 0.12, 0, 60);
          p.setEnabled(true);
        });
      });
    }
    if (this.bestia && !this.bestiaStarted && p.x > 1300) {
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
      this.toast('Fin del capítulo 1 · prueba de salas. «Yana… vamos a buscar a la Bestia.»', 4000);
      this.player.setEnabled(false);
      this.time.delayedCall(4200, () => {
        this.cameras.main.fadeOut(600, 0, 0, 0);
        this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => this.scene.start('Menu'));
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
      .text(GAME_WIDTH / 2, 92, `Capítulo 1 · La Bestia · ${row} · prueba con bloques`, textStyle({ fontSize: '26px', fontStyle: 'italic', color: CSS.GOLD }))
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
    const c = this.player.controls;
    if (c.justPressed('book')) this.toggleMap();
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
    this.updateArena();
    this.updateWater();
    this.updateEvent();
    this.updateExits();
  }
}
