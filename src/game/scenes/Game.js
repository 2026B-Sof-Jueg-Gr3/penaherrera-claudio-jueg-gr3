import Phaser from 'phaser';
import Sonido from '../systems/Sonido.js';
import GuiaObjetivo from '../systems/GuiaObjetivo.js';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_SIZE } from '../config/scale.js';
import { MENU_BINDINGS, PLAYER_BINDINGS } from '../config/controls.js';
import { InputController, DEVICE, DEVICE_KEY } from '../systems/Input.js';
import { FONT, TEXT_SHADOW, textStyle, inkTransition } from '../ui/theme.js';
import { drawSeparator } from '../ui/ornaments.js';
import { preloadLevelArt, buildLevelArt, pieceTexture, sheetTexture, PARALLAX_DEPTH } from '../systems/Parallax.js';
import Lighting, { TIME_NAMES, WEATHER_NAMES } from '../systems/Lighting.js';
import { MOVE } from '../config/movement.js';
import nivel00 from '../data/levels/nivel00.js';
import nivel01 from '../data/levels/nivel01.js';
import { newSave, writeSave } from '../systems/Save.js';
import { createVignette, createLightRays, createFireflies } from '../ui/fireflies.js';
import { radialTexture } from '../ui/textures.js';
import { createOptionList } from '../ui/optionList.js';
import Player from '../objects/Player.js';
import { preloadCharacters } from '../objects/characterSprites.js';
import { preloadIntiAttacks } from '../objects/intiAttacks.js';
import Yana from '../objects/Yana.js';
import Wayra from '../objects/Wayra.js';
import Journey from '../systems/Journey.js';

// Escena de nivel (flujo.md §2). Muestra el tramo del nivel 0 con las ilustraciones del autor
// en capas de profundidad, su título, la pausa, e Inti con su movimiento (Fase 2).
// Recibe { level, fogata }.

const LEVELS = [nivel00, nivel01];
const CX = GAME_WIDTH / 2;
const DEPTH = { HUD: 200, PAUSE: 300 };

// Ayuda de controles arriba a la derecha: a pie, montado y en pausa.
const PAUSE_HINT = {
  [DEVICE.KEYBOARD]: {
    closed:
      'A D  Caminar    Shift  Correr    Espacio  Saltar    W  Trepar    E  Acción / empujar\n' +
      'J  Azadón    S+J  Espantar    K  Piedra    L  Poncho    Q  Mirar bien\n' +
      'R  Wayra    1 Oler · 2 Ladrar · 3 Cavar · 4 Ven  (Yana)    I  Bolso    Esc  Pausa',
    mounted: 'A D  Caminar    Shift  Galopar    Espacio  Salto largo    J  Escupir    R  Bajar    Esc  Pausa',
    open: '↑ ↓  Elegir      Enter  Confirmar      Esc  Seguir',
  },
  [DEVICE.GAMEPAD]: {
    closed:
      'Stick  Caminar    L3  Correr    Ⓐ  Saltar    ↑  Trepar    Ⓑ  Acción / empujar\n' +
      'Ⓧ  Azadón    ↓+Ⓧ  Espantar    RT  Piedra    LB  Poncho    LT  Mirar bien\n' +
      'Ⓨ  Wayra    RB + Stick  Órdenes a Yana    Vista  Bolso    Start  Pausa',
    mounted: 'Stick  Caminar    L3  Galopar    Ⓐ  Salto largo    Ⓧ  Escupir    Ⓨ  Bajar    Start  Pausa',
    open: 'Stick  Elegir      Ⓐ  Confirmar      Ⓑ  Seguir',
  },
};

export default class Game extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    this.level = data?.level ?? 0;
    this.fogata = data?.fogata ?? null;
    this.levelData = LEVELS[this.level] ?? nivel00;
    this.debug = data?.debug ?? null;
    this.startData = { level: this.level, continue: Boolean(data?.continue), fromFaint: Boolean(data?.fromFaint) };
  }

  create() {
    Sonido.attach(this);
    Sonido.musica('explora');
    Sonido.ambiente({ viento: 0.7 });
    this.paused = false;
    this.busy = true;
    // La escena se reutiliza entre partidas: lo de la vez anterior no debe quedar marcado
    // (si no, al pasar las raíces por segunda vez el nivel no termina ni sale la narrativa).
    this.ending = false;
    this.controls = new InputController(this, { ...MENU_BINDINGS, pause: PLAYER_BINDINGS.pause, bag: PLAYER_BINDINGS.bag });

    this.createWorld();
    this.journey = new Journey(this, this.startData); // Fase 5: recoger, fogatas, supervivencia…
    // Triángulo que señala dónde ir y qué hacer en la tarea pendiente (systems/GuiaObjetivo.js).
    this.guia = new GuiaObjetivo(this);
    this.lighting.refresh(); // los objetos del viaje también se tiñen con la hora
    if (this.debug?.x) this.player.body.reset(this.debug.x, this.levelData.groundY - 1);
    this.createHud();
    this.createPauseMenu();
    this.scene.launch('UI', { gameScene: this });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop('UI'));

    this.registry.events.on(`changedata-${DEVICE_KEY}`, this.updateHint, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${DEVICE_KEY}`, this.updateHint, this);
    });

    inkTransition(this, {
      mode: 'reveal',
      duration: 1000,
      onDone: () => {
        this.busy = false;
        this.showChapterTitle();
        // Fase 7: la historia del día empieza cuando se va el título del capítulo.
        this.time.delayedCall(4900, () => this.story?.start());
      },
    });
  }

  /**
   * Conversación (escena Talk) encima del juego, que queda en pausa. `onDone` se llama al
   * terminar, con el juego ya reanudado.
   */
  startTalk(lines, onDone) {
    if (this.chapterTitle) {
      this.chapterTitle.destroy();
      this.chapterTitle = null;
    }
    this.scene.launch('Talk', { gameScene: this, lines, onDone });
    this.scene.bringToTop('Talk');
    this.scene.pause();
  }

  /**
   * Termina el nivel (`levelData.after`): guarda la partida del nivel siguiente (con lo que Inti
   * lleva) y pasa a la narrativa, al nivel, o, si aún no existe, a «Continuará» y al menú.
   */
  endLevel() {
    if (this.ending) return;
    this.ending = true;
    const after = this.levelData.after ?? {};
    const next = after.level !== undefined && LEVELS[after.level] ? after.level : null;
    if (next !== null) {
      const save = newSave(next);
      save.inventory = { ...save.inventory, ...after.inventory, plantas: { ...after.inventory?.plantas } };
      writeSave(save);
    }
    this.paused = true;
    this.physics.world.pause();
    this.player.setEnabled(false);
    const go = (key, data) => inkTransition(this, { mode: 'cover', duration: 1000, onDone: () => this.scene.start(key, data) });
    if (next !== null && after.story) go('Intro', { story: after.story });
    else if (next !== null) go('Game', { level: next, continue: true });
    else this.showBanner(after.banner ?? 'Continuará…', () => go('Menu', {}));
  }

  /** Título breve (p. ej. "Día 1 · La chacra"): aparece arriba y se va; luego `then`. */
  showBanner(text, then) {
    const group = this.add.container(0, 0).setDepth(DEPTH.HUD).setAlpha(0).setScrollFactor(0);
    const lines = this.add.graphics();
    drawSeparator(lines, CX, 300, 170);
    group.add([
      lines,
      this.add
        .text(CX, 230, text, textStyle({ fontFamily: FONT.TITLE, fontSize: '64px', color: CSS.CREAM }))
        .setOrigin(0.5)
        .setShadow(0, 4, CSS.INK, 12, false, true),
    ]);
    this.tweens.chain({
      targets: group,
      tweens: [
        { alpha: 1, duration: 900, ease: 'Sine.easeOut' },
        { alpha: 1, duration: 1600 },
        { alpha: 0, duration: 900, ease: 'Sine.easeIn' },
      ],
      onComplete: () => {
        group.destroy();
        then?.();
      },
    });
  }

  // ---------------------------------------------------------------- mundo

  preload() {
    preloadLevelArt(this, this.levelData);
    preloadCharacters(this); // Fase 6: sprites animados de Inti, Yana y Wayra
    preloadIntiAttacks(this); // los golpes del azadón en ocho direcciones
  }

  createWorld() {
    // Ilustraciones del autor en capas de profundidad (docs/arte/encargo_nivel00.md).
    this.art = buildLevelArt(this, this.levelData);
    this.cameras.main.setBounds(0, 0, this.levelData.width, GAME_HEIGHT);

    // Luz de la mañana: rayos de sol que entran desde la izquierda y polvo que flota en ellos.
    this.sunRays = createLightRays(this, { x: 260, y: -80, angle: 62, count: 4, color: COLOR.GOLD, depth: PARALLAX_DEPTH.ATMOSPHERE });
    this.sunRays.forEach((ray) => ray.setScrollFactor(0.3, 1));
    createFireflies(this, {
      count: 9,
      zones: [[0.05, 0.95]],
      topY: GAME_HEIGHT * 0.35,
      depth: PARALLAX_DEPTH.ATMOSPHERE,
    }).forEach((mote) => mote.setScrollFactor(0.9, 1));

    createVignette(this, { strength: 0.5, depth: PARALLAX_DEPTH.ATMOSPHERE + 1 }).setScrollFactor(0);

    this.createSolidsAndPlayer();
    this.createLighting();
  }

  /** Día, noche y clima sobre el mismo nivel (Fase 4). F3 cambia la hora y F4 el clima (prueba). */
  createLighting() {
    const level = this.levelData;
    const skies = { dia: sheetTexture(level, 'cieloDia') };
    for (const [time, sheet] of Object.entries(level.lighting?.skies ?? {})) skies[time] = sheetTexture(level, sheet);
    this.lighting = new Lighting(this, level, {
      sky: skies,
      characters: [this.player, this.yana, this.wayra].filter(Boolean),
    });
    if (this.debug?.time) this.lighting.setTime(this.debug.time, 0);
    if (this.debug?.weather) this.lighting.setWeather(this.debug.weather, 0);
    const showSun = () => this.sunRays.forEach((ray) => ray.setVisible(this.lighting.time === 'dia' && this.lighting.weather === 'despejado'));
    showSun();

    const cycle = (list, current) => list[(list.indexOf(current) + 1) % list.length];
    this.input.keyboard.on('keydown-F3', () => {
      this.lighting.setTime(cycle(TIME_NAMES, this.lighting.time));
      showSun();
      this.showDebugNote(`Hora: ${this.lighting.time}`);
    });
    this.input.keyboard.on('keydown-F4', () => {
      this.lighting.setWeather(cycle(WEATHER_NAMES, this.lighting.weather));
      showSun();
      this.showDebugNote(`Clima: ${this.lighting.weather}`);
    });
  }

  /** Nota breve arriba a la izquierda (solo para las teclas de prueba). */
  showDebugNote(text) {
    if (!this.debugNote) {
      this.debugNote = this.add
        .text(50, 40, '', textStyle({ fontSize: '28px', fontStyle: 'italic' }))
        .setScrollFactor(0)
        .setShadow(...TEXT_SHADOW)
        .setDepth(DEPTH.HUD);
    }
    this.debugNote.setText(text).setAlpha(1);
    this.tweens.killTweensOf(this.debugNote);
    this.tweens.add({ targets: this.debugNote, alpha: 0, delay: 1500, duration: 500 });
  }

  /** Colisiones invisibles del tramo, Inti y la cámara que lo sigue (Fase 2.1). */
  createSolidsAndPlayer() {
    const level = this.levelData;
    this.physics.world.setBounds(0, 0, level.width, GAME_HEIGHT + 200);

    this.solids = this.physics.add.staticGroup();
    this.solidOutlines = this.add.graphics().setDepth(PARALLAX_DEPTH.ATMOSPHERE + 5).setVisible(false);
    for (const { x, y, w, h } of [...level.solids, ...this.art.solids]) {
      const block = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
      this.solids.add(block);
      this.solidOutlines.lineStyle(3, 0x00ffaa, 1).strokeRect(x, y, w, h);
    }

    this.player = new Player(this, level.start.x, level.groundY).setDepth(PARALLAX_DEPTH.PLAYER);
    this.physics.add.collider(this.player, this.solids);

    // Zonas para trepar (las caras de la roca): Inti las usa al pulsar arriba.
    this.player.climbZones = this.art.climbs;
    for (const z of this.art.climbs) this.solidOutlines.lineStyle(3, 0xffcc00, 1).strokeRect(z.x, z.y, z.w, z.h);

    this.createPushables();
    this.createCompanions();

    // Cámara (skill camera-systems): sigue a Inti con suavidad y una zona muerta, para que
    // pequeños pasos no la muevan; mira un poco hacia donde camina.
    const camera = this.cameras.main;
    camera.startFollow(this.player, true, 0.1, 0.1, 0, 140);
    camera.setDeadzone(260, 220);

    // F2: muestra las colisiones (solo para revisar el nivel).
    this.input.keyboard.on('keydown-F2', () => this.solidOutlines.setVisible(!this.solidOutlines.visible));
  }

  /**
   * Piedras que se empujan (mecanicas.md §2): tienen gravedad y chocan con el suelo, pero Inti no
   * las mueve por chocar con ellas; solo se mueven mientras mantiene Acción y camina contra ellas.
   */
  createPushables() {
    this.pushables = this.physics.add.group();
    for (const def of this.levelData.pushables ?? []) {
      const { key, frame } = pieceTexture(this, this.levelData, def.f);
      const stone = this.physics.add.image(def.x, this.levelData.groundY, key).setOrigin(0.5, 1);
      stone.setScale(def.h / frame.rect[3]).setDepth(PARALLAX_DEPTH.PLAY);
      // Cuerpo en píxeles de la textura: sin la franja superior (musgo) y un poco más estrecho.
      const w = frame.rect[2];
      const h = frame.rect[3];
      stone.body.setSize(w * 0.86, h - (frame.top ?? 0)).setOffset(w * 0.07, frame.top ?? 0);
      stone.body.setGravityY(2600).setMaxVelocityY(MOVE.MAX_FALL_SPEED).setDragX(4000);
      stone.body.pushable = false;
      this.pushables.add(stone);
    }
    this.physics.add.collider(this.pushables, this.solids);
    this.physics.add.collider(this.player, this.pushables);
    this.events.on(Phaser.Scenes.Events.UPDATE, this.updatePushing, this);
  }

  /** Yana, Wayra y la tierra blanda donde Yana cava (Fase 3). */
  createCompanions() {
    const level = this.levelData;
    const groundY = level.groundY;

    // Tierra blanda: se dibuja aquí porque cambia cuando Yana cava.
    this.digSpots = (level.digSpots ?? []).map((spot) => {
      const { key, frame } = pieceTexture(this, level, spot.piece);
      const image = this.add.image(spot.x, groundY + 10, key).setOrigin(0.5, 1).setScale(spot.h / frame.rect[3]);
      image.setDepth(PARALLAX_DEPTH.PLAY);
      return { ...spot, y: groundY, image, dug: false };
    });
    // Al cavar (Yana o Inti con el azadón), Journey cambia la tierra y saca lo enterrado.

    const { yana, wayra } = level.companions ?? {};
    if (wayra) {
      this.wayra = new Wayra(this, wayra.x, groundY, this.player).setDepth(PARALLAX_DEPTH.PLAYER);
      this.physics.add.collider(this.wayra, this.solids);
      this.physics.add.collider(this.wayra, this.pushables);
      this.events.on('wayra-mounted', (mounted) => {
        this.cameras.main.startFollow(mounted ? this.wayra : this.player, true, 0.1, 0.1, 0, 140);
        this.updateHint();
      });
    }
    if (yana) {
      this.yana = new Yana(this, yana.x, groundY, this.player).setDepth(PARALLAX_DEPTH.PLAYER - 1);
      this.yana.digSpots = this.digSpots;
      this.physics.add.collider(this.yana, this.solids);
      this.physics.add.collider(this.yana, this.pushables);
      this.createOrderWheel();
    }
  }

  /** Lo que Yana desentierra sube un poco y brilla. */
  showFind(spot) {
    const glow = this.add.circle(spot.x, spot.y - 30, 10, COLOR.GOLD, 0.9).setDepth(PARALLAX_DEPTH.PLAYER + 1);
    glow.setBlendMode(Phaser.BlendModes.ADD);
    this.tweens.add({ targets: glow, y: spot.y - 110, scale: 3, alpha: 0, duration: 1200, onComplete: () => glow.destroy() });
  }

  /**
   * Órdenes a Yana (mecanicas.md §3): teclas 1–4, o con mando mantener RB y elegir con el
   * stick (↑ oler · → ladrar · ↓ cavar · ← ven). Mientras se mantiene RB se ve la rueda.
   */
  createOrderWheel() {
    const labels = [
      ['oler', 0, -90],
      ['ladrar', 120, 0],
      ['cavar', 0, 90],
      ['ven', -120, 0],
    ];
    this.orderWheel = this.add.container(0, 0).setDepth(DEPTH.HUD).setVisible(false);
    for (const [name, dx, dy] of labels) {
      this.orderWheel.add(
        this.add
          .text(dx, dy, name, textStyle({ fontSize: '30px', color: CSS.CREAM }))
          .setOrigin(0.5)
          .setShadow(...TEXT_SHADOW),
      );
    }
    this.events.on(Phaser.Scenes.Events.UPDATE, this.updateOrders, this);
  }

  updateOrders() {
    if (this.paused || !this.yana) return;
    const c = this.player.controls;
    const orders = { orderSmell: 'oler', orderBark: 'ladrar', orderDig: 'cavar', orderCome: 'ven' };
    for (const [action, order] of Object.entries(orders)) if (c.justPressed(action)) this.yana.command(order);

    const wheelOpen = c.isDown('yanaWheel');
    this.orderWheel.setVisible(wheelOpen).setPosition(this.yana.x, this.yana.y - 120);
    if (wheelOpen) {
      if (c.justPressed('up')) this.yana.command('oler');
      else if (c.justPressed('right')) this.yana.command('ladrar');
      else if (c.justPressed('down')) this.yana.command('cavar');
      else if (c.justPressed('left')) this.yana.command('ven');
    }
  }

  /** Cada fotograma: ¿Inti empuja alguna piedra? */
  updatePushing() {
    const p = this.player;
    const dir = p.moveDir;
    const pb = p.body;
    let pushing = 0;
    for (const stone of this.pushables.getChildren()) {
      const sb = stone.body;
      const sideBySide = pb.bottom > sb.top + 12 && pb.top < sb.bottom; // no está encima de la piedra
      const touching = (dir > 0 && Math.abs(pb.right - sb.left) < 6) || (dir < 0 && Math.abs(pb.left - sb.right) < 6);
      const onFloor = pb.blocked.down || pb.touching.down;
      if (!this.paused && dir !== 0 && sideBySide && touching && onFloor && p.wantsToPush()) {
        sb.setVelocityX(dir * MOVE.PUSH_SPEED);
        pushing = dir;
      } else {
        sb.setVelocityX(0); // sin empujar, la piedra no se desliza
      }
    }
    p.pushing = pushing;
  }

  createHud() {
    this.hint = this.add
      .text(GAME_WIDTH - 50, 30, '', textStyle({ fontSize: '24px', align: 'right', lineSpacing: 4 }))
      .setOrigin(1, 0)
      .setAlpha(0.8)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.HUD)
      .setScrollFactor(0);
    this.updateHint();
  }

  /** Título del capítulo que aparece y se va, como al entrar a una zona nueva. */
  showChapterTitle() {
    const group = this.add.container(0, 0).setDepth(DEPTH.HUD).setAlpha(0).setScrollFactor(0);
    this.chapterTitle = group;
    const lines = this.add.graphics();
    drawSeparator(lines, CX, 330, 200);
    group.add([
      lines,
      this.add
        .text(CX, 250, `Capítulo ${this.level}`, textStyle({ fontSize: '40px', fontStyle: 'italic', color: CSS.GOLD }))
        .setOrigin(0.5)
        .setShadow(...TEXT_SHADOW),
      this.add
        .text(CX, 410, this.levelData.name, textStyle({ fontFamily: FONT.TITLE, fontSize: '96px' }))
        .setOrigin(0.5)
        .setShadow(0, 5, CSS.INK, 14, false, true),
    ]);
    this.tweens.chain({
      targets: group,
      tweens: [
        { alpha: 1, duration: 1200, ease: 'Sine.easeOut' },
        { alpha: 1, duration: 2200 },
        { alpha: 0, duration: 1400, ease: 'Sine.easeIn' },
      ],
      onComplete: () => {
        group.destroy();
        this.chapterTitle = null;
      },
    });
  }

  // ---------------------------------------------------------------- pausa

  createPauseMenu() {
    this.pauseLayer = this.add.container(0, 0).setDepth(DEPTH.PAUSE).setVisible(false).setScrollFactor(0);
    this.pauseLayer.add([
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK, 0.6).setOrigin(0),
      this.add.image(CX, GAME_HEIGHT / 2, radialTexture(this, 'menu-sombra', 620, COLOR.INK, 0.62)).setScale(1.6, 1.4),
    ]);
    const lines = this.add.graphics();
    drawSeparator(lines, CX, 250, 150);
    this.pauseLayer.add([
      lines,
      this.add
        .text(CX, 320, 'Pausa', textStyle({ fontFamily: FONT.TITLE, fontSize: '80px', color: CSS.GOLD }))
        .setOrigin(0.5)
        .setShadow(...TEXT_SHADOW),
    ]);

    this.pauseOptions = createOptionList(this, {
      x: CX,
      y: 520,
      labels: ['Seguir', 'Controles', 'Volver al menú'],
      depth: DEPTH.PAUSE + 1,
      onConfirm: (index) => this.onPauseOption(index),
    });

    // Confirmación antes de volver al menú (flujo.md §3).
    this.confirmText = this.add
      .text(CX, 470, '¿Volver al menú?\nSe perderá lo que hiciste desde la última fogata.', textStyle({ fontSize: '38px', align: 'center', lineSpacing: 8 }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setDepth(DEPTH.PAUSE + 1)
      .setScrollFactor(0)
      .setVisible(false);
    this.confirmOptions = createOptionList(this, {
      x: CX,
      y: 640,
      labels: ['No, seguir aquí', 'Sí, volver al menú'],
      frameWidth: 470,
      depth: DEPTH.PAUSE + 1,
      onConfirm: (index) => (index === 1 ? this.goToMenu() : this.showPauseView('options')),
    });

    this.pauseOptions.container.setVisible(false);
    this.confirmOptions.container.setVisible(false);
  }

  openPause() {
    this.paused = true;
    this.player?.setEnabled(false);
    this.yana?.setEnabled(false);
    this.wayra?.setEnabled(false);
    // El título del capítulo no debe quedar congelado detrás de la pausa.
    if (this.chapterTitle) {
      this.tweens.killTweensOf(this.chapterTitle);
      this.chapterTitle.destroy();
      this.chapterTitle = null;
    }
    this.tweens.pauseAll();
    this.time.paused = true;
    this.physics.world?.pause();
    this.pauseLayer.setVisible(true);
    this.showPauseView('options');
    this.updateHint();
  }

  closePause() {
    this.paused = false;
    this.pauseLayer.setVisible(false);
    this.pauseOptions.container.setVisible(false);
    this.confirmOptions.container.setVisible(false);
    this.confirmText.setVisible(false);
    this.tweens.resumeAll();
    this.time.paused = false;
    this.physics.world?.resume();
    this.player?.setEnabled(true);
    this.yana?.setEnabled(true);
    this.wayra?.setEnabled(true);
    this.updateHint();
  }

  showPauseView(view) {
    this.pauseView = view;
    this.pauseOptions.container.setVisible(view === 'options');
    this.confirmOptions.container.setVisible(view === 'confirm');
    this.confirmText.setVisible(view === 'confirm');
    if (view === 'options') this.pauseOptions.select(0);
    else this.confirmOptions.select(0);
  }

  onPauseOption(index) {
    if (index === 0) this.closePause();
    else if (index === 1) this.openControls();
    else this.showPauseView('confirm');
  }

  /** Abre el bolso (inventario) encima del juego, que queda en pausa; el bolso lo reanuda. */
  openBag() {
    this.scene.launch('Bag', { gameScene: this });
    this.scene.bringToTop('Bag');
    this.scene.pause();
  }

  /** Abre Controles encima de la pausa; al cerrarlo, Controles reanuda esta escena. */
  openControls() {
    this.scene.launch('Controls', { overlayOf: 'Game' });
    this.scene.bringToTop('Controls');
    this.scene.pause();
  }

  goToMenu() {
    this.busy = true;
    this.tweens.resumeAll();
    inkTransition(this, { mode: 'cover', duration: 600, onDone: () => this.scene.start('Menu') });
  }

  updateHint() {
    const device = this.registry.get(DEVICE_KEY) ?? DEVICE.KEYBOARD;
    const mode = this.paused ? 'open' : this.wayra?.mounted ? 'mounted' : 'closed';
    this.hint.setText(PAUSE_HINT[device][mode]);
  }

  // ---------------------------------------------------------------- entrada

  update(_time, delta) {
    if (!this.paused) this.journey?.update(Math.min(delta, 50) / 1000);
    this.guia?.update(Math.min(delta, 50) / 1000);
    if (this.busy) return;

    if (!this.paused) {
      if (this.controls.justPressed('pause')) this.openPause();
      else if (this.controls.justPressed('bag')) this.openBag();
      return;
    }

    const list = this.pauseView === 'confirm' ? this.confirmOptions : this.pauseOptions;
    if (this.controls.justPressed('up')) list.move(-1);
    else if (this.controls.justPressed('down')) list.move(1);
    else if (this.controls.justPressed('confirm')) list.confirm();
    else if (this.controls.justPressed('back') || this.controls.justPressed('pause')) {
      if (this.pauseView === 'confirm') this.showPauseView('options');
      else this.closePause();
    }
  }
}
