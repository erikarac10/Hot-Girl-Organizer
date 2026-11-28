import type { Moment, Reminder } from "../../data/models.ts";

/** Completing a reminder also archives a uniquely identified activity receipt. */
export function completeReminder(reminders: Reminder[], moments: Moment[], id: string, today: string) {
  const latest = reminders.find(reminder => reminder.id === id);
  if (!latest) return null;
  const done = !latest.done;
  const nextReminders = reminders.map(reminder => reminder.id === id
    ? { ...reminder, done, completedOn: done ? today : reminder.completedOn }
    : reminder
  );
  const firstCompletionToday = done && latest.completedOn !== today;
  const momentId = `reminder-${id}-${today}`;
  const nextMoments = firstCompletionToday && !moments.some(moment => moment.id === momentId)
    ? [...moments, {
        id: momentId, date: today, text: latest.text, emoji: "📌",
        category: "Life admin", source: "reminder" as const
      }]
    : moments;

  const dailyCounts = new Map<string, number>();
  for (const reminder of nextReminders) {
    if (reminder.done && reminder.completedOn) {
      dailyCounts.set(reminder.completedOn, (dailyCounts.get(reminder.completedOn) ?? 0) + 1);
    }
  }
  return {
    reminders: nextReminders,
    moments: nextMoments,
    detail: firstCompletionToday ? {
      reminderId: id, title: latest.text, date: today,
      count: dailyCounts.get(today) ?? 0,
      previousBest: Math.max(0, ...Array.from(dailyCounts, ([date, count]) => date < today ? count : 0))
    } : null
  };
}
