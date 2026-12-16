import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_NOTES,
  MAX_NOTE_LENGTH,
  NOTES_STORAGE_KEY,
  NotesMapSchema,
  clearCardNote,
  getNotesSnapshot,
  getServerNotesSnapshot,
  loadNotes,
  resetNotesCache,
  saveCardNote,
  saveNotes,
  subscribeNotes,
} from "@/lib/notes/storage";

// Replace window.localStorage via Object.defineProperty (LESSONS.md #13) for Node 20/22/25 parity.
function withLocalStorage(
  descriptor: PropertyDescriptor,
  run: () => void,
): void {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", descriptor);
  try {
    run();
  } finally {
    if (original) Object.defineProperty(window, "localStorage", original);
  }
}

function withMockStorage(
  overrides: Partial<Storage>,
  run: () => void,
): void {
  const storage: Storage = {
    length: 0,
    clear() {},
    getItem: () => null,
    key: () => null,
    removeItem() {},
    setItem() {},
    ...overrides,
  };
  withLocalStorage({ value: storage, configurable: true, writable: true }, run);
}

describe("notes storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetNotesCache();
  });

  it("returns EMPTY_NOTES when nothing is stored and on server snapshot", () => {
    expect(loadNotes()).toBe(EMPTY_NOTES);
    expect(getServerNotesSnapshot()).toBe(EMPTY_NOTES);
    const first = getNotesSnapshot();
    expect(first).toBe(EMPTY_NOTES);
    expect(getNotesSnapshot()).toBe(first);
  });

  it("validates, trims, drops blank entries/keys, and rejects over-limit payloads via NotesMapSchema", () => {
    const parsed = NotesMapSchema.parse({
      "  card-1  ": "  Think of retry safety  ",
      "card-2": "   ",
      "   ": "orphan note",
    });
    expect(parsed).toEqual({ "card-1": "Think of retry safety" });

    // Exactly 500 characters (after trimming) passes; 501 fails
    expect(
      NotesMapSchema.safeParse({
        "card-1": `  ${"a".repeat(MAX_NOTE_LENGTH)}  `,
      }).success,
    ).toBe(true);
    expect(
      NotesMapSchema.safeParse({
        "card-1": "a".repeat(MAX_NOTE_LENGTH + 1),
      }).success,
    ).toBe(false);
    expect(NotesMapSchema.safeParse({ "card-1": 42 }).success).toBe(false);
    expect(NotesMapSchema.safeParse(["card-1"]).success).toBe(false);
  });

  it("saves, updates, clamps to 500 chars, drops blank notes, and clears notes in localStorage", () => {
    const saved = saveCardNote("card-web", "  PUT replaces the full resource  ");
    expect(saved).toEqual({ "card-web": "PUT replaces the full resource" });
    expect(getNotesSnapshot()).toBe(saved);
    expect(loadNotes()).toEqual({ "card-web": "PUT replaces the full resource" });

    // Saving identical trimmed content is a referential no-op
    expect(saveCardNote("card-web", "PUT replaces the full resource")).toBe(
      saved,
    );

    // Programmatic save exceeding 500 characters clamps safely to MAX_NOTE_LENGTH
    const longNote = "x".repeat(MAX_NOTE_LENGTH + 25);
    const clamped = saveCardNote("card-db", longNote);
    expect(clamped["card-db"]).toHaveLength(MAX_NOTE_LENGTH);

    // Saving blank text deletes the note for that card while preserving others
    const afterBlank = saveCardNote("card-web", "   \n  ");
    expect(afterBlank).toEqual({ "card-db": "x".repeat(MAX_NOTE_LENGTH) });

    // Saving blank text for a card without an existing note is a referential no-op
    expect(saveCardNote("nonexistent", "   ")).toBe(afterBlank);

    // Leading/trailing whitespace outside the 500-char body is trimmed before clamping
    const paddedMax = saveCardNote(
      "card-padded",
      `   ${"y".repeat(MAX_NOTE_LENGTH)}   `,
    );
    expect(paddedMax["card-padded"]).toBe("y".repeat(MAX_NOTE_LENGTH));
    const afterPaddedClear = clearCardNote("card-padded");

    // Clearing a missing or invalid key is a no-op
    expect(clearCardNote("nonexistent")).toBe(afterPaddedClear);
    expect(clearCardNote("   ")).toBe(afterPaddedClear);
    expect(saveCardNote("   ", "ignored")).toBe(afterPaddedClear);

    // Forbidden prototype-pollution keys are ignored by schema and mutators
    expect(
      NotesMapSchema.parse(
        JSON.parse(
          '{"__proto__":"evil","constructor":"evil","prototype":"evil","card-ok":"safe"}',
        ),
      ),
    ).toEqual({ "card-ok": "safe" });
    expect(saveCardNote("__proto__", "evil")).toBe(afterPaddedClear);
    expect(saveCardNote("constructor", "evil")).toBe(afterPaddedClear);
    expect(clearCardNote("prototype")).toBe(afterPaddedClear);

    // Clearing the final note restores EMPTY_NOTES and persists "{}"
    const emptied = clearCardNote("card-db");
    expect(emptied).toBe(EMPTY_NOTES);
    expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe("{}");
    expect(loadNotes()).toBe(EMPTY_NOTES);
  });

  it("resets safely on corrupt JSON or schema-invalid localStorage payloads", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      window.localStorage.setItem(NOTES_STORAGE_KEY, "{not-valid-json");
      expect(loadNotes()).toBe(EMPTY_NOTES);

      window.localStorage.setItem(
        NOTES_STORAGE_KEY,
        JSON.stringify({ "card-1": "a".repeat(MAX_NOTE_LENGTH + 1) }),
      );
      expect(loadNotes()).toBe(EMPTY_NOTES);

      window.localStorage.setItem(
        NOTES_STORAGE_KEY,
        JSON.stringify({ "card-1": 123 }),
      );
      expect(loadNotes()).toBe(EMPTY_NOTES);

      expect(warnSpy).toHaveBeenCalledTimes(3);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("notifies subscribers and invalidates cache on cross-tab storage events with a single shared listener", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const listenerA = vi.fn();
    const listenerB = vi.fn();

    try {
      const unsubA = subscribeNotes(listenerA);
      const unsubB = subscribeNotes(listenerB);
      expect(addSpy.mock.calls.filter(([t]) => t === "storage")).toHaveLength(
        1,
      );
      expect(getNotesSnapshot()).toBe(EMPTY_NOTES);

      const updated = { "card-db": "MVCC avoids reader/writer locks" };
      const serialized = JSON.stringify(updated);
      window.localStorage.setItem(NOTES_STORAGE_KEY, serialized);
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: NOTES_STORAGE_KEY,
          newValue: serialized,
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getNotesSnapshot()).toEqual(updated);

      // Unrelated keys do not invalidate or notify
      window.dispatchEvent(
        new StorageEvent("storage", { key: "other.key", newValue: "ignored" }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);

      unsubA();
      expect(
        removeSpy.mock.calls.filter(([t]) => t === "storage"),
      ).toHaveLength(0);

      // Full localStorage.clear() (`key === null`) invalidates cached snapshot
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(2);
      expect(getNotesSnapshot()).toBe(EMPTY_NOTES);

      unsubB();
      unsubB();
      expect(
        removeSpy.mock.calls.filter(([t]) => t === "storage"),
      ).toHaveLength(1);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });

  it("preserves in-session snapshots when localStorage throws or is undefined (LESSONS.md #13 & #17)", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeNotes(listener);

    try {
      // Throwing getItem + setItem
      withMockStorage(
        {
          getItem: () => {
            throw new Error("SecurityError: getItem blocked");
          },
          setItem: () => {
            throw new Error("QuotaExceededError: setItem failed");
          },
        },
        () => {
          expect(loadNotes()).toBe(EMPTY_NOTES);
          expect(getNotesSnapshot()).toBe(EMPTY_NOTES);
          const next = saveCardNote("card-1", "Keep in memory");
          expect(listener).toHaveBeenCalledTimes(1);
          expect(getNotesSnapshot()).toBe(next);
        },
      );

      // Throwing localStorage getter
      resetNotesCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          expect(getNotesSnapshot()).toBe(EMPTY_NOTES);
          const next = saveCardNote("card-2", "In-memory note");
          expect(listener).toHaveBeenCalledTimes(2);
          expect(getNotesSnapshot()).toBe(next);
        },
      );

      // setItem throws before any prior snapshot read AND after a storage event
      resetNotesCache();
      const persisted = { "card-initial": "Stored earlier" };
      const serializedPersisted = JSON.stringify(persisted);
      withMockStorage(
        {
          length: 1,
          getItem: (key: string) =>
            key === NOTES_STORAGE_KEY ? serializedPersisted : null,
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
        () => {
          const direct = { "card-direct": "Direct write before read" };
          saveNotes(direct);
          expect(getNotesSnapshot()).toBe(direct);

          window.dispatchEvent(
            new StorageEvent("storage", {
              key: NOTES_STORAGE_KEY,
              newValue: serializedPersisted,
            }),
          );
          const afterEvent = { "card-after": "Survives storage event failure" };
          saveNotes(afterEvent);
          expect(getNotesSnapshot()).toBe(afterEvent);
        },
      );

      // Undefined window.localStorage (both before and after snapshot read)
      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          resetNotesCache();
          const immediate = { "card-u1": "No storage yet" };
          saveNotes(immediate);
          expect(getNotesSnapshot()).toBe(immediate);

          resetNotesCache();
          expect(getNotesSnapshot()).toBe(EMPTY_NOTES);
          const afterRead = saveCardNote("card-u2", "After null read");
          expect(getNotesSnapshot()).toBe(afterRead);
        },
      );

      expect(warnSpy).toHaveBeenCalled();
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });
});
