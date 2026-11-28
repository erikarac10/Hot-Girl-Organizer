import type { StorageAccess } from "./storage.ts";

/** Browser storage has no transactions, so retain every original before attempting writes. */
export function writeTransaction(storage: StorageAccess, entries: readonly (readonly [string, string])[]): void {
  const original = new Map(entries.map(([key]) => [key, storage.getItem(key)]));
  const attempted: string[] = [];
  try {
    for (const [key, value] of entries) {
      attempted.push(key);
      storage.setItem(key, value);
    }
  } catch {
    let failures = 0;
    for (const key of attempted.reverse()) {
      const previous = original.get(key);
      try {
        if (previous === null || previous === undefined) storage.removeItem(key);
        else storage.setItem(key, previous);
      } catch {
        failures++;
      }
    }
    throw new Error(failures
      ? `The save failed and ${failures} categories could not be rolled back because browser storage is unavailable. Keep your backup and retry the restore.`
      : "The save failed. Your previous data was restored.");
  }
}
