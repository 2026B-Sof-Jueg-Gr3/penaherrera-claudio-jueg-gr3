import { GAME_HEIGHT } from '../config/scale.js';

// Los días de un nivel (Fase 7): una lista de pasos por día, en `level.days` (el nivel 0 los
// toma de data/stories/nivel00Dias.js). Al terminar el último día, el nivel termina
// (`level.after`: la narrativa o el nivel que sigue; lo hace Game.endLevel).
// Cada paso puede empezar con una conversación (escena Talk), llevar a la abuelita a un lugar,
// cambiar la hora y mostrar una tarea. La tarea se cumple con lo que pasa en el juego:
//   'dig'    → se cavó una tierra blanda (Inti con el azadón o Yana)
//   'poncho' → Inti tapado con el poncho unos segundos (mientras está el arcoíris)
//   'fogata' → se prendió la fogata `id` (con `again`, también vale descansar en una ya prendida)
//   'pickup' → se recogió algo (`type` o `id`)
//   'mount'  → Inti montó a Wayra (R junto a la llama)
//   'yana-order' → se le dio a Yana la orden `type` (oler · ladrar · cavar · ven)
//   'yana-dig'   → Yana desenterró algo de una tierra blanda
//   'reach'  → Inti llegó al tramo `from`–`to` (a pie o montado)
//   'pack-cleared' → huyó toda la manada `id` (systems/Enemies.js)
//   'exit'   → Inti pasó la salida del nivel (la barrera de raíces rota)
// El avance se guarda en la partida (save.story = { day, step }).

export default class Story {
  /**
   * @param {Phaser.Scene} scene  la escena Game
   * @param {object} save         la partida (se escribe save.story)
   */
  constructor(scene, save) {
    this.scene = scene;
    this.save = save;
    save.story ??= { day: 1, step: 0 };
    this.state = save.story;
    this.ponchoTime = 0;
    this.active = false; // empieza cuando la escena lo pide (después del título del capítulo)
  }

  get days() {
    return this.scene.levelData?.days ?? [];
  }

  get day() {
    return this.days.find((d) => d.day === this.state.day) ?? null;
  }

  get step() {
    return this.day?.steps[this.state.step] ?? null;
  }

  /** Texto de la tarea pendiente (para la interfaz), o null. */
  get taskText() {
    return this.active && this.waiting ? this.step?.task ?? null : null;
  }

  /** Empieza (o retoma) el día guardado. */
  start() {
    if (!this.day) return; // días aún no escritos: juego libre
    this.active = true;
    // Al retomar a mitad del día: la hora del último paso que la cambió (y la abuelita en su
    // lugar), al instante.
    const before = this.day.steps.slice(0, this.state.step + 1);
    const time = before.filter((s) => s.time).pop()?.time;
    if (this.state.step > 0 && time && this.scene.lighting?.time !== time) this.scene.lighting?.setTime(time, 0);
    if (this.state.step === 0) this.showDayTitle(() => this.enterStep());
    else this.enterStep();
  }

  /** Título del día, como el del capítulo: aparece y se va. */
  showDayTitle(then) {
    if (this.day.title && this.scene.showBanner) this.scene.showBanner(this.day.title, then);
    else then();
  }

  /** Prepara el paso actual: hora, abuelita, arcoíris, conversación y tarea. */
  enterStep() {
    const step = this.step;
    if (!step) {
      this.finishDay();
      return;
    }
    const scene = this.scene;
    if (step.time && scene.lighting?.time !== step.time) scene.lighting?.setTime(step.time, 2500);
    if (step.grandma !== undefined) scene.grandma?.stay(step.grandma);
    if (step.rainbow) this.showRainbow();
    if (step.grandmaGo !== undefined) scene.grandma?.goTo(step.grandmaGo);
    this.waiting = false;
    this.ponchoTime = 0;
    const afterTalk = () => {
      if (step.give) this.give(step.give);
      if (!step.done || this.alreadyDone(step.done)) {
        this.completeStep();
        return;
      }
      this.waiting = true;
      scene.events.emit('story-task', step.task);
    };
    if (step.talk) scene.startTalk(step.talk, afterTalk);
    else afterTalk();
  }

  /** Lo que la abuelita le entrega a Inti al terminar la conversación (p. ej. { lena: 1 }). */
  give(items) {
    const inv = this.save.inventory;
    for (const [key, amount] of Object.entries(items)) inv[key] = (inv[key] ?? 0) + amount;
    if (items.lena) this.scene.events.emit('toast', 'La abuelita le da a Inti su atado de leña');
  }

  /** ¿La tarea ya estaba cumplida (p. ej. la fogata se prendió antes)? */
  alreadyDone(done) {
    if (done.event === 'fogata') return !done.again && this.save.lit.includes(done.id);
    if (done.event === 'mount') return Boolean(this.scene.player?.riding);
    if (done.event === 'yana-dig') {
      // Sin tierra blanda por cavar cerca de la casa, la tarea no se podría cumplir: se da por hecha.
      const near = (this.scene.digSpots ?? []).filter((s) => Math.abs(s.x - (done.near ?? 0)) < (done.range ?? 1000));
      return near.length > 0 && near.every((s) => this.save.dug.includes(s.x));
    }
    if (done.event === 'pickup' && done.id && this.save.taken.includes(done.id)) return true;
    if (done.event === 'pack-cleared') return Boolean(this.save.packsCleared?.includes(done.id));
    if (done.event === 'dig') return this.save.dug.length > 0; // ya se cavó antes de guardar
    if (done.event === 'chacra') return Boolean(this.save.chacraCavada);
    if (done.event === 'pickup' && done.type === 'azadon') return Boolean(this.save.inventory?.azadon);
    return false;
  }

  /** Algo pasó en el juego: si cumple la tarea pendiente, se avanza. */
  notify(event, data = {}) {
    const step = this.step;
    if (!this.active || !this.waiting || !step?.done) return;
    // Si Inti cavó con el azadón la tierra que tocaba a Yana, la tarea no queda trabada.
    if (event === 'dig' && step.done.event === 'yana-dig' && this.alreadyDone(step.done)) {
      this.completeStep();
      return;
    }
    if (step.done.event !== event) return;
    if (step.done.id && step.done.id !== data.id) return;
    if (step.done.type && step.done.type !== data.type) return;
    this.completeStep();
  }

  completeStep() {
    const step = this.step;
    this.waiting = false;
    if (step?.task) this.scene.events.emit('story-task-done', step.task);
    if (step?.rainbow) this.hideRainbow();
    this.state.step += 1;
    this.scene.events.emit('story-saved'); // la partida guarda el avance (Journey)
    // Un respiro entre la tarea cumplida y lo que sigue.
    this.scene.time.delayedCall(step?.task ? 900 : 200, () => this.enterStep());
  }

  finishDay() {
    this.active = false;
    this.scene.grandma?.wander();
    const nextDay = this.state.day + 1;
    this.state.day = nextDay;
    this.state.step = 0;
    this.scene.events.emit('story-day-end', nextDay);
    this.scene.events.emit('story-saved');
    if (this.days.some((d) => d.day === nextDay)) {
      this.start();
      return;
    }
    // Era el último día: termina el nivel (narrativa y nivel siguiente).
    this.scene.time.delayedCall(1200, () => this.scene.endLevel?.());
  }

  /** ¿El paso pendiente espera que Inti salga del nivel? */
  get wantsExit() {
    return this.active && this.waiting && this.step?.done?.event === 'exit';
  }

  /** Lo que dice la abuelita si se le habla: la pista de la tarea, o null (frase suelta). */
  grandmaHint() {
    return this.active && this.waiting ? this.step?.hint ?? null : null;
  }

  /** Cada fotograma (segundos). */
  update(dt) {
    const step = this.step;
    if (!this.active || !this.waiting) return;
    const p = this.scene.player;
    if (step?.done?.event === 'reach') {
      const x = (p.riding || p).x; // montado, cuenta la llama
      if (x >= (step.done.from ?? -Infinity) && x <= (step.done.to ?? Infinity)) this.notify('reach');
      return;
    }
    if (step?.done?.event !== 'poncho') return;
    this.ponchoTime = p.ponchoUp ? this.ponchoTime + dt : Math.max(0, this.ponchoTime - dt * 2);
    if (this.ponchoTime >= (step.done.seconds ?? 2)) this.notify('poncho');
  }

  // ---------------------------------------------------------------- el arcoíris (cuichig)

  /** Arco de siete colores sobre la quebrada, lejos (se mueve con las montañas). */
  showRainbow() {
    if (this.rainbow) return;
    const scene = this.scene;
    const colors = [0xd9534f, 0xf0883e, 0xf2c94c, 0x7bbf6a, 0x4fa3c7, 0x5b6fc4, 0x8e5fb8];
    const g = scene.add.graphics().setScrollFactor(0.12, 1).setDepth(12).setAlpha(0);
    const cx = 3600 * 0.12 + 500; // sobre la quebrada vista desde la chacra
    const cy = GAME_HEIGHT * 0.78;
    colors.forEach((c, i) => {
      g.lineStyle(16, c, 0.55);
      g.beginPath();
      g.arc(cx, cy, 640 - i * 15, Math.PI * 1.08, Math.PI * 1.92, false);
      g.strokePath();
    });
    g.noLight = true;
    this.rainbow = g;
    scene.tweens.add({ targets: g, alpha: 0.85, duration: 2500 });
  }

  hideRainbow() {
    const g = this.rainbow;
    if (!g) return;
    this.rainbow = null;
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 2500, onComplete: () => g.destroy() });
  }
}
