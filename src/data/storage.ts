import { EMPTY_STORED, inspectStored, STORAGE_KEYS } from "./schema.ts";
import type { StoredData, StorageKey } from "./schema.ts";
import { writeTransaction } from "./transaction.ts";

export { STORAGE_KEYS } from "./schema.ts";
export type { StoredData, StorageKey } from "./schema.ts";
export type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const CHANGE_EVENT = "hgo-storage-updated";
export const STORAGE_ERROR_EVENT = "hgo-storage-error";
const cache = new Map<StorageKey, { raw: string; value: StoredData[StorageKey] }>();
const categoryEvents: Partial<Record<StorageKey, string>> = {
  [STORAGE_KEYS.moments]: "hgo-history-updated",
  [STORAGE_KEYS.activities]: "hgo-history-updated",
  [STORAGE_KEYS.routines]: "hgo-routines-updated",
  [STORAGE_KEYS.reminders]: "hgo-reminders-updated",
  [STORAGE_KEYS.moods]: "hgo-mood-updated",
};

function browserStorage(): StorageAccess {
  if (typeof window === "undefined") throw new Error("Browser storage is unavailable.");
  return window.localStorage;
}

/** Reads never write migrations or replace malformed saved data. */
export function readStored<K extends StorageKey>(key: K, fallback: StoredData[K] = EMPTY_STORED[key], storage?: StorageAccess): StoredData[K] {
  try {
    const raw = (storage ?? browserStorage()).getItem(key);
    if (raw === null) return fallback;
    // Snapshots need stable identity for useSyncExternalStore.
    const previous = storage ? undefined : cache.get(key);
    if (previous?.raw === raw) return previous.value as StoredData[K];
    const parsed: unknown = JSON.parse(raw);
    const { value } = inspectStored(key, parsed);
    if (!storage) cache.set(key, { raw, value });
    return value;
  } catch {
    return EMPTY_STORED[key];
  }
}

function notifyChange(key: StorageKey): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key } }));
  const event = categoryEvents[key];
  if (event) window.dispatchEvent(new Event(event));
}

export function reportStorageError(message: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail: message }));
}

/** Fail closed rather than silently replacing unreadable or partially corrupt history. */
export function writeStored<K extends StorageKey>(key: K, value: StoredData[K], storage?: StorageAccess): boolean {
  return writeStoredBatch({ [key]: value }, storage);
}

/** Commit related categories together; notify readers only after all writes succeed. */
export function writeStoredBatch(changes: Partial<StoredData>, storage?: StorageAccess): boolean {
  try {
    const target = storage ?? browserStorage();
    const keys = Object.keys(changes) as StorageKey[];
    const entries: [string, string][] = [];
    for (const key of keys) {
      if (!Object.hasOwn(EMPTY_STORED, key)) throw new Error("This storage category is not supported.");
      const raw = target.getItem(key);
      if (raw !== null && !inspectStored(key, JSON.parse(raw) as unknown).valid) {
        throw new Error("This category contains unreadable saved data. Export a backup before repairing it; your saved data has been kept.");
      }
      const value = changes[key];
      if (!inspectStored(key, value).valid) throw new Error("This change contains invalid data and couldn't be saved.");
      entries.push([key, JSON.stringify(value)]);
    }
    writeTransaction(target, entries);
    if (!storage) keys.forEach(notifyChange);
    return true;
  } catch (error) {
    reportStorageError(error instanceof SyntaxError
      ? "This category contains unreadable saved JSON. Your saved data has been kept."
      : error instanceof Error && (error.message.startsWith("This") || error.message.startsWith("The save failed"))
        ? error.message
        : "Your change couldn't be saved. Browser storage may be full or unavailable. Please export a backup and try again.");
    return false;
  }
}

export function subscribeStored(key: StorageKey, callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) callback();
  };
  const onChange = (event: Event) => {
    if (event instanceof CustomEvent && event.detail?.key === key) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("hgo-data-restored", callback);
  // Retain compatibility while existing components migrate to this data layer.
  const legacyEvent = categoryEvents[key];
  if (legacyEvent) window.addEventListener(legacyEvent, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("hgo-data-restored", callback);
    if (legacyEvent) window.removeEventListener(legacyEvent, callback);
  };
}

export function notifyDataRestored(): void {
  cache.clear();
  if (typeof window !== "undefined") window.dispatchEvent(new Event("hgo-data-restored"));
}

export function getStorageProblem(storage?: StorageAccess): string | null {
  try {
    const target = storage ?? browserStorage();
    for (const key of Object.values(STORAGE_KEYS)) {
      const raw = target.getItem(key);
      if (raw !== null && !inspectStored(key, JSON.parse(raw) as unknown).valid) {
        return "Some saved data is unreadable. Export a backup before repairing it; your saved data has been kept.";
      }
    }
    return null;
  } catch (error) {
    return error instanceof SyntaxError
      ? "Some saved JSON is unreadable. Export a backup before repairing it; your saved data has been kept."
      : "Browser storage is unavailable. Changes cannot be saved until storage access is restored.";
  }
}
