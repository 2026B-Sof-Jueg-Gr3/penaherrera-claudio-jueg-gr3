import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/scale.js';
import { MENU_BINDINGS, PLAYER_BINDINGS } from '../config/controls.js';
import { InputController, DEVICE, DEVICE_KEY } from '../systems/Input.js';
import { FONT, TEXT_SHADOW, textStyle } from '../ui/theme.js';
import { drawSeparator } from '../ui/ornaments.js';
import { radialTexture } from '../ui/textures.js';
import { pieceTexture } from '../systems/Parallax.js';

// El bolso de Inti abierto: lo que lleva (inventario). Se abre con I (mando: Vista) desde el
// juego, que queda en pausa debajo. Misma estética que la pausa y los créditos: el juego
// oscurecido de fondo, título dorado con separador de rombo, textos crema.
//
// Datos de entrada: { gameScene } (la escena Game o la quebrada, que llevan el inventario y
// `levelData`, el kit de dibujos de donde salen los íconos).

const CX = GAME_WIDTH / 2;
const GRID = { x: 820, y: 330, cols: 4, rows: 2, size: 150, gap: 28 };
const BAG = { x: 470, y: 520, height: 330 };

/** Cómo se dibuja y se explica cada cosa del inventario. */
const ITEMS = {
  azadon: {
    name: 'Azadón de la abuelita',
    piece: 'azadon.azadon',
    tool: true, // herramienta: no se cuenta
    text: 'Con él se afloja la tierra y se cava (J). Golpeando el suelo (S + J) espanta a los animales.',
  },
  piedras: {
    name: 'Piedras',
    piece: 'rocas.piedraB',
    text: 'Piedras del camino. Mantén K para apuntar y suelta para lanzarlas: sirven para espantar.',
  },
  lena: {
    name: 'Leña',
    piece: 'interactivos.lena',
    text: 'Leña seca. Con ella se prende una fogata para calentarse, descansar y guardar.',
  },
  comida: {
    name: 'Comida',
    piece: 'objetosCasa.canasta',
    text: 'Papas y mortiño del camino. Inti las come al recogerlas: cada una enrolla un ovillo.',
  },
};
const PLANTS = {
  Chuquiragua: {
    piece: 'pajonal.chuquiraguaPequena',
    text: 'La flor naranja del páramo. Para la fiebre de Killa: la abuelita decía que baja el calor del cuerpo.',
  },
  Valeriana: {
    piece: 'pajonal.pajaPequena',
    text: 'Flores blancas y menudas. Para dormir tranquilo, decía la abuelita.',
  },
  Ortiga: {
    piece: 'primerPlano.helecho',
    text: 'Pica en las manos, pero da fuerza. Para la sangre, decía la abuelita.',
  },
};

const HINT = {
  [DEVICE.KEYBOARD]: '← →  Elegir      I / Esc  Cerrar el bolso',
  [DEVICE.GAMEPAD]: 'Stick  Elegir      Vista / Ⓑ  Cerrar el bolso',
};

export default class Bag extends Phaser.Scene {
  constructor() {
    super('Bag');
  }

  init(data) {
    this.gameScene = data.gameScene;
  }

  create() {
    this.closing = false; // la escena se reutiliza: cada vez que se abre, empieza abierta
    this.controls = new InputController(this, { ...MENU_BINDINGS, bag: PLAYER_BINDINGS.bag });
    this.items = this.collectItems();
    this.selected = 0;

    // Fondo: el juego oscurecido con una sombra suave al centro (como la pausa).
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK, 0.72).setOrigin(0);
    this.add.image(CX, GAME_HEIGHT / 2, radialTexture(this, 'menu-sombra', 620, COLOR.INK, 0.62)).setScale(1.8, 1.5);

    const lines = this.add.graphics();
    drawSeparator(lines, CX, 120, 150);
    this.add
      .text(CX, 190, 'Bolso', textStyle({ fontFamily: FONT.TITLE, fontSize: '80px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);

    this.createBag();
    this.createSlots();

    this.nameText = this.add
      .text(this.gridCenterX(), 760, '', textStyle({ fontFamily: FONT.TITLE, fontSize: '46px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);
    this.descText = this.add
      .text(this.gridCenterX(), 815, '', textStyle({ fontSize: '32px', fontStyle: 'italic', align: 'center', wordWrap: { width: 820 } }))
      .setOrigin(0.5, 0)
      .setShadow(...TEXT_SHADOW);
    drawSeparator(this.add.graphics(), CX, 980, 220, 0.6);
    this.hint = this.add
      .text(CX, 1025, HINT[this.registry.get(DEVICE_KEY) ?? DEVICE.KEYBOARD], textStyle({ fontSize: '28px' }))
      .setOrigin(0.5)
      .setAlpha(0.85);

    this.select(0);
  }

  /** Lo que lleva Inti, en orden: piedras, leña y luego cada planta. */
  collectItems() {
    const inv = this.gameScene.inventory ?? {};
    const list = [];
    for (const [key, def] of Object.entries(ITEMS)) {
      if (inv[key] === true || inv[key] > 0) list.push({ ...def, count: def.tool ? null : inv[key] });
    }
    for (const [name, count] of Object.entries(inv.plantas ?? {})) {
      if (count > 0) list.push({ name, count, ...(PLANTS[name] ?? { piece: 'pajonal.chuquiraguaPequena', text: 'Una planta del páramo.' }) });
    }
    return list;
  }

  // ---------------------------------------------------------------- bolso y comida

  createBag() {
    const s = this.gameScene.survival;
    if (this.textures.exists('hud-bolso')) {
      const src = this.textures.get('hud-bolso').getSourceImage();
      const scale = BAG.height / src.height;
      this.add.image(BAG.x, BAG.y, 'hud-bolso').setScale(scale).setTint(0x4a3f58).setAlpha(0.85);
      const full = this.add.image(BAG.x, BAG.y, 'hud-bolso').setScale(scale);
      const filled = Math.round(src.height * (s?.hunger ?? 1));
      full.setCrop(0, src.height - filled, src.width, filled);
    }
    const hunger = s?.hunger ?? 1;
    const food =
      hunger > 0.7 ? 'está lleno de comida' : hunger > 0.4 ? 'tiene comida para un rato' : hunger > 0.15 ? 'tiene muy poca comida' : 'está vacío: hay que comer';
    this.add
      .text(BAG.x, BAG.y + BAG.height / 2 + 40, `El bolso ${food}`, textStyle({ fontSize: '30px', fontStyle: 'italic', align: 'center', wordWrap: { width: 380 } }))
      .setOrigin(0.5, 0)
      .setShadow(...TEXT_SHADOW);
    const life = this.gameScene.health;
    if (life) {
      this.add
        .text(BAG.x, BAG.y + BAG.height / 2 + 120, `Ovillos: ${life.life} de ${life.max}`, textStyle({ fontSize: '30px', color: CSS.GOLD }))
        .setOrigin(0.5, 0)
        .setShadow(...TEXT_SHADOW);
    }
  }

  // ---------------------------------------------------------------- casillas

  gridCenterX() {
    return GRID.x + (GRID.cols * (GRID.size + GRID.gap) - GRID.gap) / 2;
  }

  slotCenter(i) {
    const col = i % GRID.cols;
    const row = Math.floor(i / GRID.cols);
    return {
      x: GRID.x + col * (GRID.size + GRID.gap) + GRID.size / 2,
      y: GRID.y + row * (GRID.size + GRID.gap) + GRID.size / 2,
    };
  }

  createSlots() {
    const level = this.gameScene.levelData;
    this.slots = [];
    const total = GRID.cols * GRID.rows;
    for (let i = 0; i < total; i += 1) {
      const { x, y } = this.slotCenter(i);
      const frame = this.add.graphics({ x, y });
      const item = this.items[i];
      const slot = { frame, item, x, y };
      if (item) {
        const { key, frame: info } = pieceTexture(this, level, item.piece);
        const fit = (GRID.size * 0.72) / Math.max(info.rect[2], info.rect[3]);
        slot.image = this.add.image(x, y - 6, key).setScale(fit);
        slot.baseScale = fit;
        slot.count = this.add
          .text(x + GRID.size / 2 - 14, y + GRID.size / 2 - 8, item.count ? `× ${item.count}` : '', textStyle({ fontSize: '28px', color: CSS.CREAM }))
          .setOrigin(1, 1)
          .setShadow(...TEXT_SHADOW);
      }
      this.slots.push(slot);
      this.drawSlot(slot, false);
    }
    if (this.items.length === 0) {
      this.add
        .text(this.gridCenterX(), GRID.y + GRID.size + GRID.gap / 2, 'Todavía no llevas nada.\nRecoge piedras, leña y plantas con E.', textStyle({ fontSize: '34px', fontStyle: 'italic', align: 'center', lineSpacing: 8 }))
        .setOrigin(0.5)
        .setShadow(...TEXT_SHADOW);
    }
  }

  drawSlot(slot, selected) {
    const g = slot.frame;
    const half = GRID.size / 2;
    g.clear();
    g.fillStyle(COLOR.INK, slot.item ? 0.55 : 0.3);
    g.fillRoundedRect(-half, -half, GRID.size, GRID.size, 18);
    g.lineStyle(selected ? 4 : 2, selected ? COLOR.GOLD : COLOR.CREAM, selected ? 1 : slot.item ? 0.4 : 0.18);
    g.strokeRoundedRect(-half, -half, GRID.size, GRID.size, 18);
    if (selected) {
      // Rombo dorado arriba, como en los marcos del menú.
      g.fillStyle(COLOR.GOLD, 1);
      g.fillPoints([{ x: 0, y: -half - 12 }, { x: 10, y: -half }, { x: 0, y: -half + 12 }, { x: -10, y: -half }], true);
    }
  }

  select(index) {
    if (this.items.length === 0) {
      this.nameText.setText('');
      this.descText.setText('');
      return;
    }
    const previous = this.slots[this.selected];
    if (previous) {
      this.drawSlot(previous, false);
      previous.image?.setScale(previous.baseScale);
    }
    this.selected = Phaser.Math.Wrap(index, 0, this.items.length);
    const slot = this.slots[this.selected];
    this.drawSlot(slot, true);
    this.tweens.add({ targets: slot.image, scale: slot.baseScale * 1.12, duration: 140, ease: 'Back.easeOut' });
    this.nameText.setText(slot.item.name);
    this.descText.setText(slot.item.text);
  }

  // ---------------------------------------------------------------- entrada

  update() {
    const c = this.controls;
    if (c.justPressed('bag') || c.justPressed('back')) {
      this.close();
      return;
    }
    if (c.justPressed('right')) this.select(this.selected + 1);
    else if (c.justPressed('left')) this.select(this.selected - 1);
    else if (c.justPressed('down')) this.select(Math.min(this.items.length - 1, this.selected + GRID.cols));
    else if (c.justPressed('up')) this.select(Math.max(0, this.selected - GRID.cols));
  }

  close() {
    if (this.closing) return;
    this.closing = true;
    this.gameScene.scene.resume();
    this.scene.stop();
  }
}
