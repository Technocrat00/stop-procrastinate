"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type Props = { open: boolean; onClose: () => void };
type IconName = "mic" | "sparkles" | "file" | "volume" | "languages" | "play" | "info";

const steps: { label: string; caption: string; product: string; icon: IconName }[] = [
  { label: "Vent", caption: "Speak, type, or drop a PDF.", product: "Saaras · Vision", icon: "mic" },
  { label: "Sense", caption: "Reads your mood and urgency.", product: "Sarvam Prism", icon: "sparkles" },
  { label: "Plan", caption: "One 2-min step & starter draft.", product: "Sarvam 105B", icon: "file" },
  { label: "Listen", caption: "Eve speaks your first step.", product: "Bulbul", icon: "volume" },
  { label: "Translate", caption: "Switch drafts across languages.", product: "Mayura", icon: "languages" },
  { label: "Sprint", caption: "5-min focus timer & coaching.", product: "105B · Bulbul", icon: "play" },
];

function GuideIcon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...common}>
    {name === "mic" && <><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3m-4 0h8" /></>}
    {name === "sparkles" && <><path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3Z" /><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15ZM5 3l.6 1.4L7 5l-1.4.6L5 7l-.6-1.4L3 5l1.4-.6L5 3Z" /></>}
    {name === "file" && <><path d="M7 3.5h7l4 4V20H7a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2Z" /><path d="M14 3.5v4h4M9 12h6m-6 4h6" /></>}
    {name === "volume" && <><path d="M4 10v4h3l4 3V7l-4 3H4Z" /><path d="M15 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" /></>}
    {name === "languages" && <><path d="M4 6h10M9 4v2m3 0c-.7 4-3.4 6.7-7 8m1-5c1.2 1.8 3.5 3.3 5.5 4" /><path d="m14 19 3-7 3 7m-5-2h4" /></>}
    {name === "play" && <><circle cx="12" cy="12" r="9" /><path d="m10 8 6 4-6 4V8Z" /></>}
    {name === "info" && <><circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-8h.01" /></>}
  </svg>;
}

export default function HowItWorksGuide({ open, onClose }: Props) {
  const reduceMotion = useReducedMotion();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    const frame = window.requestAnimationFrame(() => closeButtonRef.current?.focus());
    return () => {
      window.cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, open]);

  const transition = reduceMotion ? { duration: 0.01 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const };

  return <AnimatePresence>
    {open && <motion.div
      key="how-it-works-overlay"
      role="presentation"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transition}
      className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto overscroll-contain bg-[#05060b]/85 px-3 py-4 text-white backdrop-blur-sm sm:px-6 sm:py-6"
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-it-works-title"
        aria-describedby="how-it-works-subtitle"
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.985 }}
        transition={transition}
        onClick={(event) => event.stopPropagation()}
        className="relative my-auto w-full max-w-4xl rounded-2xl border border-white/10 bg-[#0b0e17] p-5 shadow-[0_24px_100px_rgba(0,0,0,.5)] sm:p-8"
      >
        <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Close How it works guide" className="absolute right-4 top-3 grid h-8 w-8 place-items-center text-2xl leading-none text-white/40 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-200/50">×</button>
        <header className="pr-8">
          <h2 id="how-it-works-title" className="text-xl font-semibold tracking-tight sm:text-2xl">How it works</h2>
          <p id="how-it-works-subtitle" className="mt-1 text-xs text-slate-400 sm:text-sm">Six steps, from avoiding a task to starting in 2 minutes.</p>
        </header>

        <div className="relative mt-7 grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-6 md:gap-x-1 md:gap-y-0" aria-label="Six steps from a task to a focus sprint">
          <div aria-hidden="true" className="absolute left-[8.33%] right-[8.33%] top-6 hidden h-px bg-cyan-400/50 md:block" />
          {steps.map((step) => <article key={step.label} className="relative z-[1] flex min-w-0 flex-col items-center px-1 text-center">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.03] text-cyan-200/85">
              <GuideIcon name={step.icon} />
            </div>
            <h3 className="mt-2.5 text-xs font-semibold text-white/90">{step.label}</h3>
            <p className="mt-1 min-h-8 max-w-[130px] text-xs leading-4 text-slate-400">{step.caption}</p>
            <p className="mt-1 text-[11px] leading-4 text-cyan-300/80">{step.product}</p>
          </article>)}
        </div>

        <div className="mt-7 flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
          <GuideIcon name="info" className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300/80" />
          <p className="text-[10px] leading-[1.65] text-slate-400 sm:text-[11px]">All 6 Sarvam AI products are live across 10 Indian languages (+ English). Voice input supports English, Hindi, Kannada &amp; code-mixed speech · PDFs/images up to 20 MB · History stays in your browser.</p>
        </div>
      </motion.section>
    </motion.div>}
  </AnimatePresence>;
}
