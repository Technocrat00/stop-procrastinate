"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import FocusSprint from "./FocusSprint";
import type { Plan } from "@/lib/types";
import { translateDraft } from "@/lib/api";

const translationLanguages = [
  ["English", "en-IN"], ["Hindi", "hi-IN"], ["Kannada", "kn-IN"],
  ["Tamil", "ta-IN"], ["Telugu", "te-IN"], ["Malayalam", "ml-IN"],
  ["Marathi", "mr-IN"], ["Bengali", "bn-IN"], ["Gujarati", "gu-IN"],
  ["Punjabi", "pa-IN"], ["Odia", "od-IN"],
] as const;

type Props = {
  plan: Plan | null;
  languageCode: string;
  onPlay: () => void;
  onMidpoint: () => void;
  onSprintActiveChange: (active: boolean) => void;
  onSprintFinished: () => void;
  onStepCompleted: () => void;
};

export default function PlanCard({ plan, languageCode, onPlay, onMidpoint, onSprintActiveChange, onSprintFinished, onStepCompleted }: Props) {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");
  const [targetLanguage, setTargetLanguage] = useState(languageCode);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState("");
  const [stepCompleted, setStepCompleted] = useState(false);
  const [sparkleBurst, setSparkleBurst] = useState(false);

  useEffect(() => {
    setDraft(plan?.done_for_you ?? "");
    setTargetLanguage(languageCode);
    setTranslateError("");
    setStepCompleted(false);
  }, [languageCode, plan]);

  function completeStep() {
    if (stepCompleted) return;
    setStepCompleted(true);
    setSparkleBurst(true);
    window.setTimeout(() => setSparkleBurst(false), 850);
    onStepCompleted();
  }

  async function copyDraft() {
    if (!plan) return;
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  async function translateCurrentDraft() {
    if (!draft.trim() || translating) return;
    setTranslating(true);
    setTranslateError("");
    try {
      const result = await translateDraft(draft, targetLanguage);
      setDraft(result.translated_text);
    } catch (error) {
      setTranslateError(error instanceof Error ? error.message : "Could not translate this draft.");
    } finally {
      setTranslating(false);
    }
  }

  const prism = plan?.prism_analysis;
  const priorityLabel = prism?.priority.replace("_", " ");

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="panel plan-card flex min-h-[610px] flex-col rounded-[26px] p-5 sm:p-7 lg:p-8"
      aria-labelledby="plan-title"
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-white/38">Small steps, real momentum</p>
          <h2 id="plan-title" className="mt-1.5 text-lg font-semibold tracking-[0.08em] text-white">YOUR PLAN</h2>
        </div>
        <button onClick={onPlay} disabled={!plan} className="inline-flex items-center gap-2 rounded-full border border-indigo-200/20 bg-white/[0.035] px-3.5 py-2 text-xs font-medium text-white/75 shadow-[0_0_14px_rgba(129,140,248,0.08)] transition hover:border-cyan-200/35 hover:bg-white/[0.07]">
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path d="M4 2.8c0-.6.65-.96 1.15-.64l7.1 4.55a1.5 1.5 0 0 1 0 2.58l-7.1 4.55A.76.76 0 0 1 4 13.2V2.8Z" /></svg>
          Play Audio
        </button>
      </div>

      {plan ? (
        <div className="flex flex-1 flex-col">
          {plan.file_name && <div className="mt-4 self-start rounded-full border border-cyan-200/[0.16] bg-cyan-200/[0.045] px-3 py-1.5 text-[10px] text-cyan-100/70" title={plan.extracted_preview || undefined}>
            Shredded with Sarvam Vision · <span className="font-medium text-cyan-50/85">{plan.file_name}</span>
          </div>}
          {plan.extracted_preview && <p className="mt-2 line-clamp-2 text-[10px] leading-4 text-white/35">Read: {plan.extracted_preview}</p>}
          {prism && <div className="mt-4 self-start rounded-full border border-indigo-200/[0.13] bg-indigo-200/[0.045] px-3 py-1.5 text-[10px] text-indigo-100/70" aria-label="Prism task analysis">
            {prism.used_fallback
              ? "Prism fallback · Overwhelmed · Break down"
              : <>Prism: <span className="capitalize">{prism.detected_mood}</span> ({Math.round(prism.mood_probability * 100)}%) · <span className="capitalize">{priorityLabel}</span> ({Math.round(prism.priority_probability * 100)}%)</>}
          </div>}
          <section className="pt-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/70">01 / Start tiny</p>
            <h3 className="mt-3 text-sm font-semibold text-white">2-Minute First Step</h3>
            <motion.button
              type="button"
              role="checkbox"
              aria-checked={stepCompleted}
              onClick={completeStep}
              whileTap={stepCompleted ? undefined : { scale: 0.985 }}
              className={`relative mt-3 flex w-full items-start gap-3 overflow-visible rounded-2xl border p-4 text-left transition ${stepCompleted ? "border-emerald-300/35 bg-emerald-300/[0.08] text-emerald-50" : "border-white/[0.09] bg-[#05060b]/45 text-white/80 hover:border-indigo-200/25 hover:bg-white/[0.035]"}`}
            >
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${stepCompleted ? "border-emerald-300 bg-emerald-300 text-[#07100c]" : "border-white/25 bg-white/[0.025] text-transparent"}`} aria-hidden="true">
                {stepCompleted && <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m3 8 3.2 3.2L13 4.5" /></svg>}
              </span>
              <span className={`text-[14px] leading-6 ${stepCompleted ? "text-emerald-50/90 line-through decoration-emerald-300/70" : ""}`}>{plan.two_minute_step}</span>
              {sparkleBurst && <span className="sparkle-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</span>}
            </motion.button>
          </section>

          <section className="mt-7">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/70">02 / A head start</p>
                <h3 className="mt-2 text-sm font-semibold text-white">Done For You{plan.file_name ? " · starter draft" : ""}</h3>
              </div>
              <button onClick={copyDraft} className="rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-white/65 transition hover:border-white/25 hover:text-white">{copied ? "Copied!" : "Copy Draft"}</button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label htmlFor="draft-language" className="sr-only">Translate draft to</label>
              <select id="draft-language" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)} className="rounded-lg border border-white/10 bg-[#0b0d15] px-2.5 py-2 text-[11px] text-white/70 outline-none focus:border-indigo-200/35">
                {translationLanguages.map(([label, code]) => <option key={code} value={code}>{label} ({code})</option>)}
              </select>
              <button onClick={() => void translateCurrentDraft()} disabled={translating || !draft.trim()} className="rounded-lg border border-indigo-200/15 bg-indigo-200/[0.06] px-3 py-2 text-[11px] font-medium text-indigo-100/75 transition hover:border-indigo-200/30 hover:text-white disabled:cursor-wait disabled:opacity-50">
                {translating ? "Translating…" : "Translate Draft"}
              </button>
            </div>
            {translateError && <p role="status" className="mt-2 text-[11px] text-rose-200/75">{translateError}</p>}
            <div className="subtle-scrollbar mt-3 max-h-44 overflow-auto whitespace-pre-wrap rounded-2xl border border-white/[0.09] bg-[#05060b]/55 p-4 text-[13px] leading-6 text-white/70">{draft}</div>
          </section>

          <section className="mt-7">
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/70">03 / Keep going</p>
            <h3 className="mt-2 text-sm font-semibold text-white">Quick Nudge</h3>
            <p className="mt-2 text-sm leading-6 text-white/65">“{plan.nudge}”</p>
          </section>

          <div className="mt-auto pt-2">
            <FocusSprint onMidpoint={onMidpoint} onActiveChange={onSprintActiveChange} onFinished={onSprintFinished} />
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center py-16 text-center">
          <div className="grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.025] text-white/35">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true"><path d="M12 3v18m9-9H3M5.64 5.64l12.72 12.72m0-12.72L5.64 18.36" /></svg>
          </div>
          <p className="mt-5 text-sm font-medium text-white/70">Your first small step will land here.</p>
          <p className="mt-2 max-w-[250px] text-xs leading-5 text-white/35">Tell Eve what’s on your mind. We’ll make it feel more doable.</p>
        </div>
      )}
    </motion.section>
  );
}
