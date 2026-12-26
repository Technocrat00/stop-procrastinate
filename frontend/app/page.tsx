"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import MuseAvatar from "@/components/MuseAvatar";
import PlanCard from "@/components/PlanCard";
import { createPlan, speakText, transcribeAudio } from "@/lib/api";
import { playChime, playLevelUp, playPop, setSoundsMuted } from "@/lib/sounds";
import type { HistoryEntry, Mood, MuseState, Plan } from "@/lib/types";

type DailyStats = { day: string; unblocked: number; focusedSeconds: number };

function localDayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const DAILY_KEY = "unblock-me-daily-v1";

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
  const [task, setTask] = useState("");
  const [mood, setMood] = useState<Mood>("auto");
  const [language, setLanguage] = useState("en-IN");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [recording, setRecording] = useState(false);
  const [working, setWorking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [hasGreeted, setHasGreeted] = useState(false);
  const [greetingPlaying, setGreetingPlaying] = useState(false);
  const [greetingCaption, setGreetingCaption] = useState("");
  const [sprintActive, setSprintActive] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [stepComplete, setStepComplete] = useState(false);
  const [sprintComplete, setSprintComplete] = useState(false);
  const [dailyStats, setDailyStats] = useState<DailyStats>({ day: localDayKey(), unblocked: 0, focusedSeconds: 0 });
  const [soundsMuted, setSoundsMutedState] = useState(false);
  const [toast, setToast] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recordingTimeoutRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const greetingAudioRef = useRef<HTMLAudioElement | null>(null);
  const greetingCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const greetingAttemptRef = useRef(0);

  const getGreetingAudioUrl = useCallback((languageCode: string) => {
    const cached = greetingCacheRef.current.get(languageCode);
    if (cached) return cached;

    const greeting = greetings[languageCode] ?? greetings["en-IN"];
    const request = speakText(greeting, languageCode)
      .then((blob) => URL.createObjectURL(blob))
      .catch((error) => {
        greetingCacheRef.current.delete(languageCode);
        throw error;
      });
    greetingCacheRef.current.set(languageCode, request);
    return request;
  }, []);

  useEffect(() => {
    void getGreetingAudioUrl(language).catch(() => undefined);
  }, [getGreetingAudioUrl, language]);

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
  }, []);

  const playSpeech = useCallback(async (text: string) => {
    if (!text.trim()) return;
    try {
      audioRef.current?.pause();
      const audioBlob = await speakText(text, language);
      const audioUrl = URL.createObjectURL(audioBlob);
      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      audio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        setSpeaking(false);
      };
      audio.onerror = () => {
        URL.revokeObjectURL(audioUrl);
        setSpeaking(false);
        notify("That audio couldn’t play. Try Play Audio again.");
      };
      setSpeaking(true);
      await audio.play();
    } catch (error) {
      setSpeaking(false);
      notify(error instanceof Error ? error.message : "Couldn’t generate audio right now.");
    }
  }, [language, notify]);

  const saveHistory = useCallback((entry: HistoryEntry) => {
    setHistory((current) => {
      const next = [entry, ...current].slice(0, 20);
      localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const submitPlan = useCallback(async (nextTask = task, nextMood = mood) => {
    if (!nextTask.trim()) {
      notify("Tell me one thing you’ve been putting off first.");
      return;
    }
    setStepComplete(false);
    setWorking(true);
    setToast("");
    try {
      const result = await createPlan(nextTask.trim(), nextMood);
      setPlan(result);
      saveHistory({ id: crypto.randomUUID(), task: nextTask.trim(), mood: nextMood, plan: result, createdAt: new Date().toISOString() });
      if (autoSpeak) void playSpeech(`${result.nudge} ${result.two_minute_step}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Couldn’t make a plan just now.");
    } finally {
      setWorking(false);
    }
  }, [task, mood, autoSpeak, notify, playSpeech, saveHistory]);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      notify("This browser can’t record audio. Type your task instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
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

  const handleEveTap = useCallback(async () => {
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
    if (hasGreeted) {
      void startRecording();
      return;
    }

    setHasGreeted(true);
    setGreetingPlaying(true);
    setSpeaking(true);
    const greeting = greetings[language] ?? greetings["en-IN"];
    setGreetingCaption(greeting);
    const attempt = ++greetingAttemptRef.current;

    try {
      const audioUrl = await getGreetingAudioUrl(language);
      if (attempt !== greetingAttemptRef.current) return;
      const audio = new Audio(audioUrl);
      greetingAudioRef.current = audio;
      audio.onended = () => {
        if (attempt !== greetingAttemptRef.current) return;
        greetingAttemptRef.current += 1;
        greetingAudioRef.current = null;
        setGreetingPlaying(false);
        setGreetingCaption("");
        setSpeaking(false);
        void startRecording();
      };
      audio.onerror = () => {
        if (attempt !== greetingAttemptRef.current) return;
        greetingAttemptRef.current += 1;
        greetingAudioRef.current = null;
        setGreetingPlaying(false);
        setGreetingCaption("");
        setSpeaking(false);
        notify("Eve couldn’t play the greeting, so you can start talking now.");
        void startRecording();
      };
      await audio.play();
    } catch (error) {
      if (attempt !== greetingAttemptRef.current) return;
      setGreetingPlaying(false);
      setGreetingCaption("");
      setSpeaking(false);
      notify(error instanceof Error ? error.message : "Eve couldn’t load her greeting.");
      void startRecording();
    }
  }, [getGreetingAudioUrl, greetingPlaying, hasGreeted, language, notify, recording, speaking, startRecording, toggleRecording, working]);

  const finishSprint = useCallback(() => {
    playLevelUp();
    setSprintComplete(true);
    setCelebrating(true);
    window.setTimeout(() => setCelebrating(false), 2000);
  }, []);

  const completeFirstStep = useCallback(() => {
    playChime();
    setStepComplete(true);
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

  const progress = sprintComplete ? 100 : sprintActive ? 84 : stepComplete ? 67 : task.trim() || plan ? 34 : 0;
  const focusedMinutes = Math.floor(dailyStats.focusedSeconds / 60);

  const restoreEntry = (entry: HistoryEntry) => {
    setTask(entry.task);
    setMood(entry.mood);
    setPlan(entry.plan);
    setStepComplete(false);
    setSprintComplete(false);
    setHistoryOpen(false);
  };

  return (
    <main className={`relative isolate mx-auto min-h-screen max-w-[1320px] px-4 pb-10 sm:px-7 lg:px-10 ${sprintActive ? "energy-sprint" : ""}`}>
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <motion.div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 8%, rgba(72, 91, 184, 0.24), transparent 58%)" }} animate={{ opacity: !plan && !sprintActive ? [0.72, 1, 0.72] : 0.16, scale: !plan && !sprintActive ? [1, 1.04, 1] : 1 }} transition={{ duration: 9, repeat: !plan && !sprintActive ? Infinity : 0, ease: "easeInOut" }} />
        <motion.div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 82% 38%, rgba(205, 137, 76, 0.17), transparent 48%), radial-gradient(ellipse at 25% 42%, rgba(101, 84, 205, 0.23), transparent 56%)" }} animate={{ opacity: plan && !sprintActive ? [0.45, 0.8, 0.45] : 0 }} transition={{ duration: 5.5, repeat: plan && !sprintActive ? Infinity : 0, ease: "easeInOut" }} />
        <motion.div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 48%, rgba(34, 211, 238, 0.12), transparent 54%), radial-gradient(ellipse at 53% 60%, rgba(52, 211, 153, 0.1), transparent 65%)" }} animate={{ opacity: sprintActive ? [0.5, 0.95, 0.5] : 0 }} transition={{ duration: 2.6, repeat: sprintActive ? Infinity : 0, ease: "easeInOut" }} />
        <motion.div className="absolute left-1/2 top-1/2 aspect-square w-[min(95vw,900px)] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-200/20" animate={{ opacity: sprintActive ? [0.06, 0.25, 0.06] : 0, scale: sprintActive ? [0.86, 1.02, 0.86] : 0.86 }} transition={{ duration: 3, repeat: sprintActive ? Infinity : 0, ease: "easeInOut" }} />
      </div>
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

      <section className="mx-auto mt-4 max-w-[760px] rounded-2xl border border-white/[0.06] bg-white/[0.018] px-4 py-3" aria-label="Inertia broken progress">
        <div className="flex items-center justify-between gap-3 text-[10px] text-white/45">
          <span className={progress >= 34 ? "text-indigo-100/85" : ""}>1. Vent</span>
          <span className={progress >= 67 ? "text-emerald-100/85" : ""}>2. 2-Min Step</span>
          <span className={progress >= 84 ? "text-cyan-100/85" : ""}>3. 5-Min Sprint</span>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-indigo-300 via-cyan-200 to-emerald-200" animate={{ width: `${progress}%` }} transition={{ duration: 0.55, ease: "easeOut" }} />
        </div>
      </section>

      <section id="home" className="pb-8 pt-9 text-center sm:pb-10 sm:pt-12">
        <p className="text-[10px] font-medium uppercase tracking-[0.28em] text-indigo-100/50">A softer way to get started</p>
        <h1 className="mt-3 text-[34px] font-semibold tracking-[-0.05em] text-white sm:text-[46px]">Let’s make it <span className="text-white/50">smaller.</span></h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/45">You don’t have to solve it all. Just tell me what’s been weighing on you.</p>
      </section>

      <div className="grid items-stretch gap-4 lg:grid-cols-[0.94fr_1.06fr] lg:gap-5">
        <section className="panel eve-panel flex flex-col rounded-[26px] p-5 sm:p-7 lg:p-8" aria-label="Tell Eve what you are putting off">
          <div className="flex items-center justify-between">
            <div><p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/38">01 — Let it out</p><h2 className="mt-1.5 text-sm font-semibold text-white/90">A moment for you</h2></div>
            <span className="rounded-full border border-white/[0.08] px-2.5 py-1 text-[10px] text-white/40">Private to this session</span>
          </div>

          <div className="py-5 sm:py-7">
            <MuseAvatar state={museState} mood={mood} celebrating={celebrating} disabled={working || (speaking && !greetingPlaying)} onClick={() => void handleEveTap()} />
            {greetingCaption && <p className="mx-auto mt-3 max-w-sm text-center text-[11px] leading-5 text-indigo-100/65">{greetingCaption}</p>}
            {recording && <p className="mt-4 text-center text-[11px] text-rose-200/80"><span className="mr-2 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-rose-300" />Recording · tap Eve when you’re done</p>}
            {working && <p className="mt-4 text-center text-[11px] text-indigo-100/55">{recording ? "" : plan ? "Making room for your next step…" : "Turning that into something doable…"}</p>}
          </div>

          <div className="mb-3 flex flex-wrap justify-center gap-2" aria-label="Quick task starters">
            {starterTasks.map((starter) => <button key={starter} type="button" disabled={working} onClick={() => { playPop(); setTask(starter); void submitPlan(starter, mood); }} className="rounded-full border border-white/[0.1] bg-white/[0.025] px-3 py-2 text-[10px] text-white/60 transition hover:border-indigo-200/25 hover:bg-indigo-200/[0.06] hover:text-white disabled:opacity-45">{starter}</button>)}
          </div>

          <div className="mt-auto">
            <label htmlFor="task" className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">Or type what you’re putting off</label>
            <textarea id="task" value={task} onChange={(event) => setTask(event.target.value)} rows={3} placeholder="Start anywhere. It doesn’t have to sound neat…" className="w-full resize-y rounded-2xl border border-white/[0.1] bg-[#06070c]/75 px-4 py-3.5 text-[14px] leading-6 text-white/90 outline-none placeholder:text-white/25 focus:border-indigo-200/35 focus:ring-2 focus:ring-indigo-200/[0.06]" />

            <div className="mt-5">
              <p className="mb-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/40">How are you feeling?</p>
              <div className="flex flex-wrap gap-2">
                {moods.map((item) => <button key={item.id} onClick={() => { playPop(); setMood(item.id); }} aria-pressed={mood === item.id} className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-2 text-[11px] transition sm:px-3 ${mood === item.id ? "border-indigo-200/25 bg-indigo-200/[0.09] text-white" : "border-white/[0.09] bg-white/[0.025] text-white/55 hover:border-white/20 hover:text-white/80"}`}><span className="text-indigo-100/75">{item.symbol}</span>{item.label}</button>)}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-white/50"><input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} className="h-3.5 w-3.5 accent-indigo-200" />Auto-speak my plan</label>
              <button onClick={() => void submitPlan()} disabled={working || !task.trim()} className="group inline-flex min-w-[150px] items-center justify-center gap-2 rounded-xl border border-indigo-200/30 bg-white px-5 py-3 text-xs font-semibold text-[#080910] shadow-[0_0_18px_rgba(129,140,248,0.14)] transition hover:border-cyan-200/45 hover:bg-indigo-100 disabled:bg-white/50"><span className="transition group-hover:translate-x-0.5">Unblock Me</span><span aria-hidden="true">↗</span></button>
            </div>
          </div>
        </section>

        <PlanCard
          plan={plan}
          onStepCompleted={completeFirstStep}
          onPlay={() => { if (plan) void playSpeech(`${plan.nudge} ${plan.two_minute_step}`); }}
          onMidpoint={() => { if (plan) void playSpeech(plan.nudge); }}
          onSprintActiveChange={handleSprintActiveChange}
          onSprintFinished={finishSprint}
        />
      </div>

      <AnimatePresence>
        {toast && <motion.div role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="fixed bottom-5 left-1/2 z-50 w-[min(520px,calc(100vw-28px))] -translate-x-1/2 rounded-2xl border border-white/10 bg-[#141722]/95 px-4 py-3 text-center text-xs leading-5 text-white/80 shadow-2xl backdrop-blur">{toast}</motion.div>}
      </AnimatePresence>
    </main>
  );
}
