import Phaser from 'phaser';
import {
  CAR,
  buildCarBody,
  buildEar,
  buildMouseBody,
  buildMouseHead,
  buildMouseTail,
  buildScarfTail,
  buildSteeringWheel,
  buildWheel,
  carPalette,
  CHARACTER_PALETTE,
  MOUSE_FACES,
  type MouseBodyPose,
  type MouseFace,
} from '../art/characters';
import type { CarColor } from '../../services/storage/storage';

const WHEEL_FRAMES = 3;

/** Generates every character texture once per car colour. */
export function ensureCharacterTextures(scene: Phaser.Scene, color: CarColor) {
  const tex = scene.textures;
  const add = (key: string, canvas: HTMLCanvasElement) => {
    if (!tex.exists(key)) tex.addCanvas(key, canvas);
  };
  add(`car-${color}`, buildCarBody().toCanvas(carPalette(color)));
  const p = CHARACTER_PALETTE;
  for (let i = 0; i < WHEEL_FRAMES; i++) add(`wheel-${i}`, buildWheel(i).toCanvas(p));
  for (const f of MOUSE_FACES) add(`mouse-head-${f}`, buildMouseHead(f).toCanvas(p));
  for (const pose of ['drive', 'cheer', 'slump'] as const) add(`mouse-body-${pose}`, buildMouseBody(pose).toCanvas(p));
  add('mouse-ear', buildEar().toCanvas(p));
  add('mouse-ear-back', buildEar(true).toCanvas(p));
  add('mouse-tail', buildMouseTail().toCanvas(p));
  add('steering', buildSteeringWheel().toCanvas(p));
  add('scarf-0', buildScarfTail(0).toCanvas(p));
  add('scarf-1', buildScarfTail(1).toCanvas(p));
}

/**
 * The hero: a small brown mouse in a tiny vintage roadster. Built from
 * separate parts so it can emote: ears droop, paws cheer, the chassis leans
 * into acceleration and wheels spin with the road.
 * Local origin (0,0) is the ground point between the wheels.
 */
export class MouseCar extends Phaser.GameObjects.Container {
  private chassis: Phaser.GameObjects.Container;
  private carBody!: Phaser.GameObjects.Image;
  private wheels: Phaser.GameObjects.Image[] = [];
  private head!: Phaser.GameObjects.Image;
  private torso!: Phaser.GameObjects.Image;
  private earFront!: Phaser.GameObjects.Image;
  private earBack!: Phaser.GameObjects.Image;
  private scarf!: Phaser.GameObjects.Image;
  private tail!: Phaser.GameObjects.Image;
  private headGroup: Phaser.GameObjects.Container;
  private headBaseY = 0;
  private torsoBaseY = 0;

  private wheelDistance = 0;
  private time = 0;
  private nextBlink = 2000;
  private blinkUntil = 0;
  private moodFace: MouseFace = 'normal';
  private moodUntil = 0;
  private pose: MouseBodyPose = 'drive';
  private earsDroop = false;
  private reducedMotion = false;
  private leanTween?: Phaser.Tweens.Tween;
  private hopTween?: Phaser.Tweens.Tween;
  private shudderTween?: Phaser.Tweens.Tween;
  private chassisBaseX = 0;
  private baseY = 0;
  /** Current hop height (tweened). */
  lift = 0;
  speed = 0; // virtual px per second (for wheel spin)
  bounce = 1;

  constructor(scene: Phaser.Scene, x: number, y: number, color: CarColor) {
    super(scene, x, y);
    ensureCharacterTextures(scene, color);
    const left = -CAR.w / 2;
    const top = -CAR.h;
    // Chassis pivots around the rear wheel so it can lean back on acceleration.
    const pivot = { x: left + CAR.rearWheel.x, y: top + CAR.rearWheel.y };
    this.chassis = scene.add.container(pivot.x, pivot.y);
    this.chassisBaseX = pivot.x;
    this.baseY = y;
    const cx = (v: number) => left + v - pivot.x;
    const cy = (v: number) => top + v - pivot.y;

    this.tail = scene.add.image(cx(-6), cy(13), 'mouse-tail').setOrigin(0, 0.5);
    this.scarf = scene.add.image(cx(3), cy(4), 'scarf-0').setOrigin(0, 0.3);
    this.torso = scene.add.image(cx(12), cy(0), 'mouse-body-drive').setOrigin(0, 0);
    // Head group (head + ears) so the head can nod independently.
    this.headGroup = scene.add.container(cx(21), cy(2));
    this.headBaseY = cy(2);
    this.torsoBaseY = cy(0);
    this.earBack = scene.add.image(-7, -3, 'mouse-ear-back').setOrigin(0.5, 0.85);
    this.head = scene.add.image(-9, -10, 'mouse-head-normal').setOrigin(0, 0);
    this.earFront = scene.add.image(-3, -4, 'mouse-ear').setOrigin(0.5, 0.85);
    this.headGroup.add([this.earBack, this.head, this.earFront]);
    this.carBody = scene.add.image(cx(0), cy(0), `car-${color}`).setOrigin(0, 0);
    const steering = scene.add.image(cx(25), cy(6), 'steering').setOrigin(0, 0);
    this.chassis.add([this.tail, this.scarf, this.torso, this.headGroup, this.carBody, steering]);

    for (const wh of [CAR.rearWheel, CAR.frontWheel]) {
      this.wheels.push(scene.add.image(left + wh.x, top + wh.y, 'wheel-0'));
    }
    this.add([...this.wheels, this.chassis]);
    scene.add.existing(this);
  }

  setColor(color: CarColor) {
    ensureCharacterTextures(this.scene, color);
    this.carBody.setTexture(`car-${color}`);
  }

  setReducedMotion(v: boolean) {
    this.reducedMotion = v;
  }

  update(dtMs: number) {
    this.time += dtMs;
    this.y = this.baseY - this.lift;
    // Wheels: rotate spokes in proportion to distance travelled.
    this.wheelDistance += (this.speed * dtMs) / 1000;
    const frame = Math.floor(this.wheelDistance / 2) % WHEEL_FRAMES;
    this.wheels.forEach((w) => w.setTexture(`wheel-${(frame + WHEEL_FRAMES) % WHEEL_FRAMES}`));

    // Engine idle bob and scarf flutter.
    const motion = this.reducedMotion ? 0 : 1;
    const bobRate = 0.012 + Math.min(this.speed, 160) * 0.0002;
    const bob = Math.sin(this.time * bobRate) > 0.3 ? -1 : 0;
    this.chassis.y = -CAR.h + CAR.rearWheel.y + bob * motion * this.bounce;
    this.scarf.setTexture(Math.floor(this.time / (this.speed > 40 ? 90 : 200)) % 2 ? 'scarf-1' : 'scarf-0');
    this.tail.rotation = Math.sin(this.time * 0.006) * 0.25 * motion;
    const slump = this.pose === 'slump' ? 2 : 0;
    this.headGroup.y = this.headBaseY + slump + (Math.sin(this.time * 0.004) > 0.6 ? -1 : 0) * motion;

    // Blinking and temporary moods.
    if (this.time > this.nextBlink) {
      this.blinkUntil = this.time + 140;
      this.nextBlink = this.time + 2200 + Math.random() * 2600;
    }
    if (this.moodUntil && this.time > this.moodUntil) {
      this.moodUntil = 0;
      this.moodFace = 'normal';
      this.setPose('drive');
      this.setEars(false);
    }
    const face = this.time < this.blinkUntil && this.moodFace !== 'happy' && this.moodFace !== 'sad' ? 'blink' : this.moodFace;
    this.head.setTexture(`mouse-head-${face}`);
  }

  setPose(pose: MouseBodyPose) {
    this.pose = pose;
    this.torso.setTexture(`mouse-body-${pose}`);
    this.torso.y = this.torsoBaseY + (pose === 'cheer' ? -2 : pose === 'slump' ? 2 : 0);
  }

  setEars(droop: boolean) {
    if (this.earsDroop === droop) return;
    this.earsDroop = droop;
    const dur = this.reducedMotion ? 0 : 220;
    this.scene.tweens.add({ targets: this.earFront, rotation: droop ? -1.1 : 0, y: droop ? -1 : -4, duration: dur, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: this.earBack, rotation: droop ? -1.2 : 0, y: droop ? 0 : -3, duration: dur, ease: 'Back.Out' });
  }

  /** Show a face for a while, then return to normal. */
  mood(face: MouseFace, ms: number, pose: MouseBodyPose = this.pose, droop = false) {
    this.moodFace = face;
    this.moodUntil = ms > 0 ? this.time + ms : 0;
    this.setPose(pose);
    this.setEars(droop);
  }

  /** Persistent mood (until changed). */
  setMood(face: MouseFace, pose: MouseBodyPose = 'drive', droop = false) {
    this.moodFace = face;
    this.moodUntil = 0;
    this.setPose(pose);
    this.setEars(droop);
  }

  /** Lean back (positive, acceleration) or forward (negative, excitement). */
  lean(amount: number, ms: number) {
    if (this.reducedMotion) return;
    this.leanTween?.stop();
    this.chassis.rotation = 0;
    this.leanTween = this.scene.tweens.add({
      targets: this.chassis,
      rotation: -amount,
      duration: ms * 0.3,
      yoyo: true,
      hold: ms * 0.4,
      ease: 'Sine.Out',
      onStop: () => (this.chassis.rotation = 0),
    });
  }

  hop(height = 6) {
    if (this.reducedMotion) return;
    this.hopTween?.stop();
    this.lift = 0;
    this.hopTween = this.scene.tweens.add({ targets: this, lift: height, duration: 160, yoyo: true, ease: 'Quad.Out', onStop: () => (this.lift = 0) });
  }

  /** Quick rattle for a mistake. */
  shudder() {
    if (this.reducedMotion) return;
    this.shudderTween?.stop();
    this.chassis.x = this.chassisBaseX;
    this.shudderTween = this.scene.tweens.add({
      targets: this.chassis,
      x: this.chassisBaseX + 1,
      duration: 40,
      yoyo: true,
      repeat: 4,
      onStop: () => (this.chassis.x = this.chassisBaseX),
    });
  }

  /** Road position; hops are applied on top of this. */
  setBaseY(y: number) {
    this.baseY = y;
  }

  /** Rear of the car in local space (for exhaust/nitro). */
  exhaustPoint(): { x: number; y: number } {
    return { x: -CAR.w / 2 + 1, y: -8 };
  }
}
