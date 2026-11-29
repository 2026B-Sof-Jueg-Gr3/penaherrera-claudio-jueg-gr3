import Phaser from 'phaser';
import { COLOR } from '../config/palette.js';
import { CHARACTER_HEIGHT } from '../config/scale.js';
import { PLAYER_BINDINGS, PAD } from '../config/controls.js';
import { MOVE } from '../config/movement.js';
import { InputController } from '../systems/Input.js';
import { hasSprites, setupCharacterSprite, animDuration } from './characterSprites.js';

// Inti (personajes.md §2, mecanicas.md §2 y §7).
// Fase 2.1: caminar, correr y saltar. Fase 2.2: trepar y empujar piedras.
// Salto: con el "núcleo de sensación" de la skill `platformer`:
// salto recordado (buffer), margen tras dejar el borde (coyote), altura variable, media
// gravedad en la cima, caída más rápida y velocidad máxima de caída.
// La lógica corre en cada paso fijo de la física ('worldstep'), contada en pasos enteros.
//
// Fase 6: con los sprites del autor (objects/characterSprites.js) Inti se anima; sin ellos usa la
// figura provisional. La lógica del movimiento es la misma en los dos casos.

const NEVER = -1e9;
const BODY = { width: 44, height: 104 }; // personajes.md §2: colisión 44 × 104
const FALL_HURT = 3.5 * CHARACTER_HEIGHT.INTI; // caer más de 3.5 Inti de alto duele (un ovillo)
const CROUCH = { sx: 1.08, sy: 0.58 }; // agachado: el dibujo (y su cuerpo de choque) se aplasta a poco más de la mitad

/** Dibuja una vez la figura provisional de Inti, al doble de tamaño (se muestra a 0.5). */
function createProvisionalTexture(scene) {
  const key = 'inti-provisional';
  if (scene.textures.exists(key)) return key;
  const w = 120;
  const h = CHARACTER_HEIGHT.INTI * 2; // 240
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  const ink = (width = 5) => g.lineStyle(width, COLOR.INK, 1);

  // Piernas y botas
  g.fillStyle(0xd9c9a8, 1);
  g.fillRect(40, 176, 16, 44);
  g.fillRect(64, 176, 16, 44);
  g.fillStyle(0x4a3226, 1);
  g.fillRoundedRect(34, 210, 26, 24, 6);
  g.fillRoundedRect(60, 210, 26, 24, 6);
  ink(4);
  g.strokeRoundedRect(34, 210, 26, 24, 6);
  g.strokeRoundedRect(60, 210, 26, 24, 6);

  // Poncho azul marino
  g.fillStyle(COLOR.PONCHO, 1);
  g.fillPoints([{ x: 60, y: 92 }, { x: 108, y: 184 }, { x: 12, y: 184 }], true);
  ink();
  g.strokePoints([{ x: 60, y: 92 }, { x: 108, y: 184 }, { x: 12, y: 184 }], true);

  // Bufanda roja
  g.fillStyle(COLOR.ANDEAN_RED, 1);
  g.fillRoundedRect(30, 92, 60, 22, 10);
  g.fillRect(70, 104, 14, 34);
  ink(4);
  g.strokeRoundedRect(30, 92, 60, 22, 10);

  // Cabeza
  g.fillStyle(COLOR.CREAM, 1);
  g.fillCircle(60, 70, 30);
  ink();
  g.strokeCircle(60, 70, 30);
  g.fillStyle(COLOR.INK, 1);
  g.fillEllipse(70, 70, 9, 14); // ojo (mira a la derecha)
  g.fillStyle(COLOR.CHEEK, 0.9);
  g.fillCircle(80, 82, 6);

  // Pelo y sombrero de fieltro café con cinta
  g.fillStyle(0x221a2e, 1);
  g.fillEllipse(48, 50, 50, 22);
  g.fillStyle(0x6b4a34, 1);
  g.fillEllipse(60, 44, 104, 18); // ala
  g.fillRoundedRect(34, 12, 52, 34, 10); // copa
  ink();
  g.strokeEllipse(60, 44, 104, 18);
  g.strokeRoundedRect(34, 12, 52, 34, 10);
  g.fillStyle(COLOR.GOLD, 1);
  g.fillRect(34, 32, 52, 7);
  g.fillStyle(COLOR.ANDEAN_RED, 1);
  for (let x = 38; x < 84; x += 12) g.fillRect(x, 32, 5, 7);

  g.generateTexture(key, w, h);
  g.destroy();
  return key;
}

/** Inti tapado con el poncho (mecanicas.md §2): el poncho le cubre la cabeza y el sombrero. */
function createPonchoTexture(scene) {
  const key = 'inti-poncho';
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xd9c9a8, 1);
  g.fillRect(40, 186, 16, 34);
  g.fillRect(64, 186, 16, 34);
  g.fillStyle(0x4a3226, 1);
  g.fillRoundedRect(34, 210, 26, 24, 6);
  g.fillRoundedRect(60, 210, 26, 24, 6);
  g.fillStyle(COLOR.PONCHO, 1);
  g.fillPoints([{ x: 60, y: 40 }, { x: 104, y: 92 }, { x: 110, y: 192 }, { x: 10, y: 192 }, { x: 16, y: 92 }], true);
  g.lineStyle(5, COLOR.INK, 1);
  g.strokePoints([{ x: 60, y: 40 }, { x: 104, y: 92 }, { x: 110, y: 192 }, { x: 10, y: 192 }, { x: 16, y: 92 }], true);
  g.fillStyle(COLOR.INK, 1);
  g.fillEllipse(76, 96, 7, 10); // un ojo asoma de reojo
  g.fillStyle(COLOR.ANDEAN_RED, 1);
  g.fillRect(70, 120, 14, 30);
  g.generateTexture(key, 120, 240);
  g.destroy();
  return key;
}

export default class Player extends Phaser.Physics.Arcade.Sprite {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x  centro de los pies
   * @param {number} y  línea del suelo
   */
  constructor(scene, x, y) {
    const animated = hasSprites(scene, 'inti');
    super(scene, x, y, animated ? 'inti-espera-1' : createProvisionalTexture(scene));
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.animated = animated;

    if (animated) {
      // Escala: del sombrero a las botas mide 120 px (H). Apoyo: la línea de los pies, en el
      // centro del cuerpo; así al voltearse el dibujo gira sobre su propio eje.
      // Caja de colisión: 44 × 104 en pantalla (personajes.md §2).
      this.baseScale = setupCharacterSprite(this, 'inti', BODY);
      this.play('inti-espera');
    } else {
      this.baseScale = 0.5;
      this.setOrigin(0.5, 1).setScale(0.5);
      // El cuerpo se mide en píxeles de la textura (doble tamaño): 44 × 104 en pantalla.
      this.body.setSize(BODY.width * 2, BODY.height * 2).setOffset((120 - BODY.width * 2) / 2, 240 - BODY.height * 2);
    }
    this.action = null; // animación de una acción en curso (azadón, cavar): manda sobre las demás
    this.body.setAllowGravity(false); // la gravedad la aplica el controlador (subida ≠ caída)
    this.body.setMaxVelocityY(MOVE.MAX_FALL_SPEED);
    this.setCollideWorldBounds(true);

    this.controls = new InputController(scene, PLAYER_BINDINGS); // no se llama `input`: ese nombre ya lo usa Phaser
    this.tick = 0;
    this.lastGroundTick = NEVER;
    this.lastPressTick = NEVER;
    this.padRunToggle = false;
    this.wasOnFloor = false;
    this.enabled = true;
    this.ponchoUp = false; //  tapado con el poncho
    this.canRun = true; //     lo controla la supervivencia (agotado: no corre)
    if (!animated) createPonchoTexture(scene);
    this.climbZones = []; //   zonas de trepar del nivel (las pone la escena)
    this.climbing = null; //   zona en la que está trepando, o null
    this.pushing = 0; //       dirección en que empuja una piedra este paso (la pone la escena)
    // Capítulo 1 (la quebrada) los activa; en el nivel 0 quedan apagados:
    this.canCrouch = false; // S en el suelo: agacharse para pasar bajo techos bajos
    this.crouching = false;
    this.slide = null; //      { dir, speed }: en la grava se desliza cuesta abajo (la pone la escena)
    // Cuerpo de pie (en píxeles de la textura), para volver a él al levantarse.
    this.standBody = { w: this.body.sourceWidth, h: this.body.sourceHeight, ox: this.body.offset.x, oy: this.body.offset.y };

    scene.physics.world.on(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.readInput, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.physics?.world?.off(Phaser.Physics.Arcade.Events.WORLD_STEP, this.step, this); // al cerrar la escena la física ya puede no existir
      scene.events.off(Phaser.Scenes.Events.UPDATE, this.readInput, this);
    });
  }

  /** Cada fotograma: registra las pulsaciones para el siguiente paso de física. */
  readInput() {
    if (!this.enabled || this.riding) return;
    if (this.controls.justPressed('jump')) this.lastPressTick = this.tick;
    // Mando: pulsar el stick activa y desactiva correr (M-2). Teclado: mantener Shift.
    const pad = this.controls.getPad();
    if (pad && this.controls.justPressed('run') && pad.buttons[PAD.LS]?.pressed) this.padRunToggle = !this.padRunToggle;
  }

  /** Un paso fijo de física (1/60 s). */
  step(delta) {
    if (!this.enabled || !this.body) return;
    if (this.riding) {
      this.sitOn(this.riding);
      this.animate('espera');
      return;
    }
    const dt = delta;
    const body = this.body;
    const onFloor = body.blocked.down || body.touching.down;
    this.tick += 1;

    // --- trepar (mecanicas.md §2: arriba junto a una superficie trepable)
    if (!this.climbing && this.controls.isDown('up') && this.tick >= (this.noGrabUntil ?? 0)) {
      this.climbing = this.touchingClimbZone();
      if (this.climbing) this.lastPressTick = NEVER; // un salto pulsado antes no cuenta como salto de pared
    }
    if (this.climbing) {
      this.airTopY = this.y; // trepando no se cae: la altura de caída se cuenta desde aquí
      this.stepClimb(dt);
      this.animate('saltar'); // aún no hay cuadros de trepar: la pose de salto, brazos arriba
      return;
    }

    // --- poncho: mantener L, camina despacio y no salta
    const poncho = this.controls.isDown('poncho') && onFloor;
    if (poncho !== this.ponchoUp) {
      this.ponchoUp = poncho;
      if (this.animated) this.setTint(poncho ? 0xb9b4dc : 0xffffff); // aún no hay pose de "tapado"
      else this.setTexture(poncho ? 'inti-poncho' : 'inti-provisional');
    }

    // --- agacharse (capítulo 1): S en el suelo. Bajo un techo bajo no se puede levantar.
    this.updateCrouch(onFloor && !poncho && this.canCrouch && this.controls.isDown('down'));

    // --- horizontal
    const dir = (this.controls.isDown('right') ? 1 : 0) - (this.controls.isDown('left') ? 1 : 0);
    const keyboardRun = this.controls.keys.run.some((key) => key.isDown);
    const running = (keyboardRun || this.padRunToggle) && this.canRun && !poncho;
    this.running = running && dir !== 0;
    if (dir === 0 && this.padRunToggle && onFloor) this.padRunToggle = false; // se detiene: deja de correr
    let target = dir * (running ? MOVE.RUN_SPEED : MOVE.WALK_SPEED);
    if (this.pushing && dir === this.pushing) target = dir * MOVE.PUSH_SPEED; // empujar es lento
    if (poncho) target *= 0.5;
    if (this.lookingClosely) target = dir * Math.min(Math.abs(target), MOVE.WALK_SPEED * 0.5); // M-5: despacio, sin correr
    if (this.crouching) target = dir * MOVE.WALK_SPEED * 0.65; // agachado: gatea despacio
    // Grava: se desliza cuesta abajo; empujar hacia abajo acelera, hacia arriba solo frena.
    if (this.slide) {
      const s = this.slide;
      target = s.dir * (s.speed + (dir === s.dir ? 140 : dir === -s.dir ? -260 : 0));
    }
    const accel = (dir === 0 && !this.slide ? MOVE.GROUND_DECEL : MOVE.GROUND_ACCEL) * (onFloor ? 1 : MOVE.AIR_CONTROL);
    let vx = body.velocity.x;
    // Tras un salto de pared, 0.15 s sin control lateral para que el impulso lo aleje (skill platformer).
    if (this.tick >= (this.lockSteerUntil ?? 0)) {
      vx = vx < target ? Math.min(vx + accel * dt, target) : Math.max(vx - accel * dt, target);
      body.setVelocityX(vx);
    }
    if (dir !== 0) this.setFlipX(dir < 0);

    // --- salto
    let vy = body.velocity.y;
    if (onFloor && vy >= 0) this.lastGroundTick = this.tick;
    const held = this.controls.isDown('jump');

    if (!poncho && !this.crouching && this.tick - this.lastPressTick <= MOVE.BUFFER_TICKS && this.tick - this.lastGroundTick <= MOVE.COYOTE_TICKS) {
      vy = MOVE.JUMP_VELOCITY;
      this.lastPressTick = NEVER;
      this.lastGroundTick = NEVER; // sin segundo salto dentro del margen
      if (!held) vy *= MOVE.JUMP_CUT; // el botón ya se soltó: salto corto
      this.squash(0.86, 1.14);
      this.scene.events.emit('sfx', 'salto');
    } else if (!held && vy < 0 && this.wasHoldingJump) {
      vy *= MOVE.JUMP_CUT; // soltó mientras subía
    }
    this.wasHoldingJump = held;

    // --- gravedad: se aplica siempre, también en el suelo, para que el choque con el suelo
    // se detecte en cada paso (si no, "en el suelo" parpadea y el salto a veces no responde).
    {
      let gravity = vy > 0 ? MOVE.RISE_GRAVITY * MOVE.FALL_GRAVITY_MULT : MOVE.RISE_GRAVITY;
      if (held && Math.abs(vy) < Math.abs(MOVE.JUMP_VELOCITY) * MOVE.APEX_THRESHOLD) gravity *= MOVE.APEX_HANG;
      vy = Math.min(vy + gravity * dt, MOVE.MAX_FALL_SPEED);
    }
    if (body.blocked.up && vy < 0) vy = 0; // golpe en el techo: termina la subida
    body.setVelocityY(vy);

    // --- aterrizaje
    if (onFloor && !this.wasOnFloor && this.lastFallSpeed > 500) {
      this.squash(1.12, 0.88);
      this.scene.events.emit('sfx', 'aterrizaje', { vol: Math.min(1.2, this.lastFallSpeed / 1100) });
    }
    // Pasos: uno cada ~0.3 s mientras camina (más seguidos si corre).
    if (onFloor && Math.abs(body.velocity.x) > 80) {
      this.stepTimer = (this.stepTimer ?? 0) - dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = Math.abs(body.velocity.x) > 450 ? 0.22 : 0.32;
        this.scene.events.emit('sfx', 'paso');
      }
    } else this.stepTimer = 0.05;
    // Altura de la caída: desde lo más alto del salto (o del borde) hasta donde aterriza.
    if (onFloor) {
      if (!this.wasOnFloor && this.airTopY !== undefined && this.y - this.airTopY > FALL_HURT) {
        this.scene.events.emit('hurt', { reason: 'caida' });
      }
      this.airTopY = this.y;
    } else {
      this.airTopY = Math.min(this.airTopY ?? this.y, this.y);
    }
    this.lastFallSpeed = vy;
    this.wasOnFloor = onFloor;

    // --- animación según lo que hace
    if (this.crouching && onFloor) {
      // Agachado: sus cuadros (inicio, descenso, agachado); gateando, el último cuadro.
      if (this.animated && !this.anims.isPlaying) this.setTexture('inti-agacharse-3');
    } else if (!onFloor) this.animate(vy < 0 ? 'saltar' : 'caer');
    else if (this.slide) this.animate('caer'); // deslizándose: la pose de caída, hasta que haya cuadros propios
    else if (Math.abs(body.velocity.x) > 30 && dir !== 0) {
      const pushing = this.pushing && dir === this.pushing;
      this.animate(this.running ? 'correr' : 'caminar', pushing || poncho ? 0.6 : 1);
    } else this.animate(poncho ? 'poncho' : 'espera');
  }

  /**
   * Agacharse: con los cuadros del autor (agacharse: inicio, descenso, agachado); sin ellos, el
   * dibujo provisional se aplasta. El cuerpo de choque baja a poco más de la mitad, con los pies
   * donde están. Al soltar S solo se levanta si no hay techo encima.
   */
  updateCrouch(want) {
    const body = this.body;
    const sb = this.standBody;
    const art = this.animated && this.scene.anims.exists('inti-agacharse');
    if (want === this.crouching) {
      if (this.crouching && !art) this.setScale(this.baseScale * CROUCH.sx, this.baseScale * CROUCH.sy);
      return;
    }
    if (want) {
      this.crouching = true;
      this.squashTween?.stop();
      this.setScale(this.baseScale);
      const h = sb.h * CROUCH.sy;
      body.setSize(sb.w, h, false).setOffset(sb.ox, sb.oy + (sb.h - h));
      if (art) {
        this.action = null;
        this.still = false;
        this.play('inti-agacharse');
      } else this.setScale(this.baseScale * CROUCH.sx, this.baseScale * CROUCH.sy);
      return;
    }
    // ¿Cabe de pie? Se mira si alguna roca ocupa el espacio de la cabeza.
    const extra = body.height / CROUCH.sy - body.height;
    const hits = this.scene.physics.overlapRect(body.x + 2, body.y - extra, body.width - 4, extra - 2, false, true);
    if (hits.some((b) => b.checkCollision.down)) return; // techo bajo: sigue agachado
    this.crouching = false;
    body.setSize(sb.w, sb.h, false).setOffset(sb.ox, sb.oy);
    this.setScale(this.baseScale);
    if (art) this.play('inti-espera');
  }

  /**
   * Pone una animación si no está ya puesta. Una acción (azadón) en curso manda sobre todo
   * menos el aire. `speed`: más lenta al empujar o tapado con el poncho.
   */
  animate(name, speed = 1) {
    if (!this.animated) return;
    if (this.action && name !== 'saltar' && name !== 'caer') return;
    if (this.action) this.action = null; // saltó: la acción se corta
    if (name === 'poncho') {
      // Tapado: quieto con el poncho levantado (cuadro 2 de la espera).
      if (!this.still) this.stop().setTexture('inti-espera-2');
      this.still = true;
      return;
    }
    this.anims.timeScale = speed;
    // Saltar y caer tienen un cuadro y no se repiten: se quedan en él mientras sigue en el aire.
    const key = `inti-${name}`;
    if (this.still || this.anims.currentAnim?.key !== key) {
      this.still = false;
      this.play(key);
    }
  }

  /**
   * Acción con animación propia (golpe de azadón, cavar, espantar). Devuelve su duración en
   * segundos (0 si no hay sprites), para que quien la pide sepa cuándo termina.
   */
  playAction(name) {
    if (!this.animated || !this.scene.anims.exists(`inti-${name}`)) return 0;
    this.action = name;
    this.still = false;
    this.anims.timeScale = 1;
    this.play(`inti-${name}`);
    this.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.action === name) this.action = null;
    });
    return animDuration(this.scene, 'inti', name) / 1000;
  }

  /** Zona de trepar que toca el cuerpo de Inti, o null. */
  touchingClimbZone() {
    const b = this.body;
    return (
      this.climbZones.find(
        (z) => b.right > z.x && b.left < z.x + z.w && b.bottom > z.y + 8 && b.top < z.y + z.h,
      ) ?? null
    );
  }

  /** Paso de física mientras trepa: sin gravedad, arriba y abajo, salto hacia afuera. */
  stepClimb(dt) {
    const body = this.body;
    const zone = this.climbing;
    // `autoClimb`: llega a la sala de arriba trepando por la pared del hoyo y sigue subiendo solo
    // hasta salir (así el paso entre salas se ve continuo).
    const vertical = this.autoClimb ? -1 : (this.controls.isDown('down') ? 1 : 0) - (this.controls.isDown('up') ? 1 : 0);
    this.setFlipX(zone.side < 0); // mira hacia la pared
    body.setVelocity(zone.side * 30, vertical * MOVE.CLIMB_SPEED); // pegado a la pared
    if (vertical !== 0) {
      this.climbSound = (this.climbSound ?? 0) - dt;
      if (this.climbSound <= 0) {
        this.climbSound = 0.26;
        this.scene.events.emit('sfx', 'trepar');
      }
    }
    this.wasOnFloor = false;

    // Salto desde la pared: hacia afuera y un poco menos alto.
    if (this.tick - this.lastPressTick <= MOVE.BUFFER_TICKS) {
      this.lastPressTick = NEVER;
      this.climbing = null;
      this.noGrabUntil = this.tick + 18; // 0.3 s sin volver a agarrarse, aunque mantenga arriba
      this.lockSteerUntil = this.tick + 9;
      body.setVelocity(-zone.side * MOVE.CLIMB_JUMP_X, MOVE.JUMP_VELOCITY * MOVE.CLIMB_JUMP_MULT);
      this.wasHoldingJump = true;
      this.setFlipX(zone.side > 0);
      this.squash(0.86, 1.14);
      return;
    }
    // Llegó arriba: se impulsa sobre la cima.
    // (Margen de 16 px: pegado a la pared, el roce con la esquina de arriba lo frena a unos 10 px
    // de la cima y sin margen se quedaba colgado y se caía.)
    if (body.bottom <= zone.y + 16) {
      this.climbing = null;
      this.autoClimb = false;
      // Primero lo asoma sobre el borde (si no, la esquina le corta el impulso de lado).
      const lift = body.bottom - zone.y + 2;
      if (lift > 0) body.reset(this.x, this.y - lift);
      body.setVelocity(zone.side * 240, -460);
      this.lockSteerUntil = this.tick + 14; // que el impulso lo deje sobre el borde aunque no pulse nada
      this.squash(1.1, 0.9);
      return;
    }
    // Bajó hasta el suelo o se salió de la zona: suelta la pared.
    if ((vertical > 0 && (body.blocked.down || body.touching.down)) || !this.touchingClimbZone()) {
      this.climbing = null;
      this.autoClimb = false;
    }
  }

  /**
   * Se ve el golpe (skill game-feel): destello rojo, un empujón hacia atrás y parpadeo mientras
   * dura la invulnerabilidad (1.2 s, systems/Health.js).
   */
  hurtFeedback(fromX) {
    const away = fromX === undefined ? (this.flipX ? 1 : -1) : Math.sign(this.x - fromX) || 1;
    if (this.body?.enable) this.body.setVelocity(away * 260, -320);
    this.setTintFill(0xe0485c);
    this.scene.time.delayedCall(90, () => {
      this.clearTint();
      if (this.ponchoUp) this.setTint(0xb9b4dc);
    });
    this.blinkTween?.stop();
    this.blinkTween = this.scene.tweens.add({
      targets: this,
      alpha: 0.35,
      duration: 100,
      yoyo: true,
      repeat: 5,
      onComplete: () => this.setAlpha(1),
    });
    this.squash(0.9, 1.08);
  }

  /** Aplastar y estirar (skill `game-feel`): breve y vuelve a su forma. */
  squash(sx, sy) {
    this.squashTween?.stop(); // solo el aplastado anterior (no el parpadeo de un golpe)
    this.setScale(this.baseScale * sx, this.baseScale * sy);
    this.squashTween = this.scene.tweens.add({ targets: this, scaleX: this.baseScale, scaleY: this.baseScale, duration: 140, ease: 'Quad.easeOut' });
  }

  /** Durante la pausa no lee controles (la física ya está detenida y conserva la velocidad). */
  setEnabled(enabled) {
    this.enabled = enabled;
    this.lastPressTick = NEVER;
  }

  /**
   * Montar o desmontar a Wayra (personajes.md §6: la montura es un estado de Inti).
   * Montado, Inti no tiene cuerpo propio: va sentado en el lomo y Wayra lleva los controles.
   */
  setRiding(wayra, dropX) {
    if (wayra) {
      this.riding = wayra;
      this.leader = wayra;
      this.climbing = null;
      this.body.enable = false;
      this.setDepth(wayra.depth - 0.5); // detrás de la llama: sus piernas quedan tapadas
      // Si la llama trae los cuadros de Inti montado, Inti ya está dibujado en ellos.
      this.setVisible(!wayra.ridden);
      this.sitOn(wayra);
    } else {
      const from = this.riding;
      this.riding = null;
      this.leader = null;
      this.body.enable = true;
      this.setVisible(true);
      this.setDepth(from.depth);
      const side = from.flipX ? 1 : -1;
      // `dropX`: donde quedó Inti en la animación de bajar; sin ella, junto a la llama.
      this.body.reset(dropX ?? from.x + side * 70, from.body.bottom - 1);
      this.airTopY = this.y;
      this.setFlipX(from.flipX);
      if (dropX === undefined) this.squash(1.1, 0.9);
    }
  }

  /** Coloca a Inti sobre el lomo de Wayra. */
  sitOn(wayra) {
    this.setFlipX(wayra.flipX);
    this.setPosition(wayra.x + (wayra.flipX ? 12 : -12), wayra.y - 92);
  }

  /** ¿Mantiene Acción (para empujar)? */
  wantsToPush() {
    return this.controls.isDown('action');
  }

  /** Dirección en que camina (-1, 0, 1). */
  get moveDir() {
    return (this.controls.isDown('right') ? 1 : 0) - (this.controls.isDown('left') ? 1 : 0);
  }
}
