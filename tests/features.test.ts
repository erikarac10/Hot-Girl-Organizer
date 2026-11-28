import assert from "node:assert/strict";
import test from "node:test";
import { mergeActivityLibrary } from "../src/domain/activities.ts";
import { validMinutes } from "../src/features/activities/editor.ts";
import { activeOn, upgradeRoutines } from "../src/features/routines/library.ts";
import { completeReminder } from "../src/features/reminders/completion.ts";
import { buildActivityHistory, dailyCounts } from "../src/domain/history.ts";

test("default activity projections keep legacy stats and history available without startup writes", () => {
  const activities = mergeActivityLibrary([]);
  const moments = [{ id: "legacy", date: "2026-11-28", text: "Walked Avery", minutes: 30 }];
  const counts = dailyCounts(moments, activities, "2026-11-28");
  assert.equal(counts.avery, 1);
  assert.equal(counts.minutes, 30);
  const history = buildActivityHistory(activities, moments);
  assert.equal(history.find(item => item.id === "avery-walk")?.moments.length, 1);
  assert.ok(history.some(item => item.id === "jog" && item.moments.length === 0));
});

test("library upgrades retain customized and hidden activities", () => {
  const customized = { id: "dishes", name: "My dishes", emoji: "x", category: "Home", hidden: true };
  const custom = { id: "mine", name: "My thing", emoji: "y", category: "Other", custom: true };
  const merged = mergeActivityLibrary([customized, custom]);
  assert.deepEqual(merged.find(item => item.id === "dishes"), customized);
  assert.deepEqual(merged.find(item => item.id === "mine"), custom);
  assert.equal(merged.filter(item => item.id === "dishes").length, 1);
  assert.ok(merged.some(item => item.id === "avery-walk"));
  assert.deepEqual(mergeActivityLibrary(merged), merged);
});

test("legacy routine upgrade preserves check-ins and avoids duplicate built-ins", () => {
  const old = { id: "water", title: "Water", emoji: "x", completed: ["2026-11-01"] };
  const existing = { id: "vyvanse", title: "Personal title", emoji: "y", completed: ["2026-11-27"] };
  const migrated = upgradeRoutines([old, existing], "2026-11-28");
  assert.equal(migrated.filter(item => item.id === "vyvanse").length, 1);
  assert.deepEqual(migrated.find(item => item.id === "vyvanse"), existing);
  assert.deepEqual(migrated.find(item => item.id === "water")?.completed, old.completed);
  assert.equal(activeOn(migrated[0], "2026-11-27"), true);
  assert.equal(activeOn(migrated[0], "2026-11-28"), false);
  assert.deepEqual(upgradeRoutines(migrated, "2026-11-29"), migrated);
  assert.equal("removedOn" in old, false);
});

test("different reminders with the same title each receive a history receipt", () => {
  const reminders = [{ id: "one", text: "Call", done: false }, { id: "two", text: "Call", done: false }];
  const first = completeReminder(reminders, [], "one", "2026-11-28");
  assert.ok(first);
  const second = completeReminder(first.reminders, first.moments, "two", "2026-11-28");
  assert.ok(second);
  assert.equal(second.moments.length, 2);
  assert.equal(new Set(second.moments.map(item => item.id)).size, 2);
  assert.equal(second.detail?.count, 2);
  assert.equal(reminders[0].done, false);
});

test("unchecking and completing a reminder again keeps one daily receipt", () => {
  const first = completeReminder([{ id: "one", text: "Call", done: false }], [], "one", "2026-11-28");
  assert.ok(first);
  const undone = completeReminder(first.reminders, first.moments, "one", "2026-11-28");
  assert.ok(undone);
  const redone = completeReminder(undone.reminders, undone.moments, "one", "2026-11-28");
  assert.ok(redone);
  assert.equal(redone.moments.length, 1);
  assert.equal(redone.detail, null);
  assert.equal(completeReminder([], [], "missing", "2026-11-28"), null);
});

test("reminder personal best compares earlier days and excludes future history", () => {
  const reminders = [
    { id: "now", text: "Today", done: false },
    { id: "before", text: "Earlier", done: true, completedOn: "2026-11-27" },
    ...[1, 2, 3].map(index => ({ id: `later-${index}`, text: "Future", done: true, completedOn: "2026-11-29" }))
  ];
  const planned = completeReminder(reminders, [], "now", "2026-11-28");
  assert.equal(planned?.detail?.count, 1);
  assert.equal(planned?.detail?.previousBest, 1);
});

test("duration validation distinguishes empty, invalid, and finite nonnegative input", () => {
  assert.equal(validMinutes("  "), undefined);
  assert.equal(validMinutes("0"), 0);
  assert.equal(validMinutes("20.5"), 20.5);
  for (const value of ["-1", "Infinity", "NaN", "not minutes"]) assert.equal(validMinutes(value), null);
});
