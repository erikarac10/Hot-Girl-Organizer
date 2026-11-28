import { useCallback, useSyncExternalStore } from "react";
import { readStored, subscribeStored } from "./storage";
import type { StoredData, StorageKey } from "./storage";

/** Shared browser state stays in sync across panels, imports, and browser tabs. */
export function useStoredValue<K extends StorageKey>(key: K, fallback?: StoredData[K]): StoredData[K] {
  const subscribe = useCallback((callback: () => void) => subscribeStored(key, callback), [key]);
  const snapshot = useCallback(() => readStored(key, fallback), [key, fallback]);
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
