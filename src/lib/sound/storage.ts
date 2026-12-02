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

/**
 * Subscribes to sound preference updates (both in-tab mutations and cross-tab storage events).
 */
export function subscribeSoundPreference(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (event: StorageEvent) => {
    if (event.key === SOUND_STORAGE_KEY || event.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

/**
 * Persists the sound preference to localStorage and notifies subscribers.
 */
export function saveSoundPreference(preference: SoundPreference): void {
  cachedSnapshot = preference;

  if (typeof window !== "undefined") {
    try {
      window.localStorage?.setItem(SOUND_STORAGE_KEY, preference);
      cachedRaw = preference;
    } catch (error) {
      console.warn("Failed to save flick sound preference to localStorage.", {
        error: error instanceof Error ? error.message : String(error),
      });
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
