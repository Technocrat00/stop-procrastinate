"use client";

import { useEffect, useMemo, useState } from "react";
import type { MultiDayPlanItem } from "@/lib/types";

type Props = { items: MultiDayPlanItem[]; display?: "all" | "cards" | "reminder" };
type ReminderConfig = {
  planKey: string;
  plan: MultiDayPlanItem[];
  reminderTime: string;
  startDate: string;
  notifiedDayKeys: number[];
};

const REMINDER_STORAGE_KEY = "unblock-me-daily-reminder-v1";

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateNumber(date: Date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

function makePlanKey(items: MultiDayPlanItem[]) {
  const content = JSON.stringify(items.map(({ day, label, focus_title, two_minute_step }) => [day, label, focus_title, two_minute_step]));
  let hash = 2166136261;
  for (let index = 0; index < content.length; index += 1) {
    hash ^= content.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function escapeICSText(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
}

function localICSDate(date: Date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}T${String(date.getHours()).padStart(2, "0")}${String(date.getMinutes()).padStart(2, "0")}00`;
}

function foldICSLine(line: string) {
  const folded: string[] = [];
  let current = "";
  let bytes = 0;
  for (const character of line) {
    const characterBytes = new TextEncoder().encode(character).length;
    if (bytes + characterBytes > 75) {
      folded.push(current);
      current = ` ${character}`;
      bytes = 1 + characterBytes;
    } else {
      current += character;
      bytes += characterBytes;
    }
  }
  folded.push(current);
  return folded;
}

function downloadCalendar(items: MultiDayPlanItem[], reminderTime: string) {
  const [hours, minutes] = reminderTime.split(":").map(Number);
  const now = new Date();
  const todayTime = now.getHours() * 60 + now.getMinutes();
  const selectedTime = hours * 60 + minutes;
  const firstDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (todayTime < selectedTime ? 0 : 1), hours, minutes, 0, 0);
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const events = items.map((item) => {
    const start = new Date(firstDate.getFullYear(), firstDate.getMonth(), firstDate.getDate() + item.day - 1, hours, minutes, 0, 0);
    const end = new Date(start.getTime() + 15 * 60_000);
    const summary = escapeICSText(`${item.label}: ${item.focus_title}`);
    const description = escapeICSText(`${item.two_minute_step}\n${item.tip}`);
    return [
      "BEGIN:VEVENT",
      `UID:${crypto.randomUUID()}@unblock-me`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${localICSDate(start)}`,
      `DTEND:${localICSDate(end)}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${description}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT0M",
      `DESCRIPTION:${summary}`,
      "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  });
  const content = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Unblock Me//Multi-Day Plan//EN", "CALSCALE:GREGORIAN", ...events, "END:VCALENDAR", ""].flatMap(foldICSLine).join("\r\n");
  const blobUrl = URL.createObjectURL(new Blob([content], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = "unblock-me-plan.ics";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export default function MultiDayRoadmap({ items, display = "all" }: Props) {
  const planKey = useMemo(() => makePlanKey(items), [items]);
  const completionKey = `unblock-me-roadmap-completed-v1:${planKey}`;
  const [completedDays, setCompletedDays] = useState<number[]>([]);
  const [reminderTime, setReminderTime] = useState("09:00");
  const [reminderConfig, setReminderConfig] = useState<ReminderConfig | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(completionKey);
      const parsed: unknown = saved ? JSON.parse(saved) : [];
      setCompletedDays(Array.isArray(parsed) ? parsed.filter((day): day is number => Number.isInteger(day)) : []);
    } catch {
      setCompletedDays([]);
    }
  }, [completionKey]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(REMINDER_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as ReminderConfig;
      if (saved.planKey === planKey && /^\d{2}:\d{2}$/.test(saved.reminderTime)) {
        setReminderConfig(saved);
        setReminderTime(saved.reminderTime);
      } else {
        setReminderConfig(null);
      }
    } catch {
      setReminderConfig(null);
    }
  }, [planKey]);

  useEffect(() => {
    if (display === "cards") return;
    if (!reminderConfig || reminderConfig.planKey !== planKey || typeof window === "undefined" || !("Notification" in window)) return;
    const checkReminder = () => {
      // Keep checking while the tab is in the background. Otherwise switching
      // tabs silently disables the reminder. Browsers may throttle background
      // timers, so also check immediately when the app becomes active again.
      if (Notification.permission !== "granted") return;
      const now = new Date();
      const [hour, minute] = reminderConfig.reminderTime.split(":").map(Number);
      const elapsedDays = dateNumber(now) - dateNumber(new Date(`${reminderConfig.startDate}T00:00:00`));
      const dayNumber = elapsedDays + 1;
      if (dayNumber < 2 || dayNumber > items.length || now.getHours() * 60 + now.getMinutes() < hour * 60 + minute) return;
      if (reminderConfig.notifiedDayKeys.includes(dayNumber)) return;

      const savedPlan = Array.isArray(reminderConfig.plan) ? reminderConfig.plan : items;
      const item = savedPlan.find((entry) => entry.day === dayNumber) ?? savedPlan[dayNumber - 1];
      if (!item) return;
      try {
        new Notification(`${item.label}: ${item.focus_title}`, { body: item.two_minute_step, tag: `unblock-me-${planKey}-day-${dayNumber}` });
        const next = { ...reminderConfig, notifiedDayKeys: [...reminderConfig.notifiedDayKeys, dayNumber] };
        localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(next));
        setReminderConfig(next);
      } catch {
        setMessage("Browser notifications could not be shown. You can still use the calendar export.");
      }
    };
    checkReminder();
    const interval = window.setInterval(checkReminder, 15_000);
    const handleReturn = () => checkReminder();
    document.addEventListener("visibilitychange", handleReturn);
    window.addEventListener("focus", handleReturn);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleReturn);
      window.removeEventListener("focus", handleReturn);
    };
  }, [display, items, planKey, reminderConfig]);

  function toggleDay(day: number) {
    setCompletedDays((current) => {
      const next = current.includes(day) ? current.filter((item) => item !== day) : [...current, day];
      localStorage.setItem(completionKey, JSON.stringify(next));
      return next;
    });
  }

  async function enableReminders() {
    if (reminderConfig) return;
    setMessage("");
    if (!("Notification" in window)) {
      setMessage("This browser does not support notifications. Use the calendar export instead.");
      return;
    }
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") {
        setMessage(permission === "denied" ? "Notifications are blocked in browser settings. Use the calendar export instead." : "Notifications were not enabled. You can try again or export the plan to your calendar.");
        return;
      }
      const firstDay = items.find((item) => item.day === 1) ?? items[0];
      if (!firstDay) return;
      new Notification(`${firstDay.label}: ${firstDay.focus_title}`, { body: firstDay.two_minute_step, tag: `unblock-me-${planKey}-day-1` });
      const next: ReminderConfig = {
        planKey,
        plan: items,
        reminderTime,
        startDate: localDateKey(new Date()),
        notifiedDayKeys: [firstDay.day],
      };
      localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(next));
      setReminderConfig(next);
      setMessage(`Daily reminder is on for ${reminderTime}. The first plan reminder was sent now.`);
    } catch {
      setMessage("Could not enable notifications. Check your browser settings or use the calendar export.");
    }
  }

  function changeReminderTime(value: string) {
    setReminderTime(value);
    if (!reminderConfig) return;
    const next = { ...reminderConfig, reminderTime: value };
    setReminderConfig(next);
    localStorage.setItem(REMINDER_STORAGE_KEY, JSON.stringify(next));
  }

  return (
    <section className={display === "reminder" ? "" : "mt-8 border-t border-white/[0.07] pt-6"} aria-labelledby={display === "reminder" ? undefined : "roadmap-title"}>
      {display !== "reminder" && <>
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-indigo-200/70">A few days, made doable</p>
      <h3 id="roadmap-title" className="mt-2 text-base font-semibold text-white">Your Multi-Day Roadmap</h3>
      </>}
      {display !== "reminder" && <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((item) => {
          const completed = completedDays.includes(item.day);
          return <article key={`${item.day}-${item.label}`} className={`rounded-2xl border p-4 transition ${completed ? "border-emerald-200/20 bg-emerald-200/[0.035]" : "border-white/[0.08] bg-white/[0.025]"}`}>
            <div className="flex items-start gap-3">
              <input type="checkbox" checked={completed} onChange={() => toggleDay(item.day)} aria-label={`Mark ${item.label} first step complete`} className="mt-1 h-4 w-4 shrink-0 accent-emerald-300" />
              <div className="min-w-0">
                <p className="inline-flex rounded-full border border-cyan-200/[0.13] bg-cyan-200/[0.045] px-2 py-1 text-[9px] font-semibold uppercase tracking-[0.14em] text-cyan-100/65">{item.label}</p>
                <h4 className="mt-2 text-sm font-semibold leading-[1.55] text-white/90">{item.focus_title}</h4>
                <p className={`mt-2 text-xs leading-[1.75] ${completed ? "text-emerald-100/70 line-through" : "text-white/70"}`}>{item.two_minute_step}</p>
                <p className="mt-2 text-[11px] leading-[1.75] text-white/40">{item.tip}</p>
              </div>
            </div>
          </article>;
        })}
      </div>}

      {display !== "cards" && <div className={`${display === "reminder" ? "flex flex-wrap items-center gap-3" : "mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"}`}>
        {display !== "reminder" && <label htmlFor="roadmap-reminder-time" className="mb-2 block text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Morning reminder</label>}
        {display === "reminder" && <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/45">Morning Focus Reminder</p>}
        <div className="flex flex-wrap items-center gap-2">
          <input id="roadmap-reminder-time" type="time" value={reminderTime} onChange={(event) => changeReminderTime(event.target.value)} className="rounded-lg border border-white/10 bg-[#0b0d15] px-2.5 py-2 text-xs text-white/80 outline-none focus:border-indigo-200/35" />
          <button type="button" onClick={() => void enableReminders()} className={`rounded-lg border px-3 py-2 text-[11px] font-medium transition ${reminderConfig ? "border-emerald-200/20 bg-emerald-200/[0.07] text-emerald-100/80" : "border-indigo-200/15 bg-indigo-200/[0.06] text-indigo-100/80 hover:border-indigo-200/30"}`}>{reminderConfig ? "Daily Reminders On" : "Notify Me Daily"}</button>
          <button type="button" onClick={() => downloadCalendar(items, reminderTime)} className="rounded-lg border border-white/10 px-3 py-2 text-[11px] font-medium text-white/65 transition hover:border-white/20 hover:text-white">Add to Calendar (.ics)</button>
        </div>
        {reminderConfig && <p className="mt-2 text-[10px] leading-4 text-white/35">Fires in this browser while open — use Calendar export for closed-tab alerts.</p>}
        {message && <p role="status" className="mt-2 text-[11px] leading-5 text-amber-100/70">{message}</p>}
      </div>}
    </section>
  );
}
