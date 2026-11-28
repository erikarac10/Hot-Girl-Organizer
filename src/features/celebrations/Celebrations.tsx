import { mergeActivityLibrary } from "../../domain/activities.ts";
import { useEffect, useState, type CSSProperties } from "react";
import { History, PartyPopper } from "lucide-react";
import { celebrationMessage } from "./CelebrationMessages";
import type { Moment } from "../../data/models";
import { isMoment } from "../../data/schema";
import { readStored, writeStored, STORAGE_KEYS } from "../../data/storage";
import { useStoredValue } from "../../data/useStoredValue";
import { dateKey, consecutiveDays, fromDateKey, previousMonthKey, previousYearKey } from "../../domain/dates";
import { celebrationForMoment } from "../../domain/celebrations";
import "./Celebrations.css";

type Notice = { id: string; action: string; caption: string };
type Props = { onDateSelect: (date: Date) => void };

const CELEBRATION_MS = 2_000;

const CONFETTI = Array.from({ length: 32 }, (_, i) => {
  const angle = (i / 32) * Math.PI * 2;
  const distance = 170 + (i % 5) * 42;
  return {
    "--x": `${Math.cos(angle) * distance}px`,
    "--y": `${Math.sin(angle) * distance}px`,
    "--r": `${i * 67}deg`,
    animationDelay: `${(i % 4) * 50}ms`,
  } as CSSProperties;
});

function notice(action: string, caption: string): Notice {
  return { id: crypto.randomUUID(), action, caption };
}

/** Keep milestones from replaying on refresh or after another action. */
function milestoneOnce(key: string, action: string, caption: string): Notice | null {
  const seen = readStored(STORAGE_KEYS.celebrationsSeen);
  // Older milestone IDs must remain recognized after the naming change.
  const legacyKey = key.startsWith("routine:") ? `ritual:${key.slice("routine:".length)}` : key;
  if (seen.includes(key) || seen.includes(legacyKey)) return null;

  writeStored(STORAGE_KEYS.celebrationsSeen, [...seen, key]);
  return notice(action, caption);
}

export default function Celebrations({ onDateSelect }: Props) {
  const [queue, setQueue] = useState<Notice[]>([]);
  const history = useStoredValue(STORAGE_KEYS.moments);

  useEffect(() => {
    const enqueue = (message: Notice) => setQueue(previous => [...previous, message]);

    const onMomentSaved = (event: Event) => {
      const detail = (event as CustomEvent<{ moment: Moment; before: Moment[] }>).detail;
      if (!detail || !isMoment(detail.moment) || (!Array.isArray(detail.before) || !detail.before.every(isMoment))) return;
      const { moment, before } = detail;
      // Editing an existing entry or backdating a moment doesn't trigger a celebration.
      if (moment.date !== dateKey(new Date()) || before.some(entry => entry.id === moment.id)) return;
      const message = celebrationForMoment(moment, before, mergeActivityLibrary(readStored(STORAGE_KEYS.activities)),
        (key, action, caption) => milestoneOnce(key, action, caption), celebrationMessage);
      enqueue(notice(message.action, message.caption));
    };

    const onRoutineChecked = (event: Event) => {
      const detail = (event as CustomEvent<{ title: string; date: string; completed: string[] }>).detail;
      if (!detail || typeof detail.title !== "string" || detail.date !== dateKey(new Date()) ||
          (!Array.isArray(detail.completed) || !detail.completed.every(day => typeof day === "string"))) return;

      const { title, date, completed } = detail;
      const length = consecutiveDays(completed, date);
      const special = [3, 7, 14, 30].includes(length)
        ? milestoneOnce(`routine:${title}:${date}:${length}`, title, `${length} days in a row. Icon behaviour!`)
        : null;
      enqueue(special ?? notice(title, celebrationMessage("Self-care")));
    };

    const onReminderHandled = (event: Event) => {
      const detail = (event as CustomEvent<{
        title: string; date: string; count: number; previousBest: number;
      }>).detail;
      if (!detail || typeof detail.title !== "string" || detail.date !== dateKey(new Date()) ||
          !Number.isFinite(detail.count) || !Number.isFinite(detail.previousBest)) return;

      const { title, date, count, previousBest } = detail;
      const special = count >= 2 && count > previousBest
        ? milestoneOnce(`todo-record:${date}`, title, `${count} reminders handled today. New record!`)
        : null;
      enqueue(special ?? notice(title, celebrationMessage("Life admin")));
    };

    window.addEventListener("hgo-moment-saved", onMomentSaved);
    window.addEventListener("hgo-routine-checked", onRoutineChecked);
    window.addEventListener("hgo-reminder-handled", onReminderHandled);

    return () => {
      window.removeEventListener("hgo-moment-saved", onMomentSaved);
      window.removeEventListener("hgo-routine-checked", onRoutineChecked);
      window.removeEventListener("hgo-reminder-handled", onReminderHandled);
    };
  }, []);

  const current = queue[0];
  useEffect(() => {
    if (!current) return;
    const timer = window.setTimeout(() => setQueue(previous => previous.slice(1)), CELEBRATION_MS);
    return () => window.clearTimeout(timer);
  }, [current]);

  const today = new Date();
  const lastYear = previousYearKey(today);
  const lastMonth = previousMonthKey(today);
  const throwbackDate = [lastYear, lastMonth].find(date => date && history.some(moment => moment.date === date));
  const throwbacks = history.filter(moment => moment.date === throwbackDate);

  return (
    <>
      {throwbackDate && (
        <button
          type="button"
          className="celebration-throwback"
          onClick={() => {
            const date = fromDateKey(throwbackDate);
            if (date) onDateSelect(date);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <History size={21} aria-hidden="true" />
          <span>
            <small>A LITTLE THROWBACK ♡</small>
            <strong>{throwbackDate === lastYear ? "On this day last year…" : "On this day last month…"}</strong>
            <span>{throwbacks.slice(0, 3).map(moment => `${moment.emoji ?? "✿"} ${moment.text}`).join(" · ")}</span>
          </span>
        </button>
      )}

      {current && (
        <div className="celebration-overlay" key={current.id}>
          <div className="celebration-confetti" aria-hidden="true">
            {CONFETTI.map((style, index) => (
              <span key={index} className="celebration-piece" style={style} />
            ))}
          </div>
          <aside className="celebration-toast" role="status" aria-live="polite">
            <div className="celebration-icon" aria-hidden="true">
              <PartyPopper size={42} strokeWidth={1.6} />
            </div>
            <div className="celebration-copy">
              <strong>{current.action}</strong>
              {current.caption && <span>{current.caption}</span>}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
