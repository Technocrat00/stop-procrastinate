"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import type { Mood, MuseState } from "@/lib/types";

type Props = {
  state: MuseState;
  mood: Mood;
  celebrating?: boolean;
  disabled?: boolean;
  blinkNow?: boolean;
  entrySmile?: boolean;
  gaze?: { x: number; y: number };
  audioLevel?: number;
  dragOver?: boolean;
  showTagline?: boolean;
  labelOverride?: string;
  onClick: () => void;
};

const labels: Record<MuseState, string> = {
  curious: "Hi, I’m Eve",
  idle: "Tap Eve to vent",
  listening: "I’m here. Tell me what’s up…",
  thinking: "Finding your first small step…",
  speaking: "A little nudge, just for you",
  sprint: "One thing at a time. You’ve got this.",
};

const moodEye: Record<Mood, string> = {
  auto: "#7dd3fc",
  tired: "#5eead4",
  overwhelmed: "#5eead4",
  confused: "#fcd34d",
  distracted: "#a78bfa",
};

export default function MuseAvatar({ state, mood, celebrating = false, disabled = false, blinkNow = false, entrySmile = false, gaze, audioLevel = 0.45, dragOver = false, showTagline = true, labelOverride, onClick }: Props) {
  const [blink, setBlink] = useState(false);
  const thinking = state === "thinking";
  const listening = state === "listening";
  const speaking = state === "speaking";
  const sprint = state === "sprint";
  const curious = state === "curious";
  const eyeColor = listening ? "#7dd3fc" : speaking ? moodEye[mood] : "#818cf8";

  useEffect(() => {
    if (state !== "idle" && state !== "curious") {
      setBlink(false);
      return;
    }

    let blinkTimer = 0;
    let openTimer = 0;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        setBlink(true);
        openTimer = window.setTimeout(() => {
          setBlink(false);
          scheduleBlink();
        }, 125);
      }, 3000 + Math.random() * 2000);
    };
    scheduleBlink();
    return () => {
      window.clearTimeout(blinkTimer);
      window.clearTimeout(openTimer);
    };
  }, [state]);

  const bodyBob = celebrating ? [0, -13, 0, -5, 0] : state === "idle" || curious ? [0, -5, 0] : listening ? [0, 2, 0] : thinking ? [0, -2, 0] : sprint ? [0, -2, 0] : 0;
  const eyeHeight = blink || blinkNow ? 2 : sprint ? 16 : listening ? 26 : curious ? 23 : 24;
  const isArc = celebrating || entrySmile;

  return (
    <div className="flex flex-col items-center">
      <motion.button
        type="button"
        aria-label={listening ? "Stop recording" : "Tap Eve to record a voice note"}
        aria-pressed={listening}
        disabled={disabled}
        onClick={onClick}
        className="relative grid h-[245px] w-[270px] place-items-center rounded-[42%] outline-none focus-visible:ring-2 focus-visible:ring-white/70 disabled:cursor-wait"
        animate={{ y: bodyBob, rotate: listening ? [0, -1.5, 0] : curious ? [0, -2.5, 2.5, 0] : 0 }}
        transition={{
          y: { duration: celebrating ? 0.8 : state === "idle" || curious ? 4.6 : sprint ? 2.8 : 2.1, repeat: celebrating ? 1 : Infinity, ease: "easeInOut" },
          rotate: { duration: curious ? 3.2 : 1.8, repeat: listening || curious ? Infinity : 0, ease: "easeInOut" },
        }}
      >
        <svg viewBox="0 0 260 230" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="muse-glass" x1="62" y1="35" x2="194" y2="194" gradientUnits="userSpaceOnUse">
              <stop stopColor="#151b30" />
              <stop offset="0.56" stopColor="#0d111f" />
              <stop offset="1" stopColor="#11172a" />
            </linearGradient>
            <linearGradient id="muse-rim" x1="61" y1="44" x2="199" y2="184" gradientUnits="userSpaceOnUse">
              <stop stopColor="#c7d2fe" stopOpacity="0.5" />
              <stop offset="0.55" stopColor="#818cf8" stopOpacity="0.34" />
              <stop offset="1" stopColor="#7dd3fc" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="muse-visor" x1="76" y1="84" x2="184" y2="129" gradientUnits="userSpaceOnUse">
              <stop stopColor="#080b14" />
              <stop offset="0.5" stopColor="#03050b" />
              <stop offset="1" stopColor="#080b14" />
            </linearGradient>
            <linearGradient id="muse-eye" x1="0" y1="0" x2="1" y2="1">
              <stop stopColor={eyeColor} />
              <stop offset="1" stopColor="#818cf8" />
            </linearGradient>
            <filter id="muse-eye-glow" x="-100%" y="-100%" width="300%" height="300%">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
            <radialGradient id="muse-sheen" cx="0" cy="0" r="1" gradientTransform="matrix(78 61 -71 91 91 48)" gradientUnits="userSpaceOnUse">
              <stop stopColor="#e0e7ff" stopOpacity="0.09" />
              <stop offset="1" stopColor="#e0e7ff" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Fine ambient ripples stay behind the glass shell. */}
          <motion.circle cx="130" cy="113" r="77" fill="none" stroke={eyeColor} strokeWidth="1" animate={{ scale: listening ? [0.88, 1 + audioLevel * 0.72, 0.88] : speaking ? [0.96, 1.08, 0.96] : sprint ? [0.98, 1.05, 0.98] : [1, 1.025, 1], opacity: listening ? [0.12 + audioLevel * 0.44, 0.08 + audioLevel * 0.25, 0.04] : speaking ? [0.12, 0.24, 0.12] : [0.07, 0.14, 0.07] }} transition={{ duration: listening ? 0.42 : speaking ? 0.95 : sprint ? 2.8 : 3.8, repeat: Infinity, ease: listening ? "easeInOut" : "easeOut" }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
          <motion.circle cx="130" cy="113" r="94" fill="none" stroke="#a5b4fc" strokeOpacity={thinking ? 0.3 : 0.14} strokeWidth="1" strokeDasharray="2 10" animate={{ rotate: 360, opacity: thinking ? [0.14, 0.36, 0.14] : 0.14 }} transition={{ rotate: { duration: thinking ? 12 : 38, repeat: Infinity, ease: "linear" }, opacity: { duration: 1.5, repeat: thinking ? Infinity : 0 } }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
          {dragOver && <motion.circle cx="130" cy="113" r="106" fill="none" stroke="#67e8f9" strokeWidth="1.5" strokeDasharray="5 7" animate={{ scale: [0.96, 1.08, 0.96], opacity: [0.58, 1, 0.58] }} transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }} style={{ transformBox: "fill-box", transformOrigin: "center", filter: "drop-shadow(0 0 7px rgba(103,232,249,0.75))" }} />}

          {/* A single smooth dark-glass head. */}
          <motion.path
            d="M130 30C88 30 62 54 62 91V137C62 171 86 194 116 198H144C174 194 198 171 198 137V91C198 54 172 30 130 30Z"
            fill="url(#muse-glass)"
            stroke="url(#muse-rim)"
            strokeWidth="1.8"
            animate={{ scale: celebrating ? [1, 1.035, 1] : listening ? [1, 1.012, 1] : sprint ? [1, 1.006, 1] : [1, 1.008, 1], filter: [`drop-shadow(0 9px 22px ${eyeColor}18)`, `drop-shadow(0 10px 30px ${eyeColor}38)`, `drop-shadow(0 9px 22px ${eyeColor}18)`] }}
            transition={{ duration: celebrating ? 0.72 : listening ? 1.3 : sprint ? 2.5 : 3.8, repeat: celebrating ? 2 : Infinity, ease: "easeInOut" }}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
          />
          <path d="M130 32C91 32 65 56 65 92V135C65 166 88 188 117 192H143C172 188 195 166 195 135V92C195 56 169 32 130 32Z" fill="url(#muse-sheen)" />

          <g>
          {/* Recessed black visor: the eyes carry every expression. */}
          <rect x="74" y="76" width="112" height="61" rx="25" fill="url(#muse-visor)" stroke="#a5b4fc" strokeOpacity="0.11" strokeWidth="1" />
          <path d="M91 83Q130 75 169 83" fill="none" stroke="#dbeafe" strokeOpacity="0.045" strokeWidth="1.2" strokeLinecap="round" />

          {thinking ? (
            <motion.g filter="url(#muse-eye-glow)" fill="url(#muse-eye)" animate={{ opacity: [0.56, 1, 0.56] }} transition={{ duration: 1, repeat: Infinity, ease: "easeInOut" }}>
              <motion.circle cx="105" cy="107" r="5" animate={{ cy: [107, 103, 107], scale: [0.86, 1.12, 0.86] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }} />
              <motion.circle cx="130" cy="107" r="5" animate={{ cy: [103, 107, 103], scale: [1.12, 0.86, 1.12] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }} />
              <motion.circle cx="155" cy="107" r="5" animate={{ cy: [107, 103, 107], scale: [0.86, 1.12, 0.86] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }} />
            </motion.g>
          ) : isArc ? (
            <motion.g fill="none" stroke="url(#muse-eye)" strokeWidth="5" strokeLinecap="round" filter="url(#muse-eye-glow)" initial={{ opacity: 0, scale: 0.88 }} animate={{ opacity: 1, scale: [1, 1.06, 1] }} transition={{ opacity: { duration: 0.18 }, scale: { duration: 0.45, repeat: 2, ease: "easeInOut" } }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
              <path d="M91 109Q104 95 117 109" />
              <path d="M143 109Q156 95 169 109" />
            </motion.g>
          ) : (
            <motion.g filter="url(#muse-eye-glow)" fill="url(#muse-eye)" animate={{ x: gaze ? gaze.x * 5 : curious ? [-3, 3, 0, 0] : 0, y: gaze ? gaze.y * 3 : curious ? [0, 0, -3, 0] : 0, opacity: speaking ? [0.82, 1, 0.86, 1] : listening ? [0.9, 1, 0.9] : sprint ? [0.8, 0.97, 0.8] : curious ? [0.84, 1, 0.9, 1] : 1 }} transition={{ x: { duration: gaze ? 0.16 : 5.2, repeat: curious && !gaze ? Infinity : 0, ease: "easeInOut" }, y: { duration: gaze ? 0.16 : 5.2, repeat: curious && !gaze ? Infinity : 0, ease: "easeInOut" }, opacity: { duration: speaking ? 0.62 : listening ? 1.1 : sprint ? 2 : 2.1, repeat: speaking || listening || sprint || curious ? Infinity : 0, ease: "easeInOut" } }}>
              <motion.rect x="94" y={106.5 - eyeHeight / 2} width="14" height={eyeHeight} rx="7" animate={{ scaleY: speaking ? [1, 0.78, 1, 0.88, 1] : 1, scaleX: speaking ? [1, 0.9, 1, 0.92, 1] : 1, rotate: sprint ? -7 : 0 }} transition={{ scaleY: { duration: 0.66, repeat: speaking ? Infinity : 0, ease: "easeInOut" }, scaleX: { duration: 0.66, repeat: speaking ? Infinity : 0 }, rotate: { duration: 0.25 } }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
              <motion.rect x="152" y={106.5 - eyeHeight / 2} width="14" height={eyeHeight} rx="7" animate={{ scaleY: speaking ? [1, 0.84, 1, 0.78, 1] : 1, scaleX: speaking ? [1, 0.92, 1, 0.9, 1] : 1, rotate: sprint ? 7 : 0 }} transition={{ scaleY: { duration: 0.66, repeat: speaking ? Infinity : 0, ease: "easeInOut", delay: 0.04 }, scaleX: { duration: 0.66, repeat: speaking ? Infinity : 0 }, rotate: { duration: 0.25 } }} style={{ transformBox: "fill-box", transformOrigin: "center" }} />
            </motion.g>
          )}
          </g>

          {celebrating && <motion.g initial={{ opacity: 0, scale: 0.55 }} animate={{ opacity: [0, 1, 0.2], scale: [0.55, 1.1, 1] }} transition={{ duration: 0.8, repeat: 1 }} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
            <path d="M48 56v10m-5-5h10M207 107v12m-6-6h12M90 19v8m-4-4h8M177 185v8m-4-4h8" stroke={eyeColor} strokeWidth="1.7" strokeLinecap="round" />
            <path d="m215 47 2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4ZM48 166l2 4 4 2-4 2-2 4-2-4-4-2 4-2 2-4Z" fill={eyeColor} />
          </motion.g>}
        </svg>
      </motion.button>
      <p className="mt-0.5 text-[15px] font-medium tracking-wide text-white">{labelOverride ?? labels[state]}</p>
      {showTagline && <p className="mt-2 text-[11px] uppercase tracking-[0.22em] text-white/35">Your calm corner</p>}
    </div>
  );
}
