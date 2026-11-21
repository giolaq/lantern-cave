// Every sound is synthesised, so the game ships no audio files.
// Each theme has its own kit: instruments and scale.

import type { ThemeId } from '../shared/themes.ts';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
// Overall level. Sounds are mixed loud on purpose: a compressor at the end keeps peaks clean.
const LEVEL = 1;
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
    const session = (
      navigator as unknown as { audioSession?: { type: string } }
    ).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
    if (!ac) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = muted ? 0 : LEVEL;
      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 6;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;
      master.connect(limiter).connect(ac.destination);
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
// Pause audio while the game is in the background, and pick up again on return.
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  if (document.visibilityState === 'visible') {
    if (ac.state !== 'running') void ac.resume().catch(() => undefined);
  } else if (ac.state === 'running') {
    void ac.suspend().catch(() => undefined);
  }
});

export const isMuted = (): boolean => muted;

export const setMuted = (next: boolean): void => {
  muted = next;
  if (ac && master)
    master.gain.setTargetAtTime(next ? 0 : LEVEL, ac.currentTime, 0.02);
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

const noise = (
  delay: number,
  length: number,
  volume: number,
  cutoff: number,
  type: BiquadFilterType = 'lowpass'
): void => {
  if (!ac || !master || muted) return;
  const at = ac.currentTime + delay;
  const frames = Math.ceil(ac.sampleRate * length);
  const buffer = ac.createBuffer(1, frames, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let n = 0; n < frames; n++)
    data[n] = (Math.random() * 2 - 1) * (1 - n / frames);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = cutoff;
  const gain = ac.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(master);
  src.start(at);
};

// Tiles lit in a row walk up a scale, so a walk always sounds like a tune.
const scale =
  (root: number, steps: readonly number[]) =>
  (n: number): number =>
    root * 2 ** ((steps[n % steps.length] as number) / 12);
const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const MINOR = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
const semis = (root: number, s: number): number => root * 2 ** (s / 12);

type Kit = {
  /** A footstep on a trail someone already lit. */
  step: (delay: number) => void;
  /** A dark tile catching light; n is how many in a row, so the pitch climbs. */
  lit: (n: number, delay: number) => void;
  flask: () => void;
  relic: () => void;
  deed: () => void;
  kindle: () => void;
  sign: () => void;
  /** The lantern running dry. */
  out: () => void;
};

// The cave: stone footsteps, bell-like notes with an echo, dripping water.
const caveNote = scale(392, PENTATONIC);
const CAVE: Kit = {
  step: (d) => {
    noise(d, 0.08, 0.275, 700);
    tone(110, d, 0.08, 0.09, 'sine', 70);
  },
  lit: (n, d) => {
    noise(d, 0.06, 0.15, 900);
    tone(caveNote(n), d, 0.38, 0.17, 'triangle');
    tone(caveNote(n) * 2, d, 0.2, 0.05);
    // The cave answers a moment later.
    tone(caveNote(n), d + 0.19, 0.32, 0.045, 'triangle');
  },
  flask: () => {
    [0, 4, 7, 12].forEach((s, n) =>
      tone(semis(660, s), n * 0.07, 0.4, 0.3, 'triangle')
    );
    noise(0, 0.25, 0.2, 3000);
  },
  relic: () => {
    [0, 7, 12, 16, 19, 24].forEach((s, n) => {
      tone(semis(294, s), n * 0.11, 1.5 - n * 0.1, 0.3, 'triangle');
      tone(semis(588, s), n * 0.11 + 0.02, 0.9, 0.1);
    });
    tone(73, 0, 1.6, 0.45);
  },
  deed: () => {
    tone(784, 0, 0.22, 0.3, 'triangle');
    tone(1175, 0.12, 0.5, 0.3, 'triangle');
  },
  kindle: () => {
    noise(0, 0.5, 0.5, 1400);
    tone(220, 0, 0.5, 0.25, 'sine', 660);
  },
  sign: () => {
    tone(160, 0, 0.12, 0.5, 'triangle', 90);
    tone(140, 0.14, 0.14, 0.45, 'triangle', 80);
  },
  out: () => tone(330, 0, 0.9, 0.32, 'sine', 110),
};

// The forest: leaves underfoot, wooden marimba notes, birdsong.
const forestNote = scale(330, PENTATONIC);
const chirp = (d: number, from: number, to: number, volume = 0.22): void =>
  tone(from, d, 0.09, volume, 'sine', to);
const FOREST: Kit = {
  step: (d) => {
    noise(d, 0.07, 0.3, 2600, 'bandpass');
    noise(d, 0.05, 0.15, 500);
  },
  lit: (n, d) => {
    tone(forestNote(n), d, 0.32, 0.2);
    // The mallet's knock on the wooden bar.
    tone(forestNote(n) * 4, d, 0.04, 0.04);
    noise(d, 0.04, 0.125, 2200, 'bandpass');
  },
  flask: () => {
    // Bubbles rising in the oil.
    [0, 0.08, 0.16, 0.22].forEach((t, n) =>
      tone(260 + n * 90, t, 0.12, 0.3, 'sine', 700 + n * 160)
    );
  },
  relic: () => {
    [0, 4, 7, 12, 16].forEach((s, n) =>
      tone(semis(262, s), n * 0.13, 1.6 - n * 0.12, 0.3)
    );
    tone(65, 0, 1.6, 0.4);
    chirp(0.9, 2200, 3200);
    chirp(1.02, 2600, 3600);
    chirp(1.3, 2400, 3400);
  },
  deed: () => {
    chirp(0, 2000, 3000, 0.28);
    chirp(0.12, 2400, 3400, 0.28);
  },
  kindle: () => {
    noise(0, 0.45, 0.45, 1800, 'bandpass');
    tone(196, 0, 0.5, 0.25, 'sine', 392);
  },
  sign: () => {
    tone(190, 0, 0.1, 0.5, 'triangle', 120);
    tone(170, 0.13, 0.12, 0.45, 'triangle', 110);
  },
  out: () => {
    tone(392, 0, 0.5, 0.25, 'sine', 196);
    tone(294, 0.3, 0.8, 0.22, 'sine', 147);
  },
};

// The undercity: clicky steps, chiptune arpeggios, synth sweeps.
const neonNote = scale(220, MINOR);
const NEON: Kit = {
  step: (d) => {
    tone(1800, d, 0.025, 0.06, 'square');
    noise(d, 0.04, 0.15, 6000, 'highpass');
  },
  lit: (n, d) => {
    tone(neonNote(n), d, 0.16, 0.08, 'square');
    tone(neonNote(n) / 2, d, 0.22, 0.06, 'sawtooth');
    tone(neonNote(n) * 2, d + 0.06, 0.08, 0.03, 'square');
  },
  flask: () => {
    [0, 3, 7, 12, 15, 19, 24, 27].forEach((s, n) =>
      tone(semis(440, s), n * 0.035, 0.09, 0.21, 'square')
    );
  },
  relic: () => {
    [0, 3, 7, 10, 12].forEach((s) =>
      tone(semis(220, s), 0, 1.4, 0.12, 'sawtooth')
    );
    [0, 7, 12, 19, 24].forEach((s, n) =>
      tone(semis(880, s), 0.1 + n * 0.07, 0.12, 0.1, 'square')
    );
    tone(55, 0, 1.6, 0.5, 'sine');
    tone(200, 0, 0.6, 0.12, 'sawtooth', 1600);
  },
  deed: () => {
    tone(1320, 0, 0.08, 0.16, 'square');
    tone(1760, 0.1, 0.16, 0.16, 'square');
  },
  kindle: () => tone(110, 0, 0.5, 0.18, 'sawtooth', 880),
  sign: () => tone(600, 0, 0.12, 0.2, 'square', 300),
  out: () => tone(440, 0, 0.9, 0.18, 'square', 40),
};

const KITS: Record<ThemeId, Kit> = { cave: CAVE, forest: FOREST, neon: NEON };
let soundTheme: ThemeId = 'cave';
const kit = (): Kit => KITS[soundTheme];

/** Switches sound kit along with the look. */
export const setSoundTheme = (id: ThemeId): void => {
  soundTheme = id;
};

export const sfx = {
  step: (delay = 0): void => kit().step(delay),
  lit: (n: number, delay = 0): void => kit().lit(n, delay),
  /**
   * Every footstep of a walk, scheduled on the audio clock up front, so the
   * rhythm holds even when the browser slows drawing down.
   */
  walk: (dark: readonly boolean[], stepMs: number): void => {
    let lit = 0;
    dark.forEach((isDark, n) => {
      const delay = (n * stepMs) / 1000;
      if (isDark) kit().lit(lit++, delay);
      else kit().step(delay);
    });
  },
  flask: (): void => kit().flask(),
  relic: (): void => kit().relic(),
  deed: (): void => kit().deed(),
  kindle: (): void => kit().kindle(),
  sign: (): void => kit().sign(),
  out: (): void => kit().out(),
  tap: (): void => tone(880, 0, 0.05, 0.1),
};
