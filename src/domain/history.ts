import type { Activity, Moment } from "../data/models.ts";
import { fromDateKey } from "./dates.ts";

const normalizeName = (name: string): string => name.trim().toLowerCase();
const AVERY_MOVEMENT_IDS = new Set(["avery-pee", "avery-evening", "avery-walk", "avery-play"]);

export function createActivityLookup(activities: readonly Activity[]) {
  const byId = new Map(activities.map(activity => [activity.id, activity]));
  const byName = new Map(activities.map(activity => [normalizeName(activity.name), activity]));
  return (moment: Moment): Activity | undefined => moment.activityId
    ? byId.get(moment.activityId) : byName.get(normalizeName(moment.text));
}

export function createCategoryLookup(activities: readonly Activity[]) {
  const activityFor = createActivityLookup(activities);
  return (moment: Moment): string => moment.category || activityFor(moment)?.category || "Other";
}

export function dailyCounts(
  moments: readonly Moment[], activities: readonly Activity[], selectedKey: string,
) {
  const activityFor = createActivityLookup(activities);
  const result = { moments: 0, minutes: 0, avery: 0, care: 0, home: 0, fun: 0 };
  for (const moment of moments) {
    if (moment.date !== selectedKey) continue;
    result.moments += 1;
    const activity = activityFor(moment);
    const category = moment.category || activity?.category || "Other";
    switch (category) {
      case "Avery": result.avery += 1; break;
      case "Self-care": result.care += 1; break;
      case "Home": result.home += 1; break;
      case "Fun": result.fun += 1; break;
    }
    const moving = category === "Movement" || (
      category === "Avery" && AVERY_MOVEMENT_IDS.has(moment.activityId ?? activity?.id ?? "")
    );
    if (moving && typeof moment.minutes === "number" && Number.isFinite(moment.minutes) && moment.minutes > 0) {
      result.minutes += moment.minutes;
    }
  }
  return result;
}

export function formatMinutes(minutes: number): string {
  const total = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const remainder = total % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

export type ActivityHistory = Pick<Activity, "id" | "name" | "emoji"> & { moments: Moment[] };

export function buildActivityHistory(
  activities: readonly Activity[], moments: readonly Moment[],
): ActivityHistory[] {
  const byId = new Map<string, ActivityHistory>();
  const byName = new Map<string, ActivityHistory>();
  for (const activity of activities) {
    if (byId.has(activity.id)) continue;
    const item: ActivityHistory = { ...activity, moments: [] };
    byId.set(item.id, item);
    if (!byName.has(normalizeName(item.name))) byName.set(normalizeName(item.name), item);
  }
  // An explicit ID is authoritative, including after a template was deleted or renamed.
  for (const moment of moments) {
    if (!fromDateKey(moment.date)) continue;
    const nameKey = normalizeName(moment.text);
    const id = moment.activityId ?? `text:${nameKey}`;
    let item = moment.activityId ? byId.get(moment.activityId) : byName.get(nameKey);
    if (!item) {
      item = byId.get(id);
      if (!item) {
        item = { id, name: moment.text, emoji: moment.emoji ?? "♡", moments: [] };
        byId.set(id, item);
        if (!byName.has(nameKey)) byName.set(nameKey, item);
      }
    }
    item.moments.push(moment);
  }
  for (const item of byId.values()) {
    item.moments.sort((first, second) => second.date.localeCompare(first.date));
  }
  return [...byId.values()];
}
