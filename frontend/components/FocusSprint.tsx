"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import MuseAvatar from "@/components/MuseAvatar";
import { playRobotChirp, setAmbientDucked, setAmbientVolume, startAmbientSound, stopAmbientSound } from "@/lib/sounds";
import { sprintReply, transcribeAudio } from "@/lib/api";
import type { Mood, Plan } from "@/lib/types";

type Props = {
  plan: Plan | null;
  task: string;
  languageCode: string;
  mood: Mood;
  gaze?: { x: number; y: number };
  onSpeak: (text: string) => Promise<void>;
  onStopAudio: () => void;
  onActiveChange: (active: boolean) => void;
  onFinished: () => void;
  onPlanChange: (plan: Plan) => void;
  onModalChange?: (open: boolean) => void;
  hideStartButton?: boolean;
  onRegisterStart?: (start: (() => void) | null) => void;
};

type Phase = "ready" | "sprint" | "complete" | "break" | "break-complete";
type PictureInPictureHost = Window & {
  documentPictureInPicture?: {
    requestWindow: (options?: { width: number; height: number }) => Promise<Window>;
  };
};

const FALLBACK_CUES = {
  start: "Take a breath, then give one small step five minutes.",
  midpoint: "You are halfway there; keep going gently, one moment at a time.",
  complete: "You did it. Take a short break and drink some water.",
};

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function FocusSprint({ plan, task, languageCode, mood, gaze, onSpeak, onStopAudio, onActiveChange, onFinished, onPlanChange, onModalChange, hideStartButton = false, onRegisterStart }: Props) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [remaining, setRemaining] = useState(300);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [midpointPulse, setMidpointPulse] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipError, setPipError] = useState("");
  const [ambient, setAmbient] = useState<"off" | "rain" | "lofi">("off");
  const [ambientLevel, setAmbientLevel] = useState(0.42);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [reply, setReply] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);
  const [smallerStep, setSmallerStep] = useState("");
  const [recording, setRecording] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    const stored = localStorage.getItem("unblock-me-ambient-volume-v1");
    if (stored === null) return;
    const saved = Number(stored);
    if (Number.isFinite(saved) && saved >= 0 && saved <= 0.85) {
      setAmbientLevel(saved);
      setAmbientVolume(saved);
    }
  }, []);
  const deadlineRef = useRef(0);
  const openRef = useRef(false);
  const remainingRef = useRef(300);
  const pulseTimerRef = useRef<number | null>(null);
  const midpointTriggeredRef = useRef(false);
  const completionTriggeredRef = useRef(false);
  const cueRequestRef = useRef(0);
  const pipWindowRef = useRef<Window | null>(null);
  const cues = {
    start: plan?.sprint_cues?.start || plan?.nudge || FALLBACK_CUES.start,
    midpoint: plan?.sprint_cues?.midpoint || plan?.nudge || FALLBACK_CUES.midpoint,
    complete: plan?.sprint_cues?.complete || plan?.nudge || FALLBACK_CUES.complete,
  };

  const playCue = useCallback(async (text: string, chirp = false) => {
    const requestId = ++cueRequestRef.current;
    onStopAudio();
    if (muted) return;
    if (chirp) await playRobotChirp();
    if (requestId !== cueRequestRef.current) return;
    setAmbientDucked(true);
    await onSpeak(text);
    window.setTimeout(() => setAmbientDucked(false), 6500);
  }, [muted, onSpeak, onStopAudio]);

  const changeAmbient = (next: "off" | "rain" | "lofi") => {
    setAmbient(next);
    if (next === "off") stopAmbientSound();
    else startAmbientSound(next);
  };

  const changeAmbientLevel = (value: number) => {
    setAmbientLevel(value);
    setAmbientVolume(value);
    localStorage.setItem("unblock-me-ambient-volume-v1", String(value));
  };

  const answerCheckIn = async (state: "moving" | "stuck" | "distracted" | "voice", message = "") => {
    if (!plan || replyBusy) return;
    setReplyBusy(true);
    setVoiceError("");
    setSmallerStep("");
    try {
      const result = await sprintReply({ message, task, current_step: plan.two_minute_step, elapsed_seconds: 300 - remainingRef.current, state, language_code: languageCode });
      setReply(result.reply);
      setSmallerStep(result.smaller_step || "");
      await playCue(result.reply);
    } catch (error) {
      setVoiceError(error instanceof Error ? error.message : "Eve could not reply just now.");
    } finally {
      setReplyBusy(false);
    }
  };

  const toggleVoice = async () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setVoiceError("This browser does not support microphone recording.");
      return;
    }
    setVoiceError("");
    cueRequestRef.current += 1;
    onStopAudio();
    setAmbientDucked(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      voiceChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) voiceChunksRef.current.push(event.data); };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecording(false);
        setAmbientDucked(false);
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) return;
        try {
          const audio = new File([blob], `sprint-voice.${blob.type.includes("mp4") ? "mp4" : "webm"}`, { type: blob.type });
          const transcript = await transcribeAudio(audio, languageCode);
          await answerCheckIn("voice", transcript.transcript);
        } catch (error) {
          setVoiceError(error instanceof Error ? error.message : "Could not transcribe that recording.");
        }
      };
      recorder.start();
      setRecording(true);
    } catch {
      setVoiceError("Microphone access was blocked. Allow mic access and try again.");
      setAmbientDucked(false);
    }
  };

  const close = useCallback(() => {
    openRef.current = false;
    cueRequestRef.current += 1;
    onStopAudio();
    stopAmbientSound();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setRecording(false);
    setAmbient("off");
    setAmbientDucked(false);
    setOpen(false);
    onModalChange?.(false);
    pipWindowRef.current?.close();
    pipWindowRef.current = null;
    setPipWindow(null);
    setPipError("");
    setRunning(false);
    setPhase("ready");
    setRemaining(300);
    remainingRef.current = 300;
    if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = null;
    onActiveChange(false);
  }, [onActiveChange, onModalChange, onStopAudio]);

  const openMiniTimer = useCallback(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.focus();
      return;
    }

    const pipApi = (window as PictureInPictureHost).documentPictureInPicture;
    if (!pipApi) {
      setPipError("Your browser does not support the always-on-top timer. The sprint will keep running in this tab.");
      return;
    }

    setPipError("");
    // Call requestWindow directly from the Start button gesture. Browsers require
    // a user activation to create a Document Picture-in-Picture window.
    void pipApi.requestWindow({ width: 320, height: 190 }).then((nextWindow) => {
      pipWindowRef.current = nextWindow;
      nextWindow.document.title = "Unblock Me · Focus Sprint";
      nextWindow.document.documentElement.style.colorScheme = "dark";
      nextWindow.document.body.style.cssText = "margin:0;background:#05060b;color:#f8fafc;font-family:Inter,ui-sans-serif,system-ui,sans-serif;";
      const style = nextWindow.document.createElement("style");
      style.textContent = "*{box-sizing:border-box}button{font:inherit;cursor:pointer}button:focus-visible{outline:2px solid #67e8f9;outline-offset:2px}";
      nextWindow.document.head.appendChild(style);
      const handlePageHide = () => {
        if (pipWindowRef.current === nextWindow) {
          pipWindowRef.current = null;
          setPipWindow(null);
        }
      };
      nextWindow.addEventListener("pagehide", handlePageHide, { once: true });
      setPipWindow(nextWindow);
    }).catch(() => {
      setPipError("Could not open the always-on-top timer. Keep this sprint tab open and try the pop-out again.");
    });
  }, []);

  useEffect(() => {
    return () => {
      cueRequestRef.current += 1;
      onStopAudio();
      stopAmbientSound();
      onActiveChange(false);
      pipWindowRef.current?.close();
      pipWindowRef.current = null;
      if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
    };
  }, [onActiveChange, onStopAudio]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [close, open]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      remainingRef.current = next;
      setRemaining(next);

      if (phase === "sprint" && next <= 150 && !midpointTriggeredRef.current) {
        midpointTriggeredRef.current = true;
        setMidpointPulse(true);
        if (pulseTimerRef.current !== null) window.clearTimeout(pulseTimerRef.current);
        pulseTimerRef.current = window.setTimeout(() => {
          pulseTimerRef.current = null;
          setMidpointPulse(false);
        }, 1100);
        void playCue(cues.midpoint);
        setCheckInOpen(true);
      }

      if (next === 0 && !completionTriggeredRef.current) {
        completionTriggeredRef.current = true;
        setRunning(false);
        if (phase === "sprint") {
          setPhase("complete");
          stopAmbientSound();
          setAmbient("off");
          onActiveChange(false);
          onFinished();
          void playCue(cues.complete, true);
        } else {
          setPhase("break-complete");
        }
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [cues.complete, cues.midpoint, onActiveChange, onFinished, phase, playCue, running]);

  const startSprint = useCallback(() => {
    if (!plan || openRef.current) return;
    openMiniTimer();
    openRef.current = true;
    setOpen(true);
    onModalChange?.(true);
    setPhase("sprint");
    setRemaining(300);
    remainingRef.current = 300;
    deadlineRef.current = Date.now() + 300_000;
    midpointTriggeredRef.current = false;
    completionTriggeredRef.current = false;
    setCheckInOpen(false);
    setReply("");
    setRunning(true);
    onActiveChange(true);
    void playCue(cues.start, true);
  }, [cues.start, onActiveChange, onModalChange, openMiniTimer, plan, playCue]);

  useEffect(() => {
    onRegisterStart?.(startSprint);
    return () => onRegisterStart?.(null);
  }, [onRegisterStart, startSprint]);

  const toggleRunning = () => {
    if (running) {
      cueRequestRef.current += 1;
      onStopAudio();
      stopAmbientSound();
      setAmbient("off");
      const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      remainingRef.current = next;
      setRemaining(next);
      setRunning(false);
      if (phase === "sprint") onActiveChange(false);
    } else {
      deadlineRef.current = Date.now() + remainingRef.current * 1000;
      setRunning(true);
      if (phase === "sprint") onActiveChange(true);
    }
  };

  const startBreak = () => {
    onStopAudio();
    setPhase("break");
    setRemaining(120);
    remainingRef.current = 120;
    deadlineRef.current = Date.now() + 120_000;
    completionTriggeredRef.current = false;
    setRunning(true);
  };

  const keepGoing = () => {
    setPhase("sprint");
    setRemaining(300);
    remainingRef.current = 300;
    deadlineRef.current = Date.now() + 300_000;
    midpointTriggeredRef.current = false;
    completionTriggeredRef.current = false;
    setRunning(true);
    onActiveChange(true);
    void playCue(cues.start, true);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    if (next) {
      cueRequestRef.current += 1;
      onStopAudio();
    }
  };

  const progress = phase === "break" || phase === "break-complete"
    ? 1 - remaining / 120
    : phase === "complete" ? 1 : 1 - remaining / 300;

  return (
    <>
      {!hideStartButton && <section id="focus-sprint" className="focus-sprint mt-7 rounded-2xl border border-white/[0.09] bg-white/[0.025] p-4 sm:p-5" aria-label="Five-minute focus sprint">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Focus sprint</p>
            <p className="mt-1 text-sm text-white/75">Just five minutes. That’s all.</p>
          </div>
          <button type="button" onClick={startSprint} disabled={!plan} className="rounded-xl border border-cyan-200/20 bg-gradient-to-r from-indigo-200/[0.1] to-cyan-200/[0.08] px-4 py-2.5 text-xs font-semibold text-indigo-50 transition hover:border-cyan-200/35 hover:text-white disabled:cursor-not-allowed disabled:opacity-40">Start 5-Min Focus Sprint</button>
        </div>
      </section>}

      <AnimatePresence>
        {open && <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sprint-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[80] flex min-h-screen items-center justify-center overflow-y-auto bg-[#05060b]/75 px-4 py-8 text-white backdrop-blur-xl"
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <motion.div className="absolute inset-0" animate={{ opacity: midpointPulse ? [0.35, 1, 0.35] : running ? [0.28, 0.58, 0.28] : 0.24 }} transition={{ duration: midpointPulse ? 0.6 : 3, repeat: running ? Infinity : 0 }} style={{ background: "radial-gradient(ellipse at 50% 42%, rgba(34,211,238,.16), transparent 48%), radial-gradient(ellipse at 50% 60%, rgba(99,102,241,.18), transparent 64%)" }} />
          </div>
          <div className="relative z-[1] mx-auto flex w-full max-w-xl flex-col items-center text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-cyan-100/55">{phase === "break" || phase === "break-complete" ? "A small reset" : "Lock-in mode"}</p>
            <h2 id="sprint-title" className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{phase === "complete" ? "You showed up." : phase === "break-complete" ? "Break complete." : phase === "break" ? "Take a 2-Min Break" : "One small thing. Five minutes."}</h2>

            {(phase === "sprint" || phase === "break" || phase === "complete" || phase === "break-complete") && <div className="relative mt-3 grid aspect-square w-[min(78vw,420px)] place-items-center">
              <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 420 420" aria-hidden="true">
                <circle cx="210" cy="210" r="195" fill="none" stroke="rgba(255,255,255,.07)" strokeWidth="2" />
                <motion.circle cx="210" cy="210" r="195" fill="none" stroke={phase === "break" || phase === "break-complete" ? "#5eead4" : "#7dd3fc"} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={2 * Math.PI * 195} animate={{ strokeDashoffset: 2 * Math.PI * 195 * (1 - progress), opacity: midpointPulse ? [0.65, 1, 0.65] : 0.9 }} transition={{ strokeDashoffset: { duration: 0.3 }, opacity: { duration: 0.55 } }} />
              </svg>
              <div className="relative flex flex-col items-center">
                <motion.div layoutId="eve-avatar" transition={{ layout: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } }}>
                  <MuseAvatar state={phase === "sprint" && running ? "sprint" : "idle"} mood={mood} gaze={gaze} disabled showTagline={false} onClick={() => undefined} />
                </motion.div>
                <p className="mt-0.5 font-mono text-[42px] font-semibold tracking-[-0.06em] tabular-nums text-white sm:text-5xl">{formatTime(remaining)}</p>
              </div>
            </div>}

            <p className="mt-1 max-w-md text-sm leading-6 text-white/55">{phase === "complete" ? "That was enough to break the inertia. Take a moment before the next thing." : phase === "break-complete" ? "You took a moment for yourself. Choose what feels right next." : phase === "break" ? "Step away, stretch a little, and let your mind rest." : phase === "sprint" && !running ? "Paused. Your time is saved right here." : "Stay with the next tiny action. Eve is here with you."}</p>

            {plan && <div className="mt-5 w-full max-w-lg rounded-2xl border border-white/[0.09] bg-white/[0.035] px-4 py-3 text-left">
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-indigo-100/45">Your 2-minute first step</p>
              <p className="mt-1.5 text-sm leading-6 text-white/80">{plan.two_minute_step}</p>
            </div>}

            {(phase === "sprint" || phase === "break") && <div className="mt-4 flex flex-wrap items-center justify-center gap-2" aria-label="Sprint ambient audio">
              <span className="mr-1 text-[10px] uppercase tracking-[0.15em] text-white/35">Ambient</span>
              {(["off", "rain", "lofi"] as const).map((mode) => <button key={mode} type="button" aria-pressed={ambient === mode} onClick={() => changeAmbient(mode)} className={`rounded-full border px-3 py-1.5 text-[10px] capitalize transition ${ambient === mode ? "border-cyan-200/30 bg-cyan-200/[0.08] text-cyan-50" : "border-white/[0.08] text-white/45 hover:text-white/75"}`}>{mode === "lofi" ? "Lo-Fi" : mode}</button>)}
            </div>}
            {(phase === "sprint" || phase === "break") && ambient !== "off" && <label className="mt-2 flex w-full max-w-xs items-center gap-3 text-[10px] text-white/45">Volume <input type="range" min="0" max="0.85" step="0.01" value={ambientLevel} onChange={(event) => changeAmbientLevel(Number(event.target.value))} aria-label={`${ambient === "lofi" ? "Lo-Fi" : "Rain"} ambience volume`} className="h-1.5 flex-1 cursor-pointer accent-cyan-200" /><span className="w-8 text-right tabular-nums">{Math.round(ambientLevel / 0.85 * 100)}%</span></label>}

            {checkInOpen && phase === "sprint" && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 w-full max-w-lg rounded-2xl border border-cyan-200/15 bg-cyan-200/[0.035] p-4">
              <p className="text-xs text-cyan-50/80">How is this tiny step going?</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">{(["moving", "stuck", "distracted"] as const).map((state) => <button key={state} type="button" disabled={replyBusy} onClick={() => void answerCheckIn(state)} className="rounded-full border border-white/10 px-3 py-2 text-[11px] capitalize text-white/70 transition hover:border-cyan-200/25 hover:text-white">{state}</button>)}
                <button type="button" onClick={() => void toggleVoice()} disabled={replyBusy} className={`rounded-full border px-3 py-2 text-[11px] transition ${recording ? "border-rose-200/40 bg-rose-200/[0.1] text-rose-100" : "border-indigo-200/20 text-indigo-100/75 hover:text-white"}`}>{recording ? "Stop recording" : "Tell Eve"}</button>
              </div>
              {replyBusy && <p role="status" className="mt-3 text-[11px] text-white/45">Eve is listening…</p>}
              {reply && <p className="mt-3 text-sm leading-6 text-white/75">{reply}</p>}
              {smallerStep && <button type="button" onClick={() => { if (!plan) return; onPlanChange({ ...plan, two_minute_step: smallerStep }); setSmallerStep(""); setReply("Your smaller step is ready in Step 01."); }} className="mt-3 rounded-full border border-emerald-200/20 bg-emerald-200/[0.06] px-3 py-2 text-[11px] text-emerald-50/85">Use this smaller step</button>}
              {voiceError && <p role="status" className="mt-2 text-[11px] leading-5 text-amber-100/70">{voiceError}</p>}
            </motion.div>}

            {phase === "complete" && <div className="pointer-events-none absolute left-1/2 top-1/2 h-1 w-1" aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <motion.i key={index} className="absolute h-1.5 w-1.5 rounded-full bg-cyan-100 shadow-[0_0_10px_rgba(125,211,252,.8)]" initial={{ opacity: 1, x: 0, y: 0 }} animate={{ opacity: 0, x: Math.cos(index * 0.35) * (55 + index * 3), y: Math.sin(index * 0.35) * (48 + index * 2) }} transition={{ duration: 0.9, delay: index * 0.015 }} />)}</div>}

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {phase === "complete" ? <>
                <button type="button" onClick={startBreak} className="rounded-xl bg-gradient-to-r from-teal-200 to-cyan-200 px-4 py-3 text-xs font-semibold text-[#07100f]">Take a 2-Min Break</button>
                <button type="button" onClick={keepGoing} className="rounded-xl border border-indigo-100/20 bg-indigo-100/[0.08] px-4 py-3 text-xs font-medium text-indigo-50">Keep Going (+5 min)</button>
                <button type="button" onClick={toggleMute} aria-pressed={muted} className="rounded-xl border border-white/10 px-3 py-3 text-xs text-white/55 transition hover:text-white">{muted ? "Unmute audio" : "Mute audio"}</button>
                <button type="button" onClick={close} className="rounded-xl px-4 py-3 text-xs text-white/50 transition hover:text-white">Done</button>
              </> : phase === "break-complete" ? <>
                <button type="button" onClick={keepGoing} className="rounded-xl border border-indigo-100/20 bg-indigo-100/[0.08] px-4 py-3 text-xs font-medium text-indigo-50">Keep Going (+5 min)</button>
                <button type="button" onClick={toggleMute} aria-pressed={muted} className="rounded-xl border border-white/10 px-3 py-3 text-xs text-white/55 transition hover:text-white">{muted ? "Unmute audio" : "Mute audio"}</button>
                <button type="button" onClick={close} className="rounded-xl bg-white px-5 py-3 text-xs font-semibold text-[#080910]">Done</button>
              </> : <>
                <button type="button" onClick={toggleRunning} className="rounded-xl bg-white px-5 py-3 text-xs font-semibold text-[#080910]">{running ? "Pause" : "Resume"}</button>
                <button type="button" onClick={toggleMute} aria-pressed={muted} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-xs text-white/70 transition hover:border-white/20 hover:text-white">{muted ? "Unmute audio" : "Mute audio"}</button>
                <button type="button" onClick={close} className="rounded-xl border border-white/10 px-4 py-3 text-xs text-white/50 transition hover:border-white/20 hover:text-white">End Sprint</button>
              </>}
            </div>
            {!pipWindow && <button type="button" onClick={openMiniTimer} className="mt-3 rounded-lg border border-cyan-200/15 px-3 py-2 text-[11px] text-cyan-100/70 transition hover:border-cyan-200/30 hover:text-cyan-50">Open always-on-top timer</button>}
            {pipError && <p role="status" className="mt-2 max-w-sm text-xs leading-5 text-white/40">{pipError}</p>}
          </div>
        </motion.div>}
      </AnimatePresence>
      {pipWindow?.document.body && createPortal(
        <main style={{ minHeight: "100vh", padding: "17px 16px 14px", background: "radial-gradient(ellipse at top,rgba(99,102,241,.18),transparent 65%),#05060b" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
            <div>
              <div style={{ color: "#99f6e4", fontSize: 10, fontWeight: 700, letterSpacing: ".16em", textTransform: "uppercase" }}>Focus sprint</div>
              <div style={{ color: "#ffffff80", fontSize: 11, marginTop: 3 }}>{phase === "break" || phase === "break-complete" ? "A small reset" : phase === "complete" ? "Sprint complete" : running ? "In progress" : "Paused"}</div>
            </div>
            <div aria-live="off" style={{ color: "#f8fafc", fontFamily: "ui-monospace,SFMono-Regular,monospace", fontSize: 38, fontWeight: 700, letterSpacing: "-.07em", fontVariantNumeric: "tabular-nums" }}>{formatTime(remaining)}</div>
          </div>
          <div style={{ height: 3, marginTop: 10, overflow: "hidden", borderRadius: 99, background: "#ffffff18" }}>
            <div style={{ height: "100%", width: `${Math.max(0, Math.min(100, progress * 100))}%`, background: phase === "break" || phase === "break-complete" ? "#5eead4" : "linear-gradient(90deg,#818cf8,#67e8f9)", transition: "width .25s linear" }} />
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 13 }}>
            <button type="button" onClick={toggleRunning} style={{ flex: 1, border: 0, borderRadius: 10, background: "#f8fafc", color: "#090b12", padding: "9px 10px", fontSize: 12, fontWeight: 700 }}>{running ? "Pause" : "Resume"}</button>
            <button type="button" onClick={toggleMute} aria-pressed={muted} style={{ flex: 1, border: "1px solid #ffffff20", borderRadius: 10, background: "#ffffff0a", color: "#e2e8f0", padding: "9px 10px", fontSize: 12 }}>{muted ? "Unmute" : "Mute"}</button>
            <button type="button" onClick={() => pipWindow?.close()} aria-label="Close mini timer" style={{ border: "1px solid #ffffff20", borderRadius: 10, background: "transparent", color: "#ffffffa0", padding: "9px 11px", fontSize: 12 }}>Back</button>
          </div>
        </main>,
        pipWindow.document.body,
      )}
    </>
  );
}
