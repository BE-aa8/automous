import Phaser from 'phaser';
import { bus, type StageRect } from '../engine/bus';
import { getEngine } from '../engine/engineRef';
import { MouseCar } from '../entities/MouseCar';
import { HeadLibrarian } from '../entities/HeadLibrarian';
import {
  GROUND_Y,
  WORLD_H,
  envPalette,
  paintForeground,
  paintProps,
  paintRoad,
  paintShelves,
  paintWall,
} from '../art/environments';
import type { GameEvent } from '../progression/gameMachine';
import type { GameState, Phase } from '../../types/game';
import type { Settings } from '../../services/storage/storage';
import { CHALLENGES_PER_FLOOR } from '../config/difficulty';
import { ghostProgress, runClockMs } from '../progression/ghost';

const LAYERS = [
  { key: 'wall', factor: 0.08 },
  { key: 'shelves', factor: 0.25 },
  { key: 'props', factor: 0.55 },
  { key: 'road', factor: 1 },
  { key: 'fg', factor: 1.6 },
] as const;
type LayerKey = (typeof LAYERS)[number]['key'];

const ROAD_Y = GROUND_Y + 20; // where the wheels touch the runner rug

const PHASE_SPEED: Record<Phase, number> = {
  MAIN_MENU: 22,
  TUTORIAL: 12,
  PLAYING: 28,
  CHALLENGE_SUCCESS: 95,
  CHALLENGE_FAILURE: 6,
  FLOOR_TRANSITION: 120,
  BOSS_INTRO: 0,
  BOSS_CHALLENGE: 0,
  GAME_OVER: 0,
  VICTORY: 30,
  PAUSED: 0,
};

/**
 * The living library: parallax shelves, the runner-rug racetrack, the mouse
 * in its car and the Head Librarian. Purely presentational — it reacts to
 * engine state and game events but never changes game state.
 */
export class LibraryScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Container;
  private layers = {} as Record<LayerKey, Phaser.GameObjects.TileSprite>;
  private car!: MouseCar;
  /** Daily Drive ghost: a see-through replay of a recorded run. */
  private ghost!: MouseCar;
  private ghostTargetX = -0.3;
  private ghostShown = false;
  private ghostStalled = false;
  private owl!: HeadLibrarian;
  private overlay!: Phaser.GameObjects.Rectangle;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkles!: Phaser.GameObjects.Particles.ParticleEmitter;
  private flames!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private confetti!: Phaser.GameObjects.Particles.ParticleEmitter;
  private exhaust!: Phaser.GameObjects.Particles.ParticleEmitter;

  private s = 3; // world scale (screen px per virtual px)
  private viewW = 400; // virtual width
  private envTheme = 0;
  private speed = 20;
  private boostUntil = 0;
  private boostSpeed = 0;
  private carTargetX = 0.5;
  private phase: Phase = 'MAIN_MENU';
  private settings: Settings | null = null;
  private stage: StageRect | null = null;
  private unsub: (() => void)[] = [];
  private nextPage = 4000;
  private overlayBase = 0;

  constructor() {
    super('library');
  }

  create() {
    this.makeParticleTextures();
    this.world = this.add.container(0, 0);
    for (const { key } of LAYERS) {
      const y = key === 'road' ? GROUND_Y : key === 'fg' ? WORLD_H - 24 : 0;
      const h = key === 'road' ? WORLD_H - GROUND_Y : key === 'fg' ? 24 : GROUND_Y;
      this.layers[key] = this.add.tileSprite(0, y, 64, h, '__WHITE').setOrigin(0, 0);
    }
    this.owl = new HeadLibrarian(this, 0, ROAD_Y - 2);
    this.car = new MouseCar(this, 0, ROAD_Y, bus.latest('settings')?.carColor ?? 'red');
    // One lane back, so the two cars can pass each other.
    this.ghost = new MouseCar(this, -60, ROAD_Y - 8, bus.latest('settings')?.carColor ?? 'red');
    this.ghost.setAlpha(0).setVisible(false);
    this.tintGhost();

    const particles = (texture: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) =>
      this.add.particles(0, 0, texture, { emitting: false, ...config });
    this.dust = particles('p-dot', {
      emitting: true,
      frequency: 260,
      lifespan: 7000,
      speedX: { min: -3, max: 3 },
      speedY: { min: -2, max: 2 },
      alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.7 },
      scale: 1,
    });
    this.exhaust = particles('p-puff', {
      emitting: true,
      frequency: 220,
      lifespan: 900,
      speedX: { min: -18, max: -8 },
      speedY: { min: -6, max: -2 },
      scale: { start: 0.4, end: 1.2 },
      alpha: { start: 0.35, end: 0 },
      tint: 0xd8ccb8,
    });
    this.flames = particles('p-flame', {
      lifespan: 380,
      speedX: { min: -90, max: -50 },
      speedY: { min: -8, max: 8 },
      scale: { start: 1.4, end: 0.2 },
      alpha: { start: 1, end: 0 },
      tint: [0xffe08a, 0xff9a52, 0xff6a3a],
      frequency: 20,
    });
    this.smoke = particles('p-puff', {
      lifespan: 1400,
      speedX: { min: -10, max: 10 },
      speedY: { min: -22, max: -10 },
      scale: { start: 0.8, end: 2.2 },
      alpha: { start: 0.6, end: 0 },
      tint: 0x5a5050,
    });
    this.sparkles = particles('p-spark', {
      lifespan: 900,
      speed: { min: 20, max: 70 },
      angle: { min: 200, max: 340 },
      gravityY: 60,
      scale: { start: 1, end: 0 },
      tint: [0xffe08a, 0xffffff, 0xf6d36b],
    });
    this.confetti = particles('p-confetti', {
      lifespan: 2600,
      speedX: { min: -50, max: 50 },
      speedY: { min: -90, max: -40 },
      gravityY: 70,
      rotate: { min: 0, max: 360 },
      tint: [0xe0604a, 0xf0b13c, 0x5aa1c8, 0x7cbf6a, 0xc77dbf, 0xf4ead2],
    });
    this.world.add([
      this.layers.wall,
      this.layers.shelves,
      this.dust,
      this.layers.props,
      this.owl,
      this.layers.road,
      this.ghost,
      this.exhaust,
      this.flames,
      this.car,
      this.smoke,
      this.sparkles,
      this.confetti,
      this.layers.fg,
    ]);
    this.overlay = this.add.rectangle(0, 0, 10, 10, 0x0c0814, 0).setOrigin(0, 0);

    this.setEnvironment(1);
    this.unsub.push(
      bus.on('stage', (rect) => this.layout(rect)),
      bus.on('game', (e) => this.onGameEvent(e)),
      bus.on('settings', (s) => this.applySettings(s)),
      getEngine().subscribe(() => this.onState(getEngine().getState())),
    );
    const s = bus.latest('settings');
    if (s) this.applySettings(s);
    this.scale.on('resize', () => this.layout(this.stage));
    this.layout(bus.latest('stage') ?? null);
    this.onState(getEngine().getState());
    this.car.x = this.viewW * 0.5;
    const cleanup = () => {
      this.unsub.forEach((u) => u());
      this.unsub = [];
    };
    this.events.once('shutdown', cleanup);
    this.events.once('destroy', cleanup);
  }

  private makeParticleTextures() {
    const make = (key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
      if (this.textures.exists(key)) return;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d')!);
      this.textures.addCanvas(key, c);
    };
    make('p-dot', 1, 1, (c) => ((c.fillStyle = '#fff6dc'), c.fillRect(0, 0, 1, 1)));
    make('p-spark', 3, 3, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(1, 0, 1, 3);
      c.fillRect(0, 1, 3, 1);
    });
    make('p-puff', 5, 5, (c) => {
      c.fillStyle = '#ffffff';
      c.fillRect(1, 0, 3, 5);
      c.fillRect(0, 1, 5, 3);
    });
    make('p-flame', 3, 2, (c) => ((c.fillStyle = '#ffffff'), c.fillRect(0, 0, 3, 2)));
    make('p-confetti', 3, 2, (c) => ((c.fillStyle = '#ffffff'), c.fillRect(0, 0, 3, 2)));
    make('p-page', 7, 5, (c) => {
      c.fillStyle = '#f4ead2';
      c.fillRect(0, 0, 7, 5);
      c.fillStyle = '#c8b890';
      c.fillRect(1, 1, 5, 1);
      c.fillRect(1, 3, 4, 1);
    });
  }

  private applySettings(s: Settings) {
    this.settings = s;
    this.car?.setColor(s.carColor);
    this.ghost?.setColor(s.carColor);
    this.tintGhost();
    this.car?.setReducedMotion(s.reducedMotion);
    this.ghost?.setReducedMotion(s.reducedMotion);
    this.owl?.setReducedMotion(s.reducedMotion);
    if (this.dust) this.dust.frequency = s.reducedMotion ? 900 : 260;
  }

  private get reduced() {
    return this.settings?.reducedMotion ?? false;
  }

  /** Paints (or reuses) the five parallax layers for a floor's theme. */
  private setEnvironment(floor: number) {
    const theme = ((floor - 1) % 5) + 1;
    if (theme === this.envTheme) return;
    this.envTheme = theme;
    const painters: Record<LayerKey, (f: number) => HTMLCanvasElement> = {
      wall: paintWall,
      shelves: paintShelves,
      props: paintProps,
      road: paintRoad,
      fg: paintForeground,
    };
    for (const { key } of LAYERS) {
      const texKey = `env-${theme}-${key}`;
      if (!this.textures.exists(texKey)) this.textures.addCanvas(texKey, painters[key](theme));
      this.layers[key].setTexture(texKey);
    }
    const p = envPalette(theme);
    this.cameras.main.setBackgroundColor(p.sky[0]);
    this.dust.setParticleTint(Phaser.Display.Color.HexStringToColor(p.dust).color);
    this.overlayBase = [0, 0.08, 0.12, 0.22, 0.1][theme - 1];
  }

  private layout(rect: StageRect | null) {
    const W = this.scale.width;
    const H = this.scale.height;
    const stage = rect ?? { x: 0, y: 0, width: W, height: H, layout: 'menu' as const };
    this.stage = stage;
    const maxScale = stage.layout === 'play' ? 4 : 5;
    this.s = Phaser.Math.Clamp(Math.floor((stage.height / WORLD_H) * 4) / 4, 1, maxScale);
    this.viewW = Math.ceil(W / this.s) + 2;
    this.world.setScale(this.s);
    this.world.setPosition(0, Math.round(stage.y + stage.height - WORLD_H * this.s));
    for (const { key } of LAYERS) this.layers[key].width = this.viewW;
    this.overlay.setSize(W, H);
    this.dust.clearEmitZones();
    this.dust.addEmitZone({ type: 'random', source: new Phaser.Geom.Rectangle(0, 0, this.viewW, GROUND_Y + 10), quantity: 1 });
  }

  private onState(state: GameState) {
    const prev = this.phase;
    this.phase = state.phase;
    const run = state.run;
    if (state.phase === 'MAIN_MENU' && prev !== 'MAIN_MENU') {
      this.setEnvironment(1);
      this.owl.hide();
      this.car.setMood('normal');
    }
    // Where the car should be on the road.
    if (!run || state.phase === 'MAIN_MENU') this.carTargetX = 0.5;
    else if (run.inBoss) this.carTargetX = 0.3;
    else {
      const done = run.challengeNumber - 1 + (state.phase === 'CHALLENGE_SUCCESS' || state.phase === 'FLOOR_TRANSITION' ? 1 : 0);
      this.carTargetX = 0.16 + (done / CHALLENGES_PER_FLOOR) * 0.6;
    }
    // Under pressure: a determined little face.
    if (run?.challenge && (state.phase === 'PLAYING' || state.phase === 'BOSS_CHALLENGE')) {
      const share = run.timeLeftMs / run.challenge.timeLimitMs;
      this.car.bounce = share < 0.25 ? 2 : 1;
    }
  }

  private onGameEvent(e: GameEvent) {
    const car = this.car;
    const cx = car.x;
    const cy = car.y - 14;
    switch (e.name) {
      case 'runStart':
        this.owl.hide();
        this.overlay.setAlpha(0);
        this.setEnvironment(1);
        car.x = -40;
        car.setMood('normal');
        break;
      case 'floorEnter':
        if ((e.floor ?? 1) > 1) this.transitionTo(e.floor ?? 1);
        car.mood('determined', 1600);
        break;
      case 'challengeStart':
        car.setMood('normal');
        break;
      case 'success': {
        const b = e.breakdown!;
        car.mood('happy', 1500, 'cheer');
        car.hop(b.word.length >= 7 ? 9 : 5);
        if (b.word.length >= 7) car.lean(-0.08, 700); // long word: lean forward with excitement
        this.burst(this.sparkles, cx, cy - 10, 14 + Math.min(30, b.word.length * 2));
        this.boost(70 + b.word.length * 6, 900);
        this.floatText(`+${b.total}`, cx, cy - 32, b.comboMultiplier > 1 ? '#ffe08a' : '#fff6dc', b.total >= 100 ? 1.3 : 1);
        if (b.comboMultiplier > 1) this.floatText(`×${b.comboMultiplier} COMBO`, cx + 16, cy - 20, '#f6a85a', 0.7, 200);
        break;
      }
      case 'exceptional':
        this.burst(this.sparkles, cx, cy - 12, 50);
        this.burst(this.confetti, cx, cy - 20, 30);
        this.floatText('EXCEPTIONAL!', cx, cy - 46, '#ffd86b', 1.2, 300);
        if (!this.reduced) this.cameras.main.flash(180, 255, 240, 200);
        break;
      case 'nitroBoost':
        car.lean(0.12, 900);
        this.flames.setPosition(car.x - 26, car.y - 8);
        if (!this.reduced) this.flames.explode(30);
        this.flames.start();
        this.timeTimer(900, () => this.flames.stop());
        this.boost(190, 1200);
        break;
      case 'heartLost':
      case 'mistake':
        car.mood('sad', 1800, 'drive', true);
        car.shudder();
        this.burst(this.smoke, cx + 16, cy - 2, 8);
        if (!this.reduced && e.name === 'heartLost') this.cameras.main.shake(220, 0.006);
        if (this.owl.visible) this.owl.scold();
        break;
      case 'shieldBlock':
        car.mood('surprised', 900);
        this.burst(this.sparkles, cx, cy - 8, 20);
        this.floatText('BOOKMARKED!', cx, cy - 34, '#9fd3e0', 0.8);
        break;
      case 'invalid':
        car.mood('surprised', 700);
        this.floatText('−3s', cx, cy - 30, '#f6a85a', 0.8);
        break;
      case 'nudge':
        car.mood('blink', 200);
        break;
      case 'skip':
        car.mood('surprised', 700);
        car.shudder();
        this.floatText('SKIP −5s', cx, cy - 30, '#f6a85a', 0.8);
        break;
      case 'timeout':
        car.mood('sad', 2400, 'drive', true);
        this.burst(this.smoke, cx + 16, cy - 2, 14);
        if (!this.reduced) this.cameras.main.shake(200, 0.004);
        break;
      case 'itemUsed': {
        const color = { coffee: '#c8a070', dictionary: '#f4ead2', bookmark: '#9fd3e0', nitro: '#ff9a52' }[e.item ?? 'coffee'];
        this.burst(this.sparkles, cx, cy - 16, 16);
        this.floatText({ coffee: '+5s', dictionary: 'HINT', bookmark: 'SHIELD', nitro: 'NITRO ×2' }[e.item ?? 'coffee'], cx, cy - 34, color, 0.8);
        car.mood('happy', 700);
        break;
      }
      case 'itemEarned':
        this.floatText('ITEM!', cx - 10, cy - 44, '#9fd3a0', 0.7, 400);
        break;
      case 'floorComplete':
        car.setMood('happy', 'cheer');
        car.hop(10);
        this.burst(this.confetti, cx, cy - 20, 50);
        this.pagesBurst(cx, cy - 10);
        break;
      case 'bossIntro':
        this.owl.x = this.viewW * 0.76;
        this.owl.appear();
        this.overlayBase = 0.3;
        car.setMood('surprised', 'drive', true);
        if (!this.reduced) this.cameras.main.shake(600, 0.005);
        break;
      case 'bossStart':
        car.setMood('determined');
        break;
      case 'bossHit':
        this.owl.hit();
        if (!this.reduced) this.cameras.main.shake(120, 0.008);
        break;
      case 'victory':
        this.owl.defeat();
        car.setMood('happy', 'cheer');
        this.overlayBase = 0;
        for (let i = 0; i < 6; i++) {
          this.timeTimer(i * 500, () => {
            this.burst(this.confetti, this.viewW * (0.2 + Math.random() * 0.6), 30, 40);
            car.hop(8);
          });
        }
        break;
      case 'gameOver':
        car.setMood('sad', 'slump', true);
        this.smoke.setPosition(car.x + 16, car.y - 14);
        this.smoke.frequency = 180;
        this.smoke.start();
        this.timeTimer(2500, () => this.smoke.stop());
        break;
      case 'menu':
        this.owl.hide();
        this.overlayBase = 0;
        car.setMood('normal');
        break;
    }
  }

  private timeTimer(ms: number, fn: () => void) {
    this.time.delayedCall(ms, fn);
  }

  private transitionTo(floor: number) {
    if (this.reduced) {
      this.setEnvironment(floor);
      this.car.x = this.viewW * 0.16;
      return;
    }
    const cam = this.cameras.main;
    cam.fadeOut(260, 20, 12, 8);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.setEnvironment(floor);
      this.car.x = -40;
      cam.fadeIn(420, 20, 12, 8);
    });
  }

  private boost(speed: number, ms: number) {
    this.boostSpeed = Math.max(this.boostSpeed, speed);
    this.boostUntil = this.time.now + ms;
  }

  private burst(emitter: Phaser.GameObjects.Particles.ParticleEmitter, x: number, y: number, count: number) {
    emitter.explode(this.reduced ? Math.ceil(count / 3) : count, x, y);
  }

  private pagesBurst(x: number, y: number) {
    const n = this.reduced ? 3 : 10;
    for (let i = 0; i < n; i++) {
      const page = this.add.image(x, y, 'p-page');
      this.world.add(page);
      this.tweens.add({
        targets: page,
        x: x + Phaser.Math.Between(-60, 60),
        y: y - Phaser.Math.Between(20, 60),
        angle: Phaser.Math.Between(-180, 180),
        alpha: 0,
        duration: 1600 + Math.random() * 600,
        ease: 'Sine.Out',
        onComplete: () => page.destroy(),
      });
    }
  }

  /** Screen-space floating text so the pixel font stays crisp. */
  private floatText(text: string, vx: number, vy: number, color: string, size = 1, delay = 0) {
    const sx = vx * this.s + this.world.x;
    const sy = vy * this.s + this.world.y;
    const fontSize = Math.round(Math.max(16, 7 * this.s) * size);
    const t = this.add
      .text(sx, sy, text, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: `${fontSize}px`,
        color,
        stroke: '#2b1b17',
        strokeThickness: Math.max(3, Math.round(fontSize / 6)),
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tweens.add({
      targets: t,
      alpha: 1,
      y: sy - (this.reduced ? 0 : 10 * this.s),
      duration: 300,
      delay,
      ease: 'Back.Out',
      onComplete: () =>
        this.tweens.add({ targets: t, alpha: 0, y: t.y - 6 * this.s, delay: 600, duration: 500, onComplete: () => t.destroy() }),
    });
  }

  update(_time: number, delta: number) {
    const dt = Math.min(delta, 50);
    const now = this.time.now;
    let target = PHASE_SPEED[this.phase];
    if (now < this.boostUntil) target = Math.max(target, this.boostSpeed);
    else this.boostSpeed = 0;
    if (this.reduced) target = Math.min(target, 40);
    this.speed += (target - this.speed) * Math.min(1, (dt / 1000) * 3);

    for (const { key, factor } of LAYERS) {
      this.layers[key].tilePositionX += (this.speed * factor * dt) / 1000;
    }

    // Car drives toward its progress point on the track.
    const tx = this.carTargetX * this.viewW;
    const prevX = this.car.x;
    this.car.x += (tx - this.car.x) * Math.min(1, (dt / 1000) * 1.8);
    const carVel = ((this.car.x - prevX) * 1000) / Math.max(1, dt);
    this.car.speed = this.speed + carVel;
    this.car.update(dt);
    this.owl.update(dt);
    if (this.owl.visible) this.owl.x = this.viewW * 0.76;
    this.updateGhost(dt);

    this.exhaust.setPosition(this.car.x - 26, this.car.y - 6);
    this.exhaust.frequency = this.phase === 'GAME_OVER' || this.phase === 'PAUSED' ? -1 : this.speed > 60 ? 90 : 260;
    if (this.flames.emitting) this.flames.setPosition(this.car.x - 26, this.car.y - 8);

    // Gentle lamp flicker in the lower, darker floors.
    const flicker = this.envTheme === 2 || this.envTheme === 4 ? Math.sin(now * 0.004) * 0.015 + (Math.random() < 0.02 ? 0.03 : 0) : 0;
    const pauseDim = this.phase === 'PAUSED' ? 0.35 : 0;
    this.overlay.setAlpha(Math.min(0.8, this.overlayBase + flicker + pauseDim));

    // Now and then a loose page drifts across the library.
    if (now > this.nextPage && !this.reduced && this.phase !== 'PAUSED') {
      this.nextPage = now + 6000 + Math.random() * 8000;
      this.driftingPage();
    }
  }

  /** A pale, spectral blue over every part of the ghost car. */
  private tintGhost() {
    const tint = (o: Phaser.GameObjects.GameObject) => {
      if (o instanceof Phaser.GameObjects.Container) o.list.forEach(tint);
      else if ('setTint' in o) (o as Phaser.GameObjects.Image).setTint(0xb8dcff);
    };
    if (this.ghost) tint(this.ghost);
  }

  /** Places the ghost car by how far its recorded run had got at the
   * player's current active time, relative to the player's floor. */
  private updateGhost(dt: number) {
    const state = getEngine().getState();
    const run = state.run;
    const racing =
      !!run?.ghost &&
      !run.inBoss &&
      state.phase !== 'MAIN_MENU' &&
      state.phase !== 'GAME_OVER' &&
      state.phase !== 'VICTORY' &&
      state.phase !== 'TUTORIAL';
    const g = this.ghost;
    if (racing && run?.ghost) {
      const ghost = run.ghost;
      const progress = ghostProgress(ghost, runClockMs(run, state.phase));
      const local = progress - (run.floor - 1) * CHALLENGES_PER_FLOOR;
      const done = progress >= ghost.splits.length;
      if (local > CHALLENGES_PER_FLOOR) this.ghostTargetX = 1.15; // a floor ahead: off to the right
      else if (local < 0) this.ghostTargetX = -0.2; // still on an earlier floor
      else this.ghostTargetX = 0.16 + (local / CHALLENGES_PER_FLOOR) * 0.6;
      if (done && ghost.finished) this.ghostTargetX = 1.15; // crossed its finish line
      const stalled = done && !ghost.finished;
      if (!this.ghostShown) {
        this.ghostShown = true;
        this.ghostStalled = !stalled; // force the mood below
        g.setVisible(true);
        g.x = Math.min(this.car.x, this.ghostTargetX * this.viewW);
      }
      if (stalled !== this.ghostStalled) {
        this.ghostStalled = stalled;
        if (stalled) g.setMood('sad', 'slump', true);
        else g.setMood('determined');
      }
      g.setAlpha(Math.min(0.55, g.alpha + dt / 600));
    } else if (this.ghostShown) {
      g.setAlpha(Math.max(0, g.alpha - dt / 400));
      if (g.alpha <= 0) {
        this.ghostShown = false;
        g.setVisible(false);
      }
    }
    if (!g.visible) return;
    const tx = this.ghostTargetX * this.viewW;
    const prevX = g.x;
    g.x += (tx - g.x) * Math.min(1, (dt / 1000) * 2.4);
    g.speed = this.ghostStalled ? 0 : this.speed + ((g.x - prevX) * 1000) / Math.max(1, dt);
    g.update(dt);
  }

  private driftingPage() {
    const y = 10 + Math.random() * 50;
    const page = this.add.image(this.viewW + 10, y, 'p-page').setAlpha(0.85);
    this.world.addAt(page, this.world.getIndex(this.layers.props));
    this.tweens.add({ targets: page, x: -20, duration: 9000 + Math.random() * 4000, onComplete: () => page.destroy() });
    this.tweens.add({ targets: page, y: y + 12, angle: 25, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  }
}
