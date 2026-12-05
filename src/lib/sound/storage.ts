import { z } from "zod";

/**
 * Versioned `localStorage` key storing the persisted sound mute preference.
 */
export const SOUND_STORAGE_KEY = "flick.sound.v1";

/**
 * Zod boundary schema validating persisted sound preference values.
 */
export const SoundPreferenceSchema = z.enum(["enabled", "muted"]);

/**
 * Persisted sound preference (`"enabled"` or `"muted"`).
 */
export type SoundPreference = z.infer<typeof SoundPreferenceSchema>;

/**
 * Default sound preference used during SSR and when persisted data is absent or invalid.
 */
export const DEFAULT_SOUND_PREFERENCE: SoundPreference = "enabled";

const listeners = new Set<() => void>();
// Cache the raw string and parsed value so useSyncExternalStore gets a stable snapshot.
let cachedRaw: string | null | undefined;
let cachedSnapshot: SoundPreference = DEFAULT_SOUND_PREFERENCE;

/**
 * Loads the sound preference from localStorage, falling back to "enabled" on SSR or invalid data.
 */
export function loadSoundPreference(): SoundPreference {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_PREFERENCE;
  }

  try {
    const raw = window.localStorage?.getItem(SOUND_STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return DEFAULT_SOUND_PREFERENCE;
    }
    const result = SoundPreferenceSchema.safeParse(raw);
    if (!result.success) {
      console.warn(
        "Invalid flick sound preference in localStorage; defaulting to enabled.",
        { issues: result.error.issues.length },
      );
      return DEFAULT_SOUND_PREFERENCE;
    }
    return result.data;
  } catch (error) {
    console.warn("Failed to read flick sound preference from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return DEFAULT_SOUND_PREFERENCE;
  }
}

/**
 * Returns the server-safe initial sound preference snapshot for SSR/hydration.
 */
export function getServerSoundPreferenceSnapshot(): SoundPreference {
  return DEFAULT_SOUND_PREFERENCE;
}

/**
 * Returns a referentially stable sound preference snapshot for useSyncExternalStore.
 */
export function getSoundPreferenceSnapshot(): SoundPreference {
  if (typeof window === "undefined") {
    return DEFAULT_SOUND_PREFERENCE;
  }

  try {
    const raw = window.localStorage?.getItem(SOUND_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadSoundPreference();
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick sound preference snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== SOUND_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to sound preference updates (both in-tab mutations and cross-tab storage events).
 */
export function subscribeSoundPreference(listener: () => void): () => void {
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
 * Persists the sound preference to localStorage and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveSoundPreference(preference: SoundPreference): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session mute toggles.
  cachedSnapshot = preference;

  try {
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(SOUND_STORAGE_KEY, preference);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = preference;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getSoundPreferenceSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick sound preference to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveSoundPreference runs before the first getSoundPreferenceSnapshot() (or after a
    // storage event) and setItem fails while getItem succeeds, align cachedRaw with storage
    // so the next snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(SOUND_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getSoundPreferenceSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Returns true when sound effects are currently muted.
 */
export function isSoundMuted(): boolean {
  return getSoundPreferenceSnapshot() === "muted";
}

/**
 * Toggles sound effects between "enabled" and "muted" and returns the new preference.
 */
export function toggleSoundPreference(): SoundPreference {
  const next: SoundPreference =
    getSoundPreferenceSnapshot() === "muted" ? "enabled" : "muted";
  saveSoundPreference(next);
  return next;
}

/**
 * Resets the internal snapshot cache (useful for isolated tests).
 */
export function resetSoundPreferenceCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = DEFAULT_SOUND_PREFERENCE;
}
