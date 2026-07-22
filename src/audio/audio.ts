export type SoundName = 'hover' | 'select' | 'letter' | 'invalid' | 'claim' | 'fortify' | 'combat' | 'shield' | 'contract' | 'accept' | 'rune' | 'threat' | 'world' | 'victory' | 'focus';

export interface AudioPreferences { master: number; music: number; effects: number; muted: boolean; reducedIntensity: boolean }

const DEFAULTS: AudioPreferences = { master: 0.7, music: 0.34, effects: 0.72, muted: false, reducedIntensity: false };

class InkAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private music?: GainNode;
  private effects?: GainNode;
  private drone?: OscillatorNode;
  private prefs: AudioPreferences = DEFAULTS;

  init(): void {
    if (this.context) { void this.context.resume(); return; }
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    this.context = new AudioContextClass();
    this.master = this.context.createGain(); this.music = this.context.createGain(); this.effects = this.context.createGain();
    this.music.connect(this.master); this.effects.connect(this.master); this.master.connect(this.context.destination);
    this.applyPreferences(this.prefs); this.startAmbience();
  }

  applyPreferences(prefs: AudioPreferences): void {
    this.prefs = prefs;
    if (!this.context || !this.master || !this.music || !this.effects) return;
    const now = this.context.currentTime;
    this.master.gain.setTargetAtTime(prefs.muted ? 0 : prefs.master, now, 0.03);
    this.music.gain.setTargetAtTime(prefs.music * (prefs.reducedIntensity ? 0.55 : 1), now, 0.06);
    this.effects.gain.setTargetAtTime(prefs.effects * (prefs.reducedIntensity ? 0.65 : 1), now, 0.03);
  }

  private startAmbience(): void {
    if (!this.context || !this.music || this.drone) return;
    const oscillator = this.context.createOscillator(); const filter = this.context.createBiquadFilter(); const gain = this.context.createGain();
    oscillator.type = 'sine'; oscillator.frequency.value = 54; filter.type = 'lowpass'; filter.frequency.value = 310; gain.gain.value = 0.035;
    oscillator.connect(filter); filter.connect(gain); gain.connect(this.music); oscillator.start(); this.drone = oscillator;
  }

  setTension(value: number): void {
    if (!this.context || !this.drone) return;
    this.drone.frequency.setTargetAtTime(52 + value * 18, this.context.currentTime, 1.5);
  }

  play(name: SoundName): void {
    this.init();
    if (!this.context || !this.effects || this.prefs.muted) return;
    const profiles: Record<SoundName, [number, number, OscillatorType, number]> = {
      hover: [360, 430, 'sine', 0.055], select: [280, 520, 'triangle', 0.11], letter: [520, 760, 'sine', 0.13], invalid: [160, 115, 'sawtooth', 0.18],
      claim: [190, 390, 'triangle', 0.3], fortify: [120, 210, 'square', 0.28], combat: [88, 48, 'sawtooth', 0.34], shield: [420, 110, 'square', 0.3],
      contract: [220, 620, 'sine', 0.48], accept: [330, 740, 'triangle', 0.38], rune: [260, 880, 'sine', 0.62], threat: [140, 190, 'sawtooth', 0.58],
      world: [90, 240, 'triangle', 0.58], victory: [220, 980, 'triangle', 1.05], focus: [420, 250, 'sine', 0.3],
    };
    const [start, end, type, duration] = profiles[name]; const now = this.context.currentTime;
    const oscillator = this.context.createOscillator(); const gain = this.context.createGain(); const filter = this.context.createBiquadFilter();
    oscillator.type = type; oscillator.frequency.setValueAtTime(start, now); oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, end), now + duration);
    filter.type = 'lowpass'; filter.frequency.value = this.prefs.reducedIntensity ? 900 : 1800;
    gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(name === 'hover' ? 0.025 : 0.1, now + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(filter); filter.connect(gain); gain.connect(this.effects); oscillator.start(now); oscillator.stop(now + duration + 0.02);
  }
}

export const audio = new InkAudio();
