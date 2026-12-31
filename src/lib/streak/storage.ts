import {
  DAILY_GOAL_CARDS,
  EMPTY_STREAK,
  LocalDateSchema,
  StreakStateSchema,
  diffLocalCalendarDays,
  getLocalDateString,
  isValidLocalDateString,
  recordDailyTriage,
  resolveDailyStreak,
  type DailyStreakSummary,
  type StreakState,
} from "./calendar";

export {
  DAILY_GOAL_CARDS,
  EMPTY_STREAK,
  LocalDateSchema,
  StreakStateSchema,
  diffLocalCalendarDays,
  getLocalDateString,
  isValidLocalDateString,
  recordDailyTriage,
  resolveDailyStreak,
  type DailyStreakSummary,
  type StreakState,
};

export {
  DAILY_GOAL_STORAGE_KEY,
  DAILY_GOAL_TARGETS,
  DEFAULT_DAILY_GOAL,
  DailyGoalTargetSchema,
  getDailyGoalSnapshot,
  getServerDailyGoalSnapshot,
  loadDailyGoal,
  resetDailyGoalCache,
  saveDailyGoal,
  subscribeDailyGoal,
  type DailyGoalTarget,
} from "./goal";

/**
 * Versioned `localStorage` key storing persisted daily study streak state.
 */
export const STREAK_STORAGE_KEY = "flick.streak.v1";

/**
 * Loads study streak state from `localStorage`, falling back to `EMPTY_STREAK` on SSR or invalid data.
 */
export function loadStreak(): StreakState {
  if (typeof window === "undefined") {
    return EMPTY_STREAK;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(STREAK_STORAGE_KEY);
    if (!raw) {
      return EMPTY_STREAK;
    }
    const parsed: unknown = JSON.parse(raw);
    const result = StreakStateSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("Invalid flick streak payload in localStorage; resetting.", {
        issues: result.error.issues.length,
      });
      return EMPTY_STREAK;
    }
    return result.data;
  } catch (error) {
    console.warn("Failed to read flick streak from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return EMPTY_STREAK;
  }
}

const listeners = new Set<() => void>();
// Cache the last raw string and parsed object so useSyncExternalStore receives a
// referentially stable snapshot and never enters an infinite re-render loop.
let cachedRaw: string | null | undefined;
let cachedSnapshot: StreakState = EMPTY_STREAK;

/**
 * Returns the deterministic server-safe initial streak snapshot (`0` streak / `0` today) for SSR/hydration.
 */
export function getServerStreakSnapshot(): StreakState {
  return EMPTY_STREAK;
}

/**
 * Returns a referentially stable streak snapshot for `useSyncExternalStore`.
 */
export function getStreakSnapshot(): StreakState {
  if (typeof window === "undefined") {
    return EMPTY_STREAK;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(STREAK_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadStreak();
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick streak snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== STREAK_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to streak updates (both in-tab mutations and cross-tab `storage` events).
 */
export function subscribeStreak(listener: () => void): () => void {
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
 * Persists study streak state to `localStorage` and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveStreak(state: StreakState): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session daily streak updates.
  cachedSnapshot = state;

  try {
    const serialized = JSON.stringify(state);
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(STREAK_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getStreakSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick streak to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveStreak runs before the first getStreakSnapshot() (or after a storage event)
    // and setItem fails while getItem succeeds, align cachedRaw with storage so the next
    // snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(STREAK_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getStreakSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Resets the internal snapshot cache (useful for isolated tests).
 */
export function resetStreakCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_STREAK;
}
