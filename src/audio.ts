// Web Audio synthesis — no audio files required

let ctx: AudioContext | null = null;
let muted = false;

export function initAudio(): void {
  if (!ctx) ctx = new AudioContext();
}

export function toggleMute(): boolean {
  muted = !muted;
  return muted;
}

export function isMuted(): boolean { return muted; }

function play(fn: (ac: AudioContext) => void): void {
  if (muted || !ctx) return;
  if (ctx.state === 'suspended') ctx.resume();
  fn(ctx);
}

function tone(ac: AudioContext, freq: number, type: OscillatorType, gain: number, duration: number, when = 0): void {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, ac.currentTime + when);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + when + duration);
  osc.connect(g); g.connect(ac.destination);
  osc.start(ac.currentTime + when);
  osc.stop(ac.currentTime + when + duration + 0.05);
}

export function sfxEat(): void {
  play(ac => tone(ac, 880, 'sine', 0.15, 0.08));
}

export function sfxSonar(): void {
  play(ac => {
    tone(ac, 440, 'sine', 0.2, 0.4);
    tone(ac, 660, 'sine', 0.1, 0.3, 0.05);
  });
}

export function sfxInk(): void {
  play(ac => {
    const noise = ac.createBufferSource();
    const buf = ac.createBuffer(1, ac.sampleRate * 0.2, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.3;
    noise.buffer = buf;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.3, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.2);
    noise.connect(g); g.connect(ac.destination);
    noise.start();
  });
}

export function sfxCaught(): void {
  play(ac => {
    tone(ac, 220, 'sawtooth', 0.3, 0.5);
    tone(ac, 110, 'sawtooth', 0.2, 0.4, 0.1);
  });
}

export function sfxDescend(): void {
  play(ac => {
    [440, 550, 660, 880].forEach((f, i) => tone(ac, f, 'sine', 0.15, 0.15, i * 0.12));
  });
}

export function sfxPredatorPulse(): void {
  play(ac => tone(ac, 280, 'sine', 0.12, 0.35));
}

export function sfxFlare(): void {
  play(ac => {
    tone(ac, 600, 'sine', 0.18, 0.2);
    tone(ac, 400, 'sine', 0.12, 0.4, 0.15);
  });
}
