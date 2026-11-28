import type { Activity, CelebrationHistory, Moment, MoodEntry, MoodHistory, Reminder, Routine } from "./models.ts";
import { fromDateKey } from "../domain/dates.ts";

export const STORAGE_KEYS = {
  moments: "hot-girl-moments",
  activities: "hot-girl-activities",
  routines: "hot-girl-habits",
  reminders: "hot-girl-reminders",
  moods: "hot-girl-moodboard",
  celebrationsSeen: "hgo-celebrations-seen",
  recentCelebrationLines: "hgo-recent-celebration-lines",
} as const;

export type StoredData = {
  "hot-girl-moments": Moment[];
  "hot-girl-activities": Activity[];
  "hot-girl-habits": Routine[];
  "hot-girl-reminders": Reminder[];
  "hot-girl-moodboard": MoodHistory;
  "hgo-celebrations-seen": string[];
  "hgo-recent-celebration-lines": CelebrationHistory;
};
export type StorageKey = keyof StoredData;
type Inspection<T> = { value: T; valid: boolean };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && fromDateKey(value) !== null;
}

function optional(value: unknown, check: (entry: unknown) => boolean): boolean {
  return value === undefined || check(value);
}
const string = (value: unknown): value is string => typeof value === "string";
const boolean = (value: unknown): value is boolean => typeof value === "boolean";
const minutes = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const stringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(string);

function activity(value: unknown): Activity | null {
  if (!isRecord(value) || !string(value.id) || !value.id || !string(value.name) ||
      !optional(value.emoji, string) || !optional(value.category, string) ||
      !optional(value.defaultMinutes, minutes) || !optional(value.defaultNote, string) ||
      !optional(value.custom, boolean) || !optional(value.hidden, boolean)) return null;
  return { ...value, id: value.id, name: value.name,
    emoji: string(value.emoji) ? value.emoji : "♡",
    category: string(value.category) ? value.category : "Other" } as Activity;
}

function moment(value: unknown): Moment | null {
  if (!isRecord(value) || !string(value.id) || !value.id || !validDate(value.date) || !string(value.text) ||
      !optional(value.activityId, string) || !optional(value.category, string) ||
      !optional(value.emoji, string) || !optional(value.note, string) ||
      !optional(value.minutes, minutes) || !optional(value.source, entry => entry === "reminder")) return null;
  return value as Moment;
}

export function isMoment(value: unknown): value is Moment {
  return moment(value) !== null;
}

function routine(value: unknown): Routine | null {
  if (!isRecord(value) || !string(value.id) || !value.id.trim() || !string(value.title) ||
      !optional(value.emoji, string) || !optional(value.completed, entry => Array.isArray(entry) && entry.every(validDate)) ||
      !optional(value.addedOn, validDate) || !optional(value.removedOn, validDate)) return null;
  return { ...value, id: value.id, title: value.title,
    emoji: string(value.emoji) ? value.emoji : "✿",
    completed: Array.isArray(value.completed) ? [...new Set(value.completed as string[])] : [] } as Routine;
}

function reminder(value: unknown, index: number): Reminder | null {
  if (!isRecord(value)) return null;
  const text = string(value.text) ? value.text : value.title;
  if (!string(text) || !text.trim() || !optional(value.id, string) ||
      !optional(value.done, boolean) || !optional(value.handled, boolean) ||
      !optional(value.date, validDate) || !optional(value.completedOn, validDate) || !optional(value.note, string)) return null;
  return { ...value, id: string(value.id) && value.id.trim() ? value.id : `legacy-reminder-${index}`,
    text, done: boolean(value.done) ? value.done : value.handled === true } as Reminder;
}

function moodEntry(value: unknown): MoodEntry | null {
  if (!isRecord(value) || !optional(value.mood, entry => string(entry) && ["amazing", "good", "calm", "meh", "anxious", "rough"].includes(entry)) ||
      !optional(value.energy, entry => string(entry) && ["low", "medium", "high"].includes(entry)) ||
      !optional(value.energyPercent, entry => typeof entry === "number" && Number.isFinite(entry)) || !optional(value.note, string)) return null;
  return value as MoodEntry;
}

function array<T>(input: unknown, parse: (value: unknown, index: number) => T | null): Inspection<T[]> {
  if (!Array.isArray(input)) return { value: [], valid: false };
  const value: T[] = [];
  let valid = true;
  input.forEach((entry: unknown, index: number) => {
    const parsed = parse(entry, index);
    if (parsed === null) valid = false;
    else value.push(parsed);
  });
  return { value, valid };
}

function identifiedArray<T extends { id: string }>(input: unknown, parse: (value: unknown, index: number) => T | null): Inspection<T[]> {
  if (!Array.isArray(input)) return { value: [], valid: false };
  const reserved = new Set(input.flatMap((entry: unknown) =>
    isRecord(entry) && string(entry.id) && entry.id.trim() ? [entry.id] : []));
  const result: Inspection<T[]> = { value: [], valid: true };
  const ids = new Set<string>();
  // Historical duplicate IDs must not cause edits to affect two records.
  input.forEach((raw: unknown, index: number) => {
    const entry = parse(raw, index);
    if (!entry) { result.valid = false; return; }
    let id = entry.id;
    const generated = !isRecord(raw) || !string(raw.id) || !raw.id.trim();
    let suffix = 0;
    // Reserve original IDs before synthesizing any ID so existing references keep their target.
    while (ids.has(id) || (generated && reserved.has(id))) {
      id = `${entry.id}:duplicate:${index}${suffix ? `:${suffix}` : ""}`;
      while (reserved.has(id) || ids.has(id)) {
        suffix++;
        id = `${entry.id}:duplicate:${index}:${suffix}`;
      }
    }
    ids.add(id);
    result.value.push(id === entry.id ? entry : { ...entry, id });
  });
  return result;
}

function moods(input: unknown): Inspection<MoodHistory> {
  if (!isRecord(input)) return { value: {}, valid: false };
  const entries: [string, MoodEntry][] = [];
  let valid = true;
  for (const [date, entry] of Object.entries(input)) {
    const parsed = moodEntry(entry);
    if (!validDate(date) || !parsed) valid = false;
    else entries.push([date, parsed]);
  }
  return { value: Object.fromEntries(entries), valid };
}

function celebrationHistory(input: unknown): Inspection<CelebrationHistory> {
  if (Array.isArray(input)) {
    const history = new Map<string, string[]>();
    let valid = true;
    for (const entry of input) {
      if (!string(entry)) { valid = false; continue; }
      const cleaned = entry.replace(/^\{action\}\s*—\s*/, "");
      const separator = cleaned.indexOf(":");
      if (separator < 1 || separator === cleaned.length - 1) { valid = false; continue; }
      const category = cleaned.slice(0, separator);
      history.set(category, [...(history.get(category) ?? []), cleaned.slice(separator + 1)]);
    }
    return { value: Object.fromEntries(history), valid };
  }
  if (!isRecord(input)) return { value: {}, valid: false };
  return {
    value: Object.fromEntries(Object.entries(input).filter((entry): entry is [string, string[]] => stringArray(entry[1]))),
    valid: Object.values(input).every(stringArray),
  };
}

const inspectors: { [K in StorageKey]: (input: unknown) => Inspection<StoredData[K]> } = {
  "hot-girl-moments": input => identifiedArray(input, moment),
  "hot-girl-activities": input => identifiedArray(input, activity),
  "hot-girl-habits": input => identifiedArray(input, routine),
  "hot-girl-reminders": input => identifiedArray(input, reminder),
  "hot-girl-moodboard": moods,
  "hgo-celebrations-seen": input => array(input, value => string(value) ? value : null),
  "hgo-recent-celebration-lines": celebrationHistory,
};

export function inspectStored<K extends StorageKey>(key: K, input: unknown): Inspection<StoredData[K]> {
  return inspectors[key](input);
}

export const EMPTY_STORED: StoredData = {
  "hot-girl-moments": [], "hot-girl-activities": [], "hot-girl-habits": [],
  "hot-girl-reminders": [], "hot-girl-moodboard": {},
  "hgo-celebrations-seen": [], "hgo-recent-celebration-lines": {},
};
