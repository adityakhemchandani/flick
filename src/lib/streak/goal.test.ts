import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAILY_GOAL_CARDS,
  EMPTY_STREAK,
  recordDailyTriage,
  resolveDailyStreak,
} from "@/lib/streak/calendar";
import {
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
} from "@/lib/streak/goal";
import * as streakStorage from "@/lib/streak/storage";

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
    if (original) {
      Object.defineProperty(window, "localStorage", original);
    }
  }
}

function createMockStorage(overrides: Partial<Storage>): Storage {
  return {
    length: 0,
    clear() {},
    getItem() {
      return null;
    },
    key() {
      return null;
    },
    removeItem() {},
    setItem() {},
    ...overrides,
  };
}

describe("daily goal preference storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetDailyGoalCache();
  });

  it("defaults to 5 when localStorage is empty and on server snapshot", () => {
    expect(DAILY_GOAL_TARGETS).toEqual([3, 5, 10, 15]);
    expect(DEFAULT_DAILY_GOAL).toBe(DAILY_GOAL_CARDS);
    expect(DEFAULT_DAILY_GOAL).toBe(5);
    expect(loadDailyGoal()).toBe(5);
    expect(getDailyGoalSnapshot()).toBe(5);
    expect(getServerDailyGoalSnapshot()).toBe(5);
  });

  it("persists and reloads all supported daily goal targets (3, 5, 10, 15)", () => {
    for (const target of DAILY_GOAL_TARGETS) {
      saveDailyGoal(target);
      expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe(
        String(target),
      );
      expect(loadDailyGoal()).toBe(target);
      expect(getDailyGoalSnapshot()).toBe(target);
    }
  });

  it("falls back safely to 5 on invalid stored values and rejects invalid writes", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalidInputs = ["0", "7", "05", "5.0", " 5 ", "5e0", "true", "{}", ""];

    try {
      for (const invalid of invalidInputs) {
        resetDailyGoalCache();
        window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, invalid);
        expect(loadDailyGoal()).toBe(5);
        expect(getDailyGoalSnapshot()).toBe(5);
        // Cached snapshot read reuses cached value without re-warning.
        expect(getDailyGoalSnapshot()).toBe(5);
      }
      expect(warnSpy).toHaveBeenCalledTimes(invalidInputs.length * 2);

      // Runtime invalid write is ignored and leaves persisted snapshot unchanged.
      saveDailyGoal(10);
      const listener = vi.fn();
      const unsubscribe = subscribeDailyGoal(listener);
      // Intentional runtime-boundary cast: DailyGoalTarget excludes 7 at compile time, so cast to exercise the Zod guard.
      saveDailyGoal(7 as unknown as DailyGoalTarget);
      expect(getDailyGoalSnapshot()).toBe(10);
      expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("10");
      expect(listener).not.toHaveBeenCalled();
      unsubscribe();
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
      const unsubA = subscribeDailyGoal(listenerA);
      const unsubB = subscribeDailyGoal(listenerB);
      expect(
        addSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(1);
      expect(getDailyGoalSnapshot()).toBe(5);

      window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "15");
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: DAILY_GOAL_STORAGE_KEY,
          newValue: "15",
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getDailyGoalSnapshot()).toBe(15);

      // Unrelated keys are ignored.
      window.dispatchEvent(
        new StorageEvent("storage", { key: "other.key", newValue: "3" }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);

      unsubA();
      expect(
        removeSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(0);

      // Full storage clear (key === null) resets snapshot to default 5.
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(2);
      expect(getDailyGoalSnapshot()).toBe(5);

      // Cross-tab invalid storage write invalidates cached snapshot and falls back safely to 5.
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      try {
        saveDailyGoal(15);
        expect(getDailyGoalSnapshot()).toBe(15);
        window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "99");
        window.dispatchEvent(
          new StorageEvent("storage", {
            key: DAILY_GOAL_STORAGE_KEY,
            newValue: "99",
          }),
        );
        expect(getDailyGoalSnapshot()).toBe(5);
        expect(warnSpy).toHaveBeenCalledTimes(1);
      } finally {
        warnSpy.mockRestore();
      }

      // Unsubscribing the final listener detaches the shared window listener once.
      unsubB();
      unsubB();
      expect(
        removeSpy.mock.calls.filter(([type]) => type === "storage"),
      ).toHaveLength(1);
    } finally {
      addSpy.mockRestore();
      removeSpy.mockRestore();
    }
  });

  it("handles throwing getItem, setItem, and localStorage getter while preserving in-session state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeDailyGoal(listener);

    try {
      const throwingStorage = createMockStorage({
        getItem() {
          throw new Error("SecurityError: getItem blocked");
        },
        setItem() {
          throw new Error("QuotaExceededError: setItem blocked");
        },
      });
      withLocalStorage(
        { value: throwingStorage, configurable: true, writable: true },
        () => {
          expect(loadDailyGoal()).toBe(5);
          expect(getDailyGoalSnapshot()).toBe(5);
          saveDailyGoal(10);
          expect(listener).toHaveBeenCalledTimes(1);
          expect(getDailyGoalSnapshot()).toBe(10);
        },
      );

      resetDailyGoalCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage denied");
          },
          configurable: true,
        },
        () => {
          expect(getDailyGoalSnapshot()).toBe(5);
          saveDailyGoal(3);
          expect(listener).toHaveBeenCalledTimes(2);
          expect(getDailyGoalSnapshot()).toBe(3);
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session daily goal when localStorage is undefined or setItem throws before prior read / after storage event", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    try {
      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          // Without a prior getDailyGoalSnapshot() read (cachedRaw === undefined):
          resetDailyGoalCache();
          saveDailyGoal(15);
          expect(getDailyGoalSnapshot()).toBe(15);

          // After a prior getDailyGoalSnapshot() read (cachedRaw === null):
          resetDailyGoalCache();
          expect(getDailyGoalSnapshot()).toBe(5);
          saveDailyGoal(3);
          expect(getDailyGoalSnapshot()).toBe(3);
        },
      );

      resetDailyGoalCache();
      const readOnlyStorage = createMockStorage({
        length: 1,
        getItem(key: string) {
          return key === DAILY_GOAL_STORAGE_KEY ? "5" : null;
        },
        key() {
          return DAILY_GOAL_STORAGE_KEY;
        },
        setItem() {
          throw new Error("QuotaExceededError");
        },
      });

      withLocalStorage(
        { value: readOnlyStorage, configurable: true, writable: true },
        () => {
          // Before any prior getDailyGoalSnapshot() call (cachedRaw === undefined):
          saveDailyGoal(10);
          expect(getDailyGoalSnapshot()).toBe(10);

          // After a cross-tab storage event resets cachedRaw to undefined:
          const listener = vi.fn();
          const unsubscribe = subscribeDailyGoal(listener);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: DAILY_GOAL_STORAGE_KEY,
              newValue: "5",
            }),
          );
          saveDailyGoal(15);
          expect(getDailyGoalSnapshot()).toBe(15);
          unsubscribe();
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("handles server environments safely when window is undefined", () => {
    vi.stubGlobal("window", undefined);
    try {
      expect(loadDailyGoal()).toBe(5);
      expect(getDailyGoalSnapshot()).toBe(5);
      saveDailyGoal(10);
      expect(getDailyGoalSnapshot()).toBe(5);

      const unsubscribe = subscribeDailyGoal(() => {});
      expect(() => unsubscribe()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("validates DailyGoalTargetSchema boundaries and re-exports daily goal helpers from streak/storage", () => {
    for (const valid of [3, 5, 10, 15]) {
      expect(DailyGoalTargetSchema.safeParse(valid)).toEqual({
        success: true,
        data: valid,
      });
    }

    for (const invalid of [0, 4, 5.5, -5, "5", null, undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(DailyGoalTargetSchema.safeParse(invalid).success).toBe(false);
    }

    expect(streakStorage.DAILY_GOAL_STORAGE_KEY).toBe(DAILY_GOAL_STORAGE_KEY);
    expect(streakStorage.DAILY_GOAL_TARGETS).toBe(DAILY_GOAL_TARGETS);
    expect(streakStorage.DEFAULT_DAILY_GOAL).toBe(DEFAULT_DAILY_GOAL);
    expect(streakStorage.DailyGoalTargetSchema).toBe(DailyGoalTargetSchema);
    expect(streakStorage.loadDailyGoal).toBe(loadDailyGoal);
    expect(streakStorage.saveDailyGoal).toBe(saveDailyGoal);
    expect(streakStorage.getDailyGoalSnapshot).toBe(getDailyGoalSnapshot);
    expect(streakStorage.getServerDailyGoalSnapshot).toBe(
      getServerDailyGoalSnapshot,
    );
    expect(streakStorage.subscribeDailyGoal).toBe(subscribeDailyGoal);
    expect(streakStorage.resetDailyGoalCache).toBe(resetDailyGoalCache);
  });
});

describe("resolveDailyStreak with configurable goalCards", () => {
  it("evaluates goalCards and isGoalComplete dynamically without mutating persisted streak state", () => {
    expect(resolveDailyStreak(EMPTY_STREAK, undefined, 10)).toEqual({
      todayCount: 0,
      goalCards: 10,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });

    let state = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
    state = recordDailyTriage(state, "2026-05-10");
    state = recordDailyTriage(state, "2026-05-10");
    const snapshotBefore = { ...state };

    // 3 cards today completes a 3-card goal but not a 5-card or 10-card goal.
    expect(resolveDailyStreak(state, "2026-05-10", 3)).toEqual({
      todayCount: 3,
      goalCards: 3,
      streakDays: 1,
      isGoalComplete: true,
      studiedToday: true,
    });
    expect(resolveDailyStreak(state, "2026-05-10", 5)).toEqual({
      todayCount: 3,
      goalCards: 5,
      streakDays: 1,
      isGoalComplete: false,
      studiedToday: true,
    });
    expect(resolveDailyStreak(state, "2026-05-10", 15)).toEqual({
      todayCount: 3,
      goalCards: 15,
      streakDays: 1,
      isGoalComplete: false,
      studiedToday: true,
    });
    // Historical streak state is never mutated by changing goalCards.
    expect(state).toEqual(snapshotBefore);

    // Next day before first triage preserves streakDays and uses custom goalCards.
    expect(resolveDailyStreak(state, "2026-05-11", 10)).toEqual({
      todayCount: 0,
      goalCards: 10,
      streakDays: 1,
      isGoalComplete: false,
      studiedToday: false,
    });

    // Stale gap (> 1 day) resets streakDays while honoring custom goalCards.
    expect(resolveDailyStreak(state, "2026-05-13", 3)).toEqual({
      todayCount: 0,
      goalCards: 3,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });

    // Invalid goalCards values safely fall back to DAILY_GOAL_CARDS (5).
    expect(resolveDailyStreak(state, "2026-05-10", 0).goalCards).toBe(5);
    expect(resolveDailyStreak(state, "2026-05-10", -3).goalCards).toBe(5);
    expect(resolveDailyStreak(state, "2026-05-10", 2.5).goalCards).toBe(5);
    expect(resolveDailyStreak(state, "2026-05-10", Number.NaN).goalCards).toBe(
      5,
    );
    expect(
      resolveDailyStreak(state, "2026-05-10", Number.POSITIVE_INFINITY)
        .goalCards,
    ).toBe(5);

    // Overflow todayCount (> 10) completes 10-card goal while remaining incomplete against 15-card goal.
    let twelveCards = state;
    for (let i = 0; i < 9; i += 1) {
      twelveCards = recordDailyTriage(twelveCards, "2026-05-10");
    }
    expect(resolveDailyStreak(twelveCards, "2026-05-10", 10)).toMatchObject({
      todayCount: 12,
      goalCards: 10,
      isGoalComplete: true,
    });
    expect(resolveDailyStreak(twelveCards, "2026-05-10", 15)).toMatchObject({
      todayCount: 12,
      goalCards: 15,
      isGoalComplete: false,
    });
  });
});
