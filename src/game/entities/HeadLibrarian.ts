import Phaser from 'phaser';
import { buildDesk, buildOwl, buildStamp, CHARACTER_PALETTE, OWL_FACES, type OwlFace } from '../art/characters';

export function ensureOwlTextures(scene: Phaser.Scene) {
  const tex = scene.textures;
  for (const f of OWL_FACES) if (!tex.exists(`owl-${f}`)) tex.addCanvas(`owl-${f}`, buildOwl(f).toCanvas(CHARACTER_PALETTE));
  if (!tex.exists('owl-desk')) tex.addCanvas('owl-desk', buildDesk().toCanvas(CHARACTER_PALETTE));
  if (!tex.exists('owl-stamp')) tex.addCanvas('owl-stamp', buildStamp().toCanvas(CHARACTER_PALETTE));
}

/** The final boss: a towering owl peering over a towering desk. */
export class HeadLibrarian extends Phaser.GameObjects.Container {
  private owl: Phaser.GameObjects.Image;
  private desk: Phaser.GameObjects.Image;
  private face: OwlFace = 'stern';
  private time = 0;
  private nextBlink = 1500;
  private blinkUntil = 0;
  private faceUntil = 0;
  private reducedMotion = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    ensureOwlTextures(scene);
    this.owl = scene.add.image(0, -30, 'owl-stern').setOrigin(0.5, 1);
    this.desk = scene.add.image(0, 0, 'owl-desk').setOrigin(0.5, 1);
    this.add([this.owl, this.desk]);
    scene.add.existing(this);
    this.setVisible(false);
  }

  setReducedMotion(v: boolean) {
    this.reducedMotion = v;
  }

  appear() {
    this.setVisible(true);
    this.setFace('stern');
    this.owl.y = 10;
    this.owl.angle = 0;
    this.alpha = 0;
    this.scene.tweens.add({ targets: this, alpha: 1, duration: 400 });
    this.scene.tweens.add({ targets: this.owl, y: -30, duration: this.reducedMotion ? 0 : 1100, ease: 'Back.Out', delay: 300 });
  }

  hide() {
    this.setVisible(false);
  }

  setFace(face: OwlFace, ms = 0) {
    this.face = face;
    this.faceUntil = ms ? this.time + ms : 0;
  }

  /** Recoil when a decree is fulfilled, then stamp it APPROVED. */
  hit(): Phaser.GameObjects.Image {
    this.setFace('impressed', 1400);
    if (!this.reducedMotion) {
      this.scene.tweens.add({ targets: this.owl, y: -26, duration: 90, yoyo: true, repeat: 1 });
    }
    const stamp = this.scene.add.image(0, -60, 'owl-stamp').setScale(2).setAlpha(0).setAngle(-12);
    this.add(stamp);
    this.scene.tweens.add({
      targets: stamp,
      scale: 1,
      alpha: 1,
      duration: 220,
      delay: 200,
      ease: 'Quad.In',
      onComplete: () => this.scene.tweens.add({ targets: stamp, alpha: 0, delay: 900, duration: 300, onComplete: () => stamp.destroy() }),
    });
    return stamp;
  }

  scold() {
    this.setFace('angry', 1500);
    if (!this.reducedMotion) this.scene.tweens.add({ targets: this.owl, angle: 4, duration: 80, yoyo: true, repeat: 3 });
  }

  defeat() {
    if (!this.visible) return;
    this.setFace('defeated');
    if (!this.reducedMotion) this.scene.tweens.add({ targets: this.owl, angle: -8, y: -24, duration: 600, ease: 'Bounce.Out' });
  }

  update(dt: number) {
    this.time += dt;
    if (this.faceUntil && this.time > this.faceUntil) {
      this.faceUntil = 0;
      this.face = 'stern';
    }
    if (this.time > this.nextBlink) {
      this.blinkUntil = this.time + 160;
      this.nextBlink = this.time + 2500 + Math.random() * 3000;
    }
    const blink = this.time < this.blinkUntil && (this.face === 'stern' || this.face === 'angry');
    this.owl.setTexture(`owl-${blink ? 'blink' : this.face}`);
    if (!this.reducedMotion && this.face === 'stern') this.owl.angle = Math.sin(this.time * 0.0015) * 2;
  }
}
