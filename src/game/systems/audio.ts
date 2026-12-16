import { bus } from '../engine/bus';
import type { GameEvent } from '../progression/gameMachine';
import type { Settings } from '../../services/storage/storage';
import { MusicSequencer, makeNoiseBuffer, midiHz } from './music/sequencer';
import { BOSS_THEME, MENU_THEME, floorTheme, type MusicTheme } from './music/themes';

/**
 * All of Automous' audio is synthesised at runtime with the Web Audio API:
 * a tune for every floor (see music/themes.ts), a quiet engine hum and short
 * sound effects. No audio files, nothing to license.
 */

type Mood = 'menu' | 'floor' | 'boss' | 'victory' | 'silent';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private noiseBuffer!: AudioBuffer;
  private music: MusicSequencer | null = null;
  private settings: Settings | null = null;
  private mood: Mood = 'silent';
  private floor = 1;
  private schedulerId: ReturnType<typeof setInterval> | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private unsubscribers: (() => void)[] = [];

  constructor() {
    this.unsubscribers.push(
      bus.on('settings', (s) => this.applySettings(s)),
      bus.on('game', (e) => this.onGameEvent(e)),
    );
    const s = bus.latest('settings');
    if (s) this.applySettings(s);
  }

  /** Must be called from a user gesture (browsers block autoplay). */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.build();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    this.setMood(this.mood === 'silent' ? 'menu' : this.mood);
  }

  destroy(): void {
    this.unsubscribers.forEach((u) => u());
    if (this.schedulerId) clearInterval(this.schedulerId);
    void this.ctx?.close();
  }

  private build() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    // Gentle compression keeps effects from spiking.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;
    comp.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(comp);
    this.noiseBuffer = makeNoiseBuffer(ctx);
    this.music = new MusicSequencer(ctx, this.musicBus, this.noiseBuffer);

    this.applySettings(this.settings ?? bus.latest('settings')!);
    this.schedulerId = setInterval(() => this.schedule(), 50);
  }

  private applySettings(s: Settings) {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfxBus.gain.setTargetAtTime(s.sfxEnabled ? s.sfxVolume : 0, t, 0.05);
    this.musicBus.gain.setTargetAtTime(s.musicEnabled ? s.musicVolume * 0.55 : 0, t, 0.2);
  }

  private setMood(mood: Mood) {
    this.mood = mood;
    if (this.ctx) this.setEngine(mood === 'floor' || mood === 'boss');
    this.updateMusic();
  }

  // ---------------------------------------------------------------- music
  /** The tune for the current mood and floor, or null for silence. */
  private theme(): MusicTheme | null {
    switch (this.mood) {
      case 'menu':
        return MENU_THEME;
      case 'floor':
        return floorTheme(this.floor);
      case 'boss':
        return BOSS_THEME;
      default:
        return null;
    }
  }

  private updateMusic() {
    if (!this.music) return;
    const theme = this.theme();
    if (theme) this.music.play(theme);
    else this.music.stop();
  }

  private schedule() {
    if (this.ctx && this.music) this.music.scheduleUntil(this.ctx.currentTime + 0.25);
  }

  private noise(t: number, dur: number, vol: number, filterType: BiquadFilterType, freq: number, dest: AudioNode, q = 0.8) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
    return { src, f, g };
  }

  private setEngine(on: boolean) {
    const ctx = this.ctx!;
    if (on && !this.engineOsc) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 38;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 160;
      const g = ctx.createGain();
      g.gain.value = 0;
      g.gain.setTargetAtTime(0.035, ctx.currentTime, 0.5);
      // Putt-putt flutter.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 7;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.015;
      lfo.connect(lfoGain).connect(g.gain);
      o.connect(f).connect(g).connect(this.sfxBus);
      o.start();
      lfo.start();
      this.engineOsc = o;
      this.engineGain = g;
    } else if (!on && this.engineOsc) {
      const o = this.engineOsc;
      this.engineGain!.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      o.stop(ctx.currentTime + 1);
      this.engineOsc = null;
      this.engineGain = null;
    }
  }

  private rev(amount: number, seconds: number) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.cancelScheduledValues(t);
    this.engineOsc.frequency.setTargetAtTime(38 * amount, t, 0.08);
    this.engineOsc.frequency.setTargetAtTime(38, t + seconds, 0.4);
  }

  // ---------------------------------------------------------------- sfx
  private tone(freq: number, t: number, dur: number, vol: number, type: OscillatorType = 'square', slideTo?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 3200;
    o.connect(f).connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private arpeggio(notes: number[], step: number, vol: number, type: OscillatorType = 'triangle', dur = 0.25) {
    const t = this.ctx!.currentTime;
    notes.forEach((n, i) => this.tone(midiHz(n), t + i * step, dur, vol, type));
  }

  /** Typewriter-ish key click. */
  click(pitch = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.noise(t, 0.035, 0.12, 'bandpass', 2600 * pitch + Math.random() * 400, this.sfxBus, 2);
    this.tone(900 * pitch, t, 0.03, 0.03, 'square');
  }

  uiTap() {
    if (!this.ctx) return;
    this.tone(660, this.ctx.currentTime, 0.06, 0.05, 'triangle', 880);
  }

  private onGameEvent(e: GameEvent) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    switch (e.name) {
      case 'runStart':
        this.floor = 1;
        this.setMood('floor');
        break;
      case 'floorEnter':
        this.floor = e.floor ?? this.floor;
        this.setMood('floor'); // a new floor brings its own tune
        this.rev(2.2, 0.8);
        break;
      case 'type':
        this.click(1);
        break;
      case 'erase':
        this.click(0.7);
        break;
      case 'tileDenied':
        this.tone(140, t, 0.08, 0.05, 'square');
        break;
      case 'shuffle':
        for (let i = 0; i < 5; i++) this.noise(t + i * 0.035, 0.04, 0.05, 'bandpass', 1500 + i * 300, this.sfxBus, 3);
        break;
      case 'nudge':
        this.tone(440, t, 0.08, 0.04, 'triangle');
        break;
      case 'invalid':
        // A soft "thunk" of a book that isn't there.
        this.tone(220, t, 0.12, 0.08, 'triangle', 150);
        this.tone(180, t + 0.1, 0.16, 0.06, 'triangle', 120);
        break;
      case 'mistake':
      case 'heartLost':
        if (e.name === 'heartLost') {
          // Engine backfire + sputter.
          this.noise(t, 0.25, 0.25, 'lowpass', 600, this.sfxBus);
          this.tone(110, t + 0.05, 0.3, 0.08, 'sawtooth', 55);
          this.rev(0.6, 0.6);
        } else {
          this.tone(196, t, 0.18, 0.06, 'square', 147);
        }
        break;
      case 'shieldBlock':
        this.arpeggio([76, 72], 0.07, 0.06, 'triangle', 0.18);
        break;
      case 'skip': {
        // A page swept off the shelf.
        const n = this.noise(t, 0.3, 0.08, 'bandpass', 2400, this.sfxBus, 1.5);
        n.f.frequency.exponentialRampToValueAtTime(500, t + 0.28);
        break;
      }
      case 'refuel': {
        // Fuse fizzing back up.
        const n = this.noise(t + 0.15, 0.35, 0.05, 'bandpass', 900, this.sfxBus, 2);
        n.f.frequency.exponentialRampToValueAtTime(4200, t + 0.45);
        break;
      }
      case 'comboBreak':
        this.tone(330, t, 0.25, 0.04, 'triangle', 220);
        break;
      case 'success': {
        const mult = e.breakdown?.comboMultiplier ?? 1;
        const base = 72 + Math.min(4, mult - 1) * 2;
        this.arpeggio([base, base + 4, base + 7, base + 12], 0.06, 0.07);
        this.noise(t + 0.25, 0.3, 0.03, 'highpass', 6000, this.sfxBus); // sparkle
        this.rev(1.8, 0.6);
        break;
      }
      case 'exceptional':
        this.arpeggio([84, 88, 91, 96, 100], 0.05, 0.05, 'sine', 0.4);
        break;
      case 'nitroBoost': {
        const n = this.noise(t, 0.8, 0.12, 'bandpass', 400, this.sfxBus, 1.5);
        n.f.frequency.exponentialRampToValueAtTime(3000, t + 0.7);
        this.rev(3, 0.9);
        break;
      }
      case 'itemEarned':
        this.arpeggio([79, 83, 86], 0.08, 0.05, 'square', 0.12);
        break;
      case 'itemUsed':
        if (e.item === 'coffee') this.arpeggio([67, 71, 74], 0.05, 0.05);
        if (e.item === 'dictionary') {
          // Page flip.
          for (let i = 0; i < 3; i++) this.noise(t + i * 0.06, 0.08, 0.08, 'bandpass', 2000 + i * 600, this.sfxBus, 1.2);
        }
        if (e.item === 'bookmark') this.arpeggio([72, 79], 0.08, 0.06, 'triangle', 0.3);
        if (e.item === 'nitro') {
          const n = this.noise(t, 0.6, 0.1, 'bandpass', 300, this.sfxBus, 2);
          n.f.frequency.exponentialRampToValueAtTime(2400, t + 0.5);
        }
        break;
      case 'timeout':
        this.tone(523, t, 0.15, 0.06, 'square');
        this.tone(392, t + 0.15, 0.15, 0.06, 'square');
        this.tone(262, t + 0.3, 0.35, 0.06, 'square');
        break;
      case 'floorComplete':
        this.arpeggio([67, 72, 76, 79, 84, 79, 84], 0.11, 0.07, 'triangle', 0.3);
        this.rev(2.6, 1.2);
        break;
      case 'bossIntro':
        this.setMood('silent');
        this.tone(98, t, 1.4, 0.12, 'sawtooth', 92);
        this.tone(147, t + 0.05, 1.4, 0.06, 'sawtooth', 139);
        break;
      case 'bossStart':
        this.setMood('boss');
        break;
      case 'bossHit':
        // Rubber stamp: THUNK.
        this.noise(t + 0.2, 0.15, 0.3, 'lowpass', 300, this.sfxBus);
        this.tone(80, t + 0.2, 0.2, 0.15, 'sine', 40);
        break;
      case 'gameOver':
        this.setMood('silent');
        this.arpeggio([67, 63, 60, 55], 0.22, 0.07, 'triangle', 0.45);
        this.noise(t + 0.6, 0.8, 0.12, 'lowpass', 400, this.sfxBus);
        break;
      case 'victory':
        this.setMood('victory');
        this.arpeggio([60, 64, 67, 72, 76, 79, 84, 88], 0.09, 0.07, 'triangle', 0.5);
        this.arpeggio([48, 55, 60, 64], 0.36, 0.06, 'sine', 1.2);
        break;
      case 'pause':
        this.musicBus.gain.setTargetAtTime(0.0001, t, 0.1);
        break;
      case 'resume':
        this.applySettings(this.settings!);
        break;
      case 'menu':
        this.setMood('menu');
        this.applySettings(this.settings!);
        break;
    }
  }
}

let manager: AudioManager | null = null;
export function getAudio(): AudioManager {
  manager ??= new AudioManager();
  return manager;
}
