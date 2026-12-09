import type { CommentaryLanguage } from '../game/types';

class CricketAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private commentaryEnabled = true;
  private available = true;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private lastSpokenAtMs = 0;

  constructor() {
    if (typeof window === 'undefined') {
      this.available = false;
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      this.available = false;
    }
    this.refreshVoices();
    if ('speechSynthesis' in window && typeof window.speechSynthesis.addEventListener === 'function') {
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        this.refreshVoices();
      });
    }
  }

  private refreshVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      this.cachedVoices = window.speechSynthesis.getVoices();
    } catch {
      this.cachedVoices = [];
    }
  }

  public isAvailable(): boolean {
    return this.available;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopCommentary();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopCommentary();
    }
    return this.muted;
  }

  public isCommentaryEnabled(): boolean {
    return this.commentaryEnabled;
  }

  public setCommentaryEnabled(enabled: boolean): void {
    this.commentaryEnabled = enabled;
    if (!enabled) {
      this.stopCommentary();
    }
  }

  public isSpeechSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public stopCommentary(): void {
    if (!this.isSpeechSupported()) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancellation errors
    }
  }

  private pickVoice(lang: CommentaryLanguage): SpeechSynthesisVoice | null {
    if (this.cachedVoices.length === 0) {
      this.refreshVoices();
    }
    if (this.cachedVoices.length === 0) return null;
    const prefix = lang === 'hi' ? 'hi' : lang === 'es' ? 'es' : 'en';
    const preferredOrder =
      lang === 'en'
        ? ['en-GB', 'en-AU', 'en-IN', 'en-US']
        : lang === 'hi'
          ? ['hi-IN', 'hi']
          : ['es-ES', 'es-MX', 'es-US', 'es'];

    for (const code of preferredOrder) {
      const exact = this.cachedVoices.find((v) => v.lang.toLowerCase() === code.toLowerCase());
      if (exact) return exact;
    }
    return (
      this.cachedVoices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
      this.cachedVoices.find((v) => v.default) ??
      null
    );
  }

  public speakCommentary(
    text: string,
    lang: CommentaryLanguage = 'en',
    priority: 'normal' | 'high' = 'normal',
  ): void {
    if (!text.trim() || this.muted || !this.commentaryEnabled || !this.isSpeechSupported()) {
      return;
    }
    try {
      const synth = window.speechSynthesis;
      const now = Date.now();
      if (priority === 'normal' && synth.speaking && now - this.lastSpokenAtMs < 1400) {
        return;
      }
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === 'hi' ? 'hi-IN' : lang === 'es' ? 'es-ES' : 'en-GB';
      const voice = this.pickVoice(lang);
      if (voice) {
        utterance.voice = voice;
      }
      utterance.rate = priority === 'high' ? 1.08 : 1.03;
      utterance.pitch = priority === 'high' ? 1.06 : 1.0;
      utterance.volume = 0.92;
      this.lastSpokenAtMs = now;
      synth.speak(utterance);
    } catch {
      // Ignore browser speech synthesis failures
    }
  }

  public unlock(): void {
    if (!this.available) return;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      this.available = false;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.18) * 0.45;
    }
    return buffer;
  }

  private ensureReady(): AudioContext | null {
    if (!this.available || this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    return this.ctx;
  }

  public playBatCrack(intensity = 1, isEdge = false): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Woody willow resonant transient
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isEdge ? 'triangle' : 'sine';
    const baseFreq = isEdge ? 1480 : 320 + intensity * 120;
    osc.frequency.setValueAtTime(baseFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(isEdge ? 420 : 88, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((isEdge ? 0.28 : 0.55) * Math.min(1.2, intensity), now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isEdge ? 0.055 : 0.11));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);

    // Crisp leather snap noise burst
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = isEdge ? 3200 : 1850;
      filter.Q.value = isEdge ? 3.5 : 1.4;

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.4 * intensity, now + 0.002);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.06);
    }
  }

  public playBounce(onPitch = true): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(onPitch ? 145 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.06);

    gain.gain.setValueAtTime(onPitch ? 0.16 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playStumpsHit(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Three staggered timber clacks for stumps + bails
    const freqs = [920, 1280, 1680];
    freqs.forEach((freq, i) => {
      const t = now + i * 0.028;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.45, t + 0.09);

      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
  }

  public playCrowdCheer(level: 'boundary' | 'six' | 'wicket'): void {
    const ctx = this.ensureReady();
    if (!ctx || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    const duration = level === 'six' ? 1.85 : level === 'wicket' ? 1.55 : 1.25;
    const peak = level === 'six' ? 0.34 : level === 'wicket' ? 0.3 : 0.22;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.linearRampToValueAtTime(level === 'six' ? 1350 : 1050, now + 0.35);
    filter.frequency.linearRampToValueAtTime(750, now + duration);
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.05);
  }

  public playCelebrationFanfare(kind: 'milestone' | 'victory'): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      kind === 'victory'
        ? [523.25, 659.25, 783.99, 1046.5] // C5-E5-G5-C6 major arpeggio
        : [440, 554.37, 659.25]; // A4-C#5-E5 bright milestone chord

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(kind === 'victory' ? 0.16 : 0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'victory' ? 0.55 : 0.36));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  public playAppealShout(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Rising crowd/fielders appeal roar
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.linearRampToValueAtTime(1120, now + 0.38);
      filter.Q.value = 1.6;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.6);
    }
  }

  public playUmpireDecision(decision: 'out' | 'not_out'): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = decision === 'out' ? [587.33, 880] : [392.0, 329.63];

    notes.forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  public playUiClick(): void {
    const ctx = this.ensureReady();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.035);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }
}

export const cricketAudio = new CricketAudioEngine();
