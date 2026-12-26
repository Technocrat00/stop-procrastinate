"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onMidpoint: () => void;
  onActiveChange: (active: boolean) => void;
  onFinished: () => void;
};

function formatTime(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

export default function FocusSprint({ onMidpoint, onActiveChange, onFinished }: Props) {
  const [remaining, setRemaining] = useState(300);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);
  const midway = useRef(false);
  const remainingRef = useRef(300);
  const callbacks = useRef({ onMidpoint, onActiveChange, onFinished });
  callbacks.current = { onMidpoint, onActiveChange, onFinished };

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const current = remainingRef.current;
      if (current <= 1) {
        remainingRef.current = 0;
        setRemaining(0);
        setRunning(false);
        callbacks.current.onActiveChange(false);
        callbacks.current.onFinished();
        window.clearInterval(timer);
      } else {
        const next = current - 1;
        remainingRef.current = next;
        setRemaining(next);
        if (next <= 150 && !midway.current) {
          midway.current = true;
          callbacks.current.onMidpoint();
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const start = () => {
    setStarted(true);
    setRunning(true);
    onActiveChange(true);
  };
  const reset = () => {
    setRunning(false);
    setStarted(false);
    setRemaining(300);
    remainingRef.current = 300;
    midway.current = false;
    onActiveChange(false);
  };
  const finish = () => {
    setRunning(false);
    setStarted(false);
    setRemaining(0);
    remainingRef.current = 0;
    onActiveChange(false);
    onFinished();
  };

  return (
    <section className={`focus-sprint mt-7 rounded-2xl border border-white/[0.09] bg-white/[0.025] p-4 sm:p-5 ${running ? "focus-sprint-running" : ""}`} aria-label="Five-minute focus sprint">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Focus sprint</p>
          <p className="mt-1 text-sm text-white/75">Just five minutes. That’s all.</p>
        </div>
        <div className="font-mono text-[25px] font-medium tracking-tight text-white tabular-nums">{formatTime(remaining)}</div>
      </div>
      <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/[0.07]">
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-300/80 to-teal-200/75 transition-[width] duration-500" style={{ width: `${((300 - remaining) / 300) * 100}%` }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!started ? (
          <button onClick={start} className="rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#080910] transition hover:bg-indigo-100">Start 5-Min Focus Sprint</button>
        ) : (
          <>
            <button onClick={() => { const next = !running; setRunning(next); onActiveChange(next); }} className="rounded-xl bg-white/[0.08] px-3.5 py-2.5 text-xs font-medium text-white transition hover:bg-white/[0.13]">{running ? "Pause" : "Resume"}</button>
            <button onClick={reset} className="rounded-xl px-3 py-2.5 text-xs text-white/55 transition hover:text-white">Reset</button>
            <button onClick={finish} className="ml-auto rounded-xl border border-teal-200/20 bg-teal-100/[0.07] px-3.5 py-2.5 text-xs font-medium text-teal-100 transition hover:bg-teal-100/[0.12]">I Finished!</button>
          </>
        )}
      </div>
    </section>
  );
}
