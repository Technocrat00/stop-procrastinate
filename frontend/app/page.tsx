"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import MuseAvatar from "@/components/MuseAvatar";
import AuroraBackground from "@/components/AuroraBackground";
import PlanCard from "@/components/PlanCard";
import HowItWorksGuide from "@/components/HowItWorksGuide";
import { createPlan, shredDocument, speakText, transcribeAudio, warmBackend } from "@/lib/api";
import { playChime, playLevelUp, playPop, playRobotChirp, setSoundsMuted } from "@/lib/sounds";
import type { HistoryEntry, Mood, MuseState, Plan, Speaker } from "@/lib/types";

type DailyStats = { day: string; unblocked: number; focusedSeconds: number };

function localDayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const DAILY_KEY = "unblock-me-daily-v1";

const voicePresets: { label: string; speaker: Speaker }[] = [
  { label: "Calm (Eve)", speaker: "ishita_enhi_companion" },
  { label: "Energetic", speaker: "sanchita_en_companion" },
  { label: "Warm (Male)", speaker: "shubh_enhi_companion" },
];

const languages = [
  ["English", "en-IN"], ["हिन्दी", "hi-IN"], ["ಕನ್ನಡ", "kn-IN"], ["தமிழ்", "ta-IN"], ["తెలుగు", "te-IN"],
  ["മലയാളം", "ml-IN"], ["मराठी", "mr-IN"], ["বাংলা", "bn-IN"], ["ગુજરાતી", "gu-IN"], ["ਪੰਜਾਬੀ", "pa-IN"],
] as const;

const greetings: Record<string, string> = {
  "en-IN": "Hey, I'm Eve. Tell me what you've been putting off—we'll break it down together.",
  "hi-IN": "नमस्ते, मैं ईव हूँ। बताइए, आप किस काम को टाल रहे हैं—हम उसे मिलकर छोटे कदमों में बाँटेंगे।",
  "kn-IN": "ಹಾಯ್, ನಾನು ಈವ್. ನೀವು ಮುಂದೂಡುತ್ತಿರುವ ಕೆಲಸವೇನು ಹೇಳಿ—ಅದನ್ನು ಒಟ್ಟಿಗೆ ಸಣ್ಣ ಹಂತಗಳಾಗಿ ಮಾಡೋಣ.",
  "ta-IN": "வணக்கம், நான் ஈவ். நீங்கள் தள்ளிப்போடும் வேலையைச் சொல்லுங்கள்—அதைச் சேர்ந்து சிறிய படிகளாகப் பிரிப்போம்.",
  "te-IN": "హాయ్, నేను ఈవ్. మీరు వాయిదా వేస్తున్న పని ఏదో చెప్పండి—దాన్ని కలిసి చిన్న చిన్న దశలుగా చేద్దాం.",
  "ml-IN": "ഹായ്, ഞാൻ ഈവ്. നിങ്ങൾ നീട്ടിവെക്കുന്ന കാര്യം പറയൂ—നമുക്ക് അത് ഒരുമിച്ച് ചെറിയ ഘട്ടങ്ങളാക്കാം.",
  "mr-IN": "हाय, मी ईव्ह. तुम्ही कोणतं काम पुढे ढकलत आहात ते सांगा—आपण ते मिळून छोट्या टप्प्यांत करूया.",
  "bn-IN": "হাই, আমি ইভ। কোন কাজটা পিছিয়ে দিচ্ছেন বলুন—চলুন, একসঙ্গে সেটাকে ছোট ছোট ধাপে ভাগ করি।",
  "gu-IN": "હાય, હું ઈવ છું. તમે કયું કામ ટાળી રહ્યા છો તે કહો—ચાલો, તેને સાથે મળીને નાના પગલાંમાં વહેંચીએ.",
  "pa-IN": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਈਵ ਹਾਂ। ਦੱਸੋ ਤੁਸੀਂ ਕਿਹੜਾ ਕੰਮ ਟਾਲ ਰਹੇ ਹੋ—ਆਓ, ਇਸਨੂੰ ਮਿਲ ਕੇ ਛੋਟੇ ਕਦਮਾਂ ਵਿੱਚ ਵੰਡੀਏ।",
};

const starterTasks = [
  "Write an awkward email",
  "Start a boring presentation",
  "Clean up my messy tasks",
  "I have zero energy today",
];

const moods: { id: Mood; label: string; symbol: string }[] = [
  { id: "auto", label: "Auto (Prism)", symbol: "✦" },
  { id: "overwhelmed", label: "Overwhelmed", symbol: "◌" },
  { id: "tired", label: "Tired", symbol: "☾" },
  { id: "confused", label: "Confused", symbol: "?" },
  { id: "distracted", label: "Distracted", symbol: "◎" },
];

const HISTORY_KEY = "unblock-me-history-v1";

export default function Home() {
  const [stage, setStage] = useState<"onboarding" | "greeting" | "workspace">("onboarding");
  const [workspaceStage, setWorkspaceStage] = useState<"vent" | "plan">("vent");
  const [task, setTask] = useState("");
  const [mood, setMood] = useState<Mood>("auto");
  const [language, setLanguage] = useState("en-IN");
  const [speaker, setSpeaker] = useState<Speaker>("ishita_enhi_companion");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [backendWaking, setBackendWaking] = useState(false);
  const [slowRequest, setSlowRequest] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [hasGreeted, setHasGreeted] = useState(false);
  const [greetingPlaying, setGreetingPlaying] = useState(false);
  const [greetingCaption, setGreetingCaption] = useState("");
  const [sprintActive, setSprintActive] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [sprintComplete, setSprintComplete] = useState(false);
  const [dailyStats, setDailyStats] = useState<DailyStats>({ day: localDayKey(), unblocked: 0, focusedSeconds: 0 });
  const [soundsMuted, setSoundsMutedState] = useState(false);
  const [toast, setToast] = useState("");
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [audioLevel, setAudioLevel] = useState(0.08);
  const [fileDragActive, setFileDragActive] = useState(false);
  const [shredding, setShredding] = useState(false);
  const [shredAnimationFile, setShredAnimationFile] = useState("");
  const [entryLanded, setEntryLanded] = useState(false);
  const [entryBlink, setEntryBlink] = useState(false);
  const [entrySmile, setEntrySmile] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const speechContextRef = useRef<AudioContext | null>(null);
  const speechSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioLevelFrameRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordingTimeoutRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const speechRequestRef = useRef(0);
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const greetingCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const greetingAttemptRef = useRef(0);
  const greetingHoverTimerRef = useRef<number | null>(null);
  const introChirpPlayedRef = useRef(false);
  const introChirpPendingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileDragDepthRef = useRef(0);
  const sprintStartRef = useRef<(() => void) | null>(null);
  const autoSpokenPlanRef = useRef<Plan | null>(null);
  const forceAutoSpeakPlanRef = useRef<Plan | null>(null);

  useEffect(() => {
    if (!shredAnimationFile) return;
    const timer = window.setTimeout(() => setShredAnimationFile(""), 1000);
    return () => window.clearTimeout(timer);
  }, [shredAnimationFile]);

  useEffect(() => {
    let active = true;
    const hintTimer = window.setTimeout(() => {
      if (active) setBackendWaking(true);
    }, 6000);
    void warmBackend().catch(() => undefined).finally(() => {
      window.clearTimeout(hintTimer);
      if (active) setBackendWaking(false);
    });
    return () => {
      active = false;
      window.clearTimeout(hintTimer);
    };
  }, []);

  useEffect(() => {
    if (!working) {
      setSlowRequest(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowRequest(true), 6000);
    return () => window.clearTimeout(timer);
  }, [working]);

  useEffect(() => {
    // Browsers that allow synthesized audio on load can play Eve's tiny hello;
    // the language and Eve buttons also retry it from a user gesture.
    try {
      const savedMuted = localStorage.getItem("unblock-me-sounds-muted") === "true";
      setSoundsMuted(savedMuted);
      if (!savedMuted) void playRobotChirp();
    } catch { /* Audio can be unavailable in some browsers. */ }
  }, []);

  useEffect(() => {
    if (stage !== "onboarding") return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const landedAt = reducedMotion ? 450 : 1400;
    const land = window.setTimeout(() => setEntryLanded(true), landedAt);
    const firstBlinkOn = reducedMotion ? undefined : window.setTimeout(() => setEntryBlink(true), 1280);
    const firstBlinkOff = reducedMotion ? undefined : window.setTimeout(() => setEntryBlink(false), 1335);
    const secondBlinkOn = reducedMotion ? undefined : window.setTimeout(() => setEntryBlink(true), 1385);
    const secondBlinkOff = reducedMotion ? undefined : window.setTimeout(() => {
      setEntryBlink(false);
      setEntrySmile(true);
    }, 1435);
    const smileOff = reducedMotion ? undefined : window.setTimeout(() => setEntrySmile(false), 1640);
    return () => {
      window.clearTimeout(land);
      if (firstBlinkOn !== undefined) window.clearTimeout(firstBlinkOn);
      if (firstBlinkOff !== undefined) window.clearTimeout(firstBlinkOff);
      if (secondBlinkOn !== undefined) window.clearTimeout(secondBlinkOn);
      if (secondBlinkOff !== undefined) window.clearTimeout(secondBlinkOff);
      if (smileOff !== undefined) window.clearTimeout(smileOff);
    };
  }, [stage]);

  const getGreetingAudioUrl = useCallback((languageCode: string) => {
    const cacheKey = `${languageCode}:${speaker}`;
    const cached = greetingCacheRef.current.get(cacheKey);
    if (cached) return cached;

    const greeting = greetings[languageCode] ?? greetings["en-IN"];
    const request = speakText(greeting, languageCode, speaker)
      .then((blob) => URL.createObjectURL(blob))
      .catch((error) => {
        greetingCacheRef.current.delete(cacheKey);
        throw error;
      });
    greetingCacheRef.current.set(cacheKey, request);
    return request;
  }, [speaker]);

  useEffect(() => {
    void getGreetingAudioUrl(language).catch(() => undefined);
  }, [getGreetingAudioUrl, language, speaker]);

  useEffect(() => () => {
    greetingAttemptRef.current += 1;
    greetingAudioRef.current?.pause();
    for (const audioUrl of greetingCacheRef.current.values()) {
      void audioUrl.then((url) => URL.revokeObjectURL(url)).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DAILY_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DailyStats;
        if (parsed.day === localDayKey()) setDailyStats(parsed);
      }
      const savedMuted = localStorage.getItem("unblock-me-sounds-muted") === "true";
      setSoundsMutedState(savedMuted);
      setSoundsMuted(savedMuted);
    } catch {
      localStorage.removeItem(DAILY_KEY);
    }
  }, []);

  const updateDailyStats = useCallback((change: (current: DailyStats) => DailyStats) => {
    setDailyStats((existing) => {
      const current = existing.day === localDayKey()
        ? existing
        : { day: localDayKey(), unblocked: 0, focusedSeconds: 0 };
      const next = change(current);
      localStorage.setItem(DAILY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  useEffect(() => {
    if (!sprintActive) return;
    const interval = window.setInterval(() => {
      updateDailyStats((current) => ({ ...current, focusedSeconds: current.focusedSeconds + 1 }));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sprintActive, updateDailyStats]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY);
      if (saved) setHistory(JSON.parse(saved) as HistoryEntry[]);
    } catch {
      localStorage.removeItem(HISTORY_KEY);
    }
  }, []);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 4800);
  }, []);

  // Create/resume the speech context during a real tap. Once unlocked, audio
  // returned by Sarvam can start immediately even after the API request ends.
  const unlockSpeechAudio = useCallback(() => {
    if (typeof window === "undefined" || !("AudioContext" in window)) return;
    try {
      const context = speechContextRef.current ?? new AudioContext();
      speechContextRef.current = context;
      if (context.state === "suspended") void context.resume().catch(() => undefined);
    } catch { /* HTML audio remains as a fallback on unsupported browsers. */ }
  }, []);

  const playIntroChirpOnce = useCallback(() => {
    if (introChirpPlayedRef.current || introChirpPendingRef.current) return;
    introChirpPendingRef.current = true;
    void playRobotChirp(true).then((started) => {
      introChirpPlayedRef.current = started;
      introChirpPendingRef.current = false;
    }).catch(() => {
      introChirpPendingRef.current = false;
    });
  }, []);

  const finishIntroGreeting = useCallback(() => {
    greetingAttemptRef.current += 1;
    greetingAudioRef.current?.pause();
    greetingAudioRef.current = null;
    if (speechSourceRef.current) {
      speechSourceRef.current.onended = null;
      try { speechSourceRef.current.stop(); } catch { /* It may have already ended. */ }
      speechSourceRef.current = null;
    }
    setGreetingPlaying(false);
    setGreetingCaption("");
    setSpeaking(false);
    setHasGreeted(true);
    setStage("workspace");
  }, []);

  const chooseLanguage = useCallback((languageCode: string) => {
    unlockSpeechAudio();
    playIntroChirpOnce();
    setLanguage(languageCode);
    setHasGreeted(true);
    setStage("greeting");
    setGreetingPlaying(true);
    setSpeaking(true);
    const greeting = greetings[languageCode] ?? greetings["en-IN"];
    setGreetingCaption(greeting);
    const attempt = ++greetingAttemptRef.current;

    void getGreetingAudioUrl(languageCode).then(async (audioUrl) => {
      if (attempt !== greetingAttemptRef.current) return;
      const context = speechContextRef.current;
      if (context) {
        try {
          if (context.state === "suspended") await context.resume();
          const response = await fetch(audioUrl);
          const buffer = await context.decodeAudioData(await response.arrayBuffer());
          if (attempt !== greetingAttemptRef.current) return;
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          speechSourceRef.current = source;
          source.onended = () => {
            if (speechSourceRef.current === source) speechSourceRef.current = null;
            if (attempt === greetingAttemptRef.current) finishIntroGreeting();
          };
          source.start();
          return;
        } catch { /* Fall back to HTML audio below. */ }
      }
      const audio = new Audio(audioUrl);
      greetingAudioRef.current = audio;
      audio.onended = () => {
        if (attempt === greetingAttemptRef.current) finishIntroGreeting();
      };
      audio.onerror = () => {
        if (attempt !== greetingAttemptRef.current) return;
        notify("Eve couldn’t play the greeting. You can continue and start anytime.");
        finishIntroGreeting();
      };
      try {
        await audio.play();
      } catch {
        if (attempt === greetingAttemptRef.current) {
          notify("Eve couldn’t play the greeting. You can continue and start anytime.");
          finishIntroGreeting();
        }
      }
    }).catch((error: unknown) => {
      if (attempt !== greetingAttemptRef.current) return;
      notify(error instanceof Error ? error.message : "Eve couldn’t load her greeting.");
      finishIntroGreeting();
    });
  }, [finishIntroGreeting, getGreetingAudioUrl, notify, playIntroChirpOnce, unlockSpeechAudio]);

  const museState: MuseState = useMemo(() => {
    if (speaking) return "speaking";
    if (working) return "thinking";
    if (recording) return "listening";
    if (sprintActive) return "sprint";
    return "idle";
  }, [speaking, working, recording, sprintActive]);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioLevelFrameRef.current !== null) cancelAnimationFrame(audioLevelFrameRef.current);
    audioLevelFrameRef.current = null;
    const context = audioContextRef.current;
    audioContextRef.current = null;
    if (context && context.state !== "closed") void context.close();
    setAudioLevel(0.08);
  }, []);

  const stopSpeech = useCallback(() => {
    speechRequestRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audioRef.current = null;
    }
    if (speechSourceRef.current) {
      speechSourceRef.current.onended = null;
      try { speechSourceRef.current.stop(); } catch { /* It may have already ended. */ }
      speechSourceRef.current = null;
    }
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    audioUrlRef.current = null;
    setSpeaking(false);
  }, []);

  const playSpeech = useCallback(async (text: string) => {
    if (!text.trim()) return;
    stopSpeech();
    const requestId = speechRequestRef.current;
    try {
      const audioBlob = await speakText(text, language, speaker);
      if (requestId !== speechRequestRef.current) return;
      const speechContext = speechContextRef.current;
      if (speechContext) {
        try {
          if (speechContext.state === "suspended") await speechContext.resume();
          const audioBuffer = await speechContext.decodeAudioData(await audioBlob.arrayBuffer());
          if (requestId !== speechRequestRef.current) return;
          const source = speechContext.createBufferSource();
          source.buffer = audioBuffer;
          source.connect(speechContext.destination);
          speechSourceRef.current = source;
          source.onended = () => {
            if (speechSourceRef.current === source) speechSourceRef.current = null;
            if (requestId === speechRequestRef.current) setSpeaking(false);
          };
          setSpeaking(true);
          source.start();
          return;
        } catch { /* Fall through to HTML audio if Web Audio is unavailable. */ }
      }
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audioUrlRef.current = audioUrl;
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        if (audioUrlRef.current === audioUrl) audioUrlRef.current = null;
        if (audioRef.current === audio) audioRef.current = null;
        setSpeaking(false);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(audioUrl);
        if (audioUrlRef.current === audioUrl) audioUrlRef.current = null;
        if (audioRef.current === audio) audioRef.current = null;
        setSpeaking(false);
        notify("That audio couldn’t play. Try Play Audio again.");
      };
      setSpeaking(true);
      await audio.play();
    } catch (error) {
      if (requestId !== speechRequestRef.current) return;
      audioRef.current?.pause();
      audioRef.current = null;
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
      setSpeaking(false);
      notify(error instanceof Error ? error.message : "Couldn’t generate audio right now.");
    }
  }, [language, notify, speaker, stopSpeech]);

  useEffect(() => () => {
    const context = speechContextRef.current;
    speechContextRef.current = null;
    if (context && context.state !== "closed") void context.close();
  }, []);

  // Speak once whenever a plan becomes the active view, including plans opened
  // from History. The toggle lets users opt out for newly generated plans.
  useEffect(() => {
    if (stage !== "workspace" || workspaceStage !== "plan" || !plan) return;
    const shouldSpeak = autoSpeak || forceAutoSpeakPlanRef.current === plan;
    if (!shouldSpeak || autoSpokenPlanRef.current === plan) return;
    autoSpokenPlanRef.current = plan;
    forceAutoSpeakPlanRef.current = null;
    void playSpeech(`${plan.two_minute_step}. ${plan.nudge}`);
  }, [autoSpeak, plan, playSpeech, stage, workspaceStage]);

  useEffect(() => () => stopSpeech(), [stopSpeech]);

  const saveHistory = useCallback((entry: HistoryEntry) => {
    setHistory((current) => {
      const next = [entry, ...current].slice(0, 20);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const updateActivePlan = useCallback((nextPlan: Plan) => {
    setPlan(nextPlan);
    setHistory((current) => {
      const next = current.map((entry) => entry.plan === plan ? { ...entry, plan: nextPlan } : entry);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, [plan]);

  useEffect(() => {
    const handlePlanToast = (event: Event) => {
      const message = (event as CustomEvent<string>).detail;
      if (message) notify(message);
    };
    window.addEventListener("unblock-toast", handlePlanToast);
    return () => window.removeEventListener("unblock-toast", handlePlanToast);
  }, [notify]);

  const submitPlan = useCallback(async (nextTask = task, nextMood = mood) => {
    if (!nextTask.trim()) {
      notify("Tell me one thing you’ve been putting off first.");
      return;
    }
    if (autoSpeak) unlockSpeechAudio();
    setWorking(true);
    setToast("");
    try {
      const result = await createPlan(nextTask.trim(), nextMood, language);
      setPlan(result);
      setWorkspaceStage("plan");
      setSprintComplete(false);
      saveHistory({ id: crypto.randomUUID(), task: nextTask.trim(), mood: nextMood, languageCode: language, plan: result, createdAt: new Date().toISOString() });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Couldn’t make a plan just now.");
    } finally {
      setWorking(false);
    }
  }, [task, mood, language, autoSpeak, notify, saveHistory, unlockSpeechAudio]);

  const handleShredDocument = useCallback(async (file: File) => {
    if (working) return;
    const extension = file.name.toLowerCase().split(".").pop();
    if (!extension || !["pdf", "png", "jpg", "jpeg"].includes(extension)) {
      notify("Choose a PDF, PNG, or JPG document to shred.");
      return;
    }

    const fileName = file.name;
    unlockSpeechAudio();
    const documentTask = `Document: ${fileName}`;
    setFileDragActive(false);
    fileDragDepthRef.current = 0;
    setShredAnimationFile(fileName);
    setShredding(true);
    setWorking(true);
    setToast("");
    void playRobotChirp(true);

    try {
      const result = await shredDocument(file, language);
      const detectedMood: Mood = result.prism_analysis?.detected_mood ?? "auto";
      setPlan(result);
      forceAutoSpeakPlanRef.current = result;
      setWorkspaceStage("plan");
      setSprintComplete(false);
      setTask(documentTask);
      setMood(detectedMood);
      saveHistory({
        id: crypto.randomUUID(),
        task: documentTask,
        mood: detectedMood,
        languageCode: language,
        plan: result,
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not shred this document.");
    } finally {
      setWorking(false);
      setShredding(false);
    }
  }, [language, notify, saveHistory, unlockSpeechAudio, working]);

  const handleFileDragEnter = useCallback((event: ReactDragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    fileDragDepthRef.current += 1;
    setFileDragActive(true);
  }, []);

  const handleFileDragOver = useCallback((event: ReactDragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const handleFileDragLeave = useCallback((event: ReactDragEvent<HTMLElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) setFileDragActive(false);
  }, []);

  const handleFileDrop = useCallback((event: ReactDragEvent<HTMLElement>) => {
    event.preventDefault();
    fileDragDepthRef.current = 0;
    setFileDragActive(false);
    const file = event.dataTransfer.files[0];
    if (file) void handleShredDocument(file);
  }, [handleShredDocument]);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      notify("This browser can’t record audio. Type your task instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      try {
        const context = new AudioContext();
        audioContextRef.current = context;
        await context.resume();
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const readLevel = () => {
          analyser.getByteTimeDomainData(samples);
          let energy = 0;
          for (const sample of samples) {
            const centered = (sample - 128) / 128;
            energy += centered * centered;
          }
          setAudioLevel(Math.min(1, Math.sqrt(energy / samples.length) * 3.2));
          audioLevelFrameRef.current = requestAnimationFrame(readLevel);
        };
        readLevel();
      } catch {
        setAudioLevel(0.35);
      }
      const options = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? { mimeType: "audio/webm;codecs=opus" } : undefined;
      const recorder = new MediaRecorder(stream, options);
      chunksRef.current = [];
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        if (recordingTimeoutRef.current !== null) {
          window.clearTimeout(recordingTimeoutRef.current);
          recordingTimeoutRef.current = null;
        }
        stopTracks();
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) {
          notify("I didn’t catch any audio. Try again or type it out.");
          return;
        }
        const extension = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
        const file = new File([blob], `muse-note.${extension}`, { type: blob.type || "audio/webm" });
        setWorking(true);
        try {
          const result = await transcribeAudio(file, language);
          setTask((current) => current ? `${current}\n${result.transcript}` : result.transcript);
        } catch (error) {
          notify(error instanceof Error ? error.message : "Couldn’t transcribe that recording.");
        } finally {
          setWorking(false);
        }
      };
      recorder.start();
      setRecording(true);
      recordingTimeoutRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") {
          notify("That’s 28 seconds. I’m sending this note to Saaras now.");
          recorder.stop();
          setRecording(false);
        }
      }, 28_000);
    } catch (error) {
      stopTracks();
      const message = error instanceof DOMException && error.name === "NotAllowedError"
        ? "Microphone access is blocked. Allow it in your browser settings or type your task."
        : "Couldn’t open the microphone. Check that it’s connected and try again.";
      notify(message);
    }
  }, [language, notify, stopTracks]);

  const toggleRecording = useCallback(() => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
    } else if (!working && !speaking) {
      void startRecording();
    }
  }, [recording, working, speaking, startRecording]);

  const handleEveTap = useCallback(() => {
    if (stage === "greeting") {
      finishIntroGreeting();
      return;
    }
    if (greetingPlaying) {
      greetingAttemptRef.current += 1;
      greetingAudioRef.current?.pause();
      greetingAudioRef.current = null;
      setGreetingPlaying(false);
      setGreetingCaption("");
      setSpeaking(false);
      void startRecording();
      return;
    }
    if (recording) {
      toggleRecording();
      return;
    }
    if (working || speaking) return;
    if (hasGreeted) void startRecording();
  }, [finishIntroGreeting, greetingPlaying, hasGreeted, recording, speaking, stage, startRecording, toggleRecording, working]);

  const finishSprint = useCallback(() => {
    playLevelUp();
    setSprintComplete(true);
    setCelebrating(true);
    window.setTimeout(() => setCelebrating(false), 2000);
  }, []);

  const completeFirstStep = useCallback(() => {
    playChime();
    updateDailyStats((current) => ({ ...current, unblocked: current.unblocked + 1 }));
    setCelebrating(true);
    window.setTimeout(() => setCelebrating(false), 2000);
  }, [updateDailyStats]);

  const handleSprintActiveChange = useCallback((active: boolean) => {
    setSprintActive(active);
    if (active) setSprintComplete(false);
  }, []);

  const toggleSounds = () => {
    const next = !soundsMuted;
    setSoundsMutedState(next);
    setSoundsMuted(next);
    localStorage.setItem("unblock-me-sounds-muted", String(next));
  };

  const focusedMinutes = Math.floor(dailyStats.focusedSeconds / 60);
  const closeHowItWorks = useCallback(() => setHowItWorksOpen(false), []);
  const restoreEntry = (entry: HistoryEntry) => {
    unlockSpeechAudio();
    autoSpokenPlanRef.current = null;
    setTask(entry.task);
    setMood(entry.mood);
    if (entry.languageCode) setLanguage(entry.languageCode);
    setPlan(entry.plan);
    setWorkspaceStage("plan");
    setSprintComplete(false);
    setHistoryOpen(false);
  };

  return (
    <>
    <AuroraBackground mood={mood} isThinking={working} cursor={gaze} />
    <AnimatePresence>
      {stage === "workspace" ? <motion.main key="workspace" onPointerMove={(event) => setGaze({ x: Math.max(-1, Math.min(1, (event.clientX / window.innerWidth - 0.5) * 2)), y: Math.max(-1, Math.min(1, (event.clientY / window.innerHeight - 0.5) * 2)) })} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }} className={`relative z-10 mx-auto min-h-screen max-w-[1320px] px-4 pb-10 sm:px-7 lg:px-10 ${sprintActive ? "energy-sprint" : ""}`}>
      <header className="relative flex h-[76px] items-center justify-between border-b border-white/[0.07]">
        <a href="#home" className="group flex items-center gap-2.5" aria-label="Unblock Me home">
          <span className="grid h-7 w-7 place-items-center rounded-[9px] border border-indigo-200/20 bg-indigo-200/[0.07] text-indigo-100">
            <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6.2 10.1a3.8 3.8 0 1 1 7.6 0v.6a3.8 3.8 0 1 1-7.6 0v-.6ZM10 2v2M10 16v2M2 10h2M16 10h2" /></svg>
          </span>
          <span className="text-[11px] font-semibold tracking-[0.2em] text-white/85">UNBLOCK ME</span>
        </a>
        <div className="flex items-center gap-1 sm:gap-3">
          <span className="inline-flex items-center rounded-full border border-orange-200/10 bg-orange-200/[0.035] px-1.5 py-2 text-[9px] text-white/60 sm:hidden">🔥 {dailyStats.unblocked} · {focusedMinutes}m</span>
          <span className="hidden items-center rounded-full border border-orange-200/10 bg-orange-200/[0.035] px-2.5 py-2 text-[10px] text-white/60 sm:inline-flex">🔥 {dailyStats.unblocked} Unblocked · {focusedMinutes}m Focused</span>
          <button type="button" onClick={toggleSounds} aria-label={soundsMuted ? "Turn sounds on" : "Mute sounds"} aria-pressed={soundsMuted} className="rounded-full border border-white/[0.1] px-2.5 py-2 text-[10px] text-white/55 transition hover:border-indigo-200/25 hover:text-white">{soundsMuted ? "Sound off" : "Sound on"}</button>
          <button type="button" onClick={() => setHowItWorksOpen(true)} className="inline-flex rounded-full border border-white/[0.09] px-2 py-2 text-[9px] text-slate-300/55 transition hover:border-cyan-200/20 hover:text-cyan-100/85 sm:px-2.5 sm:text-[10px]">How it works?</button>
          <label className="sr-only" htmlFor="language">Output language</label>
          <select id="language" value={language} onChange={(event) => setLanguage(event.target.value)} className="max-w-[145px] rounded-full border border-white/[0.1] bg-[#0c0e16] px-3 py-2 text-xs text-white/75 outline-none transition hover:border-white/20 focus:border-indigo-200/40">
            {languages.map(([label, code]) => <option key={code} value={code}>{label} · {code}</option>)}
          </select>
          <button onClick={() => setHistoryOpen((open) => !open)} className={`rounded-full border px-3 py-2 text-xs transition ${historyOpen ? "border-indigo-200/30 bg-indigo-200/[0.08] text-white" : "border-white/[0.1] text-white/65 hover:border-white/20 hover:text-white"}`} aria-expanded={historyOpen}>History <span className="ml-1 text-white/35">{history.length}</span></button>
          <AnimatePresence>
            {historyOpen && <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -5 }} className="panel absolute right-0 top-[63px] z-20 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl p-3 shadow-2xl">
              <div className="flex items-center justify-between px-2 pb-2 pt-1"><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/45">Recent plans</p>{history.length > 0 && <button onClick={() => { setHistory([]); localStorage.removeItem(HISTORY_KEY); }} className="text-[10px] text-white/40 hover:text-white/75">Clear</button>}</div>
              {history.length ? <div className="subtle-scrollbar max-h-[340px] overflow-y-auto">{history.map((entry) => <button key={entry.id} onClick={() => restoreEntry(entry)} className="block w-full rounded-xl px-3 py-3 text-left transition hover:bg-white/[0.05]"><p className="line-clamp-2 text-xs leading-5 text-white/80">{entry.task}</p><p className="mt-1.5 text-[10px] capitalize text-white/35">{entry.mood} · {new Date(entry.createdAt).toLocaleDateString()}</p></button>)}</div> : <p className="px-2 py-6 text-center text-xs text-white/40">Your plans will show up here.</p>}
            </motion.div>}
          </AnimatePresence>
        </div>
      </header>

      {(backendWaking || slowRequest) && <p role="status" className="mx-auto mt-2 max-w-xl text-center text-[10px] leading-4 text-cyan-100/55">{backendWaking ? "Waking the backend; the first response can take about a minute." : "This is taking a little longer than usual. Please keep this page open."}</p>}

      <nav className="mx-auto mt-4 flex w-fit max-w-full items-center gap-2 overflow-x-auto px-2 py-2" aria-label="Unblock Me steps">
        <button type="button" onClick={() => setWorkspaceStage("vent")} aria-current={workspaceStage === "vent" ? "step" : undefined} className={`whitespace-nowrap px-2 py-2 text-[10px] transition sm:px-3 sm:text-xs ${workspaceStage === "vent" ? "text-white" : "text-white/45 hover:text-white/80"}`}>1. Vent</button>
        <span aria-hidden="true" className="text-white/20">—</span>
        <button type="button" disabled={!plan} onClick={() => setWorkspaceStage("plan")} aria-current={workspaceStage === "plan" ? "step" : undefined} className={`whitespace-nowrap px-2 py-2 text-[10px] transition disabled:opacity-25 sm:px-3 sm:text-xs ${workspaceStage === "plan" ? "text-white" : "text-white/45 hover:text-white/80"}`}>2. 2-Min Step</button>
        <span aria-hidden="true" className="text-white/20">—</span>
        <button type="button" disabled={!plan} onClick={() => { if (!plan) return; if (workspaceStage !== "plan") { setWorkspaceStage("plan"); return; } sprintStartRef.current?.(); }} className={`whitespace-nowrap px-2 py-2 text-[10px] transition disabled:opacity-25 sm:px-3 sm:text-xs ${sprintActive || sprintComplete ? "text-cyan-100" : "text-white/45 hover:text-white/80"}`}>3. 5-Min Sprint</button>
      </nav>

      <AnimatePresence mode="wait">
      <motion.div key={workspaceStage} initial={{ opacity: 0, y: 12, scale: 0.99 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.99 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="mx-auto w-full max-w-3xl">
      {workspaceStage === "vent" ? <motion.section
          layoutId="vent-card"
          className={`panel eve-panel relative flex flex-col rounded-[30px] border border-white/10 bg-[#0d1017]/80 p-5 backdrop-blur-xl transition-colors sm:p-7 lg:p-8 ${fileDragActive ? "dread-drop-active" : ""}`}
          aria-label="Tell Eve what you are putting off"
          onDragEnter={handleFileDragEnter}
          onDragOver={handleFileDragOver}
          onDragLeave={handleFileDragLeave}
          onDrop={handleFileDrop}
        >
          <AnimatePresence>
            {shredAnimationFile && <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-[26px]" aria-hidden="true">
              <motion.div
                key={`shred-card-${shredAnimationFile}`}
                initial={{ opacity: 0, y: 28, scale: 0.75, rotate: 2 }}
                animate={{ opacity: [0, 1, 0.95, 0], y: [28, 0, -90, -205], scale: [0.75, 1, 0.72, 0.08], rotate: [2, -3, 7, -15] }}
                transition={{ duration: 1, times: [0, 0.14, 0.63, 1], ease: "easeInOut" }}
                className="absolute left-1/2 top-[62%] flex max-w-[230px] -translate-x-1/2 items-center gap-2.5 rounded-xl border border-cyan-200/25 bg-[#111625]/95 px-3 py-2.5 text-[11px] text-cyan-50 shadow-[0_0_24px_rgba(34,211,238,0.2)] backdrop-blur"
              >
                <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 text-cyan-200" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M5 2.5h6l4 4v11H5zM11 2.5v4h4M7.5 10h5M7.5 13h5" /></svg>
                <span className="truncate">{shredAnimationFile}</span>
              </motion.div>
              {[[35, -30], [-40, -52], [52, -78], [-62, -104], [20, -122], [-18, -155]].map(([x, y], index) => <motion.i
                key={`${shredAnimationFile}-particle-${index}`}
                initial={{ opacity: 0, scale: 0.2, x: 0, y: 15 }}
                animate={{ opacity: [0, 1, 0], scale: [0.2, 1, 0.15], x, y }}
                transition={{ duration: 0.62, delay: 0.31, ease: "easeOut" }}
                className="absolute left-1/2 top-[62%] h-1.5 w-1.5 rounded-full bg-cyan-200 shadow-[0_0_12px_rgba(129,140,248,0.9)]"
              />)}
            </div>}
          </AnimatePresence>
          <div className="flex items-center justify-between">
            <div><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/38">01 — Let it out</p><h2 className="mt-1.5 text-sm font-semibold text-white/90">A moment for you</h2></div>
            <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10px] text-white/40">Private to this session</span>
          </div>

          <div className="relative py-5 sm:py-7">
            <motion.div layoutId="eve-avatar" transition={{ layout: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } }}>
              <MuseAvatar state={museState} mood={mood} audioLevel={audioLevel} celebrating={celebrating} dragOver={fileDragActive} disabled={working || (speaking && !greetingPlaying)} onClick={handleEveTap} />
            </motion.div>
            {fileDragActive && <p className="mt-2 text-center text-xs font-medium text-cyan-100/85">Drop it here—I’ll eat the scary part.</p>}
            {greetingCaption && <p className="mx-auto mt-3 max-w-sm text-center text-[11px] leading-5 text-indigo-100/65">{greetingCaption}</p>}
            {recording && <p className="mt-4 text-center text-[11px] text-rose-200/80"><span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-rose-300" />Recording · tap Eve when you’re done</p>}
            {working && <p role="status" className="mt-4 text-center text-[11px] text-indigo-100/65">{shredding ? "Shredding your dread with Sarvam Vision…" : recording ? "" : plan ? "Making room for your next step…" : "Turning that into something doable…"}</p>}
          </div>

          <div className="mb-4 grid grid-cols-2 gap-2" aria-label="Quick task starters">
            {starterTasks.map((starter) => <button key={starter} type="button" disabled={working} onClick={() => { playPop(); setTask(starter); void submitPlan(starter, mood); }} className="min-h-9 rounded-full border border-white/[0.1] bg-white/[0.025] px-2.5 py-2 text-[10px] text-white/60 transition hover:border-indigo-200/25 hover:bg-indigo-200/[0.06] hover:text-white disabled:opacity-45">{starter}</button>)}
          </div>

          <div className="mt-auto">
            <label htmlFor="task" className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">Or type what you’re putting off</label>
            <motion.div className="relative" animate={{ scale: working ? 0.96 : 1, y: working ? -16 : 0, opacity: working ? 0.72 : 1 }} transition={{ type: "spring", stiffness: 175, damping: 20 }}>
              <textarea id="task" value={task} onChange={(event) => setTask(event.target.value)} onFocus={() => setGaze({ x: 0, y: 0.8 })} onBlur={() => setGaze({ x: 0, y: 0 })} rows={4} placeholder="Start anywhere. It doesn’t have to sound neat…" className="w-full resize-y rounded-2xl border border-white/[0.1] bg-[#06070c]/75 px-4 pb-12 pt-3.5 text-[14px] leading-6 text-white/90 outline-none placeholder:text-white/25 focus:border-indigo-200/35 focus:ring-2 focus:ring-indigo-200/[0.06]" />
              <input ref={fileInputRef} id="dread-shredder-file" type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" className="sr-only" disabled={working} onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) void handleShredDocument(file); event.currentTarget.value = ""; }} />
              <label htmlFor="dread-shredder-file" onDragOver={(event) => event.preventDefault()} className={`absolute bottom-2 right-2 inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-semibold transition sm:text-xs ${fileDragActive ? "border-cyan-200/60 bg-cyan-200/[0.16] text-cyan-50 shadow-[0_0_22px_rgba(34,211,238,0.2)]" : "border-cyan-200/25 bg-indigo-300/[0.09] text-indigo-100 shadow-[0_0_18px_rgba(129,140,248,0.09)] hover:border-cyan-200/50 hover:bg-indigo-300/[0.15] hover:text-white"} ${working ? "pointer-events-none opacity-50" : ""}`} title="Choose a PDF, PNG, or JPG to shred"><svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-cyan-200" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="m5.2 8.8 4.3-4.3a2 2 0 0 1 2.8 2.8l-5.7 5.7a3.2 3.2 0 0 1-4.5-4.5l5.8-5.8" /></svg><span>Shred a document</span><span className="hidden border-l border-white/15 pl-2 text-[9px] font-medium text-white/50 sm:inline">PDF · PNG · JPG</span></label>
            </motion.div>

            <div className="mt-5">
              <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">How are you feeling?</p>
              <div className="flex flex-nowrap gap-1.5 overflow-x-auto pb-1">
                {moods.map((item) => <button key={item.id} onClick={() => { playPop(); setMood(item.id); }} aria-pressed={mood === item.id} className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-2 text-[9px] transition sm:gap-1.5 sm:px-2.5 sm:text-[10px] ${mood === item.id ? "border-indigo-200/35 bg-indigo-200/[0.12] text-white shadow-[0_0_16px_rgba(99,102,241,.1)]" : "border-white/[0.09] bg-white/[0.025] text-white/55 hover:border-white/20 hover:text-white/80"}`}><span className="text-indigo-100/75">{item.symbol}</span>{item.label}</button>)}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/50"><input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} className="h-3.5 w-3.5 accent-indigo-200" />Auto-speak my plan</label>
              <button onClick={() => void submitPlan()} disabled={working || !task.trim()} className="group inline-flex min-w-[150px] items-center justify-center gap-2 rounded-full border border-indigo-200/25 bg-white px-5 py-3 text-xs font-semibold text-[#080910] shadow-[0_0_20px_rgba(129,140,248,0.14)] transition hover:border-cyan-200/45 hover:bg-indigo-100 disabled:bg-white/50"><span className="transition group-hover:translate-x-0.5">Unblock Me</span><span aria-hidden="true">↗</span></button>
            </div>

          </div>
        </motion.section> : <PlanCard
          plan={plan}
          task={task}
          languageCode={language}
          mood={mood}
          gaze={gaze}
          onEditTask={() => setWorkspaceStage("vent")}
          onStepCompleted={completeFirstStep}
          onPlanChange={updateActivePlan}
          onPlay={() => { unlockSpeechAudio(); if (plan) void playSpeech(`${plan.two_minute_step}. ${plan.nudge}`); }}
          onSpeak={playSpeech}
          onStopAudio={stopSpeech}
          onSprintActiveChange={handleSprintActiveChange}
          onSprintFinished={finishSprint}
          onSprintStartReady={(start) => { sprintStartRef.current = start; }}
        />}
      </motion.div>
      </AnimatePresence>

      <AnimatePresence>
        {toast && <motion.div role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="fixed bottom-5 left-1/2 z-50 w-[min(520px,calc(100vw-28px))] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#141722]/95 px-4 py-3 text-center text-xs leading-5 text-white/80 shadow-2xl backdrop-blur">{toast}</motion.div>}
      </AnimatePresence>
      </motion.main> : <motion.main key="intro" onPointerDownCapture={(event) => { if (!entryLanded && (event.target as HTMLElement).closest(".eve-entry-flight")) return; playIntroChirpOnce(); }} onPointerMove={(event) => setGaze({ x: Math.max(-1, Math.min(1, (event.clientX / window.innerWidth - 0.5) * 2)), y: Math.max(-1, Math.min(1, (event.clientY / window.innerHeight - 0.5) * 2)) })} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }} className="relative z-10 flex min-h-screen items-center justify-center overflow-hidden px-5 py-12 text-white">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <motion.div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 42%, rgba(75, 89, 190, 0.28), transparent 42%), radial-gradient(ellipse at 50% 56%, rgba(34, 211, 238, 0.11), transparent 58%)" }} animate={{ opacity: [0.7, 1, 0.7], scale: [0.96, 1.04, 0.96] }} transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }} />
          <div className="eve-entry-shade absolute inset-0 bg-black/30" />
          <div className="absolute left-1/2 top-1/2 h-[min(78vw,720px)] w-[min(78vw,720px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-indigo-200/[0.06]" />
        </div>
        {stage === "onboarding" && <button type="button" onClick={() => { setHasGreeted(true); setStage("workspace"); }} className="absolute right-5 top-5 rounded-full border border-white/[0.09] px-3 py-1.5 text-[10px] text-white/45 transition hover:border-white/20 hover:text-white/80">Skip</button>}
        <div className="w-full max-w-2xl text-center">
          <p className={stage === "onboarding" ? "eve-intro-reveal" : "text-[10px] font-semibold uppercase tracking-[0.3em] text-indigo-100/45"}>UNBLOCK ME · YOUR CALM CORNER</p>
          <motion.div layoutId="eve-avatar" transition={{ layout: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } }} className="mx-auto mt-7">
            <div className="eve-entry-stage">
              <div className="eve-entry-trail" aria-hidden="true" />
              <div className="eve-entry-spotlight" aria-hidden="true" />
              <div className="eve-entry-ring" aria-hidden="true" />
              <div className="eve-entry-flight">
                <div className="eve-entry-land">
                  <div className="origin-center scale-110 sm:scale-[1.35]">
                    <MuseAvatar state={stage === "greeting" ? "speaking" : "curious"} mood={mood} gaze={gaze} showTagline={false} disabled={stage === "onboarding" && !entryLanded} blinkNow={stage === "onboarding" && entryBlink} entrySmile={stage === "onboarding" && entrySmile} onClick={() => { if (!entryLanded && stage === "onboarding") return; if (stage === "greeting") finishIntroGreeting(); else playIntroChirpOnce(); }} />
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
          <AnimatePresence mode="wait">
            {stage === "onboarding" ? <div key="pick-language" className="mt-12 sm:mt-16">
              <p className="eve-intro-reveal text-[10px] text-cyan-100/45">Tap Eve for a little robotic hello</p>
              <h1 className="eve-intro-reveal mt-3 text-xl font-medium tracking-[-0.02em] text-white/90 sm:text-2xl">Pick a voice &amp; language for Eve</h1>
              <p className="eve-intro-reveal mx-auto mt-2 max-w-md text-xs leading-5 text-white/40">Eve will greet you in your chosen language, then we’ll get started together.</p>
              <div className="eve-intro-reveal mt-5 flex flex-wrap justify-center gap-2" aria-label="Choose Eve’s voice">
                {voicePresets.map((preset) => <button key={preset.speaker} type="button" disabled={!entryLanded} aria-pressed={speaker === preset.speaker} onClick={() => setSpeaker(preset.speaker)} className={`rounded-full border px-3.5 py-2 text-[11px] transition ${speaker === preset.speaker ? "border-indigo-200/35 bg-indigo-200/[0.1] text-white shadow-[0_0_16px_rgba(129,140,248,0.1)]" : "border-white/[0.1] bg-white/[0.025] text-white/55 hover:border-white/20 hover:text-white/85"}`}>{preset.label}</button>)}
              </div>
              <div className="eve-intro-reveal mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-3">
                {languages.map(([label, code]) => <button key={code} type="button" disabled={!entryLanded} aria-pressed={language === code} onPointerEnter={() => { if (greetingHoverTimerRef.current !== null) window.clearTimeout(greetingHoverTimerRef.current); greetingHoverTimerRef.current = window.setTimeout(() => { void getGreetingAudioUrl(code).catch(() => undefined); }, 180); }} onPointerLeave={() => { if (greetingHoverTimerRef.current !== null) window.clearTimeout(greetingHoverTimerRef.current); greetingHoverTimerRef.current = null; }} onFocus={() => { void getGreetingAudioUrl(code).catch(() => undefined); }} onClick={() => chooseLanguage(code)} className={`w-[min(46vw,170px)] rounded-full border px-3 py-3 text-xs transition hover:-translate-y-0.5 hover:border-cyan-200/30 hover:bg-indigo-200/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/50 ${language === code ? "border-indigo-200/35 bg-indigo-200/[0.11] text-white shadow-[0_0_16px_rgba(129,140,248,0.11)]" : "border-white/[0.1] bg-white/[0.025] text-white/70"}`}>{label}</button>)}
              </div>
            </div> : <motion.div key="greeting-caption" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mx-auto mt-12 max-w-lg">
              <p className="text-sm leading-7 text-indigo-100/75">{greetingCaption}</p>
              <button type="button" onClick={finishIntroGreeting} className="mt-6 rounded-full border border-indigo-200/25 bg-indigo-200/[0.08] px-5 py-2.5 text-xs font-medium text-indigo-50 transition hover:border-cyan-200/40 hover:bg-indigo-200/[0.13]">Continue</button>
            </motion.div>}
          </AnimatePresence>
          {(backendWaking || slowRequest) && <p role="status" className="mx-auto mt-3 max-w-sm text-[10px] leading-4 text-cyan-100/55">{backendWaking ? "Waking the backend; the first response can take about a minute." : "This is taking a little longer than usual. Please keep this page open."}</p>}
          {stage === "onboarding" && <button type="button" onClick={() => setHowItWorksOpen(true)} className="mt-5 rounded-full px-3 py-2 text-[10px] text-slate-300/45 transition hover:text-cyan-100/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/40">How it works?</button>}
        </div>
      </motion.main>}
    </AnimatePresence>
    <HowItWorksGuide open={howItWorksOpen} onClose={closeHowItWorks} />
    </>
  );
}
