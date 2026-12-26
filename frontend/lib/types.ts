export type Mood = "auto" | "overwhelmed" | "tired" | "confused" | "distracted";

export type PrismAnalysis = {
  detected_mood: Exclude<Mood, "auto">;
  mood_probability: number;
  mood_probabilities: Record<string, number>;
  priority: "do_now" | "break_down" | "defer";
  priority_probability: number;
  priority_probabilities: Record<string, number>;
  used_fallback: boolean;
};

export type Plan = {
  two_minute_step: string;
  done_for_you: string;
  nudge: string;
  prism_analysis?: PrismAnalysis | null;
};

export type HistoryEntry = {
  id: string;
  task: string;
  mood: Mood;
  plan: Plan;
  createdAt: string;
};

export type MuseState = "idle" | "listening" | "thinking" | "speaking" | "sprint";
