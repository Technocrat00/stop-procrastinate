import type { Mood, Plan, Speaker } from "./types";

const apiBaseUrl = (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export async function warmBackend(): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/health`, { cache: "no-store" });
  if (!response.ok) throw new Error("Backend health check failed.");
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, init);
  } catch {
    throw new Error(`Can't reach the backend at ${apiBaseUrl}. Check that FastAPI is running.`);
  }

  if (!response.ok) {
    let detail = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Keep the useful status message when the server doesn't return JSON.
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export function createPlan(task: string, mood: Mood, languageCode: string): Promise<Plan> {
  return request<Plan>("/unblock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, mood, language_code: languageCode }),
  });
}

export function regenerateStep(input: { task: string; current_step: string; language_code: string; mood: Mood; mode?: "alternate" | "smaller" }): Promise<{ two_minute_step: string }> {
  return request("/regenerate-step", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function sprintReply(input: { message: string; task: string; current_step: string; elapsed_seconds: number; state: "moving" | "stuck" | "distracted" | "voice"; language_code: string }): Promise<{ reply: string; smaller_step: string | null }> {
  return request("/sprint-reply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export function translateDraft(
  text: string,
  targetLanguageCode: string,
): Promise<{ translated_text: string; source_language_code: string; target_language_code: string }> {
  return request("/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      source_language_code: "auto",
      target_language_code: targetLanguageCode,
    }),
  });
}

export function transcribeAudio(file: File, languageCode: string): Promise<{ transcript: string; language_code: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("language_code", languageCode);
  return request("/transcribe", { method: "POST", body: form });
}

export function shredDocument(file: File, languageCode: string): Promise<Plan> {
  const form = new FormData();
  form.append("file", file);
  form.append("language_code", languageCode);
  return request<Plan>("/shred-doc", { method: "POST", body: form });
}

export async function speakText(text: string, languageCode: string, speaker: Speaker): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/speak`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, language_code: languageCode, speaker }),
    });
  } catch {
    throw new Error(`Can't reach the backend at ${apiBaseUrl}. Check that FastAPI is running.`);
  }
  if (!response.ok) {
    let detail = `Audio request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // Keep the status message if no JSON error was returned.
    }
    throw new Error(detail);
  }
  return response.blob();
}
