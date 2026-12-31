import { z } from "zod";
import { DAILY_GOAL_CARDS } from "./calendar";

/**
 * Versioned `localStorage` key storing the learner's daily study goal preference.
 */
export const DAILY_GOAL_STORAGE_KEY = "flick.daily-goal.v1";

/**
 * Supported daily study goal targets (triaged concept cards per day).
 */
export const DAILY_GOAL_TARGETS = [3, 5, 10, 15] as const;

/**
 * Allowed daily study goal target value (`3`, `5`, `10`, or `15` cards/day).
 */
export type DailyGoalTarget = (typeof DAILY_GOAL_TARGETS)[number];

/**
 * Default daily study goal used during SSR and when persisted data is absent or invalid.
 */
export const DEFAULT_DAILY_GOAL: DailyGoalTarget = DAILY_GOAL_CARDS;

/**
 * Zod boundary schema validating numeric daily study goal targets (`3 | 5 | 10 | 15`).
 */
export const DailyGoalTargetSchema = z.union([
  z.literal(3),
  z.literal(5),
  z.literal(10),
  z.literal(15),
]);

// Parse exact string representations so loose numeric inputs ("05", "5.0", " 5 ", "5e0") fail safely.
const StoredDailyGoalSchema = z
  .enum(["3", "5", "10", "15"])
  .transform((value): DailyGoalTarget => {
    switch (value) {
      case "3":
        return 3;
      case "5":
        return 5;
      case "10":
        return 10;
      case "15":
        return 15;
    }
  });

const listeners = new Set<() => void>();
// Cache the raw string and parsed target so useSyncExternalStore receives a stable snapshot.
let cachedRaw: string | null | undefined;
let cachedSnapshot: DailyGoalTarget = DEFAULT_DAILY_GOAL;

function parseStoredDailyGoal(raw: string | null | undefined): DailyGoalTarget {
  if (raw === null || raw === undefined) {
    return DEFAULT_DAILY_GOAL;
  }

  const result = StoredDailyGoalSchema.safeParse(raw);
  if (!result.success) {
    console.warn(
      "Invalid flick daily goal preference in localStorage; defaulting to 5.",
      { issues: result.error.issues.length },
    );
    return DEFAULT_DAILY_GOAL;
  }

  return result.data;
}

/**
 * Loads the daily study goal preference from `localStorage`, falling back to `5` on SSR or invalid data.
 */
export function loadDailyGoal(): DailyGoalTarget {
  if (typeof window === "undefined") {
    return DEFAULT_DAILY_GOAL;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(DAILY_GOAL_STORAGE_KEY);
    return parseStoredDailyGoal(raw);
  } catch (error) {
    console.warn(
      "Failed to read flick daily goal preference from localStorage.",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
    return DEFAULT_DAILY_GOAL;
  }
}

/**
 * Returns the deterministic server-safe initial daily goal snapshot (`5`) for SSR hydration.
 */
export function getServerDailyGoalSnapshot(): DailyGoalTarget {
  return DEFAULT_DAILY_GOAL;
}

/**
 * Returns a stable daily study goal snapshot for `useSyncExternalStore`, retaining
 * the in-memory snapshot when `localStorage` access throws.
 */
export function getDailyGoalSnapshot(): DailyGoalTarget {
  if (typeof window === "undefined") {
    return DEFAULT_DAILY_GOAL;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(DAILY_GOAL_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = parseStoredDailyGoal(raw);
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick daily goal preference snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== DAILY_GOAL_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to daily goal preference updates from in-tab changes and cross-tab `storage` events.
 */
export function subscribeDailyGoal(listener: () => void): () => void {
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
 * Persists the daily study goal preference to `localStorage` and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveDailyGoal(target: DailyGoalTarget): void {
  if (typeof window === "undefined") {
    return;
  }

  const parsed = DailyGoalTargetSchema.safeParse(target);
  if (!parsed.success) {
    console.warn("Invalid flick daily goal target; ignoring write.", {
      issues: parsed.error.issues.length,
    });
    return;
  }

  const validTarget = parsed.data;
  const serialized = String(validTarget);

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session daily goal updates.
  cachedSnapshot = validTarget;

  try {
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(DAILY_GOAL_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getDailyGoalSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn(
      "Failed to save flick daily goal preference to localStorage.",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
    // If saveDailyGoal runs before the first getDailyGoalSnapshot() (or after a
    // storage event) and setItem fails while getItem succeeds, align cachedRaw with storage
    // so the next snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw =
          window.localStorage?.getItem(DAILY_GOAL_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getDailyGoalSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Resets the internal daily goal snapshot cache (useful for isolated tests).
 */
export function resetDailyGoalCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = DEFAULT_DAILY_GOAL;
}
