"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import FocusSprint from "./FocusSprint";
import MultiDayRoadmap from "./MultiDayRoadmap";
import MuseAvatar from "@/components/MuseAvatar";
import type { Mood, Plan } from "@/lib/types";
import { regenerateStep, translateDraft } from "@/lib/api";

const translationLanguages = [
  ["English", "en-IN"], ["Hindi", "hi-IN"], ["Kannada", "kn-IN"],
  ["Tamil", "ta-IN"], ["Telugu", "te-IN"], ["Malayalam", "ml-IN"],
  ["Marathi", "mr-IN"], ["Bengali", "bn-IN"], ["Gujarati", "gu-IN"],
  ["Punjabi", "pa-IN"], ["Odia", "od-IN"],
] as const;

type Props = {
  plan: Plan | null;
  task: string;
  languageCode: string;
  mood: Mood;
  gaze: { x: number; y: number };
  onEditTask: () => void;
  onPlay: () => void;
  onSpeak: (text: string) => Promise<void>;
  onStopAudio: () => void;
  onSprintActiveChange: (active: boolean) => void;
  onSprintFinished: () => void;
  onSprintStartReady: (start: (() => void) | null) => void;
  onStepCompleted: () => void;
  onPlanChange: (plan: Plan) => void;
};

type Tab = "roadmap" | "draft";

export default function PlanCard({ plan, task, languageCode, mood, gaze, onEditTask, onPlay, onSpeak, onStopAudio, onSprintActiveChange, onSprintFinished, onSprintStartReady, onStepCompleted, onPlanChange }: Props) {
  const sprintStartRef = useRef<(() => void) | null>(null);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState("");
  const [targetLanguage, setTargetLanguage] = useState(languageCode);
  const [translating, setTranslating] = useState(false);
  const [translateError, setTranslateError] = useState("");
  const [stepCompleted, setStepCompleted] = useState(false);
  const [sparkleBurst, setSparkleBurst] = useState(false);
  const [tab, setTab] = useState<Tab>("roadmap");
  const [sprintModalOpen, setSprintModalOpen] = useState(false);
  const [editingStep, setEditingStep] = useState(false);
  const [stepDraft, setStepDraft] = useState("");
  const [swappingStep, setSwappingStep] = useState(false);
  const [followOnOpen, setFollowOnOpen] = useState(false);

  useEffect(() => {
    setDraft(plan?.done_for_you ?? "");
    setTargetLanguage(languageCode);
    setTranslateError("");
    setStepCompleted(false);
    setStepDraft(plan?.two_minute_step ?? "");
    setEditingStep(false);
    setFollowOnOpen(false);
  }, [languageCode, plan]);

  function completeStep() {
    if (stepCompleted) return;
    setStepCompleted(true);
    setSparkleBurst(true);
    window.setTimeout(() => setSparkleBurst(false), 850);
    onStepCompleted();
  }

  function saveStep() {
    if (!plan || !stepDraft.trim()) return;
    onPlanChange({ ...plan, two_minute_step: stepDraft.trim() });
    setEditingStep(false);
  }

  async function swapStep() {
    if (!plan || swappingStep) return;
    setSwappingStep(true);
    try {
      const result = await regenerateStep({ task, current_step: plan.two_minute_step, language_code: languageCode, mood, mode: "alternate" });
      onPlanChange({ ...plan, two_minute_step: result.two_minute_step });
      setStepCompleted(false);
    } catch (error) {
      window.dispatchEvent(new CustomEvent("unblock-toast", { detail: error instanceof Error ? error.message : "Could not swap this step." }));
    } finally {
      setSwappingStep(false);
    }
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
  function registerSprintStart(start: (() => void) | null) {
    sprintStartRef.current = start;
    onSprintStartReady(start);
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      className="mx-auto w-full max-w-3xl"
      aria-labelledby="plan-title"
    >
      {plan ? <>
        <button type="button" onClick={onEditTask} className="group mx-auto flex max-w-full items-center gap-2 rounded-full border border-white/[0.09] bg-[#0d1017]/85 px-4 py-2 text-xs text-white/55 transition hover:border-indigo-200/25 hover:text-white/80" aria-label="Edit the task you entered">
          <span className="max-w-[min(68vw,680px)] truncate">{task || "Your task"}</span><span aria-hidden="true" className="text-indigo-100/70">Edit</span>
        </button>

        {!sprintModalOpen && <div className="mt-5 flex flex-col items-center text-center">
          <motion.div layoutId="eve-avatar" transition={{ layout: { duration: 0.65, ease: [0.22, 1, 0.36, 1] } }}>
            <MuseAvatar state="idle" mood={mood} gaze={gaze} disabled showTagline={false} labelOverride="One small thing at a time" onClick={() => undefined} />
          </motion.div>
          <p className="-mt-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-indigo-100/45">Your next small thing</p>
        </div>}

        <div className="relative mt-4 overflow-hidden rounded-[28px] bg-gradient-to-br from-indigo-300/45 via-cyan-200/15 to-white/10 p-px shadow-[0_0_42px_rgba(99,102,241,.08)]">
          <section className="rounded-[27px] bg-[#0d1017]/80 p-5 backdrop-blur-xl sm:p-7" aria-labelledby="plan-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-100/55">One small thing to begin</p>
                <h1 id="plan-title" className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">2-Minute First Step</h1>
              </div>
              <div className="flex items-center gap-2"><button type="button" onClick={() => { setStepDraft(plan.two_minute_step); setEditingStep((value) => !value); }} className="rounded-full border border-white/[0.08] px-3 py-2 text-[11px] text-white/50 transition hover:border-white/20 hover:text-white">{editingStep ? "Cancel edit" : "Edit"}</button><button type="button" onClick={() => void swapStep()} disabled={swappingStep} className="rounded-full border border-white/[0.08] px-3 py-2 text-[11px] text-white/50 transition hover:border-white/20 hover:text-white disabled:opacity-40">{swappingStep ? "Swapping…" : "↻ Swap"}</button><button type="button" onClick={onPlay} className="rounded-full border border-indigo-200/20 bg-white/[0.035] px-3.5 py-2 text-xs text-white/70 transition hover:border-cyan-200/35 hover:text-white">Play Audio</button></div>
            </div>
            {plan.file_name && <div className="mt-3 inline-flex max-w-full rounded-full border border-cyan-200/[0.16] bg-cyan-200/[0.045] px-3 py-1.5 text-[10px] text-cyan-100/70" title={plan.extracted_preview || undefined}>Shredded with Sarvam Vision · <span className="ml-1 truncate font-medium text-cyan-50/85">{plan.file_name}</span></div>}
            {prism && <div className="mt-3 inline-flex rounded-full border border-indigo-200/[0.13] bg-indigo-200/[0.045] px-3 py-1.5 text-[10px] text-indigo-100/70" aria-label="Prism task analysis">{prism.used_fallback ? "Prism fallback · Overwhelmed · Break down" : <>Prism: <span className="ml-1 capitalize">{prism.detected_mood}</span> ({Math.round(prism.mood_probability * 100)}%) · <span className="capitalize">{priorityLabel}</span> ({Math.round(prism.priority_probability * 100)}%)</>}</div>}
            {editingStep ? <div className="mt-5"><textarea autoFocus value={stepDraft} onChange={(event) => setStepDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { setEditingStep(false); setStepDraft(plan.two_minute_step); } if (event.key === "Enter") { event.preventDefault(); saveStep(); } }} className="w-full rounded-2xl border border-indigo-200/25 bg-[#11141d] p-4 text-sm leading-[1.65] text-white outline-none focus:ring-2 focus:ring-indigo-200/10" aria-label="Edit your two-minute first step" /><div className="mt-2 flex justify-end gap-2"><button type="button" onClick={() => { setEditingStep(false); setStepDraft(plan.two_minute_step); }} className="rounded-full px-3 py-2 text-xs text-white/50">Cancel</button><button type="button" onClick={saveStep} disabled={!stepDraft.trim()} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-black disabled:opacity-40">Save step</button></div></div> : <motion.button
              type="button"
              role="checkbox"
              aria-checked={stepCompleted}
              onClick={completeStep}
              whileTap={stepCompleted ? undefined : { scale: 0.985 }}
              className={`relative mt-5 flex w-full items-start gap-3 overflow-visible rounded-2xl border p-5 text-left transition sm:p-6 ${stepCompleted ? "border-emerald-300/35 bg-emerald-300/[0.08] text-emerald-50" : "border-white/[0.1] bg-[#11141d] text-white/90 hover:border-indigo-200/25"}`}
            >
              <span className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${stepCompleted ? "border-emerald-300 bg-emerald-300 text-[#07100c]" : "border-white/30 bg-white/[0.025] text-transparent"}`} aria-hidden="true">{stepCompleted && <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="m3 8 3.2 3.2L13 4.5" /></svg>}</span>
              <span className={`text-[15px] leading-[1.65] sm:text-[17px] ${stepCompleted ? "text-emerald-50/90 line-through decoration-emerald-300/70" : ""}`}>{plan.two_minute_step}</span>
              {sparkleBurst && <span className="sparkle-burst" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <i key={index} />)}</span>}
            </motion.button>}
            <AnimatePresence>{stepCompleted && plan.optional_follow_on?.items?.length ? <motion.div initial={{ opacity: 0, y: -5, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden"><button type="button" onClick={() => setFollowOnOpen((value) => !value)} aria-expanded={followOnOpen} className="mt-3 rounded-full border border-white/[0.08] px-3 py-2 text-[11px] text-white/50 transition hover:border-indigo-200/20 hover:text-white">Optional · {plan.optional_follow_on.label} ({plan.optional_follow_on.time_estimate}) →</button>{followOnOpen && <div className="mt-2 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4"><ol className="space-y-2 text-xs leading-5 text-white/65">{plan.optional_follow_on.items.map((item, index) => <li key={`${index}-${item}`}>{index + 1}. {item}</li>)}</ol><button type="button" onClick={() => void navigator.clipboard.writeText(plan.optional_follow_on?.items.join("\n") || "")} className="mt-3 rounded-full border border-white/10 px-3 py-1.5 text-[10px] text-white/60 hover:text-white">Copy</button></div>}</motion.div> : null}</AnimatePresence>
            <button type="button" disabled={!plan} onClick={() => sprintStartRef.current?.()} className="group mt-4 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-cyan-100 disabled:opacity-50">Start 5-Min Sprint <span className="transition-transform group-hover:translate-x-1">→</span></button>
          </section>
        </div>

        <div className="mt-5 flex border-b border-white/10" role="tablist" aria-label="Plan details">
          <button type="button" role="tab" aria-selected={tab === "roadmap"} onClick={() => setTab("roadmap")} className={`px-4 py-3 text-xs transition ${tab === "roadmap" ? "border-b-2 border-indigo-200 text-white" : "text-white/45 hover:text-white/75"}`}>Multi-Day Roadmap</button>
          <button type="button" role="tab" aria-selected={tab === "draft"} onClick={() => setTab("draft")} className={`px-4 py-3 text-xs transition ${tab === "draft" ? "border-b-2 border-indigo-200 text-white" : "text-white/45 hover:text-white/75"}`}>Done For You</button>
        </div>
        <div className="mt-4 rounded-3xl border border-white/[0.08] bg-[#0d1017]/80 p-4 backdrop-blur-xl sm:p-6">
          {tab === "roadmap" ? plan.multi_day_plan?.length ? <MultiDayRoadmap items={plan.multi_day_plan} display="cards" /> : <div className="py-8 text-center"><p className="text-sm text-white/75">One doable step at a time.</p><p className="mt-2 text-xs text-white/40">If you need a longer runway, ask Eve to break this into a multi-day plan.</p></div> : <section aria-labelledby="draft-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/70">A head start</p><h2 id="draft-title" className="mt-1 text-base font-semibold text-white">Done For You{plan.file_name ? " · starter draft" : ""}</h2></div>
              <button type="button" onClick={copyDraft} className="rounded-full border border-white/10 px-3 py-2 text-[11px] text-white/65 transition hover:border-white/25 hover:text-white">{copied ? "Copied!" : "Copy Draft"}</button>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <label htmlFor="draft-language" className="sr-only">Translate draft to</label>
              <select id="draft-language" value={targetLanguage} onChange={(event) => setTargetLanguage(event.target.value)} className="rounded-lg border border-white/10 bg-[#0b0d15] px-2.5 py-2 text-[11px] text-white/70 outline-none focus:border-indigo-200/35">{translationLanguages.map(([label, code]) => <option key={code} value={code}>{label} ({code})</option>)}</select>
              <button type="button" onClick={() => void translateCurrentDraft()} disabled={translating || !draft.trim()} className="rounded-lg border border-indigo-200/15 bg-indigo-200/[0.06] px-3 py-2 text-[11px] font-medium text-indigo-100/75 transition hover:border-indigo-200/30 hover:text-white disabled:cursor-wait disabled:opacity-50">{translating ? "Translating…" : "Translate Draft"}</button>
            </div>
            {translateError && <p role="status" className="mt-2 text-[11px] text-rose-200/75">{translateError}</p>}
            <div className="subtle-scrollbar mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl border border-white/[0.09] bg-[#05060b]/55 p-4 text-[13px] leading-[1.75] text-white/70">{draft}</div>
          </section>}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
          <div><p className="text-[10px] font-semibold uppercase tracking-[0.17em] text-white/40">Quick Nudge</p><p className="mt-1 text-xs leading-[1.65] text-white/65">{plan.nudge}</p></div>
          <FocusSprint plan={plan} task={task} languageCode={languageCode} mood={mood} gaze={gaze} onSpeak={onSpeak} onStopAudio={onStopAudio} onActiveChange={onSprintActiveChange} onFinished={onSprintFinished} onModalChange={setSprintModalOpen} onPlanChange={onPlanChange} hideStartButton onRegisterStart={registerSprintStart} />
        </div>
        {!!plan.multi_day_plan?.length && <div className="mt-3 rounded-2xl border border-white/[0.07] bg-[#0d1017]/70 px-4 py-3"><MultiDayRoadmap items={plan.multi_day_plan} display="reminder" /></div>}
      </> : <div className="py-16 text-center text-sm text-white/45">Your first small step will land here.</div>}
    </motion.section>
  );
}
