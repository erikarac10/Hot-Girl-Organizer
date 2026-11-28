import type { Routine } from "../../data/models.ts";

const LEGACY_IDS = new Set(["water", "movement", "reading", "break"]);
const STARTER_ROUTINES = [
  { id: "vyvanse", title: "Vyvanse", emoji: "💊" },
  { id: "vacuum", title: "Vacuum", emoji: "🧹" },
  { id: "vacuum-couch", title: "Vacuum couch", emoji: "🛋️" },
  { id: "dust", title: "Dust", emoji: "🪶" },
  { id: "shower", title: "Shower", emoji: "🚿" },
  { id: "get-ready", title: "Get Ready", emoji: "👗" },
  { id: "avery-walk", title: "Avery Morning Walk", emoji: "🐕" }
] as const;

export function activeOn(routine: Routine, date: string): boolean {
  return (!routine.addedOn || routine.addedOn <= date) &&
    (!routine.removedOn || date < routine.removedOn);
}

export function defaultRoutines(startDate: string): Routine[] {
  return STARTER_ROUTINES.map(routine => ({
    ...routine,
    completed: [],
    addedOn: startDate
  }));
}

/** Legacy built-ins are archived in a read projection; history is only written on an edit. */
export function upgradeRoutines(routines: Routine[], today: string): Routine[] {
  if (routines.some(routine => routine.id === "avery-walk")) return routines;
  const ids = new Set(routines.map(routine => routine.id));
  return [
    ...routines.map(routine => LEGACY_IDS.has(routine.id) && !routine.removedOn
      ? { ...routine, removedOn: today }
      : routine),
    ...defaultRoutines(today).filter(routine => !ids.has(routine.id))
  ];
}

