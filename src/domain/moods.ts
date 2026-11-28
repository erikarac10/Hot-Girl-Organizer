import type { Energy, Mood, MoodEntry } from "../data/models.ts";

export const MOODS: ReadonlyArray<{ value: Mood; label: string; symbol: string }> = [
  { value: "amazing", label: "mogging", symbol: "✦" },
  { value: "good", label: "absolutely based", symbol: "♡" },
  { value: "calm", label: "unbothered queen", symbol: "🍃" },
  { value: "meh", label: "mid", symbol: "⋯" },
  { value: "anxious", label: "negative aura", symbol: "⚡︎" },
  { value: "rough", label: "cooked", symbol: "☁" },
];

export const MOOD_LABELS: Record<Mood, string> = {
  amazing: "Mogging",
  good: "Absolutely based",
  calm: "Unbothered queen",
  meh: "Mid",
  anxious: "Negative aura",
  rough: "Cooked",
};

const LEGACY_ENERGY: Record<Energy, number> = { low: 20, medium: 50, high: 80 };

export function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getEnergyPercent(entry?: MoodEntry): number | null {
  if (!entry) return null;
  if (typeof entry.energyPercent === "number" && Number.isFinite(entry.energyPercent)) {
    return clampPercent(entry.energyPercent);
  }
  return entry.energy && Object.hasOwn(LEGACY_ENERGY, entry.energy)
    ? LEGACY_ENERGY[entry.energy] : null;
}

export function energyLevel(percent: number): Energy {
  return percent < 34 ? "low" : percent < 67 ? "medium" : "high";
}
