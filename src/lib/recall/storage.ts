import { z } from "zod";

/**
 * Versioned `localStorage` key storing the persisted Blind recall study preference.
 */
export const BLIND_RECALL_STORAGE_KEY = "flick.blind-recall.v1";

/**
 * Zod boundary schema validating persisted Blind recall preference strings.
 */
export const BlindRecallPreferenceSchema = z.enum(["enabled", "disabled"]);

/**
 * Persisted Blind recall preference string (`"enabled"` or `"disabled"`).
 */
export type BlindRecallPreference = z.infer<typeof BlindRecallPreferenceSchema>;

/**
 * Default Blind recall mode used during SSR and when persisted data is absent or invalid.
 */
export const DEFAULT_BLIND_RECALL = false;

const listeners = new Set<() => void>();
// Cache the raw string and parsed boolean so useSyncExternalStore gets a stable snapshot.
let cachedRaw: string | null | undefined;
let cachedSnapshot: boolean = DEFAULT_BLIND_RECALL;

function parseStoredBlindRecall(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) {
    return DEFAULT_BLIND_RECALL;
  }

  const result = BlindRecallPreferenceSchema.safeParse(raw);
  if (!result.success) {
    console.warn(
      "Invalid flick blind recall preference in localStorage; defaulting to disabled.",
      { issues: result.error.issues.length },
    );
    return DEFAULT_BLIND_RECALL;
  }

  return result.data === "enabled";
}

/**
 * Loads the Blind recall preference from localStorage, falling back to `false` on SSR or invalid data.
 */
export function loadBlindRecall(): boolean {
  if (typeof window === "undefined") {
    return DEFAULT_BLIND_RECALL;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(BLIND_RECALL_STORAGE_KEY);
    return parseStoredBlindRecall(raw);
  } catch (error) {
    console.warn(
      "Failed to read flick blind recall preference from localStorage.",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
    return DEFAULT_BLIND_RECALL;
  }
}

/**
 * Returns the server-safe initial Blind recall snapshot (`false`) for deterministic SSR hydration.
 */
export function getServerBlindRecallSnapshot(): boolean {
  return DEFAULT_BLIND_RECALL;
}

/**
 * Returns a stable Blind recall snapshot for `useSyncExternalStore`, retaining
 * the in-memory snapshot when `localStorage` access throws.
 */
export function getBlindRecallSnapshot(): boolean {
  if (typeof window === "undefined") {
    return DEFAULT_BLIND_RECALL;
  }

  try {
    const raw = window.localStorage?.getItem(BLIND_RECALL_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = parseStoredBlindRecall(raw);
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick blind recall preference snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== BLIND_RECALL_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to Blind recall preference updates from in-tab toggles and cross-tab `storage` events.
 */
export function subscribeBlindRecall(listener: () => void): () => void {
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
 * Persists the Blind recall preference to localStorage and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveBlindRecall(enabled: boolean): void {
  if (typeof window === "undefined") {
    return;
  }

  const serialized: BlindRecallPreference = enabled ? "enabled" : "disabled";

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session Blind recall toggles.
  cachedSnapshot = enabled;

  try {
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(BLIND_RECALL_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getBlindRecallSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn(
      "Failed to save flick blind recall preference to localStorage.",
      {
        error: error instanceof Error ? error.message : String(error),
      },
    );
    // If saveBlindRecall runs before the first getBlindRecallSnapshot() (or after a
    // storage event) and setItem fails while getItem succeeds, align cachedRaw with storage
    // so the next snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw =
          window.localStorage?.getItem(BLIND_RECALL_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getBlindRecallSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Toggles Blind recall mode between enabled and disabled and returns the new boolean state.
 */
export function toggleBlindRecall(): boolean {
  const next = !getBlindRecallSnapshot();
  saveBlindRecall(next);
  return next;
}

/**
 * Resets the internal Blind recall snapshot cache (useful for isolated tests).
 */
export function resetBlindRecallCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = DEFAULT_BLIND_RECALL;
}
