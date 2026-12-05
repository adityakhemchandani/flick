import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_PROGRESS,
  PROGRESS_STORAGE_KEY,
  getProgressSnapshot,
  getServerProgressSnapshot,
  loadProgress,
  markCardStatus,
  resetProgressCache,
  saveProgress,
  subscribeProgress,
  toggleBookmark,
} from "@/lib/progress/storage";

// Replace window.localStorage via Object.defineProperty (LESSONS.md #13) for Node 20/22/25 parity.
function withLocalStorage(descriptor: PropertyDescriptor, run: () => void): void {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  Object.defineProperty(window, "localStorage", descriptor);
  try {
    run();
  } finally {
    if (original) Object.defineProperty(window, "localStorage", original);
  }
}

function withMockStorage(overrides: Partial<Storage>, run: () => void): void {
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

describe("progress storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
  });

  it("returns EMPTY_PROGRESS when nothing is stored and on server snapshot", () => {
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    expect(getServerProgressSnapshot()).toBe(EMPTY_PROGRESS);
    const first = getProgressSnapshot();
    expect(first).toEqual(EMPTY_PROGRESS);
    expect(getProgressSnapshot()).toBe(first);
  });

  it("persists and reloads valid progress", () => {
    let state = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    state = toggleBookmark(state, "card-1");
    saveProgress(state);

    expect(loadProgress()).toEqual({
      masteredIds: ["card-1"],
      reviewIds: [],
      bookmarkedIds: ["card-1"],
    });
    expect(getProgressSnapshot()).toBe(state);
  });

  it("keeps mastered and review statuses mutually exclusive", () => {
    const mastered = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    expect(mastered.masteredIds).toEqual(["card-1"]);
    expect(mastered.reviewIds).toEqual([]);

    const review = markCardStatus(mastered, "card-1", "review");
    expect(review.masteredIds).toEqual([]);
    expect(review.reviewIds).toEqual(["card-1"]);
  });

  it("resets safely on corrupt localStorage JSON", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, "{not-valid-json");

    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    expect(warnSpy).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });

  it("notifies subscribers and invalidates cache on cross-tab storage events", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);
    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

    const updated = markCardStatus(EMPTY_PROGRESS, "card-2", "review");
    const serialized = JSON.stringify(updated);
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, serialized);
    window.dispatchEvent(
      new StorageEvent("storage", { key: PROGRESS_STORAGE_KEY, newValue: serialized }),
    );
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getProgressSnapshot()).toEqual(updated);

    // Unrelated storage keys should not trigger cache invalidation or notifications.
    window.dispatchEvent(
      new StorageEvent("storage", { key: "other.key", newValue: "ignored" }),
    );
    expect(listener).toHaveBeenCalledTimes(1);

    // Full storage clear (`key === null`) invalidates the cached snapshot.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

    unsubscribe();
    saveProgress(updated);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("handles throwing getItem, setItem, and localStorage getter while preserving in-session state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);

    try {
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
          expect(loadProgress()).toEqual(EMPTY_PROGRESS);
          expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

          const nextState = markCardStatus(EMPTY_PROGRESS, "card-3", "mastered");
          saveProgress(nextState);
          expect(listener).toHaveBeenCalledTimes(1);
          expect(getProgressSnapshot()).toBe(nextState);
        },
      );

      resetProgressCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage access denied");
          },
          configurable: true,
        },
        () => {
          expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
          const nextState = toggleBookmark(EMPTY_PROGRESS, "card-4");
          saveProgress(nextState);
          expect(listener).toHaveBeenCalledTimes(2);
          expect(getProgressSnapshot()).toBe(nextState);
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session snapshot when setItem throws QuotaExceededError over empty or populated storage", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);
    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

    try {
      withMockStorage(
        {
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
        () => {
          const nextState = markCardStatus(EMPTY_PROGRESS, "card-5", "mastered");
          saveProgress(nextState);
          expect(listener).toHaveBeenCalledTimes(1);
          expect(getProgressSnapshot()).toBe(nextState);

          resetProgressCache();
          expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
        },
      );

      const initial = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
      const serializedInitial = JSON.stringify(initial);
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, serializedInitial);
      expect(getProgressSnapshot()).toEqual(initial);

      withMockStorage(
        {
          length: 1,
          getItem: (key: string) =>
            key === PROGRESS_STORAGE_KEY ? serializedInitial : null,
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
        () => {
          const nextState = markCardStatus(initial, "card-2", "review");
          saveProgress(nextState);
          expect(getProgressSnapshot()).toBe(nextState);
        },
      );
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });

  it("handles undefined window.localStorage (with and without prior read) and schema-invalid payloads", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ masteredIds: [123], reviewIds: [], bookmarkedIds: [] }),
    );
    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

    try {
      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          // Without prior getProgressSnapshot() read (cachedRaw === undefined):
          resetProgressCache();
          const immediateState = markCardStatus(EMPTY_PROGRESS, "card-7", "mastered");
          saveProgress(immediateState);
          expect(getProgressSnapshot()).toBe(immediateState);

          // After a prior getProgressSnapshot() read (cachedRaw === null):
          resetProgressCache();
          expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
          const nextState = toggleBookmark(EMPTY_PROGRESS, "card-6");
          saveProgress(nextState);
          expect(getProgressSnapshot()).toBe(nextState);
        },
      );
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session progress when setItem throws before any prior snapshot read or after storage event", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const initial = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    const serializedInitial = JSON.stringify(initial);

    try {
      withMockStorage(
        {
          length: 1,
          getItem: (key: string) =>
            key === PROGRESS_STORAGE_KEY ? serializedInitial : null,
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
        () => {
          const nextState = markCardStatus(initial, "card-8", "review");
          saveProgress(nextState);
          expect(getProgressSnapshot()).toBe(nextState);

          const listener = vi.fn();
          const unsubscribe = subscribeProgress(listener);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: PROGRESS_STORAGE_KEY,
              newValue: serializedInitial,
            }),
          );
          const thirdState = toggleBookmark(nextState, "card-8");
          saveProgress(thirdState);
          expect(getProgressSnapshot()).toBe(thirdState);
          unsubscribe();
        },
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("uses a single shared window storage listener across multiple subscribers", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const listenerA = vi.fn();
    const listenerB = vi.fn();

    try {
      const unsubA = subscribeProgress(listenerA);
      const unsubB = subscribeProgress(listenerB);
      expect(addSpy.mock.calls.filter(([t]) => t === "storage")).toHaveLength(1);

      const updated = markCardStatus(EMPTY_PROGRESS, "card-9", "mastered");
      const serialized = JSON.stringify(updated);
      window.localStorage.setItem(PROGRESS_STORAGE_KEY, serialized);
      window.dispatchEvent(
        new StorageEvent("storage", { key: PROGRESS_STORAGE_KEY, newValue: serialized }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getProgressSnapshot()).toEqual(updated);

      unsubA();
      expect(removeSpy.mock.calls.filter(([t]) => t === "storage")).toHaveLength(0);

      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(2);
      expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

      unsubB();
      unsubB();
      expect(removeSpy.mock.calls.filter(([t]) => t === "storage")).toHaveLength(1);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });
});
