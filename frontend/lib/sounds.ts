let audioContext: AudioContext | null = null;
let muted = false;

export function setSoundsMuted(value: boolean) {
  muted = value;
}

function getAudioContext() {
  if (typeof window === "undefined") return null;
  try {
    if (!audioContext) audioContext = new AudioContext();
    if (audioContext.state === "suspended") void audioContext.resume().catch(() => undefined);
  } catch {
    return null;
  }
  return audioContext;
}

function tone(frequency: number, duration: number, startAt: number, type: OscillatorType, volume: number, endFrequency?: number, ignoreMute = false) {
  if (muted && !ignoreMute) return;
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

export function playRobotChirp(ignoreMute = false): Promise<boolean> {
  if (muted && !ignoreMute) return Promise.resolve(false);
  const context = getAudioContext();
  if (!context) return Promise.resolve(false);

  const play = () => {
    if ((muted && !ignoreMute) || context.state !== "running") return false;
    tone(390, 0.19, 0, "triangle", 0.12, 760, ignoreMute);
    tone(680, 0.23, 0.16, "sine", 0.1, 1120, ignoreMute);
    return true;
  };

  // Resume first when this was called by Eve's tap; scheduling while suspended
  // can make the short chirp expire before the browser starts audio playback.
  if (context.state === "running") return Promise.resolve(play());
  return context.resume().then(play).catch(() => false);
}
