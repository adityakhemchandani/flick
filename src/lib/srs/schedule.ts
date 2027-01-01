import {
  EMPTY_SRS,
  SrsMapSchema,
  type SrsMap,
} from "./model";

export {
  addLocalCalendarDays,
  clearCardSchedule,
  EMPTY_SRS,
  getNextMasteryIntervalDays,
  getSrsEntry,
  hasSrsEntries,
  isCardDue,
  scheduleCardMastered,
  SRS_INTERVAL_DAYS,
  SrsEntrySchema,
  SrsMapSchema,
  type SrsEntry,
  type SrsIntervalDays,
  type SrsMap,
} from "./model";

/**
 * Versioned `localStorage` key storing persisted per-card spaced-repetition schedules.
 */
export const SRS_STORAGE_KEY = "flick.srs.v1";

/**
 * Loads persisted spaced-repetition schedules from `localStorage`, falling back to `EMPTY_SRS`
 * on SSR or when stored data is missing, malformed, or fails Zod validation.
 */
export function loadSrs(): SrsMap {
  if (typeof window === "undefined") {
    return EMPTY_SRS;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(SRS_STORAGE_KEY);
    if (!raw) {
      return EMPTY_SRS;
    }
    const parsed: unknown = JSON.parse(raw);
    const result = SrsMapSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("Invalid flick SRS payload in localStorage; resetting.", {
        issues: result.error.issues.length,
      });
      return EMPTY_SRS;
    }
    return Object.keys(result.data).length === 0 ? EMPTY_SRS : result.data;
  } catch (error) {
    console.warn("Failed to read flick SRS schedule from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return EMPTY_SRS;
  }
}

const listeners = new Set<() => void>();
// Cache the last raw string and parsed object so useSyncExternalStore receives a
// referentially stable snapshot and never enters an infinite re-render loop.
let cachedRaw: string | null | undefined;
let cachedSnapshot: SrsMap = EMPTY_SRS;

/**
 * Returns the deterministic server-safe initial SRS snapshot (`EMPTY_SRS`) for SSR hydration.
 */
export function getServerSrsSnapshot(): SrsMap {
  return EMPTY_SRS;
}

/**
 * Returns a referentially stable SRS schedule snapshot for `useSyncExternalStore`, retaining
 * the in-memory snapshot when `localStorage` access throws.
 */
export function getSrsSnapshot(): SrsMap {
  if (typeof window === "undefined") {
    return EMPTY_SRS;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(SRS_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadSrs();
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick SRS snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== SRS_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to spaced-repetition schedule updates (both in-tab mutations and cross-tab `storage` events).
 */
export function subscribeSrs(listener: () => void): () => void {
  // Attach a single shared window storage listener while any subscriber is active
  // so cross-tab updates invalidate the cache and notify subscribers once per event.
  const shouldAttach = listeners.size === 0;
  listeners.add(listener);

  if (shouldAttach && typeof window !== "undefined") {
    window.addEventListener("storage", handleStorageEvent);
  }

  return () => {
    const wasDeleted = listeners.delete(listener);
    if (wasDeleted && listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorageEvent);
    }
  };
}

/**
 * Persists a full SRS schedule map to `localStorage` and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveSrs(state: SrsMap): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session schedule updates.
  cachedSnapshot = state;

  try {
    const serialized = JSON.stringify(state);
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(SRS_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getSrsSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick SRS schedule to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveSrs runs before the first getSrsSnapshot() (or after a storage event)
    // and setItem fails while getItem succeeds, align cachedRaw with storage so the next
    // snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(SRS_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getSrsSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Resets the internal SRS schedule snapshot cache (useful for isolated tests).
 */
export function resetSrsCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_SRS;
}
