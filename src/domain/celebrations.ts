import type { Activity, Moment } from "../data/models.ts";
import { consecutiveDays } from "./dates.ts";
import { createCategoryLookup } from "./history.ts";

export type Notice = { action: string; caption: string };
type CategoryMatch = { id: string; label: string; category?: string; goals: readonly number[] };

const STREAKS: readonly CategoryMatch[] = [
  { id: "lore", label: "the daily lore", goals: [3, 5, 7, 14, 30] },
  { id: "jog", label: "jogging", goals: [3, 5, 7, 14] },
  { id: "avery", label: "Avery care", category: "Avery", goals: [3, 7, 14, 30] },
  { id: "care", label: "self-care", category: "Self-care", goals: [3, 7, 14] },
  { id: "home", label: "home care", category: "Home", goals: [3, 5, 7, 14] },
  { id: "fun", label: "fun", category: "Fun", goals: [3, 7, 14] },
];

const TOTALS: readonly CategoryMatch[] = [
  { id: "total", label: "moments", goals: [10, 25, 50, 100, 250, 500] },
  { id: "avery", label: "Avery moments", category: "Avery", goals: [10, 25, 50, 100] },
  { id: "care", label: "self-care moments", category: "Self-care", goals: [10, 25, 50] },
  { id: "home", label: "home moments", category: "Home", goals: [10, 25, 50] },
  { id: "fun", label: "fun moments", category: "Fun", goals: [10, 25, 50] },
];

function firstCrossed(before: number, after: number, goals: readonly number[]) {
  return goals.find(goal => before < goal && after >= goal);
}

export function celebrationForMoment(
  moment: Moment, before: Moment[], activities: Activity[],
  milestoneOnce: (key: string, action: string, caption: string) => Notice | null,
  fallback: (category: string) => string,
): Notice {
  const categoryOf = createCategoryLookup(activities);

  const category = categoryOf(moment);
  const after = [...before, moment];
  const matches = (entry: Moment, group: CategoryMatch) =>
    group.id === "jog" ? /jog/i.test(entry.text) :
    group.category ? categoryOf(entry) === group.category : true;
  const record = (key: string, caption: string) => milestoneOnce(key, moment.text, caption);

  // New personal best for a timed movement activity or Avery walk.
  const isMovement = (entry: Moment) =>
    categoryOf(entry) === "Movement" ||
    (categoryOf(entry) === "Avery" && /walk/i.test(entry.text));

  if (isMovement(moment) && typeof moment.minutes === "number" && moment.minutes > 0) {
    const priorTimes = before.filter(entry =>
      (moment.activityId && entry.activityId
        ? entry.activityId === moment.activityId
        : entry.text.toLowerCase() === moment.text.toLowerCase()) &&
      entry.date <= moment.date && (entry.minutes ?? 0) > 0
    );
    const previousBest = Math.max(0, ...priorTimes.map(entry => entry.minutes ?? 0));
    if (previousBest > 0 && moment.minutes > previousBest) {
      const special = record(
        `best:${moment.activityId ?? moment.text}:${moment.minutes}`,
        `${moment.minutes} minutes! New personal best (was ${previousBest}).`
      );
      if (special) return special;
    }
  }

  // Celebrate streaks reached, never broken streaks.
  for (const group of STREAKS) {
    if (!matches(moment, group)) continue;
    const length = consecutiveDays(after.filter(entry => matches(entry, group)).map(entry => entry.date), moment.date);
    if (!group.goals.includes(length)) continue;
    const special = record(
      `streak:${group.id}:${length}:${moment.date}`,
      `${length} days of ${group.label}. That's a flex!`
    );
    if (special) return special;
  }

  // Lifetime totals.
  for (const group of TOTALS) {
    const previousCount = before.filter(entry => matches(entry, group)).length;
    const currentCount = after.filter(entry => matches(entry, group)).length;
    const goal = firstCrossed(previousCount, currentCount, group.goals);
    if (!goal) continue;
    const special = record(
      `lifetime:${group.id}:${goal}`,
      `that's ${goal} ${group.label} logged!`
    );
    if (special) return special;
  }

  // New kinds of activities.
  const uniqueCount = (items: Moment[]) =>
    new Set(items.map(entry => entry.activityId ?? entry.text.toLowerCase())).size;
  const uniqueGoal = firstCrossed(uniqueCount(before), uniqueCount(after), [10, 25, 50]);
  if (uniqueGoal) {
    const special = record(
      `unique:${uniqueGoal}`,
      `your ${uniqueGoal}th different activity!`
    );
    if (special) return special;
  }

  // Total minutes spent moving, including Avery walks.
  const movementMinutes = (items: Moment[]) => items.reduce(
    (total, entry) => total + (isMovement(entry) ? entry.minutes ?? 0 : 0), 0
  );
  const minutesGoal = firstCrossed(movementMinutes(before), movementMinutes(after), [300, 600, 1200, 3000]);
  if (minutesGoal) {
    const special = record(
      `movement:${minutesGoal}`,
      `${Math.floor(minutesGoal / 60)} hours of movement logged!`
    );
    if (special) return special;
  }

  // Celebrate an unusually busy or varied day (relative to prior days).
  const otherDays = new Map<string, { count: number; categories: Set<string> }>();
  for (const entry of before) {
    if (entry.date === moment.date) continue;
    const stats = otherDays.get(entry.date) ?? { count: 0, categories: new Set<string>() };
    stats.count++;
    stats.categories.add(categoryOf(entry));
    otherDays.set(entry.date, stats);
  }

  if (otherDays.size >= 1 && new Set(before.map(entry => entry.date)).size >= 2) {
    const todayEntries = after.filter(entry => entry.date === moment.date);
    const bestCount = Math.max(...Array.from(otherDays.values(), stats => stats.count));
    if (todayEntries.length >= 4 && todayEntries.length > bestCount) {
      const special = record(
        `biggest-day:${moment.date}`,
        `${todayEntries.length} moments today. Your fullest day yet!`
      );
      if (special) return special;
    }

    const todayVariety = new Set(todayEntries.map(categoryOf)).size;
    const bestVariety = Math.max(...Array.from(otherDays.values(), stats => stats.categories.size));
    if (todayVariety >= 3 && todayVariety > bestVariety) {
      const special = record(
        `variety-day:${moment.date}`,
        `${todayVariety} different kinds of activities today!`
      );
      if (special) return special;
    }
  }

  return { action: moment.text, caption: fallback(category) };
}

