export type SoundKind =
  | 'click'
  | 'draw'
  | 'play'
  | 'shuffle'
  | 'nope'
  | 'yup'
  | 'defuse'
  | 'explosion'
  | 'heartbeat'
  | 'victory'
  | 'emote';

const MUTE_STORAGE_KEY = 'meo_no_sound_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(val));
    } catch {
      // ignore storage failure
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.12,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        now + duration
      );
    }
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public play(kind: SoundKind): void {
    if (this.muted) return;
    switch (kind) {
      case 'click':
        this.tone(540, 0.05, 'triangle', 0.06, 0, 680);
        break;
      case 'draw':
        this.tone(260, 0.09, 'triangle', 0.09, 0, 420);
        break;
      case 'play':
        this.tone(420, 0.08, 'sine', 0.09, 0, 600);
        this.tone(620, 0.09, 'triangle', 0.07, 0.05, 780);
        break;
      case 'shuffle':
        for (let i = 0; i < 4; i++) {
          this.tone(240 + i * 55, 0.045, 'square', 0.04, i * 0.045);
        }
        break;
      case 'nope':
        this.tone(320, 0.12, 'sawtooth', 0.1, 0, 180);
        this.tone(210, 0.16, 'sawtooth', 0.09, 0.1, 120);
        break;
      case 'yup':
        this.tone(380, 0.1, 'triangle', 0.1, 0, 520);
        this.tone(540, 0.14, 'triangle', 0.11, 0.09, 760);
        break;
      case 'defuse':
        this.tone(440, 0.11, 'sine', 0.1, 0);
        this.tone(554, 0.11, 'sine', 0.1, 0.1);
        this.tone(659, 0.18, 'triangle', 0.12, 0.2);
        break;
      case 'heartbeat':
        this.tone(72, 0.11, 'sine', 0.18, 0, 48);
        this.tone(66, 0.14, 'sine', 0.14, 0.16, 44);
        break;
      case 'explosion':
        this.tone(140, 0.45, 'sawtooth', 0.2, 0, 32);
        this.tone(95, 0.55, 'square', 0.16, 0.04, 24);
        break;
      case 'victory':
        this.tone(523, 0.12, 'triangle', 0.11, 0);
        this.tone(659, 0.12, 'triangle', 0.11, 0.11);
        this.tone(784, 0.12, 'triangle', 0.11, 0.22);
        this.tone(1046, 0.3, 'triangle', 0.13, 0.33);
        break;
      case 'emote':
        this.tone(580, 0.06, 'sine', 0.07, 0, 820);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
