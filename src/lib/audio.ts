/**
 * All sound is synthesized live with the Web Audio API: no audio files,
 * no network requests, no copyrighted music.
 */

type Ctx = AudioContext;

const BPM = 104;
const STEP = 60 / BPM / 4; // 16th note
const LOOKAHEAD = 0.12;

// C – G – Am – F, one bar each (MIDI notes)
const CHORDS = [
  [60, 64, 67, 71],
  [55, 59, 62, 66],
  [57, 60, 64, 67],
  [53, 57, 60, 64],
];
const BASS = [36, 43, 45, 41];
// A playful 16-step hook per bar (scale degrees relative to chord root, -1 = rest)
const HOOK = [0, -1, 7, -1, 12, -1, 7, 4, -1, 4, 7, -1, 9, 7, -1, -1];

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class SoundEngine {
  private ctx: Ctx | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private noise!: AudioBuffer;
  private timer = 0;
  private nextTime = 0;
  private step = 0;
  enabled = true;
  musicOn = false;

  private ensure(): Ctx | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as any).webkitAudioContext;
      if (!AC) return null;
      const ctx: Ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = 0;
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 2600;
      this.musicBus.connect(warm).connect(this.master);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 0.55;
      this.sfxBus.connect(this.master);

      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  /** Call from a user gesture (click/tap) so the browser allows audio. */
  unlock() {
    this.ensure();
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (on) this.startMusic();
    else this.stopMusic();
  }

  // ---------- Music ----------
  startMusic() {
    if (!this.enabled) return;
    const ctx = this.ensure();
    if (!ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.08;
    this.musicBus.gain.cancelScheduledValues(ctx.currentTime);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, ctx.currentTime);
    this.musicBus.gain.linearRampToValueAtTime(0.32, ctx.currentTime + 1.5);
    const tick = () => {
      while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
        this.scheduleStep(this.step, this.nextTime);
        this.nextTime += STEP;
        this.step = (this.step + 1) % 64;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  stopMusic() {
    if (!this.ctx || !this.musicOn) return;
    this.musicOn = false;
    window.clearInterval(this.timer);
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(0, t + 0.4);
  }

  /** Lower the music a bit (e.g. while paused). */
  duck(on: boolean) {
    if (!this.ctx || !this.musicOn) return;
    const t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t);
    this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, t);
    this.musicBus.gain.linearRampToValueAtTime(on ? 0.12 : 0.32, t + 0.3);
  }

  private scheduleStep(step: number, t: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const chord = CHORDS[bar];
    // swing the off-beats a touch for a lo-fi feel
    const time = s % 2 ? t + STEP * 0.12 : t;

    if (s === 0 || s === 7 || s === 10) this.kick(time);
    if (s === 4 || s === 12) this.snare(time);
    if (s % 2 === 0) this.hat(time, s % 4 === 2 ? 0.05 : 0.025);
    if (s === 0 || s === 8) this.pad(chord, time, STEP * 7.5);
    if (s === 0 || s === 3 || s === 8 || s === 11) this.bass(BASS[bar], time, STEP * 2.5);
    const h = HOOK[s];
    if (h >= 0 && bar % 2 === 1) this.pluck(chord[0] + 12 + h, time);
  }

  private env(g: GainNode, t: number, peak: number, attack: number, release: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    this.env(g, t, 0.9, 0.002, 0.25);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, peak: number, dur: number, bus: GainNode) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.002, dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  private snare(t: number) {
    this.noiseHit(t, 'bandpass', 1800, 0.35, 0.16, this.musicBus);
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.08);
    this.env(g, t, 0.25, 0.002, 0.1);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.15);
  }

  private hat(t: number, peak: number) {
    this.noiseHit(t, 'highpass', 7500, peak, 0.04, this.musicBus);
  }

  private pad(notes: number[], t: number, dur: number) {
    const ctx = this.ctx!;
    for (const n of notes) {
      const o = ctx.createOscillator();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = midi(n);
      o.detune.value = (Math.random() - 0.5) * 12;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(500, t);
      f.frequency.linearRampToValueAtTime(1100, t + dur * 0.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.08);
      g.gain.setValueAtTime(0.035, t + dur - 0.1);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  private bass(n: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.value = midi(n);
    f.type = 'lowpass';
    f.frequency.value = 380;
    this.env(g, t, 0.22, 0.01, dur);
    o.connect(f).connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private pluck(n: number, t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = midi(n);
    this.env(g, t, 0.12, 0.004, 0.22);
    o.connect(g).connect(this.musicBus);
    o.start(t);
    o.stop(t + 0.3);
  }

  // ---------- Sound effects ----------
  private ok(): Ctx | null {
    if (!this.enabled) return null;
    return this.ensure();
  }

  /** Story transition */
  whoosh() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.22);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.35);
  }

  /** Sticker / big number appearing */
  pop() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(880, t + 0.07);
    this.env(g, t, 0.4, 0.003, 0.12);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.16);
  }

  /** Money counter landing */
  ching() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    [1568, 2093].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = freq;
      const start = t + i * 0.07;
      this.env(g, start, 0.12, 0.003, 0.35);
      o.connect(g).connect(this.sfxBus);
      o.start(start);
      o.stop(start + 0.4);
    });
    this.noiseHit(t, 'highpass', 6000, 0.08, 0.3, this.sfxBus);
  }

  /** UI taps */
  tap() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(660, t);
    this.env(g, t, 0.18, 0.002, 0.06);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.1);
  }

  /** Camera shutter for PNG export */
  shutter() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.noiseHit(t, 'highpass', 2500, 0.35, 0.05, this.sfxBus);
    this.noiseHit(t + 0.08, 'highpass', 2000, 0.25, 0.06, this.sfxBus);
  }

  /** Little fanfare at the end */
  tada() {
    const ctx = this.ok();
    if (!ctx) return;
    const t = ctx.currentTime;
    [72, 76, 79, 84].forEach((n, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = midi(n);
      const start = t + i * 0.09;
      this.env(g, start, 0.22, 0.005, i === 3 ? 0.7 : 0.18);
      o.connect(g).connect(this.sfxBus);
      o.start(start);
      o.stop(start + 0.8);
    });
  }
}

export const sound = new SoundEngine();
