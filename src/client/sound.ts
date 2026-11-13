// Every sound is synthesised, so the game ships no audio files.

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = localStorage.getItem('lantern-muted') === '1';
} catch {
  // Storage can be blocked inside an embedded post. Sound just starts on.
}

/**
 * Browsers only allow audio after a tap or key press, so call this from one.
 * iOS web views (the Reddit app among them) only accept touchend or click as
 * that gesture, and need a sound actually started inside it.
 */
export const unlockSound = (): void => {
  try {
    // Without this, the iPhone silent switch mutes Web Audio. The in-game mute button still works.
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
    if (!ac) {
      const Ctx =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ac.destination);
    }
    if (ac.state !== 'running') {
      void ac.resume().catch(() => undefined);
      // A one-sample silent buffer, started inside the gesture, is what finally unlocks iOS.
      const blip = ac.createBufferSource();
      blip.buffer = ac.createBuffer(1, 1, 22050);
      blip.connect(ac.destination);
      blip.start(0);
    }
  } catch {
    ac = null;
  }
};

// Unlock on every gesture until audio runs; resume after a call or app switch interrupts it.
for (const type of ['touchend', 'click', 'pointerup', 'keydown'] as const) {
  window.addEventListener(type, unlockSound, { capture: true, passive: true });
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ac && ac.state !== 'running') void ac.resume().catch(() => undefined);
});

export const isMuted = (): boolean => muted;

export const setMuted = (next: boolean): void => {
  muted = next;
  if (ac && master) master.gain.setTargetAtTime(next ? 0 : 0.5, ac.currentTime, 0.02);
  try {
    localStorage.setItem('lantern-muted', next ? '1' : '0');
  } catch {
    // Not remembered, which is fine.
  }
};

const tone = (
  freq: number,
  delay: number,
  length: number,
  volume: number,
  type: OscillatorType = 'sine',
  slideTo?: number
): void => {
  if (!ac || !master || muted) return;
  const at = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + length);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(master);
  osc.start(at);
  osc.stop(at + length + 0.02);
};

const noise = (delay: number, length: number, volume: number, cutoff: number): void => {
  if (!ac || !master || muted) return;
  const at = ac.currentTime + delay;
  const frames = Math.ceil(ac.sampleRate * length);
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let n = 0; n < frames; n++) data[n] = (Math.random() * 2 - 1) * (1 - n / frames);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(master);
  src.start(at);
};

// A pentatonic scale, so tiles lit in a row always sound like a tune.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (step: number): number => 392 * 2 ** ((SCALE[step % SCALE.length] as number) / 12);

export const sfx = {
  /** A footstep on a trail someone already lit. */
  step: (): void => noise(0, 0.07, 0.16, 520),
  /** A dark tile catching light; n is how many in a row, so the pitch climbs. */
  lit: (n: number): void => {
    noise(0, 0.06, 0.12, 700);
    tone(note(n), 0, 0.32, 0.11, 'triangle');
    tone(note(n) * 2, 0, 0.18, 0.03);
  },
  flask: (): void => {
    [0, 4, 7, 12].forEach((semi, n) => tone(660 * 2 ** (semi / 12), n * 0.07, 0.35, 0.1, 'triangle'));
    noise(0, 0.25, 0.08, 3000);
  },
  relic: (): void => {
    [0, 7, 12, 16, 19, 24].forEach((semi, n) => {
      tone(294 * 2 ** (semi / 12), n * 0.11, 1.5 - n * 0.1, 0.11, 'triangle');
      tone(588 * 2 ** (semi / 12), n * 0.11 + 0.02, 0.9, 0.035);
    });
    tone(73, 0, 1.6, 0.16);
  },
  deed: (): void => {
    tone(784, 0, 0.2, 0.1, 'triangle');
    tone(1175, 0.12, 0.45, 0.1, 'triangle');
  },
  kindle: (): void => {
    noise(0, 0.5, 0.2, 1400);
    tone(220, 0, 0.5, 0.08, 'sine', 660);
  },
  sign: (): void => {
    tone(160, 0, 0.12, 0.2, 'triangle', 90);
    tone(140, 0.14, 0.14, 0.18, 'triangle', 80);
  },
  /** The lantern running dry. */
  out: (): void => tone(330, 0, 0.9, 0.1, 'sine', 110),
  tap: (): void => tone(880, 0, 0.05, 0.03),
};
