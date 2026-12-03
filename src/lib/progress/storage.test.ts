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

describe("progress storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
  });

  it("returns EMPTY_PROGRESS when nothing is stored and on server snapshot", () => {
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    expect(getServerProgressSnapshot()).toBe(EMPTY_PROGRESS);
    const first = getProgressSnapshot();
    const second = getProgressSnapshot();
    expect(first).toEqual(EMPTY_PROGRESS);
    expect(second).toBe(first);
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
      new StorageEvent("storage", {
        key: PROGRESS_STORAGE_KEY,
        newValue: serialized,
      }),
    );

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getProgressSnapshot()).toEqual(updated);

    // Unrelated storage keys should not trigger cache invalidation or notifications.
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: "other.key",
        newValue: "ignored",
      }),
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

  it("handles throwing getItem and setItem gracefully while preserving in-session state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    const throwingStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        throw new Error("SecurityError: getItem blocked");
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError: setItem failed");
      },
    };

    // Replace window.localStorage via Object.defineProperty (LESSONS.md #13) for Node 20/22/25 parity.
    Object.defineProperty(window, "localStorage", {
      value: throwingStorage,
      configurable: true,
      writable: true,
    });

    try {
      expect(() => loadProgress()).not.toThrow();
      expect(loadProgress()).toEqual(EMPTY_PROGRESS);

      expect(() => getProgressSnapshot()).not.toThrow();
      expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

      const nextState = markCardStatus(EMPTY_PROGRESS, "card-3", "mastered");
      expect(() => saveProgress(nextState)).not.toThrow();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(getProgressSnapshot()).toBe(nextState);
      expect(warnSpy).toHaveBeenCalledTimes(6);
    } finally {
      unsubscribe();
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });

  it("handles throwing window.localStorage getter (sandboxed contexts) without crashing", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );

    Object.defineProperty(window, "localStorage", {
      get() {
        throw new Error("SecurityError: localStorage access denied");
      },
      configurable: true,
    });

    try {
      expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

      const nextState = toggleBookmark(EMPTY_PROGRESS, "card-4");
      expect(() => saveProgress(nextState)).not.toThrow();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(getProgressSnapshot()).toBe(nextState);
      expect(warnSpy).toHaveBeenCalledTimes(3);
    } finally {
      unsubscribe();
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session snapshot when setItem throws QuotaExceededError while getItem still succeeds", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeProgress(listener);

    // Prime cachedRaw to match the underlying empty storage, mirroring mounted useSyncExternalStore.
    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);

    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    const readOnlyStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        return null;
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    Object.defineProperty(window, "localStorage", {
      value: readOnlyStorage,
      configurable: true,
      writable: true,
    });

    try {
      const nextState = markCardStatus(EMPTY_PROGRESS, "card-5", "mastered");
      expect(() => saveProgress(nextState)).not.toThrow();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(getProgressSnapshot()).toBe(nextState);
      expect(warnSpy).toHaveBeenCalledTimes(1);

      resetProgressCache();
      expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
    } finally {
      unsubscribe();
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });

  it("handles undefined window.localStorage and schema-invalid payloads safely", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ masteredIds: [123], reviewIds: [], bookmarkedIds: [] }),
    );

    expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    Object.defineProperty(window, "localStorage", {
      value: undefined,
      configurable: true,
      writable: true,
    });

    try {
      resetProgressCache();
      expect(getProgressSnapshot()).toEqual(EMPTY_PROGRESS);
      const nextState = toggleBookmark(EMPTY_PROGRESS, "card-6");
      expect(() => saveProgress(nextState)).not.toThrow();
      expect(getProgressSnapshot()).toBe(nextState);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });

  it("retains newer in-session snapshot over prior persisted data when setItem throws", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const initial = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    const serializedInitial = JSON.stringify(initial);
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, serializedInitial);

    // Prime cachedRaw to the previously persisted value.
    expect(getProgressSnapshot()).toEqual(initial);

    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    const quotaFullStorage: Storage = {
      get length() {
        return 1;
      },
      clear() {},
      getItem(key: string) {
        return key === PROGRESS_STORAGE_KEY ? serializedInitial : null;
      },
      key() {
        return PROGRESS_STORAGE_KEY;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    Object.defineProperty(window, "localStorage", {
      value: quotaFullStorage,
      configurable: true,
      writable: true,
    });

    try {
      const nextState = markCardStatus(initial, "card-2", "review");
      saveProgress(nextState);
      // cachedRaw stayed aligned with serializedInitial, so getProgressSnapshot returns in-session nextState.
      expect(getProgressSnapshot()).toBe(nextState);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });
});
