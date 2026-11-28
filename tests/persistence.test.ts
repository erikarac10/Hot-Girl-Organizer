import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createBackup, restoreBackup, validateBackup } from "../src/backup/backupData.ts";
import { inspectStored, STORAGE_KEYS } from "../src/data/schema.ts";
import { getStorageProblem, notifyDataRestored, readStored, subscribeStored, writeStored, writeStoredBatch } from "../src/data/storage.ts";
import type { StorageAccess } from "../src/data/storage.ts";

class MemoryStorage implements StorageAccess {
  data = new Map<string, string>();
  writes = 0;
  failOn: string | null = null;
  failed = false;
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) {
    this.writes++;
    if (key === this.failOn && !this.failed) { this.failed = true; throw new Error("Quota exceeded"); }
    this.data.set(key, value);
  }
  removeItem(key: string) { this.data.delete(key); }
  seed(key: string, value: unknown) { this.data.set(key, JSON.stringify(value)); return this; }
}

const firstMoment = { id: "one", date: "2026-11-28", text: "Washed dishes", minutes: 10 };

test("missing categories use defaults without writing on read", () => {
  const storage = new MemoryStorage();
  const defaults = [{ id: "routine", title: "Water", emoji: "♡", completed: [] }];
  assert.equal(readStored(STORAGE_KEYS.routines, defaults, storage), defaults);
  assert.equal(storage.writes, 0);
});

test("reading malformed JSON is safe and cannot silently overwrite saved history", () => {
  const storage = new MemoryStorage();
  storage.data.set(STORAGE_KEYS.moments, "{unfinished");
  assert.deepEqual(readStored(STORAGE_KEYS.moments, undefined, storage), []);
  assert.equal(writeStored(STORAGE_KEYS.moments, [firstMoment], storage), false);
  assert.equal(storage.getItem(STORAGE_KEYS.moments), "{unfinished");
  assert.equal(storage.writes, 0);
  assert.match(getStorageProblem(storage) ?? "", /unreadable/);
});

test("valid rows remain visible while damaged rows are protected from replacement", () => {
  const saved = [firstMoment, { id: "damaged", date: "2026-02-30", text: "Oops" }];
  const storage = new MemoryStorage().seed(STORAGE_KEYS.moments, saved);
  assert.deepEqual(readStored(STORAGE_KEYS.moments, undefined, storage), [firstMoment]);
  assert.equal(writeStored(STORAGE_KEYS.moments, [], storage), false);
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEYS.moments) ?? "null"), saved);
});

test("optional fields are runtime validated before unsafe numbers reach calculations", () => {
  for (const minutes of [-1, "10", Infinity, NaN]) {
    assert.equal(inspectStored(STORAGE_KEYS.moments, [{ ...firstMoment, minutes }]).valid, false);
  }
  assert.equal(inspectStored(STORAGE_KEYS.activities, [{ id: "one", name: "Hi", defaultMinutes: "oops" }]).valid, false);
});

test("legacy reminders normalize deterministically and retain unknown properties", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.reminders, [
    { title: "Call", handled: true, customField: { important: true } },
    { id: "duplicate", text: "One" }, { id: "duplicate", text: "Two" },
  ]);
  const first = readStored(STORAGE_KEYS.reminders, undefined, storage);
  assert.deepEqual(readStored(STORAGE_KEYS.reminders, undefined, storage), first);
  assert.equal(first[0].id, "legacy-reminder-0");
  assert.equal(first[0].done, true);
  assert.equal(first[0].text, "Call");
  assert.equal(new Set(first.map(item => item.id)).size, first.length);
  assert.equal(writeStored(STORAGE_KEYS.reminders, first, storage), true);
  assert.deepEqual(JSON.parse(storage.getItem(STORAGE_KEYS.reminders) ?? "[]")[0].customField, { important: true });
});

test("legacy routines retain check-in dates and unknown data without read-time writes", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.routines, [
    { id: "water", title: "Water", completed: ["2026-01-01", "2026-01-01"], future: 123 },
  ]);
  const routines = readStored(STORAGE_KEYS.routines, undefined, storage);
  assert.deepEqual(routines[0].completed, ["2026-01-01"]);
  assert.equal(routines[0].emoji, "✿");
  assert.equal(storage.writes, 0);
  assert.equal(writeStored(STORAGE_KEYS.routines, routines, storage), true);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEYS.routines) ?? "[]")[0].future, 123);
});

test("synthesized IDs cannot steal a later record's explicit ID or its history", () => {
  const reminders = inspectStored(STORAGE_KEYS.reminders, [
    { title: "Missing ID" }, { id: "legacy-reminder-0", text: "Existing explicit ID" },
  ]).value;
  assert.notEqual(reminders[0].id, "legacy-reminder-0");
  assert.equal(reminders[1].id, "legacy-reminder-0");
  const activities = inspectStored(STORAGE_KEYS.activities, [
    { id: "a", name: "Original" }, { id: "a", name: "Duplicate" },
    { id: "a:duplicate:1", name: "Existing explicit ID" },
  ]).value;
  assert.equal(activities[2].id, "a:duplicate:1");
  assert.notEqual(activities[1].id, activities[2].id);
});

test("new values are validated before any writes", () => {
  const storage = new MemoryStorage();
  assert.equal(writeStoredBatch({
    [STORAGE_KEYS.moments]: [firstMoment],
    [STORAGE_KEYS.moods]: { "2026-11-28": { mood: "unknown" as "good" } },
  }, storage), false);
  assert.equal(storage.writes, 0);
});

test("related category changes roll back when a later save exceeds quota", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.reminders, [{ id: "todo", text: "Call", done: false }]);
  storage.failOn = STORAGE_KEYS.moments;
  assert.equal(writeStoredBatch({
    [STORAGE_KEYS.reminders]: [{ id: "todo", text: "Call", done: true }],
    [STORAGE_KEYS.moments]: [firstMoment],
  }, storage), false);
  assert.equal(JSON.parse(storage.getItem(STORAGE_KEYS.reminders) ?? "[]")[0].done, false);
  assert.equal(storage.getItem(STORAGE_KEYS.moments), null);
});

test("backup roundtrip includes modern celebration histories and every category", () => {
  const storage = new MemoryStorage()
    .seed(STORAGE_KEYS.moments, [firstMoment])
    .seed(STORAGE_KEYS.activities, [{ id: "dishes", name: "Dishes", emoji: "♡", category: "Home", extra: "preserved" }])
    .seed(STORAGE_KEYS.routines, [{ id: "water", title: "Water", completed: ["2026-01-01"] }])
    .seed(STORAGE_KEYS.reminders, [{ title: "Call", handled: true }])
    .seed(STORAGE_KEYS.moods, { "2026-11-28": { mood: "good", energy: "medium", note: "old note" } })
    .seed(STORAGE_KEYS.celebrationsSeen, ["ritual:water:3"])
    .seed(STORAGE_KEYS.recentCelebrationLines, { General: ["certified W"] });
  const backup = createBackup(storage);
  assert.equal(storage.writes, 0);
  const restored = new MemoryStorage();
  assert.equal(restoreBackup(restored, JSON.parse(JSON.stringify(backup))), 7);
  assert.deepEqual(restored.data, storage.data);
});

test("old array-based celebration rotations remain importable", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.recentCelebrationLines, ["{action} — Home:hell yeah"]);
  const backup = createBackup(storage);
  assert.doesNotThrow(() => validateBackup(backup));
  assert.deepEqual(readStored(STORAGE_KEYS.recentCelebrationLines, undefined, storage), { Home: ["hell yeah"] });
});

test("unrecognized legacy rotation strings remain protected in storage and exports", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.recentCelebrationLines, ["an unknown legacy line"]);
  assert.equal(writeStored(STORAGE_KEYS.recentCelebrationLines, { General: ["new"] }, storage), false);
  assert.deepEqual(createBackup(storage).data[STORAGE_KEYS.recentCelebrationLines], ["an unknown legacy line"]);
});

test("an empty export roundtrips as a no-op", () => {
  const storage = new MemoryStorage();
  assert.equal(restoreBackup(storage, createBackup(storage)), 0);
  assert.equal(storage.writes, 0);
});

test("exports preserve malformed JSON verbatim for recovery without replacing it", () => {
  const storage = new MemoryStorage();
  storage.data.set(STORAGE_KEYS.moments, "{bad-json");
  const backup = createBackup(storage);
  assert.equal(backup.unreadableRawData?.[STORAGE_KEYS.moments], "{bad-json");
  assert.throws(() => restoreBackup(storage, backup), /rescue backup/);
  assert.equal(storage.writes, 0);
});

test("exports preserve damaged records, but import rejects them before any writes", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.moments, [firstMoment, { strange: "preserved" }]);
  const backup = createBackup(storage);
  assert.deepEqual(backup.data[STORAGE_KEYS.moments], [firstMoment, { strange: "preserved" }]);
  assert.throws(() => restoreBackup(storage, backup), /Invalid backup data/);
  assert.equal(storage.writes, 0);
});

test("backup rejects unknown/prototype categories and invalid export dates", () => {
  const backup = createBackup(new MemoryStorage());
  assert.throws(() => validateBackup({ ...backup, data: { constructor: [] } }), /Unknown backup category/);
  assert.throws(() => validateBackup({ ...backup, exportedAt: "yesterday" }), /valid export date/);
  assert.throws(() => validateBackup({ ...backup, version: 999 }), /supported/);
});

test("restore rolls back overwritten categories and retains unrelated data", () => {
  const storage = new MemoryStorage().seed(STORAGE_KEYS.moments, [firstMoment]);
  storage.data.set("unrelated", "keep me");
  const original = new Map(storage.data);
  const backup = createBackup(storage);
  backup.data[STORAGE_KEYS.moments] = [];
  backup.data[STORAGE_KEYS.reminders] = [];
  storage.failOn = STORAGE_KEYS.reminders;
  assert.throws(() => restoreBackup(storage, backup), /previous data was restored/);
  assert.deepEqual(storage.data, original);
});

test("storage read failure prevents backup restore from starting writes", () => {
  const storage = new MemoryStorage();
  const backup = createBackup(new MemoryStorage().seed(STORAGE_KEYS.moments, []));
  storage.getItem = () => { throw new Error("Access denied"); };
  assert.throws(() => restoreBackup(storage, backup), /Access denied/);
  assert.equal(storage.writes, 0);
  assert.match(getStorageProblem(storage) ?? "", /unavailable/);
});

test("panel subscribers see complete batch state, stable snapshots, tab updates, and imports", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const browser = Object.assign(new EventTarget(), { localStorage: new MemoryStorage() });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  try {
    let notifications = 0;
    const stop = subscribeStored(STORAGE_KEYS.moments, () => {
      notifications++;
      assert.equal(readStored(STORAGE_KEYS.reminders).length, 1);
    });
    assert.equal(writeStoredBatch({
      [STORAGE_KEYS.moments]: [firstMoment],
      [STORAGE_KEYS.reminders]: [{ id: "r", text: "Call", done: true }],
    }), true);
    assert.ok(notifications > 0);
    const snapshot = readStored(STORAGE_KEYS.moments);
    assert.equal(readStored(STORAGE_KEYS.moments), snapshot);
    browser.localStorage.seed(STORAGE_KEYS.moments, []);
    const storageEvent = new Event("storage");
    Object.defineProperty(storageEvent, "key", { value: STORAGE_KEYS.moments });
    const beforeNative = notifications;
    browser.dispatchEvent(storageEvent);
    assert.equal(notifications, beforeNative + 1);
    assert.deepEqual(readStored(STORAGE_KEYS.moments), []);
    const beforeImport = notifications;
    notifyDataRestored();
    assert.equal(notifications, beforeImport + 1);
    stop();
    browser.dispatchEvent(storageEvent);
    assert.equal(notifications, beforeImport + 1);
    browser.localStorage.data.set(STORAGE_KEYS.moments, "{invalid");
    assert.equal(readStored(STORAGE_KEYS.moments), readStored(STORAGE_KEYS.moments));
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    notifyDataRestored();
  }
});

test("failed batch saves report failure without notifying panels of uncommitted changes", () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const browser = Object.assign(new EventTarget(), { localStorage: new MemoryStorage() });
  Object.defineProperty(globalThis, "window", { value: browser, configurable: true });
  try {
    let notifications = 0;
    let errors = 0;
    const stop = subscribeStored(STORAGE_KEYS.moments, () => { notifications++; });
    browser.addEventListener("hgo-storage-error", () => { errors++; });
    browser.localStorage.failOn = STORAGE_KEYS.reminders;
    assert.equal(writeStoredBatch({
      [STORAGE_KEYS.moments]: [firstMoment], [STORAGE_KEYS.reminders]: [],
    }), false);
    assert.equal(notifications, 0);
    assert.equal(errors, 1);
    assert.equal(browser.localStorage.getItem(STORAGE_KEYS.moments), null);
    stop();
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    notifyDataRestored();
  }
});
