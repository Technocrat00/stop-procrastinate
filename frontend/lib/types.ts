export type Mood = "auto" | "overwhelmed" | "tired" | "confused" | "distracted";
export type Speaker = "ishita_enhi_companion" | "sanchita_en_companion" | "shubh_enhi_companion";

export type PrismAnalysis = {
  detected_mood: Exclude<Mood, "auto">;
  mood_probability: number;
  mood_probabilities: Record<string, number>;
  priority: "do_now" | "break_down" | "defer";
  priority_probability: number;
  priority_probabilities: Record<string, number>;
  used_fallback: boolean;
};

export type MultiDayPlanItem = {
  day: number;
  label: string;
  focus_title: string;
  two_minute_step: string;
  tip: string;
};

export type SprintCues = {
  start: string;
  midpoint: string;
  complete: string;
};

export type OptionalFollowOn = {
  label: string;
  time_estimate: string;
  items: string[];
};

export type Plan = {
  two_minute_step: string;
  done_for_you: string;
  nudge: string;
  prism_analysis?: PrismAnalysis | null;
  file_name?: string;
  extracted_preview?: string;
  analysis?: PrismAnalysis;
  multi_day_plan?: MultiDayPlanItem[];
  sprint_cues?: SprintCues;
  optional_follow_on?: OptionalFollowOn;
};

export type HistoryEntry = {
  id: string;
  task: string;
  mood: Mood;
  languageCode?: string;
  plan: Plan;
  createdAt: string;
};

export type MuseState = "curious" | "idle" | "listening" | "thinking" | "speaking" | "sprint";
