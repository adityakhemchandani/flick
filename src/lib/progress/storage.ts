import { z } from "zod";

/**
 * Versioned `localStorage` key storing persisted learner progress.
 */
export const PROGRESS_STORAGE_KEY = "flick.progress.v1";

/**
 * Zod boundary schema validating persisted study progress payloads from `localStorage`.
 */
export const ProgressStateSchema = z.object({
  masteredIds: z.array(z.string()),
  reviewIds: z.array(z.string()),
  bookmarkedIds: z.array(z.string()),
});

/**
 * Persisted learner progress across mastered, review, and bookmarked card sets.
 */
export type ProgressState = z.infer<typeof ProgressStateSchema>;

/**
 * Default empty progress state used during SSR and when persisted data is absent or invalid.
 */
export const EMPTY_PROGRESS: ProgressState = {
  masteredIds: [],
  reviewIds: [],
  bookmarkedIds: [],
};

/**
 * Loads study progress from localStorage, falling back to EMPTY_PROGRESS on SSR or invalid data.
 */
export function loadProgress(): ProgressState {
  if (typeof window === "undefined") {
    return EMPTY_PROGRESS;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return EMPTY_PROGRESS;
    }
    const parsed: unknown = JSON.parse(raw);
    const result = ProgressStateSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("Invalid flick progress payload in localStorage; resetting.", {
        issues: result.error.issues.length,
      });
      return EMPTY_PROGRESS;
    }
    return result.data;
  } catch (error) {
    console.warn("Failed to read flick progress from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return EMPTY_PROGRESS;
  }
}

const listeners = new Set<() => void>();
// Cache the last raw string and parsed object so useSyncExternalStore receives a
// referentially stable snapshot and never enters an infinite re-render loop.
let cachedRaw: string | null | undefined;
let cachedSnapshot: ProgressState = EMPTY_PROGRESS;

/**
 * Returns the server-safe initial progress snapshot for SSR/hydration.
 */
export function getServerProgressSnapshot(): ProgressState {
  return EMPTY_PROGRESS;
}

/**
 * Returns a referentially stable progress snapshot for useSyncExternalStore.
 */
export function getProgressSnapshot(): ProgressState {
  if (typeof window === "undefined") {
    return EMPTY_PROGRESS;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(PROGRESS_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadProgress();
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick progress snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== PROGRESS_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to progress updates (both in-tab mutations and cross-tab storage events).
 */
export function subscribeProgress(listener: () => void): () => void {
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
 * Persists study progress to localStorage and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveProgress(state: ProgressState): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session progress updates.
  cachedSnapshot = state;

  try {
    const serialized = JSON.stringify(state);
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(PROGRESS_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getProgressSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick progress to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveProgress runs before the first getProgressSnapshot() (or after a storage event)
    // and setItem fails while getItem succeeds, align cachedRaw with storage so the next
    // snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(PROGRESS_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getProgressSnapshot catches getItem and returns cachedSnapshot.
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
export function resetProgressCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_PROGRESS;
}

/**
 * Records a card as either mastered or needing review, keeping the two sets mutually exclusive.
 */
export function markCardStatus(
  state: ProgressState,
  cardId: string,
  status: "mastered" | "review",
): ProgressState {
  const mastered = new Set(state.masteredIds);
  const review = new Set(state.reviewIds);

  if (status === "mastered") {
    mastered.add(cardId);
    review.delete(cardId);
  } else {
    review.add(cardId);
    mastered.delete(cardId);
  }

  return {
    ...state,
    masteredIds: Array.from(mastered),
    reviewIds: Array.from(review),
  };
}

/**
 * Toggles whether a card is bookmarked.
 */
export function toggleBookmark(
  state: ProgressState,
  cardId: string,
): ProgressState {
  const bookmarked = new Set(state.bookmarkedIds);
  if (bookmarked.has(cardId)) {
    bookmarked.delete(cardId);
  } else {
    bookmarked.add(cardId);
  }
  return {
    ...state,
    bookmarkedIds: Array.from(bookmarked),
  };
}
