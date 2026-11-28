import assert from "node:assert/strict";
import { test } from "node:test";
import { celebrationForMoment } from "../src/domain/celebrations.ts";
import type { Moment } from "../src/data/models.ts";

const moment = (id: string, date: string, extra: Partial<Moment> = {}): Moment =>
  ({ id, date, text: "Jog", category: "Movement", activityId: "jog", ...extra });
const accept = (_key: string, action: string, caption: string) => ({ action, caption });
const fallback = (category: string) => `regular ${category}`;

test("a duplicate day never inflates a streak", () => {
  const before = [moment("a", "2026-11-27"), moment("b", "2026-11-27")];
  const result = celebrationForMoment(moment("c", "2026-11-28"), before, [], accept, fallback);
  assert.equal(result.caption, "regular Movement");
});

test("three consecutive days celebrate, but a gap doesn't", () => {
  const before = [moment("a", "2026-11-26"), moment("b", "2026-11-27")];
  assert.match(celebrationForMoment(moment("c", "2026-11-28"), before, [], accept, fallback).caption, /3 days/);
  assert.equal(celebrationForMoment(moment("c", "2026-11-29"), before, [], accept, fallback).caption, "regular Movement");
});

test("already seen milestones fall back to the category message", () => {
  const before = [moment("a", "2026-11-26"), moment("b", "2026-11-27")];
  assert.equal(celebrationForMoment(moment("c", "2026-11-28"), before, [], () => null, fallback).caption, "regular Movement");
});

test("personal bests respect activity identity and ignore future logs", () => {
  const before = [
    moment("a", "2026-11-27", { minutes: 10 }),
    moment("b", "2026-11-27", { activityId: "deleted-jog", minutes: 100 }),
    moment("c", "2026-12-01", { minutes: 200 }),
  ];
  const result = celebrationForMoment(moment("d", "2026-11-28", { minutes: 20 }), before, [], accept, fallback);
  assert.match(result.caption, /New personal best \(was 10\)/);
});

test("lifetime milestone is awarded once at the crossing", () => {
  const before = Array.from({ length: 9 }, (_, i) => moment(String(i), "2026-11-28"));
  assert.match(celebrationForMoment(moment("10", "2026-11-28"), before, [], accept, fallback).caption, /10 moments logged/);
});
