import { z } from "zod";

/**
 * Versioned `localStorage` key storing persisted per-card personal study notes.
 */
export const NOTES_STORAGE_KEY = "flick.notes.v1";

/**
 * Maximum allowed character length for a single trimmed personal study note.
 */
export const MAX_NOTE_LENGTH = 500;

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Zod schema validating a single trimmed study note within the 500-character limit.
 */
export const CardNoteSchema = z.string().trim().max(MAX_NOTE_LENGTH);

/**
 * Zod boundary schema validating persisted per-card notes from `localStorage`,
 * trimming values, enforcing the 500-character cap, and dropping blank entries.
 */
export const NotesMapSchema = z
  .record(z.string(), CardNoteSchema)
  .transform((entries): Record<string, string> => {
    const cleanEntries: Array<[string, string]> = [];
    for (const [cardId, note] of Object.entries(entries)) {
      const trimmedKey = cardId.trim();
      if (
        trimmedKey.length > 0 &&
        note.length > 0 &&
        !FORBIDDEN_KEYS.has(trimmedKey)
      ) {
        cleanEntries.push([trimmedKey, note]);
      }
    }
    return Object.fromEntries(cleanEntries);
  });

/**
 * Map of concept card IDs to trimmed, non-empty personal study notes.
 */
export type NotesMap = Readonly<Record<string, string>>;

/**
 * Deterministic empty notes map used during SSR and when persisted data is absent or invalid.
 */
export const EMPTY_NOTES: NotesMap = Object.freeze({});

/**
 * Loads personal study notes from `localStorage`, falling back to `EMPTY_NOTES`
 * on SSR or when stored data is missing, malformed, or fails Zod validation.
 */
export function loadNotes(): NotesMap {
  if (typeof window === "undefined") {
    return EMPTY_NOTES;
  }

  try {
    // Optional chaining guards against Node 25 jsdom stubs where window.localStorage may be incomplete.
    const raw = window.localStorage?.getItem(NOTES_STORAGE_KEY);
    if (!raw) {
      return EMPTY_NOTES;
    }
    const parsed: unknown = JSON.parse(raw);
    const result = NotesMapSchema.safeParse(parsed);
    if (!result.success) {
      console.warn("Invalid flick notes payload in localStorage; resetting.", {
        issues: result.error.issues.length,
      });
      return EMPTY_NOTES;
    }
    return Object.keys(result.data).length === 0 ? EMPTY_NOTES : result.data;
  } catch (error) {
    console.warn("Failed to read flick notes from localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return EMPTY_NOTES;
  }
}

const listeners = new Set<() => void>();
// Cache the last raw string and parsed object so useSyncExternalStore receives a
// referentially stable snapshot and never enters an infinite re-render loop.
let cachedRaw: string | null | undefined;
let cachedSnapshot: NotesMap = EMPTY_NOTES;

/**
 * Returns the deterministic server-safe initial notes snapshot for SSR/hydration.
 */
export function getServerNotesSnapshot(): NotesMap {
  return EMPTY_NOTES;
}

/**
 * Returns a referentially stable notes snapshot for `useSyncExternalStore`.
 */
export function getNotesSnapshot(): NotesMap {
  if (typeof window === "undefined") {
    return EMPTY_NOTES;
  }

  try {
    // Guard both window.localStorage access and getItem so restricted browser
    // contexts (e.g., SecurityError in sandboxed iframes) fall back without crashing.
    const raw = window.localStorage?.getItem(NOTES_STORAGE_KEY) ?? null;
    if (raw === cachedRaw) {
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = loadNotes();
    return cachedSnapshot;
  } catch (error) {
    console.warn("Failed to read flick notes snapshot.", {
      error: error instanceof Error ? error.message : String(error),
    });
    return cachedSnapshot;
  }
}

function handleStorageEvent(event: StorageEvent): void {
  // `event.key === null` fires when another tab calls `localStorage.clear()`.
  if (event.key !== NOTES_STORAGE_KEY && event.key !== null) {
    return;
  }

  cachedRaw = undefined;

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Subscribes to personal note updates (both in-tab mutations and cross-tab `storage` events).
 */
export function subscribeNotes(listener: () => void): () => void {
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
 * Persists a full notes map to `localStorage` and notifies subscribers, keeping
 * the in-memory snapshot updated even when storage is unavailable or writes fail.
 */
export function saveNotes(state: NotesMap): void {
  if (typeof window === "undefined") {
    return;
  }

  // Update the in-memory snapshot before attempting persistence so quota or
  // security errors never drop in-session note edits.
  cachedSnapshot = state;

  try {
    const serialized = JSON.stringify(state);
    const storage = window.localStorage;
    if (storage) {
      storage.setItem(NOTES_STORAGE_KEY, serialized);
      // Only align cachedRaw after persistence succeeds so storage errors
      // keep cachedRaw synced with what localStorage actually holds.
      cachedRaw = serialized;
    } else if (cachedRaw === undefined) {
      // Match the null raw value getNotesSnapshot() reads when localStorage is unavailable.
      cachedRaw = null;
    }
  } catch (error) {
    console.warn("Failed to save flick notes to localStorage.", {
      error: error instanceof Error ? error.message : String(error),
    });
    // If saveNotes runs before the first getNotesSnapshot() (or after a storage event)
    // and setItem fails while getItem succeeds, align cachedRaw with storage so the next
    // snapshot keeps cachedSnapshot.
    if (cachedRaw === undefined) {
      try {
        cachedRaw = window.localStorage?.getItem(NOTES_STORAGE_KEY) ?? null;
      } catch {
        // Leave cachedRaw undefined; getNotesSnapshot catches getItem and returns cachedSnapshot.
      }
    }
  }

  for (const listener of listeners) {
    listener();
  }
}

/**
 * Trims and saves a personal note for `cardId` (capped at `MAX_NOTE_LENGTH` characters).
 * Passing a blank string removes any existing note for `cardId`.
 */
export function saveCardNote(cardId: string, rawNote: string): NotesMap {
  const trimmedKey = cardId.trim();
  const current = getNotesSnapshot();
  if (trimmedKey.length === 0 || FORBIDDEN_KEYS.has(trimmedKey)) {
    return current;
  }

  const normalizedNote = rawNote.trim().slice(0, MAX_NOTE_LENGTH).trim();
  if (normalizedNote.length === 0) {
    return clearCardNote(trimmedKey);
  }

  if (
    Object.prototype.hasOwnProperty.call(current, trimmedKey) &&
    current[trimmedKey] === normalizedNote
  ) {
    return current;
  }

  const next: NotesMap = { ...current, [trimmedKey]: normalizedNote };
  saveNotes(next);
  return next;
}

/**
 * Removes any saved personal note for `cardId` and persists the updated map.
 */
export function clearCardNote(cardId: string): NotesMap {
  const trimmedKey = cardId.trim();
  const current = getNotesSnapshot();
  if (
    trimmedKey.length === 0 ||
    FORBIDDEN_KEYS.has(trimmedKey) ||
    !Object.prototype.hasOwnProperty.call(current, trimmedKey)
  ) {
    return current;
  }

  const remainingEntries = Object.entries(current).filter(
    ([key]) => key !== trimmedKey,
  );
  const next: NotesMap =
    remainingEntries.length === 0
      ? EMPTY_NOTES
      : Object.fromEntries(remainingEntries);
  saveNotes(next);
  return next;
}

/**
 * Resets the internal notes snapshot cache (useful for isolated tests).
 */
export function resetNotesCache(): void {
  cachedRaw = undefined;
  cachedSnapshot = EMPTY_NOTES;
}
