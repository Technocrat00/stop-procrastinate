let audioContext: AudioContext | null = null;
let muted = false;

export function setSoundsMuted(value: boolean) {
  muted = value;
}

function getAudioContext() {
  if (typeof window === "undefined") return null;
  if (!audioContext) audioContext = new AudioContext();
  if (audioContext.state === "suspended") void audioContext.resume();
  return audioContext;
}

function tone(frequency: number, duration: number, startAt: number, type: OscillatorType, volume: number, endFrequency?: number) {
  if (muted) return;
  const context = getAudioContext();
  if (!context) return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const start = context.currentTime + startAt;
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, duration / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.01);
}

export function playPop() {
  tone(520, 0.09, 0, "sine", 0.035, 260);
}

export function playChime() {
  tone(720, 0.22, 0, "sine", 0.04, 980);
  tone(1040, 0.3, 0.1, "sine", 0.025, 1320);
}

export function playLevelUp() {
  tone(523.25, 0.34, 0, "sine", 0.035);
  tone(659.25, 0.34, 0.1, "sine", 0.035);
  tone(783.99, 0.5, 0.2, "sine", 0.04);
}
