"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { createPortal } from "react-dom";
import MuseAvatar from "@/components/MuseAvatar";
import { playRobotChirp } from "@/lib/sounds";
import type { Mood, Plan } from "@/lib/types";

type Props = {
  plan: Plan | null;
  mood: Mood;
  gaze?: { x: number; y: number };
  onSpeak: (text: string) => Promise<void>;
  onStopAudio: () => void;
  onActiveChange: (active: boolean) => void;
  onFinished: () => void;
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

export default function FocusSprint({ plan, mood, gaze, onSpeak, onStopAudio, onActiveChange, onFinished, onModalChange, hideStartButton = false, onRegisterStart }: Props) {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("ready");
  const [remaining, setRemaining] = useState(300);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [midpointPulse, setMidpointPulse] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipError, setPipError] = useState("");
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
    await onSpeak(text);
  }, [muted, onSpeak, onStopAudio]);

  const close = useCallback(() => {
    openRef.current = false;
    cueRequestRef.current += 1;
    onStopAudio();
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
      }

      if (next === 0 && !completionTriggeredRef.current) {
        completionTriggeredRef.current = true;
        setRunning(false);
        if (phase === "sprint") {
          setPhase("complete");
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
