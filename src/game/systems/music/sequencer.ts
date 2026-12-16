import {
  bassNote,
  chordNotes,
  chordTone,
  parseArp,
  parseBass,
  parseMelody,
  parseRhythm,
  type BassDegree,
  type DrumKind,
  type MusicTheme,
  type NoteEvent,
  type Voice,
} from './themes';

/**
 * Plays a MusicTheme on any BaseAudioContext: the live AudioContext in the
 * game, or an OfflineAudioContext when rendering previews. Notes are
 * scheduled a little ahead of time on a sixteenth-note grid.
 */

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface ParsedTheme {
  theme: MusicTheme;
  chords: number[][];
  melody: Map<number, NoteEvent[]>;
  melodySteps: number;
  bass: Map<number, { degree: BassDegree; len: number }>;
  comp: number[] | null;
  arp: (number | null)[] | null;
  kick: number[] | null;
  snare: number[] | null;
  hat: number[] | null;
  perc: number[] | null;
}

const parsedCache = new Map<string, ParsedTheme>();

/** Parse a theme once; throws on any notation mistake. */
export function parseTheme(theme: MusicTheme): ParsedTheme {
  const hit = parsedCache.get(theme.id);
  if (hit && hit.theme.tempo === theme.tempo) return hit;
  const melody = new Map<number, NoteEvent[]>();
  let melodySteps = 16;
  if (theme.melody) {
    const m = parseMelody(theme.melody.notes);
    melodySteps = m.bars * 16;
    for (const e of m.events) melody.set(e.step, [...(melody.get(e.step) ?? []), e]);
  }
  const bass = new Map<number, { degree: BassDegree; len: number }>();
  for (const b of parseBass(theme.bass.pattern)) bass.set(b.step, { degree: b.degree, len: b.len });
  const rhythm = (p?: string) => (p ? parseRhythm(p) : null);
  const parsed: ParsedTheme = {
    theme,
    chords: theme.chords.map(chordNotes),
    melody,
    melodySteps,
    bass,
    comp: theme.comp ? parseRhythm(theme.comp.rhythm) : null,
    arp: theme.arp ? parseArp(theme.arp.pattern) : null,
    kick: rhythm(theme.drums.kick),
    snare: rhythm(theme.drums.snare),
    hat: rhythm(theme.drums.hat),
    perc: rhythm(theme.drums.perc),
  };
  parsedCache.set(theme.id, parsed);
  return parsed;
}

export class MusicSequencer {
  private readonly ctx: BaseAudioContext;
  private readonly noiseBuffer: AudioBuffer;
  /** Everything musical ends up here, then through the tone filter. */
  private readonly mix: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly echoSend: GainNode;
  private readonly echoDelay: DelayNode;
  private readonly echoFeedback: GainNode;
  private readonly echoWet: GainNode;
  private readonly crackleGain: GainNode;
  private crackleSrc: AudioBufferSourceNode | null = null;

  private current: ParsedTheme | null = null;
  private pending: ParsedTheme | null = null;
  private step = 0;
  private nextStepTime = 0;

  constructor(ctx: BaseAudioContext, out: AudioNode, noiseBuffer: AudioBuffer) {
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 2200;
    this.filter.Q.value = 0.5;
    this.filter.connect(out);
    this.mix = ctx.createGain();
    this.mix.connect(this.filter);

    // A warm tape echo: delay → darkening filter → feedback.
    this.echoSend = ctx.createGain();
    this.echoDelay = ctx.createDelay(2);
    this.echoFeedback = ctx.createGain();
    this.echoWet = ctx.createGain();
    const echoTone = ctx.createBiquadFilter();
    echoTone.type = 'lowpass';
    echoTone.frequency.value = 2400;
    this.echoSend.connect(this.echoDelay);
    this.echoDelay.connect(echoTone);
    echoTone.connect(this.echoFeedback).connect(this.echoDelay);
    echoTone.connect(this.echoWet).connect(this.filter);

    this.crackleGain = ctx.createGain();
    this.crackleGain.gain.value = 0;
    this.crackleGain.connect(out);
  }

  get themeId(): string | null {
    return (this.pending ?? this.current)?.theme.id ?? null;
  }

  get playing(): boolean {
    return this.current !== null;
  }

  /**
   * Play a theme. From silence it starts at `at` (default: just ahead of
   * now); while another theme plays it takes over on the next beat.
   */
  play(theme: MusicTheme, at?: number): void {
    const parsed = parseTheme(theme);
    if (this.current?.theme.id === theme.id && !this.pending) return;
    if (!this.current) {
      this.current = parsed;
      this.step = 0;
      this.nextStepTime = at ?? this.ctx.currentTime + 0.1;
      this.applyTone(theme, this.nextStepTime, true);
      return;
    }
    this.pending = parsed.theme.id === this.current.theme.id ? null : parsed;
  }

  stop(at = this.ctx.currentTime): void {
    this.current = null;
    this.pending = null;
    this.crackleGain.gain.setTargetAtTime(0, at, 0.15);
    this.echoFeedback.gain.setTargetAtTime(0, at, 0.3);
  }

  /** Schedule everything due before `until` (seconds on the context clock). */
  scheduleUntil(until: number): void {
    // Never try to catch up on a backlog (e.g. after the tab was hidden).
    if (this.current && this.nextStepTime < this.ctx.currentTime - 0.05) this.nextStepTime = this.ctx.currentTime + 0.05;
    while (this.current && this.nextStepTime < until) {
      if (this.pending && this.step % 4 === 0) {
        this.current = this.pending;
        this.pending = null;
        this.step = 0;
        this.applyTone(this.current.theme, this.nextStepTime, false);
      }
      const t = this.nextStepTime;
      this.playStep(this.current, this.step, t);
      this.nextStepTime += this.stepLength(this.current.theme, this.step);
      this.step++;
    }
  }

  /** Seconds per sixteenth for a theme, before swing. */
  static stepSeconds(theme: MusicTheme): number {
    return 60 / theme.tempo / 4;
  }

  private stepLength(theme: MusicTheme, step: number): number {
    // Swing pushes the off-beat eighth (the 3rd sixteenth of each beat) late.
    const s = MusicSequencer.stepSeconds(theme);
    const sw = theme.swing;
    switch (step % 4) {
      case 0:
      case 1:
        return s * (1 + sw);
      default:
        return s * (1 - sw);
    }
  }

  private applyTone(theme: MusicTheme, t: number, immediate: boolean) {
    const tc = immediate ? 0.01 : 0.6;
    this.filter.frequency.setTargetAtTime(theme.filterHz, t, tc);
    this.echoDelay.delayTime.setTargetAtTime(Math.min(1.9, theme.echo.steps * MusicSequencer.stepSeconds(theme)), t, immediate ? 0.01 : 0.3);
    this.echoFeedback.gain.setTargetAtTime(theme.echo.feedback, t, tc);
    this.echoWet.gain.setTargetAtTime(theme.echo.mix * 2.2, t, tc);
    if (theme.crackle > 0 && !this.crackleSrc) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const f = this.ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 3500;
      src.connect(f).connect(this.crackleGain);
      src.start(t);
      this.crackleSrc = src;
    }
    this.crackleGain.gain.setTargetAtTime(theme.crackle, t, 0.4);
  }

  private playStep(p: ParsedTheme, step: number, t: number) {
    const { theme } = p;
    const s = MusicSequencer.stepSeconds(theme);
    const bar = Math.floor(step / 16);
    const pos = step % 16;
    const chord = p.chords[bar % p.chords.length];
    const cycle = Math.floor(bar / p.chords.length);
    const lastBarOfCycle = bar % p.chords.length === p.chords.length - 1;
    const filling = !!theme.drums.fill && lastBarOfCycle && cycle % 2 === 1 && pos >= 12;

    // Melody.
    if (theme.melody) {
      const pass = Math.floor(step / p.melodySteps);
      const resting = theme.melody.restEvery ? pass % theme.melody.restEvery === theme.melody.restEvery - 1 : false;
      if (!resting) {
        for (const e of p.melody.get(step % p.melodySteps) ?? []) {
          this.note(theme.melody.voice, e.midi, t, e.len * s, theme.melody.vol, true);
        }
      }
    }

    // Comping chords.
    if (theme.comp && p.comp![pos] > 0) {
      const v = theme.comp.vol * p.comp![pos];
      chord.forEach((n, i) => this.note(theme.comp!.voice, n + 12 * theme.comp!.octave, t + i * 0.012, theme.comp!.len * s, v, true));
    }

    // Arpeggio.
    if (theme.arp) {
      const idx = p.arp![pos];
      if (idx !== null) this.note(theme.arp.voice, chordTone(chord, idx) + 12 * theme.arp.octave, t, s * 2.5, theme.arp.vol, true);
    }

    // Bass, on the eighth-note grid.
    const b = p.bass.get(pos);
    if (b) this.bass(theme.bass.voice, midiHz(bassNote(chord, b.degree)), t, b.len * s, theme.bass.vol);

    // Drums.
    const d = theme.drums;
    if (p.kick?.[pos]) this.drum('kick', t, p.kick[pos]);
    if (filling) {
      this.drum(d.snareKind ?? 'snare', t, 0.35 + (pos - 12) * 0.18);
    } else {
      if (p.snare?.[pos]) this.drum(d.snareKind ?? 'snare', t, p.snare[pos]);
      if (p.hat?.[pos]) this.drum('hat', t, p.hat[pos]);
    }
    if (p.perc?.[pos]) this.drum(d.percKind ?? 'shaker', t, p.perc[pos]);
  }

  // ------------------------------------------------------------ voices

  private env(t: number, attack: number, peak: number, hold: number, release: number, send: boolean): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (hold > attack) g.gain.setValueAtTime(peak, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(hold, attack) + release);
    g.connect(this.mix);
    if (send) g.connect(this.echoSend);
    return g;
  }

  private osc(type: OscillatorType, freq: number, t: number, end: number, dest: AudioNode, level = 1, detune = 0): OscillatorNode {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    if (level === 1) o.connect(dest);
    else {
      const g = this.ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(dest);
    }
    o.start(t);
    o.stop(end);
    return o;
  }

  /** One pitched note on a melodic voice. */
  note(voice: Voice, midi: number, t: number, dur: number, vol: number, send = false): void {
    const f = midiHz(midi);
    const wobble = () => (Math.random() - 0.5) * 8;
    switch (voice) {
      case 'keys': {
        // Soft electric piano: triangle body, a ghost of the octave.
        const end = t + Math.max(dur, 0.3) + 0.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(vol * 0.35, t + 0.4);
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        g.connect(this.mix);
        if (send) g.connect(this.echoSend);
        this.osc('triangle', f, t, end, g, 1, wobble());
        this.osc('sine', f * 2, t, end, g, 0.25, wobble());
        break;
      }
      case 'musicbox': {
        // A plucked metal tine: bright attack, quick ring-out.
        const g = this.env(t, 0.004, vol, 0, 0.9, send);
        this.osc('sine', f, t, t + 1, g);
        const hi = this.env(t, 0.002, vol * 0.4, 0, 0.18, send);
        this.osc('sine', f * 4, t, t + 0.3, hi);
        break;
      }
      case 'marimba': {
        const g = this.env(t, 0.004, vol, 0, 0.45, send);
        this.osc('sine', f, t, t + 0.5, g);
        const hi = this.env(t, 0.002, vol * 0.5, 0, 0.08, false);
        this.osc('sine', f * 3.9, t, t + 0.12, hi);
        break;
      }
      case 'pluck': {
        // Harpsichord-ish: a bright sawtooth that closes down fast.
        const g = this.env(t, 0.003, vol, 0, 0.55, send);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 2;
        lp.frequency.setValueAtTime(f * 8, t);
        lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.25);
        lp.connect(g);
        this.osc('sawtooth', f, t, t + 0.6, lp);
        this.osc('square', f * 2, t, t + 0.6, lp, 0.25);
        break;
      }
      case 'flute': {
        // Breathy sine with a slow, late vibrato.
        const hold = Math.max(0.1, dur - 0.05);
        const g = this.env(t, 0.06, vol, hold, 0.18, send);
        const o = this.osc('sine', f, t, t + hold + 0.25, g);
        this.osc('triangle', f * 2, t, t + hold + 0.25, g, 0.08);
        const lfo = this.ctx.createOscillator();
        lfo.frequency.value = 5.2;
        const depth = this.ctx.createGain();
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.5, hold));
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + hold + 0.25);
        const breath = this.ctx.createBufferSource();
        breath.buffer = this.noiseBuffer;
        const bf = this.ctx.createBiquadFilter();
        bf.type = 'bandpass';
        bf.frequency.value = f * 2;
        bf.Q.value = 3;
        const bg = this.env(t, 0.03, vol * 0.25, 0, 0.12, false);
        breath.connect(bf).connect(bg);
        breath.start(t, Math.random());
        breath.stop(t + 0.2);
        break;
      }
      case 'pad': {
        // Two detuned saws behind a dark filter, slow in and out.
        const hold = Math.max(0.3, dur);
        const g = this.env(t, Math.min(0.5, hold * 0.4), vol, hold, 0.8, send);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 900;
        lp.connect(g);
        this.osc('sawtooth', f, t, t + hold + 0.9, lp, 0.5, -7);
        this.osc('sawtooth', f, t, t + hold + 0.9, lp, 0.5, 7);
        break;
      }
      case 'bell': {
        // Inharmonic partials ring out long: a little church bell.
        const g = this.env(t, 0.005, vol, 0, 2.2, send);
        this.osc('sine', f, t, t + 2.3, g);
        const p2 = this.env(t, 0.003, vol * 0.35, 0, 0.9, send);
        this.osc('sine', f * 2.76, t, t + 1, p2);
        const p3 = this.env(t, 0.002, vol * 0.18, 0, 0.35, false);
        this.osc('sine', f * 5.4, t, t + 0.4, p3);
        break;
      }
      case 'organ': {
        // Drawbars: fundamental, octave and a fifth above.
        const hold = Math.max(0.08, dur - 0.03);
        const g = this.env(t, 0.01, vol, hold, 0.06, send);
        this.osc('sine', f, t, t + hold + 0.1, g);
        this.osc('sine', f * 2, t, t + hold + 0.1, g, 0.5);
        this.osc('sine', f * 3, t, t + hold + 0.1, g, 0.3);
        this.osc('square', f, t, t + hold + 0.1, g, 0.06);
        break;
      }
      case 'stab': {
        const g = this.env(t, 0.004, vol, 0, Math.max(0.12, dur), send);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(3000, t);
        lp.frequency.exponentialRampToValueAtTime(500, t + 0.15);
        lp.connect(g);
        this.osc('sawtooth', f, t, t + dur + 0.2, lp);
        break;
      }
    }
  }

  private bass(voice: 'sub' | 'saw', freq: number, t: number, dur: number, vol: number) {
    const end = Math.max(0.12, dur * 0.95);
    if (voice === 'sub') {
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.03);
      g.gain.setTargetAtTime(vol * 0.6, t + 0.05, 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + end + 0.08);
      g.connect(this.mix);
      this.osc('sine', freq, t, t + end + 0.1, g);
      this.osc('triangle', freq * 2, t, t + end + 0.1, g, 0.12);
    } else {
      const g = this.env(t, 0.005, vol, 0, end, false);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 4;
      lp.frequency.setValueAtTime(1100, t);
      lp.frequency.exponentialRampToValueAtTime(260, t + end);
      lp.connect(g);
      this.osc('sawtooth', freq, t, t + end + 0.05, lp);
      this.osc('sine', freq, t, t + end + 0.05, g, 0.8);
    }
  }

  private noise(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number, q = 0.8) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.mix);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  private drum(kind: DrumKind | 'kick' | 'hat', t: number, vel: number) {
    switch (kind) {
      case 'kick': {
        const o = this.ctx.createOscillator();
        o.frequency.setValueAtTime(115, t);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.22 * vel, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
        o.connect(g).connect(this.mix);
        o.start(t);
        o.stop(t + 0.3);
        break;
      }
      case 'snare':
        this.noise(t, 0.16, 0.09 * vel, 'bandpass', 1900, 0.7);
        this.drumTone(t, 190, 0.08, 0.05 * vel);
        break;
      case 'brush':
        this.noise(t, 0.22, 0.06 * vel, 'bandpass', 2800, 0.6);
        break;
      case 'clap':
        for (let i = 0; i < 3; i++) this.noise(t + i * 0.011, i === 2 ? 0.14 : 0.03, 0.07 * vel, 'bandpass', 1300, 1.2);
        break;
      case 'rim':
        this.drumTone(t, 1700, 0.03, 0.05 * vel);
        this.noise(t, 0.025, 0.04 * vel, 'highpass', 4000);
        break;
      case 'shaker':
        this.noise(t, 0.045, 0.018 * vel, 'highpass', 6000);
        break;
      case 'hat':
        this.noise(t, 0.05, 0.022 * vel, 'highpass', 7000);
        break;
    }
  }

  private drumTone(t: number, freq: number, dur: number, vol: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.mix);
    this.osc('triangle', freq, t, t + dur + 0.02, g);
  }
}

/** A buffer of white noise for drums and crackle. */
export function makeNoiseBuffer(ctx: BaseAudioContext, seconds = 2): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}
