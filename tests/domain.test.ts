import assert from "node:assert/strict";
import { test } from "node:test";
import process from "node:process";
import type { Activity, Moment } from "../src/data/models.ts";
import {
  addDays, consecutiveDays, dateKey, daysBetween, fromDateKey, getMonthDays,
  previousMonthKey, previousYearKey, timeAgo,
} from "../src/domain/dates.ts";
import { buildActivityHistory, dailyCounts, formatMinutes } from "../src/domain/history.ts";
import { energyLevel, getEnergyPercent } from "../src/domain/moods.ts";

function day(key: string): Date {
  const parsed = fromDateKey(key);
  assert.ok(parsed);
  return parsed;
}

const activity = (id: string, name: string, category = "Movement"): Activity => ({
  id, name, category, emoji: "♡",
});
const moment = (id: string, date: string, text: string, extra: Partial<Moment> = {}): Moment => ({
  id, date, text, ...extra,
});

test("calendar dates round-trip locally and reject impossible dates", () => {
  for (const key of ["2024-02-29", "2026-11-28", "0099-01-02", "2000-02-29"]) {
    assert.equal(dateKey(day(key)), key);
    assert.equal(day(key).getHours(), 12);
  }
  for (const key of ["2026-02-29", "2026-04-31", "2026-13-01", "2026-00-01", "2026-01-00", "2026-1-2", "garbage"]) {
    assert.equal(fromDateKey(key), null);
  }
});

test("day navigation, relative labels and streaks survive DST and distant timezones", () => {
  const original = process.env.TZ;
  try {
    for (const zone of ["America/Vancouver", "Pacific/Kiritimati", "UTC"]) {
      process.env.TZ = zone;
      assert.equal(dateKey(addDays(day("2026-03-08"), 1)), "2026-03-09");
      assert.equal(daysBetween(day("2026-03-09"), day("2026-03-07")), 2);
      assert.equal(daysBetween(day("2026-11-02"), day("2026-10-31")), 2);
      assert.equal(timeAgo("2026-03-08", day("2026-03-09")), "Yesterday");
      assert.equal(consecutiveDays(["2026-03-07", "2026-03-08", "2026-03-08", "2026-03-09"], "2026-03-09"), 3);
    }
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
  assert.equal(timeAgo("2026-11-28", day("2026-11-28")), "Today");
  assert.equal(timeAgo("2026-11-29", day("2026-11-28")), "Future date");
  assert.equal(timeAgo(undefined), "Not logged yet");
  assert.equal(timeAgo("invalid"), "Not logged yet");
  assert.equal(consecutiveDays(["invalid"], "invalid"), 0);
});

test("month grids contain complete Monday-to-Sunday weeks and leap days", () => {
  const february = getMonthDays(2024, 1);
  assert.equal(february.length % 7, 0);
  assert.equal(february[0].getDay(), 1);
  assert.equal(february.at(-1)?.getDay(), 0);
  assert.ok(february.some(date => dateKey(date) === "2024-02-29"));
  const august = getMonthDays(2026, 7);
  assert.equal(august.length, 42);
  assert.equal(dateKey(august[0]), "2026-07-27");
  assert.equal(dateKey(august[41]), "2026-09-06");
});

test("throwbacks do not roll missing anniversaries into another month", () => {
  assert.equal(previousMonthKey(day("2026-03-31")), null);
  assert.equal(previousMonthKey(day("2026-03-28")), "2026-02-28");
  assert.equal(previousMonthKey(day("2026-01-28")), "2025-12-28");
  assert.equal(previousYearKey(day("2024-02-29")), null);
  assert.equal(previousYearKey(day("2026-11-28")), "2025-11-28");
});

test("daily totals honor category snapshots, legacy names and timed Avery movement", () => {
  const activities = [activity("walk", "Went for a walk"), activity("avery-walk", "Walked Avery", "Avery")];
  const entries = [
    moment("1", "2026-11-28", "Renamed walk", { activityId: "walk", minutes: 20 }),
    moment("2", "2026-11-28", "  WALKED AVERY  ", { minutes: 30 }),
    moment("3", "2026-11-28", "Changed category", { activityId: "walk", category: "Home", minutes: 60 }),
    moment("4", "2026-11-28", "Ignored bad duration", { category: "Movement", minutes: Number.NaN }),
    moment("5", "2026-11-27", "Other day", { category: "Fun" }),
    moment("6", "2026-11-28", "Self care", { category: "Self-care" }),
    moment("7", "2026-11-28", "Silly", { category: "Fun" }),
  ];
  assert.deepEqual(dailyCounts(entries, activities, "2026-11-28"), {
    moments: 6, minutes: 50, avery: 1, care: 1, home: 1, fun: 1,
  });
  assert.equal(formatMinutes(0), "0 min");
  assert.equal(formatMinutes(59.6), "1h");
  assert.equal(formatMinutes(90), "1h 30m");
  assert.equal(formatMinutes(Infinity), "0 min");
});

test("history keeps deleted same-name templates separate and resolves legacy logs", () => {
  const activities = [activity("new", "Touch grass"), activity("renamed", "New title")];
  const entries = [
    moment("1", "2026-11-26", "Touch grass", { activityId: "deleted" }),
    moment("2", "2026-11-27", "Touch grass", { activityId: "new" }),
    moment("3", "2026-11-28", " touch GRASS "),
    moment("4", "2026-11-25", "Old title", { activityId: "renamed" }),
    moment("5", "invalid", "Bad date", { activityId: "new" }),
  ];
  const history = buildActivityHistory(activities, entries);
  assert.deepEqual(history.find(item => item.id === "new")?.moments.map(item => item.id), ["3", "2"]);
  assert.deepEqual(history.find(item => item.id === "deleted")?.moments.map(item => item.id), ["1"]);
  assert.deepEqual(history.find(item => item.id === "renamed")?.moments.map(item => item.id), ["4"]);
  assert.deepEqual(entries.map(item => item.id), ["1", "2", "3", "4", "5"]);
});

test("energy readings share legacy conversion, clamping and empty-state semantics", () => {
  assert.equal(getEnergyPercent(undefined), null);
  assert.equal(getEnergyPercent({}), null);
  assert.equal(getEnergyPercent({ energy: "low" }), 20);
  assert.equal(getEnergyPercent({ energy: "medium" }), 50);
  assert.equal(getEnergyPercent({ energy: "high" }), 80);
  assert.equal(getEnergyPercent({ energy: "low", energyPercent: 0 }), 0);
  assert.equal(getEnergyPercent({ energyPercent: 150 }), 100);
  assert.equal(getEnergyPercent({ energyPercent: -10 }), 0);
  assert.equal(getEnergyPercent({ energyPercent: 33.8 }), 34);
  assert.equal(getEnergyPercent({ energy: "medium", energyPercent: Infinity }), 50);
  assert.equal(energyLevel(33), "low");
  assert.equal(energyLevel(34), "medium");
  assert.equal(energyLevel(67), "high");
});
