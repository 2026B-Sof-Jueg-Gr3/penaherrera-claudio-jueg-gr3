import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { textStyle, TEXT_SHADOW } from '../ui/theme.js';
import { radialTexture } from '../ui/textures.js';
import { pieceTexture, PARALLAX_DEPTH, creeksOf, addContactShadow } from './Parallax.js';
import Grandma from '../objects/Grandma.js';
import Killa from '../objects/Killa.js';
import Story from './Story.js';
import { newSave, loadSave, writeSave } from './Save.js';
import Survival from './Survival.js';
import Health, { MAX_LIFE } from './Health.js';
import Interactions from './Interactions.js';
import Combat from './Combat.js';
import Enemies from './Enemies.js';
import ImaginationLens from './ImaginationLens.js';

// El viaje de Inti dentro de un nivel (Fase 5): lo que lleva, lo que recoge, las fogatas
// (guardar y calentarse), la supervivencia, el azadón y las piedras, "Mirar bien" y el desmayo.
// La escena Game lo crea después del escenario, Inti y los compañeros, y lo actualiza cada
// fotograma mientras no está en pausa.

const FIRE_RANGE = 230;
const HAIL_EVERY = 8; //  segundos de granizo sin poncho por cada golpe
const GRANDMA_AT_FIRE = [
  'El fuego también es compañía, guagua.',
  'Donde hay fuego, hay casa.',
  'Descansa. El cerro no se va a ir a ninguna parte.',
];

export default class Journey {
  /**
   * @param {Phaser.Scene} scene  la escena Game (usa player, yana, wayra, solids, lighting, digSpots)
   * @param {{level:number, continue?:boolean, fromFaint?:boolean}} data
   */
  constructor(scene, data) {
    this.scene = scene;
    this.level = scene.levelData;
    const stored = data.continue || data.fromFaint ? loadSave() : null;
    this.save = stored && stored.level === data.level ? stored : newSave(data.level);
    if (data.fromFaint) this.save.stats = { hunger: Math.max(0.6, this.save.stats.hunger), cold: 0, tiredness: 0, life: MAX_LIFE };
    this.inventory = this.save.inventory;
    scene.inventory = this.inventory;

    // Dónde aparece: la última fogata, o el inicio del nivel.
    const startX = this.save.fogata?.x ?? this.level.start.x;
    scene.player.body.reset(startX + (this.save.fogata ? 90 : 0), this.level.groundY - 1);
    scene.yana?.body.reset(startX - 30, this.level.groundY - 1);

    this.survival = new Survival(this.save.stats);
    scene.survival = this.survival;
    this.survival.on('faint', (reason) => this.faint(reason));

    // Vida: ovillos de lana. Los golpes llegan con el evento 'hurt' de la escena (granizo,
    // caídas muy altas y, desde el nivel 1, los animales).
    this.health = new Health(this.save.stats.life);
    scene.health = this.health;
    this.health.on('faint', () => this.faint('golpes'));
    this.hailTime = 0;
    const onHurt = (hit) => this.hurtInti(hit ?? {});
    scene.events.on('hurt', onHurt);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off('hurt', onHurt));

    this.interactions = new Interactions(scene, scene.player);
    this.createGrandma();
    this.createBarrier();
    // Los días con la abuelita (Fase 7). En los saltos de prueba (?nivel=0&x=…) el juego es
    // libre, salvo con &historia=1.
    const free = scene.debug && !scene.debug.story;
    this.story = free ? null : new Story(scene, this.save);
    scene.story = this.story;
    if (free) this.inventory.azadon = true; // en las pruebas, con el azadón desde el inicio
    this.showChacra();
    const onDayEnd = () => {
      this.showChacra();
      this.createPickups(); // lo que solo aparece desde el día que empieza (fromDay)
    };
    scene.events.on('story-day-end', onDayEnd);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off('story-day-end', onDayEnd));
    const onStorySaved = () => writeSave(this.snapshot());
    scene.events.on('story-saved', onStorySaved);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off('story-saved', onStorySaved));
    this.lastSafe = { x: scene.player.x, y: scene.player.body.bottom };
    this.createPickups();
    this.createFogatas();
    this.createEnemies();
    this.createScentTarget();
    this.restoreDigSpots();

    this.combat = new Combat(scene, scene.player, {
      inventory: this.inventory,
      digSpots: scene.digSpots ?? [],
      chacra: this.level.chacra,
      onChacraHit: () => this.onChacraHit(),
      solids: scene.solids,
      onDig: (spot) => {
        spot.dug = true;
        this.onSpotDug(spot);
      },
    });
    scene.events.on('yana-dug', (spot) => {
      this.onSpotDug(spot);
      this.story?.notify('yana-dig', { x: spot.x });
    });
    // La historia escucha a Wayra (montar) y las órdenes a Yana (Día 2 · El corral).
    const onMounted = (mounted) => mounted && this.story?.notify('mount');
    const onOrder = (order) => this.story?.notify('yana-order', { type: order });
    scene.events.on('wayra-mounted', onMounted);
    scene.events.on('yana-order', onOrder);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off('wayra-mounted', onMounted);
      scene.events.off('yana-order', onOrder);
    });

    this.lens = new ImaginationLens(scene, scene.player, this.level.lens?.strength ?? 0);
    this.createLensPairs();
    this.createBreath();

    writeSave(this.snapshot()); // flujo.md §3: se guarda al empezar cada nivel
  }

  // ---------------------------------------------------------------- recoger

  createPickups() {
    this.placedPickups ??= new Set();
    for (const def of this.level.pickups ?? []) {
      if (this.save.taken.includes(def.id) || this.placedPickups.has(def.id)) continue;
      // `fromDay`: con la historia, aparece desde ese día (sin historia, siempre).
      if (def.fromDay && this.story && (this.save.story?.day ?? 1) < def.fromDay) continue;
      this.placedPickups.add(def.id);
      this.addPickup(def);
    }
  }

  addPickup(def) {
    const { key, frame } = pieceTexture(this.scene, this.level, def.piece);
    // Si la imagen no cargó (p. ej. se cortó el servidor), el objeto no aparece, pero el nivel sigue.
    if (!frame?.rect || !this.scene.textures.exists(key)) {
      if (import.meta.env.DEV) console.warn(`[Journey] Falta la imagen de ${def.piece}: no se pone ${def.id}.`);
      return;
    }
    const image = this.scene.add
      .image(def.x, this.level.groundY + 8, key)
      .setOrigin(0.5, 1)
      .setScale(def.h / frame.rect[3])
      .setDepth(PARALLAX_DEPTH.PLAY);
    // Brillo suave para que se note que se puede recoger.
    this.scene.tweens.add({ targets: image, y: image.y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const labels = { azadon: 'Tomar el azadón', piedras: 'Recoger piedra', lena: 'Recoger leña', planta: `Recoger ${def.name ?? 'planta'}`, comida: `Comer ${def.name ?? ''}`.trim() };
    this.interactions.add({
      id: def.id,
      x: def.x,
      y: this.level.groundY,
      label: labels[def.type],
      act: () => this.take(def, image),
    });
  }

  take(def, image) {
    const inv = this.inventory;
    if (def.type === 'azadon') {
      inv.azadon = true;
      this.scene.events.emit('toast', 'Inti toma el azadón de la abuelita (J)');
    } else if (def.type === 'piedras') inv.piedras += 1;
    else if (def.type === 'lena') inv.lena += 1;
    else if (def.type === 'planta') inv.plantas[def.name] = (inv.plantas[def.name] ?? 0) + 1;
    else if (def.type === 'comida') {
      this.survival.eat(0.4);
      this.health.heal(1); // comer enrolla un ovillo
      this.scene.events.emit('toast', `Inti come ${def.name ?? ''}`.trim());
    }
    if (!def.temporary) this.save.taken.push(def.id);
    this.story?.notify('pickup', { type: def.type, id: def.id });
    this.interactions.sparkle(image.x, image.y - 20);
    this.interactions.remove(def.id);
    image.destroy();
  }

  // ---------------------------------------------------------------- fogatas

  createFogatas() {
    this.fogatas = (this.level.fogatas ?? []).map((def) => {
      const lit = this.save.lit.includes(def.id);
      const ref = pieceTexture(this.scene, this.level, lit ? def.lit : def.unlit);
      const image = this.scene.add
        .image(def.x, this.level.groundY + 16, ref.key) // la base de piedras entra en el pasto
        .setOrigin(0.5, 1)
        .setScale(def.h / ref.frame.rect[3])
        .setDepth(PARALLAX_DEPTH.BEHIND);
      addContactShadow(this.scene, def.x, this.level.groundY + 4, image.displayWidth * 1.1, PARALLAX_DEPTH.BEHIND - 0.05);
      // `lit` pasa a ser el estado (prendida o no); la pieza encendida queda en litPiece.
      const fogata = { ...def, litPiece: def.lit, image, lit };
      this.scene.lighting?.setLightOn(def.id, lit);
      this.interactions.add({
        id: def.id,
        x: def.x,
        y: this.level.groundY,
        label: () => (fogata.lit ? 'Descansar' : this.inventory.lena > 0 ? 'Prender la fogata' : 'Hace falta leña'),
        act: () => this.useFogata(fogata),
      });
      return fogata;
    });
  }

  useFogata(fogata) {
    if (!fogata.lit) {
      if (this.inventory.lena <= 0) {
        this.scene.events.emit('toast', 'Hace falta leña para prender el fuego');
        return;
      }
      this.inventory.lena -= 1;
      fogata.lit = true;
      this.save.lit.push(fogata.id);
      const litRef = pieceTexture(this.scene, this.level, fogata.litPiece);
      fogata.image.setTexture(litRef.key).setScale(fogata.h / litRef.frame.rect[3]);
      this.scene.lighting?.setLightOn(fogata.id, true);
    }
    this.story?.notify('fogata', { id: fogata.id });
    // Descansar: se quita el frío, se recupera la vida, se guarda y habla el recuerdo de la abuelita.
    this.survival.warmUp();
    this.health.fill();
    this.save.fogata = { id: fogata.id, x: fogata.x };
    const ok = writeSave(this.snapshot());
    this.scene.events.emit('toast', ok ? 'Partida guardada' : 'No se pudo guardar en este navegador');
    this.grandmaWhisper(fogata);
  }

  /** El colibrí (recuerdo de la abuelita) y una frase sobre la fogata (GDD). */
  grandmaWhisper(fogata) {
    const text = this.scene.add
      .text(fogata.x, this.level.groundY - 230, `«${Phaser.Utils.Array.GetRandom(GRANDMA_AT_FIRE)}»`, textStyle({ fontSize: '30px', fontStyle: 'italic', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW)
      .setDepth(190)
      .setAlpha(0);
    const bird = this.scene.add
      .image(fogata.x - 120, this.level.groundY - 160, radialTexture(this.scene, 'colibri-luz', 14, COLOR.TURQUOISE, 1))
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(190);
    this.scene.tweens.add({ targets: text, alpha: 1, y: text.y - 10, duration: 700, hold: 2600, yoyo: true, onComplete: () => text.destroy() });
    this.scene.tweens.add({
      targets: bird,
      x: fogata.x + 140,
      y: this.level.groundY - 260,
      duration: 3600,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        bird.y += Math.sin(this.scene.time.now / 60) * 2;
      },
      onComplete: () => bird.destroy(),
    });
  }

  // ---------------------------------------------------------------- tierra cavada

  restoreDigSpots() {
    for (const spot of this.scene.digSpots ?? []) {
      if (this.save.dug.includes(spot.x)) {
        spot.dug = true;
        this.swapDug(spot);
      }
    }
  }

  swapDug(spot) {
    const dug = pieceTexture(this.scene, this.level, spot.dugPiece);
    spot.image.setTexture(dug.key).setScale(spot.h / dug.frame.rect[3]);
  }

  /** Inti o Yana cavaron: cambia la tierra y aparece lo que había (comida). */
  onSpotDug(spot) {
    if (this.save.dug.includes(spot.x)) return;
    this.save.dug.push(spot.x);
    this.swapDug(spot);
    this.story?.notify('dig', { x: spot.x });
    this.scene.showFind?.(spot);
    if (spot.item) {
      this.addPickup({ id: `comida-${spot.x}`, type: 'comida', name: spot.item, piece: 'objetosCasa.canasta', x: spot.x + 50, h: 34, temporary: true });
      this.scene.events.emit('toast', `Apareció ${spot.item}`);
    }
  }

  // ---------------------------------------------------------------- Mirar bien

  createLensPairs() {
    for (const pair of this.level.lens?.pairs ?? []) {
      const real = pieceTexture(this.scene, this.level, pair.real);
      const story = pieceTexture(this.scene, this.level, pair.story);
      const y = this.level.groundY + 12; // la base queda dentro de la franja de pasto
      const storyImg = this.scene.add
        .image(pair.x, y, story.key)
        .setOrigin(0.5, 1)
        .setScale((pair.h / story.frame.rect[3]) * (pair.storyScale ?? 1))
        .setTint(pair.storyTint ?? 0xffffff)
        .setDepth(PARALLAX_DEPTH.BEHIND);
      storyImg.noLight = true; // conserva su tinte de cuento
      const realImg = this.scene.add
        .image(pair.x, y, real.key)
        .setOrigin(0.5, 1)
        .setScale(pair.h / real.frame.rect[3])
        .setDepth(PARALLAX_DEPTH.BEHIND);
      // Ojos que brillan en la versión de cuento.
      const eyes = this.scene.add.container(pair.x, y - pair.h * (pair.storyScale ?? 1) * 0.62).setDepth(PARALLAX_DEPTH.BEHIND + 0.1);
      for (const dx of [-26, 26]) {
        eyes.add(this.scene.add.ellipse(dx, 0, 18, 10, COLOR.GOLD).setBlendMode(Phaser.BlendModes.ADD));
      }
      // La capa de cuento es el árbol oscuro y agrandado más sus ojos: se desvanecen juntos.
      const storyLayer = { setAlpha: (a) => [storyImg, eyes].forEach((o) => o.setAlpha(a)) };
      // `nightOnly`: de día es solo un árbol; de noche, con la luna, parece un gigante.
      const onlyWhen = pair.nightOnly ? () => this.scene.lighting?.time === 'noche' : undefined;
      this.lens.addPair(storyLayer, realImg, onlyWhen);
    }
  }

  // ---------------------------------------------------------------- respiración (cansancio y frío)

  createBreath() {
    this.breath = this.scene.add
      .particles(0, 0, radialTexture(this.scene, 'aliento', 14, 0xeef2ff, 0.7), {
        speedX: { min: 20, max: 50 },
        speedY: { min: -30, max: -10 },
        scale: { start: 0.5, end: 1.6 },
        alpha: { start: 0.6, end: 0 },
        lifespan: 900,
        frequency: 400,
        emitting: false,
      })
      .setDepth(PARALLAX_DEPTH.PLAYER + 1);
    this.breath.noLight = true;
  }

  updateBreath() {
    const p = this.scene.player;
    const s = this.survival;
    const need = Math.max(s.tiredness - 0.4, s.cold - 0.3);
    const on = need > 0 && !p.riding && !p.ponchoUp;
    this.breath.emitting = on;
    if (!on) return;
    const dir = p.flipX ? -1 : 1;
    this.breath.setPosition(p.x + dir * 26, p.y - 82);
    this.breath.speedX = { min: dir * 20, max: dir * 50 };
    this.breath.frequency = s.exhausted ? 220 : 520;
  }

  // ---------------------------------------------------------------- cada fotograma

  update(dt) {
    const scene = this.scene;
    const p = scene.player;
    this.interactions.update();
    this.combat.update(dt);
    this.enemies?.update(dt);
    this.lens.update(dt);

    const nearFire = this.fogatas.some((f) => f.lit && Math.abs(f.x - p.x) < FIRE_RANGE);
    const nearYana = scene.yana && Math.abs(scene.yana.x - p.x) < 90;
    const hugging = nearYana && !this.interactions.current && p.controls.isDown('action') && !p.pushing;
    this.survival.update(dt, {
      time: scene.lighting?.time ?? 'dia',
      weather: scene.lighting?.weather ?? 'despejado',
      running: p.running,
      poncho: p.ponchoUp,
      riding: Boolean(p.riding),
      nearFire,
      hugging,
    });
    p.canRun = !this.survival.exhausted;
    if (this.survival.exhausted && !this.warnedTired) {
      this.warnedTired = true;
      scene.events.emit('toast', 'Inti está cansado: tiene que caminar un rato');
    }
    if (!this.survival.exhausted) this.warnedTired = false;
    this.updateBreath();
    this.updateHail(dt, nearFire);
    this.updateWater();
    this.updateExit();
    this.story?.update(dt);
    if (this.grandma) {
      this.grandma.update(dt);
      this.killa?.update(dt);
      this.grandmaItem.x = this.grandma.x;
      this.grandmaItem.y = this.level.groundY;
    }
  }

  // ---------------------------------------------------------------- la chacra

  /** El día 1 la chacra es tierra arada; desde el día 2 (o sin historia), el maíz crecido. */
  showChacra() {
    const pieces = this.scene.namedPieces ?? {};
    const sown = !this.story || this.save.story?.day > 1;
    pieces['chacra-tierra']?.setVisible(!sown);
    pieces['chacra-maiz']?.setVisible(sown);
  }

  /** Un golpe de azadón dentro de la chacra; con los golpes necesarios, la tierra queda lista. */
  onChacraHit() {
    if (this.save.chacraCavada) return;
    this.chacraHits = (this.chacraHits ?? 0) + 1;
    if (this.chacraHits < (this.level.chacra?.hits ?? 3)) return;
    this.save.chacraCavada = true;
    this.scene.events.emit('toast', 'La tierra quedó suelta, lista para sembrar');
    this.story?.notify('chacra');
  }

  // ---------------------------------------------------------------- la abuelita

  // ---------------------------------------------------------------- la barrera del final

  /**
   * Raíces trenzadas que cierran el camino al final del nivel (cuadros barrera1–4 del autor).
   * Es sólida; cada golpe de azadón cerca la agrieta y al tercero se rompe en astillas y deja
   * los restos en el suelo. Pasando más allá de `exitX`, termina el capítulo.
   */
  createBarrier() {
    const def = this.level.barrier;
    if (!def) return;
    const scene = this.scene;
    const frames = [1, 2, 3, 4].map((n) => pieceTexture(scene, this.level, `barrera${n}.img`));
    if (!scene.textures.exists(frames[0].key)) return; // sin el arte, no hay barrera
    const scale = def.h / 549;
    const broken = Boolean(this.save.barrierBroken);
    this.barrier = scene.add
      .image(def.x, this.level.groundY + 12, broken ? frames[3].key : frames[0].key)
      .setOrigin(0.5, 1)
      .setScale(scale)
      .setDepth(PARALLAX_DEPTH.PLAY);
    this.barrierFrames = frames;
    this.barrierHits = 0;
    if (!broken) {
      const w = 150 * scale * 2;
      const h = def.h - 20;
      this.barrierBlock = scene.add.rectangle(def.x, this.level.groundY - h / 2, w, h).setVisible(false);
      scene.solids.add(this.barrierBlock);
    }
    const onHit = (hit) => this.hitBarrier(hit);
    scene.events.on('hoe-hit', onHit);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off('hoe-hit', onHit));
  }

  hitBarrier(hit) {
    const def = this.level.barrier;
    if (!this.barrierBlock || Math.abs(hit.x - def.x) > 150) return;
    const scene = this.scene;
    this.barrierHits += 1;
    scene.cameras.main.shake(120, 0.004);
    scene.tweens.add({ targets: this.barrier, x: def.x + hit.dir * 6, duration: 50, yoyo: true, repeat: 2 });
    this.splinters(def.x - hit.dir * 30, this.level.groundY - def.h * 0.45, 6);
    if (this.barrierHits < (def.hits ?? 3)) {
      this.barrier.setTexture(this.barrierFrames[1].key);
      if (this.barrierHits === 1) scene.events.emit('toast', 'Las raíces crujen. Otra vez…');
      return;
    }
    // Se rompe: cuadro de las raíces partiéndose, astillas, y quedan los restos.
    scene.solids.remove(this.barrierBlock, true, true);
    this.barrierBlock = null;
    this.save.barrierBroken = true;
    this.barrier.setTexture(this.barrierFrames[2].key);
    this.splinters(def.x, this.level.groundY - def.h * 0.5, 22);
    scene.time.delayedCall(450, () => this.barrier.setTexture(this.barrierFrames[3].key));
    scene.events.emit('toast', 'El camino quedó abierto');
  }

  /** Astillas de madera que saltan. */
  splinters(x, y, count) {
    const scene = this.scene;
    const bits = scene.add.particles(x, y, radialTexture(scene, 'astilla', 6, 0xc9955a, 1), {
      speedX: { min: -320, max: 320 },
      speedY: { min: -460, max: -120 },
      gravityY: 1300,
      lifespan: 800,
      scale: { start: 1.2, end: 0.5 },
      rotate: { min: 0, max: 360 },
      emitting: false,
    });
    bits.setDepth(PARALLAX_DEPTH.PLAYER + 1);
    bits.explode(count);
    scene.time.delayedCall(1000, () => bits.destroy());
  }

  /**
   * Pasar la barrera rota. Con la historia, solo cuenta cuando la tarea es salir (`exit`): si
   * no, Inti aún tiene algo que hacer aquí. Sin historia (juego libre), termina el nivel.
   */
  updateExit() {
    const def = this.level.barrier;
    if (!def || this.exited || !this.save.barrierBroken) return;
    const p = this.scene.player;
    if ((p.riding || p).x < def.exitX) return;
    if (this.story?.active) {
      if (this.story.wantsExit) {
        this.exited = true;
        this.story.notify('exit');
      } else if (!this.warnedExit) {
        this.warnedExit = true;
        this.scene.events.emit('toast', 'Todavía no es hora de irse');
        this.scene.time.delayedCall(6000, () => (this.warnedExit = false));
      }
      return;
    }
    this.exited = true;
    writeSave(this.snapshot());
    this.scene.endLevel?.();
  }

  // ---------------------------------------------------------------- enemigos (desde el nivel 1)

  createEnemies() {
    if (!this.level.enemies?.length) return;
    const scene = this.scene;
    this.enemies = new Enemies(scene, this.level, this.save, {
      onBite: (wolf) => this.onBite(wolf),
      onPackCleared: (pack) => {
        scene.events.emit('toast', pack === 'viejo' ? 'El lobo viejo huyó aullando' : 'La manada huyó');
        this.story?.notify('pack-cleared', { id: pack });
        writeSave(this.snapshot());
      },
    });
  }

  /** Un lobo muerde: a pie, quita un ovillo; montado, Wayra se asusta y bota a Inti. */
  onBite(wolf) {
    const scene = this.scene;
    const p = scene.player;
    if (p.riding) {
      scene.wayra?.dismount();
      scene.events.emit('toast', 'Wayra se asusta y bota a Inti');
      return;
    }
    scene.events.emit('hurt', { reason: 'lobo', fromX: wolf.x });
  }

  /**
   * El rastro de Killa (`level.scent`): cuando Yana olfatea, el hilo morado apunta hacia
   * adelante, por donde se la llevaron (un tramo, no todo el nivel).
   */
  createScentTarget() {
    const to = this.level.scent?.to;
    const yana = this.scene.yana;
    if (to === undefined || !yana) return;
    const groundY = this.level.groundY;
    yana.scentTarget = {
      get x() {
        return Math.min(yana.x + 1400, to);
      },
      y: groundY,
    };
  }

  createGrandma() {
    const def = this.level.grandma;
    if (!def) return;
    const scene = this.scene;
    this.grandma = new Grandma(scene, def, this.level.groundY, scene.player).setDepth(PARALLAX_DEPTH.PLAYER - 0.6);
    scene.grandma = this.grandma;
    // Killa anda pegada a la abuelita (si están sus sprites).
    if (Killa.available(scene)) {
      this.killa = new Killa(scene, this.grandma, this.level.groundY).setDepth(PARALLAX_DEPTH.PLAYER - 0.7);
      scene.killa = this.killa;
    }
    // Hablar: durante una tarea, la abuelita da la pista; si no, una frase suelta.
    this.interactions.add({
      id: 'abuelita',
      x: def.x,
      y: this.level.groundY,
      radius: 150,
      label: 'Hablar',
      act: () => this.grandma.talk(this.story?.grandmaHint() ?? undefined),
    });
    this.grandmaItem = this.interactions.items.find((item) => item.id === 'abuelita');
  }

  // ---------------------------------------------------------------- el agua

  /**
   * Si Inti cae al agua de una quebrada, se moja y sale a la última orilla firme (como los
   * pozos de Hollow Knight): sin quitar vida, pero un poco de frío. Yana, si cae, reaparece
   * junto a Inti.
   */
  updateWater() {
    const scene = this.scene;
    const p = scene.player;
    if (!p.body?.enable || p.riding) return;
    const onFloor = p.body.blocked.down || p.body.touching.down;
    if (onFloor && p.body.bottom <= this.level.groundY + 4) this.lastSafe = { x: p.x, y: p.body.bottom };
    const creeks = creeksOf(this.level);
    const sunk = (o) => creeks.find((c) => o.x > c.from && o.x < c.to && o.body.bottom > c.waterY + 34);
    const creek = !this.respawning && sunk(p);
    if (creek) this.fallInWater(creek);
    const yana = scene.yana;
    if (yana?.body && sunk(yana)) yana.appearNear(p.leader ?? p);
  }

  fallInWater(creek) {
    const scene = this.scene;
    const p = scene.player;
    this.respawning = true;
    this.splash(p.x, creek.waterY);
    p.setEnabled(false);
    p.body.setVelocity(0, 0);
    p.setAlpha(0);
    this.survival.cold = Math.min(0.95, this.survival.cold + 0.12); // salió mojado
    if (!this.warnedWater) {
      this.warnedWater = true;
      scene.events.emit('toast', 'Inti se mojó. Salta de piedra en piedra');
    }
    scene.time.delayedCall(550, () => {
      p.body.reset(this.lastSafe.x, this.lastSafe.y - 1);
      p.setEnabled(true);
      p.setAlpha(1);
      scene.tweens.add({ targets: p, alpha: 0.4, duration: 90, yoyo: true, repeat: 3, onComplete: () => p.setAlpha(1) });
      this.respawning = false;
    });
  }

  /** Salpicón: gotas que saltan y un anillo en la superficie. */
  splash(x, y) {
    const scene = this.scene;
    const drops = scene.add.particles(x, y, radialTexture(scene, 'gota', 7, 0xcfe8ff, 1), {
      speedX: { min: -220, max: 220 },
      speedY: { min: -520, max: -220 },
      gravityY: 1400,
      lifespan: 700,
      scale: { start: 1, end: 0.4 },
      emitting: false,
    });
    drops.setDepth(PARALLAX_DEPTH.WATER + 2);
    drops.explode(22);
    const ring = scene.add.ellipse(x, y + 6, 50, 14).setStrokeStyle(4, 0xeaf6ff, 0.9).setDepth(PARALLAX_DEPTH.WATER + 1);
    scene.tweens.add({ targets: ring, scaleX: 4, scaleY: 2, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
    scene.time.delayedCall(900, () => drops.destroy());
  }

  /** Granizo sin poncho: un golpe cada pocos segundos (montado o junto al fuego, no). */
  updateHail(dt, nearFire) {
    const p = this.scene.player;
    const exposed = this.scene.lighting?.weather === 'granizo' && !p.ponchoUp && !p.riding && !nearFire;
    if (!exposed) {
      this.hailTime = Math.max(0, this.hailTime - dt);
      return;
    }
    this.hailTime += dt;
    if (this.hailTime >= HAIL_EVERY) {
      this.hailTime = 0;
      this.scene.events.emit('hurt', { reason: 'granizo' });
      if (!this.warnedHail) {
        this.warnedHail = true;
        this.scene.events.emit('toast', '¡El granizo golpea! Tápate con el poncho');
      }
    }
  }

  /**
   * Un golpe: quita un ovillo (si no está en su momento de invulnerabilidad) y se nota en
   * Inti (parpadeo rojo, empujón y temblor de cámara; skill game-feel).
   * @param {{reason?:string, amount?:number, fromX?:number}} hit
   */
  hurtInti({ reason = 'golpe', amount = 1, fromX }) {
    const scene = this.scene;
    const p = scene.player;
    if (p.riding) return; // en Wayra va protegido
    if (!this.health.hurt(scene.time.now, reason, amount)) return;
    p.hurtFeedback(fromX);
    scene.cameras.main.shake(160, 0.006);
  }

  snapshot() {
    const stats = this.survival?.snapshot() ?? this.save.stats;
    return { ...this.save, inventory: this.inventory, stats: { ...stats, life: this.health?.life ?? stats.life ?? MAX_LIFE } };
  }

  /** Frío o hambre al límite: desmayo y vuelta a la última fogata (flujo.md §2). */
  faint(reason) {
    const scene = this.scene;
    scene.paused = true;
    scene.physics.world.pause();
    scene.player.setEnabled(false);
    scene.scene.launch('GameOver', { reason, restart: { level: this.save.level } });
    scene.scene.bringToTop('GameOver');
  }
}
