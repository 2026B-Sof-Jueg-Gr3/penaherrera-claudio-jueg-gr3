import Phaser from 'phaser';
import { COLOR, CSS } from '../config/palette.js';
import { GAME_WIDTH, GAME_HEIGHT, TEXT_SIZE } from '../config/scale.js';
import { MENU_BINDINGS, CONTROLS_PAGES } from '../config/controls.js';
import { InputController, DEVICE, DEVICE_KEY } from '../systems/Input.js';
import { FONT, textStyle, inkTransition } from '../ui/theme.js';
import { createFireflies } from '../ui/fireflies.js';
import { radialTexture } from '../ui/textures.js';
import { drawSeparator, drawOptionFrame } from '../ui/ornaments.js';
import { keyCap, padButton, iconRow } from '../ui/inputIcons.js';

// Pantalla de Controles (flujo.md §2), con la misma estética que los Créditos del menú:
// textos crema y dorado directamente sobre la ilustración, separadores con rombo y la
// pestaña elegida en el marco dorado del menú (cambio pedido por el autor).
// Páginas: Inti a pie, montado en Wayra, órdenes a Yana y Killa (mecanicas.md).
//
// Datos de entrada:
//   { returnTo: 'Menu' }              → al volver, inicia el menú.
//   { overlayOf: 'Game' }  (Fase 1.5) → se abrió desde la pausa: al volver, se cierra y
//                                        reanuda esa escena.

const CENTER_X = GAME_WIDTH / 2;
const TABS_Y = 285;
const ROWS_TOP = 385;
const ROW_HEIGHT = 72;
const MAX_ROWS_PER_COLUMN = 7;
const TEXT_SHADOW = [0, 3, CSS.INK, 8, true, true];

export default class Controls extends Phaser.Scene {
  constructor() {
    super('Controls');
  }

  init(data) {
    this.returnTo = data?.returnTo ?? 'Menu';
    this.overlayOf = data?.overlayOf ?? null;
  }

  create() {
    this.busy = true;
    this.pageIndex = 0;
    this.device = this.registry.get(DEVICE_KEY) ?? DEVICE.KEYBOARD;
    this.controls = new InputController(this, MENU_BINDINGS);

    this.createBackground();
    this.createHeader();
    this.createTabs();
    this.createDeviceSwitch();

    this.content = this.add.container(0, 0);
    this.footer = this.add
      .text(CENTER_X, GAME_HEIGHT - 48, '', textStyle({ fontSize: `${TEXT_SIZE.HINT}px`, color: CSS.CREAM }))
      .setOrigin(0.5)
      .setAlpha(0.85)
      .setShadow(...TEXT_SHADOW);

    this.render();

    this.registry.events.on(`changedata-${DEVICE_KEY}`, this.onDeviceUsed, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${DEVICE_KEY}`, this.onDeviceUsed, this);
    });

    inkTransition(this, {
      mode: 'reveal',
      duration: 500,
      onDone: () => {
        this.busy = false;
      },
    });
  }

  // ---------------------------------------------------------------- fondo y cabecera

  createBackground() {
    const bg = this.add.image(CENTER_X, GAME_HEIGHT / 2, 'menu-fondo');
    const cover = Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height);
    bg.setScale(cover * 1.03);
    this.tweens.add({
      targets: bg,
      scale: cover * 1.08,
      duration: 32000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // Las filas ocupan casi todo el ancho: se oscurece más que en el menú para que se lean.
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, COLOR.INK, 0.5).setOrigin(0);
    this.add
      .image(CENTER_X, GAME_HEIGHT / 2, radialTexture(this, 'menu-sombra', 620, COLOR.INK, 0.62))
      .setScale(2.9, 1.9);

    createFireflies(this, { count: 8 });
  }

  createHeader() {
    const lines = this.add.graphics();
    drawSeparator(lines, CENTER_X, 95, 150);
    this.add
      .text(CENTER_X, 160, 'Controles', textStyle({ fontFamily: FONT.TITLE, fontSize: '72px', color: CSS.GOLD }))
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);
  }

  createTabs() {
    this.tabFrame = this.add.graphics();
    const spacing = 400;
    const startX = CENTER_X - (spacing * (CONTROLS_PAGES.length - 1)) / 2;
    this.tabs = CONTROLS_PAGES.map((page, index) => {
      const tab = this.add
        .text(startX + index * spacing, TABS_Y, page.title, textStyle({ fontSize: '38px', color: CSS.CREAM }))
        .setOrigin(0.5)
        .setShadow(...TEXT_SHADOW)
        .setInteractive({ useHandCursor: true });
      tab.on('pointerdown', () => {
        if (!this.busy) this.showPage(index);
      });
      return tab;
    });

    const arrowStyle = textStyle({ fontSize: '40px', color: CSS.GOLD });
    this.add.text(startX - 250, TABS_Y, '◂', arrowStyle).setOrigin(0.5).setShadow(...TEXT_SHADOW);
    this.add
      .text(startX + spacing * (CONTROLS_PAGES.length - 1) + 250, TABS_Y, '▸', arrowStyle)
      .setOrigin(0.5)
      .setShadow(...TEXT_SHADOW);
  }

  createDeviceSwitch() {
    const right = GAME_WIDTH - 90;
    const y = 160;
    this.deviceLabels = [
      { device: DEVICE.KEYBOARD, label: 'Teclado' },
      { device: DEVICE.GAMEPAD, label: 'Mando' },
    ].map(({ device, label }) => {
      const text = this.add
        .text(0, y, label, textStyle({ fontSize: '30px', color: CSS.CREAM }))
        .setOrigin(1, 0.5)
        .setShadow(...TEXT_SHADOW)
        .setInteractive({ useHandCursor: true });
      text.on('pointerdown', () => {
        if (this.busy) return;
        this.device = device;
        this.render();
      });
      return { device, text };
    });
    this.deviceLabels[1].text.setX(right);
    this.deviceLabels[0].text.setX(right - this.deviceLabels[1].text.width - 40);
    this.add
      .text(right - this.deviceLabels[1].text.width - 20, y, '·', textStyle({ fontSize: '30px', color: CSS.CREAM }))
      .setOrigin(0.5);
  }

  // ---------------------------------------------------------------- contenido

  render() {
    const page = CONTROLS_PAGES[this.pageIndex];

    // Pestañas: la elegida dentro del marco dorado del menú.
    this.tabFrame.clear();
    this.tabs.forEach((tab, index) => {
      const active = index === this.pageIndex;
      tab.setColor(active ? '#FFF4E0' : CSS.CREAM).setAlpha(active ? 1 : 0.6);
      if (active) drawOptionFrame(this.tabFrame, tab.x, tab.y, tab.width + 90, 62);
    });

    this.deviceLabels.forEach(({ device, text }) => {
      const active = device === this.device;
      text.setColor(active ? CSS.GOLD : CSS.CREAM).setFontStyle(active ? 'bold' : '').setAlpha(active ? 1 : 0.55);
    });

    this.content.removeAll(true);
    const twoColumns = page.rows.length > MAX_ROWS_PER_COLUMN;
    const columns = twoColumns
      ? [page.rows.slice(0, MAX_ROWS_PER_COLUMN), page.rows.slice(MAX_ROWS_PER_COLUMN)]
      : [page.rows];
    const columnLeft = twoColumns ? [150, CENTER_X + 60] : [CENTER_X - 430];

    columns.forEach((rows, columnIndex) => {
      rows.forEach((row, rowIndex) => this.addRow(columnLeft[columnIndex], ROWS_TOP + rowIndex * ROW_HEIGHT, row));
    });

    const rowsBottom = ROWS_TOP + Math.min(page.rows.length, MAX_ROWS_PER_COLUMN) * ROW_HEIGHT;
    const lines = this.add.graphics();
    drawSeparator(lines, CENTER_X, rowsBottom + 10, 150);
    this.content.add(lines);

    const notes = [...(page.notes ?? []), 'Algunas acciones se aprenden más adelante en el viaje.'];
    notes.forEach((note, index) => {
      this.content.add(
        this.add
          .text(CENTER_X, rowsBottom + 62 + index * 42, note, textStyle({ fontSize: '28px', fontStyle: 'italic', color: CSS.CREAM }))
          .setOrigin(0.5)
          .setShadow(...TEXT_SHADOW)
          .setAlpha(index === notes.length - 1 ? 0.6 : 0.9),
      );
    });

    this.updateFooter();
  }

  addRow(x, y, row) {
    const icons =
      this.device === DEVICE.GAMEPAD
        ? row.pad.map((id) => padButton(this, id))
        : row.keys.map((label) => keyCap(this, label));
    this.content.add(iconRow(this, x + 110, y, icons, row.combo, CSS.CREAM));

    const label = this.add
      .text(x + 240, y, row.label, textStyle({ fontSize: '34px', fontStyle: 'bold', color: CSS.CREAM }))
      .setOrigin(0, 0.5)
      .setShadow(...TEXT_SHADOW);
    this.content.add(label);
    if (row.note) {
      this.content.add(
        this.add
          .text(x + 240 + label.width + 16, y + 2, `— ${row.note}`, textStyle({ fontSize: '27px', fontStyle: 'italic', color: CSS.CREAM }))
          .setOrigin(0, 0.5)
          .setShadow(...TEXT_SHADOW)
          .setAlpha(0.75),
      );
    }
  }

  updateFooter() {
    this.footer.setText(
      this.device === DEVICE.GAMEPAD
        ? '◂ ▸  Página        Ⓨ  Ver teclado        Ⓑ  Volver'
        : '← →  Página        T  Ver mando        Esc  Volver',
    );
  }

  // ---------------------------------------------------------------- entrada

  update() {
    if (this.busy) return;
    if (this.controls.justPressed('left')) this.showPage(this.pageIndex - 1);
    else if (this.controls.justPressed('right')) this.showPage(this.pageIndex + 1);
    else if (this.controls.justPressed('switchDevice')) {
      this.device = this.device === DEVICE.GAMEPAD ? DEVICE.KEYBOARD : DEVICE.GAMEPAD;
      this.render();
    } else if (this.controls.justPressed('back')) this.close();
  }

  showPage(index) {
    this.pageIndex = Phaser.Math.Wrap(index, 0, CONTROLS_PAGES.length);
    this.render();
  }

  /** Si el jugador empieza a usar otro dispositivo, la pantalla lo sigue. */
  onDeviceUsed(_parent, device) {
    if (device !== this.device) {
      this.device = device;
      this.render();
    }
  }

  close() {
    this.busy = true;
    inkTransition(this, {
      mode: 'cover',
      duration: 350,
      onDone: () => {
        if (this.overlayOf) {
          this.scene.resume(this.overlayOf);
          this.scene.stop();
        } else {
          this.scene.start(this.returnTo, { select: 'controls' });
        }
      },
    });
  }
}
