import Phaser from 'phaser';

// Lectura unificada de teclado y mando para un conjunto de acciones (config/controls.js).
// También detecta qué dispositivo está usando el jugador y lo guarda en el registro global,
// para que cada pantalla muestre las teclas o los botones correctos (flujo.md §4).

export const DEVICE = Object.freeze({ KEYBOARD: 'keyboard', GAMEPAD: 'gamepad' });
export const DEVICE_KEY = 'inputDevice';

const STICK_THRESHOLD = 0.55;

export class InputController {
  /**
   * @param {Phaser.Scene} scene
   * @param {Record<string, {keys?: string[], pad?: number[], stick?: 'up'|'down'|'left'|'right'}>} bindings
   */
  constructor(scene, bindings) {
    this.scene = scene;
    this.bindings = bindings;
    this.current = {};
    this.previous = {};
    this.pressedNow = {};
    this.tapped = new Set(); // códigos de tecla pulsados desde el último fotograma

    const keyboard = scene.input.keyboard;
    this.keys = {};
    for (const [action, binding] of Object.entries(bindings)) {
      // enableCapture = true: evita que Espacio, flechas o Tab muevan la página del navegador.
      this.keys[action] = (binding.keys ?? []).map((name) =>
        keyboard.addKey(Phaser.Input.Keyboard.KeyCodes[name], true, false),
      );
    }

    if (!scene.registry.has(DEVICE_KEY)) scene.registry.set(DEVICE_KEY, DEVICE.KEYBOARD);

    keyboard.on('keydown', this.onKeyboardUsed, this);
    scene.input.gamepad?.on('down', this.onGamepadUsed, this);
    scene.events.on(Phaser.Scenes.Events.PRE_UPDATE, this.update, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Dispositivo usado por última vez: 'keyboard' o 'gamepad'. */
  get device() {
    return this.scene.registry.get(DEVICE_KEY);
  }

  /** La acción está pulsada en este momento. */
  isDown(action) {
    return Boolean(this.current[action]);
  }

  /** La acción se pulsó en este fotograma (no se repite al mantener). */
  justPressed(action) {
    return Boolean(this.pressedNow[action] || (this.current[action] && !this.previous[action]));
  }

  update() {
    const pad = this.getPad();
    let stickMoved = false;

    this.previous = this.current;
    this.current = {};
    this.pressedNow = {};
    for (const [action, binding] of Object.entries(this.bindings)) {
      // Pulsaciones registradas por evento: así no se pierde un toque tan breve que la tecla
      // ya se soltó antes de este fotograma (Key.isDown y JustDown no lo verían).
      this.pressedNow[action] = this.keys[action].some((key) => this.tapped.has(key.keyCode));
      const byKey = this.keys[action].some((key) => key.isDown);
      const byButton = pad ? (binding.pad ?? []).some((index) => pad.buttons[index]?.pressed) : false;
      const byStick = pad && binding.stick ? this.stickPoints(pad, binding.stick) : false;
      if (byStick) stickMoved = true;
      this.current[action] = byKey || byButton || byStick;
    }

    this.tapped.clear();
    if (stickMoved) this.setDevice(DEVICE.GAMEPAD);
  }

  getPad() {
    const plugin = this.scene.input.gamepad;
    if (!plugin || plugin.total === 0) return null;
    return plugin.gamepads.find((pad) => pad && pad.connected) ?? null;
  }

  stickPoints(pad, direction) {
    const { x, y } = pad.leftStick;
    switch (direction) {
      case 'up':
        return y < -STICK_THRESHOLD;
      case 'down':
        return y > STICK_THRESHOLD;
      case 'left':
        return x < -STICK_THRESHOLD;
      case 'right':
        return x > STICK_THRESHOLD;
      default:
        return false;
    }
  }

  onKeyboardUsed(event) {
    if (!event.repeat) this.tapped.add(event.keyCode);
    this.setDevice(DEVICE.KEYBOARD);
  }

  onGamepadUsed() {
    this.setDevice(DEVICE.GAMEPAD);
  }

  setDevice(device) {
    if (this.scene.registry.get(DEVICE_KEY) !== device) this.scene.registry.set(DEVICE_KEY, device);
  }

  destroy() {
    this.scene.input.keyboard?.off('keydown', this.onKeyboardUsed, this);
    this.scene.input.gamepad?.off('down', this.onGamepadUsed, this);
    this.scene.events.off(Phaser.Scenes.Events.PRE_UPDATE, this.update, this);
  }
}
