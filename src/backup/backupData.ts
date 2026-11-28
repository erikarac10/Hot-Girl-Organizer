import { inspectStored, isRecord, STORAGE_KEYS } from "../data/schema.ts";
import type { StorageKey } from "../data/schema.ts";
import type { StorageAccess } from "../data/storage.ts";
import { writeTransaction } from "../data/transaction.ts";

/** Storage remains backward compatible; backups independently declare their format. */
export const BACKUP_FORMAT = "hot-girl-organizer";
export const BACKUP_VERSION = 1;
const CATEGORIES = new Set<string>(Object.values(STORAGE_KEYS));

export type OrganizerBackup = {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  data: Partial<Record<StorageKey, unknown>>;
  /** Lossless rescue copy. Invalid JSON is exported, never silently replaced. */
  unreadableRawData?: Partial<Record<StorageKey, string>>;
};

export function createBackup(storage: StorageAccess): OrganizerBackup {
  const data: OrganizerBackup["data"] = {};
  const unreadableRawData: Partial<Record<StorageKey, string>> = {};
  for (const key of Object.values(STORAGE_KEYS)) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    try {
      // Export the original value, including unknown properties and damaged rows.
      data[key] = JSON.parse(raw) as unknown;
    } catch {
      unreadableRawData[key] = raw;
    }
  }
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), data,
    ...(Object.keys(unreadableRawData).length ? { unreadableRawData } : {}),
  };
}

export function validateBackup(value: unknown): OrganizerBackup {
  if (!isRecord(value) || value.format !== BACKUP_FORMAT || value.version !== BACKUP_VERSION || !isRecord(value.data)) {
    throw new Error("This is not a supported Hot Girl Organizer backup.");
  }
  if (value.unreadableRawData !== undefined &&
      (!isRecord(value.unreadableRawData) || Object.keys(value.unreadableRawData).length > 0)) {
    throw new Error("This rescue backup contains unreadable saved JSON. Repair those categories before importing; your current data has been kept.");
  }
  if (typeof value.exportedAt !== "string" || !Number.isFinite(Date.parse(value.exportedAt))) {
    throw new Error("The backup is missing a valid export date.");
  }
  const data: OrganizerBackup["data"] = {};
  for (const [key, category] of Object.entries(value.data)) {
    if (!CATEGORIES.has(key)) throw new Error(`Unknown backup category: ${key}.`);
    const categoryKey = key as StorageKey;
    if (!inspectStored(categoryKey, category).valid) throw new Error(`Invalid backup data for ${key}.`);
    // Keep the raw value: reading performs safe in-memory legacy normalization.
    data[categoryKey] = category;
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: value.exportedAt, data };
}

/** Validate and snapshot every category before modifying any saved data. */
export function restoreBackup(storage: StorageAccess, input: unknown): number {
  const backup = validateBackup(input);
  const entries = Object.entries(backup.data).map(([key, value]): [string, string] => [key, JSON.stringify(value)]);
  writeTransaction(storage, entries);
  return entries.length;
}
