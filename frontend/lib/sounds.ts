let audioContext: AudioContext | null = null;
let muted = false;
let ambientGain: GainNode | null = null;
let ambientNodes: AudioNode[] = [];
let ambientMode: "off" | "rain" | "lofi" = "off";
let ambientDucked = false;
let ambientVolume = 0.42;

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

export function setAmbientDucked(ducked: boolean) {
  ambientDucked = ducked;
  if (!audioContext || !ambientGain) return;
  const now = audioContext.currentTime;
  ambientGain.gain.cancelScheduledValues(now);
  ambientGain.gain.setTargetAtTime(ducked ? ambientVolume * 0.2 : ambientMode === "off" ? 0 : ambientVolume, now, 0.12);
}

export function setAmbientVolume(value: number) {
  ambientVolume = Math.max(0, Math.min(0.85, value));
  if (!audioContext || !ambientGain) return;
  const now = audioContext.currentTime;
  ambientGain.gain.cancelScheduledValues(now);
  ambientGain.gain.setTargetAtTime(ambientDucked ? ambientVolume * 0.2 : ambientVolume, now, 0.12);
}

export function stopAmbientSound() {
  if (audioContext && ambientGain) {
    ambientGain.gain.setValueAtTime(0, audioContext.currentTime);
  }
  ambientNodes.forEach((node) => {
    try { if (node instanceof OscillatorNode || node instanceof AudioBufferSourceNode) node.stop(); } catch { /* already stopped */ }
    try { node.disconnect(); } catch { /* already disconnected */ }
  });
  ambientNodes = [];
  ambientGain?.disconnect();
  ambientGain = null;
  ambientMode = "off";
}

export function startAmbientSound(mode: "rain" | "lofi") {
  stopAmbientSound();
  const context = getAudioContext();
  if (!context) return false;
  ambientMode = mode;
  const master = context.createGain();
  master.gain.value = ambientDucked ? ambientVolume * 0.2 : ambientVolume;
  master.connect(context.destination);
  ambientGain = master;
  if (mode === "rain") {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.42;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 1250;
    filter.Q.value = 0.35;
    const wobble = context.createOscillator();
    const wobbleGain = context.createGain();
    wobble.frequency.value = 0.12;
    wobbleGain.gain.value = 0.018;
    wobble.connect(wobbleGain).connect(master.gain);
    source.connect(filter).connect(master);
    source.start(); wobble.start();
    ambientNodes = [source, filter, wobble, wobbleGain];
  } else {
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1350;
    filter.connect(master);
    const oscillators = [220, 329.63, 392, 523.25].map((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      gain.gain.value = index === 0 ? 0.12 : 0.075;
      oscillator.connect(gain).connect(filter);
      oscillator.start();
      ambientNodes.push(gain);
      return oscillator;
    });
    ambientNodes.push(filter, ...oscillators);
  }
  return true;
}
