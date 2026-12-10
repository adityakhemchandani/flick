import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DAILY_GOAL_CARDS,
  EMPTY_STREAK,
  STREAK_STORAGE_KEY,
  diffLocalCalendarDays,
  getLocalDateString,
  getServerStreakSnapshot,
  getStreakSnapshot,
  isValidLocalDateString,
  loadStreak,
  recordDailyTriage,
  resetStreakCache,
  resolveDailyStreak,
  saveStreak,
  subscribeStreak,
} from "@/lib/streak/storage";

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

describe("streak calendar helpers", () => {
  it("formats local calendar dates without UTC rollover and validates real calendar dates", () => {
    expect(getLocalDateString(new Date(2026, 4, 10, 23, 59, 59))).toBe(
      "2026-05-10",
    );
    expect(getLocalDateString(new Date(2026, 4, 11, 0, 0, 1))).toBe(
      "2026-05-11",
    );
    expect(getLocalDateString(new Date(2026, 0, 5, 12, 0, 0))).toBe(
      "2026-01-05",
    );

    expect(isValidLocalDateString("2026-05-10")).toBe(true);
    expect(isValidLocalDateString("2024-02-29")).toBe(true);
    expect(isValidLocalDateString("2025-02-29")).toBe(false);
    expect(isValidLocalDateString("2026-02-30")).toBe(false);
    expect(isValidLocalDateString("2026-13-01")).toBe(false);
    expect(isValidLocalDateString("not-a-date")).toBe(false);
  });

  it("computes exact local day differences across month, leap-year, DST, and year boundaries", () => {
    expect(diffLocalCalendarDays("2026-05-10", "2026-05-10")).toBe(0);
    expect(diffLocalCalendarDays("2026-05-10", "2026-05-11")).toBe(1);
    expect(diffLocalCalendarDays("2026-05-10", "2026-05-12")).toBe(2);
    expect(diffLocalCalendarDays("2024-02-28", "2024-02-29")).toBe(1);
    expect(diffLocalCalendarDays("2024-02-29", "2024-03-01")).toBe(1);
    expect(diffLocalCalendarDays("2025-02-28", "2025-03-01")).toBe(1);
    expect(diffLocalCalendarDays("2025-12-31", "2026-01-01")).toBe(1);
    // US spring-forward / fall-back DST dates still count as 1 exact calendar day
    expect(diffLocalCalendarDays("2026-03-08", "2026-03-09")).toBe(1);
    expect(diffLocalCalendarDays("2026-11-01", "2026-11-02")).toBe(1);
    expect(diffLocalCalendarDays("2026-05-12", "2026-05-10")).toBe(-2);
    expect(Number.isNaN(diffLocalCalendarDays("invalid", "2026-05-10"))).toBe(
      true,
    );
  });

  it("increments same-day triages, completes daily goal at 5 cards, and continues yesterday's streak", () => {
    expect(DAILY_GOAL_CARDS).toBe(5);
    expect(resolveDailyStreak(EMPTY_STREAK, "2026-05-10")).toEqual({
      todayCount: 0,
      goalCards: 5,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });

    // Same-day progression: 0 -> 1 -> ... -> 5 (goal met) -> 6
    let state = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
    expect(state).toEqual({
      lastActiveDate: "2026-05-10",
      todayCount: 1,
      streakDays: 1,
    });

    for (let i = 0; i < 4; i += 1) {
      state = recordDailyTriage(state, "2026-05-10");
    }
    expect(state).toEqual({
      lastActiveDate: "2026-05-10",
      todayCount: 5,
      streakDays: 1,
    });
    expect(resolveDailyStreak(state, "2026-05-10")).toEqual({
      todayCount: 5,
      goalCards: 5,
      streakDays: 1,
      isGoalComplete: true,
      studiedToday: true,
    });

    state = recordDailyTriage(state, "2026-05-10");
    expect(state.todayCount).toBe(6);
    expect(state.streakDays).toBe(1);

    // Next local calendar day BEFORE first triage: preserves 1-day streak with todayCount = 0
    expect(resolveDailyStreak(state, "2026-05-11")).toEqual({
      todayCount: 0,
      goalCards: 5,
      streakDays: 1,
      isGoalComplete: false,
      studiedToday: false,
    });

    // First triage on consecutive day increments streakDays to 2 and resets todayCount to 1
    const dayTwo = recordDailyTriage(state, "2026-05-11");
    expect(dayTwo).toEqual({
      lastActiveDate: "2026-05-11",
      todayCount: 1,
      streakDays: 2,
    });
    expect(resolveDailyStreak(dayTwo, "2026-05-11")).toEqual({
      todayCount: 1,
      goalCards: 5,
      streakDays: 2,
      isGoalComplete: false,
      studiedToday: true,
    });
  });

  it("resets streak cleanly when the gap exceeds 1 local calendar day or clock drifts backward", () => {
    const active = {
      lastActiveDate: "2026-05-10",
      todayCount: 4,
      streakDays: 7,
    };

    // Gap of 2 days (missed May 11) -> resolved streak resets to 0
    expect(resolveDailyStreak(active, "2026-05-12")).toEqual({
      todayCount: 0,
      goalCards: 5,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });

    // First triage after a >1-day gap starts fresh at 1-day streak
    expect(recordDailyTriage(active, "2026-05-12")).toEqual({
      lastActiveDate: "2026-05-12",
      todayCount: 1,
      streakDays: 1,
    });

    // Backward clock drift (stored future date) resets safely without negative counts
    expect(resolveDailyStreak(active, "2026-05-09")).toEqual({
      todayCount: 0,
      goalCards: 5,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });
    expect(recordDailyTriage(active, "2026-05-09")).toEqual({
      lastActiveDate: "2026-05-09",
      todayCount: 1,
      streakDays: 1,
    });
  });

  it("tracks default system-clock transitions across local midnight boundaries without UTC drift", () => {
    vi.useFakeTimers();
    try {
      // 23:59:59 local time on May 10 (already May 11 in UTC for negative UTC offsets)
      vi.setSystemTime(new Date(2026, 4, 10, 23, 59, 59));
      expect(getLocalDateString()).toBe("2026-05-10");

      const lateNight = recordDailyTriage(EMPTY_STREAK);
      expect(lateNight).toEqual({
        lastActiveDate: "2026-05-10",
        todayCount: 1,
        streakDays: 1,
      });
      expect(resolveDailyStreak(lateNight)).toMatchObject({
        todayCount: 1,
        streakDays: 1,
        studiedToday: true,
      });

      // 2 seconds later -> 00:00:01 local time on May 11
      vi.setSystemTime(new Date(2026, 4, 11, 0, 0, 1));
      expect(getLocalDateString()).toBe("2026-05-11");
      expect(resolveDailyStreak(lateNight)).toEqual({
        todayCount: 0,
        goalCards: 5,
        streakDays: 1,
        isGoalComplete: false,
        studiedToday: false,
      });

      const earlyMorning = recordDailyTriage(lateNight);
      expect(earlyMorning).toEqual({
        lastActiveDate: "2026-05-11",
        todayCount: 1,
        streakDays: 2,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("streak storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetStreakCache();
  });

  it("returns EMPTY_STREAK when nothing is stored and deterministic server snapshot", () => {
    expect(loadStreak()).toEqual(EMPTY_STREAK);
    expect(getServerStreakSnapshot()).toBe(EMPTY_STREAK);
    const first = getStreakSnapshot();
    expect(first).toEqual(EMPTY_STREAK);
    expect(getStreakSnapshot()).toBe(first);
  });

  it("persists and reloads valid streak state", () => {
    const state = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
    saveStreak(state);

    expect(loadStreak()).toEqual({
      lastActiveDate: "2026-05-10",
      todayCount: 1,
      streakDays: 1,
    });
    expect(getStreakSnapshot()).toBe(state);
  });

  it("resets safely on corrupt JSON, invalid dates, and inconsistent streak payloads", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      window.localStorage.setItem(STREAK_STORAGE_KEY, "{not-valid-json");
      expect(loadStreak()).toEqual(EMPTY_STREAK);

      window.localStorage.setItem(
        STREAK_STORAGE_KEY,
        JSON.stringify({
          lastActiveDate: "2026-02-30",
          todayCount: 2,
          streakDays: 1,
        }),
      );
      expect(loadStreak()).toEqual(EMPTY_STREAK);

      window.localStorage.setItem(
        STREAK_STORAGE_KEY,
        JSON.stringify({
          lastActiveDate: null,
          todayCount: 3,
          streakDays: 1,
        }),
      );
      expect(loadStreak()).toEqual(EMPTY_STREAK);

      window.localStorage.setItem(
        STREAK_STORAGE_KEY,
        JSON.stringify({
          lastActiveDate: "2026-05-10",
          todayCount: 0,
          streakDays: 2,
        }),
      );
      expect(loadStreak()).toEqual(EMPTY_STREAK);

      window.localStorage.setItem(
        STREAK_STORAGE_KEY,
        JSON.stringify({
          lastActiveDate: "2026-05-10",
          todayCount: 2,
          streakDays: 0,
        }),
      );
      expect(loadStreak()).toEqual(EMPTY_STREAK);

      window.localStorage.setItem(
        STREAK_STORAGE_KEY,
        JSON.stringify({
          lastActiveDate: "2026-05-10",
          todayCount: 1.5,
          streakDays: -1,
        }),
      );
      expect(loadStreak()).toEqual(EMPTY_STREAK);
      expect(warnSpy).toHaveBeenCalledTimes(6);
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
      const unsubA = subscribeStreak(listenerA);
      const unsubB = subscribeStreak(listenerB);
      expect(addSpy.mock.calls.filter(([t]) => t === "storage")).toHaveLength(1);
      expect(getStreakSnapshot()).toEqual(EMPTY_STREAK);

      const updated = {
        lastActiveDate: "2026-05-10",
        todayCount: 3,
        streakDays: 4,
      };
      const serialized = JSON.stringify(updated);
      window.localStorage.setItem(STREAK_STORAGE_KEY, serialized);
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: STREAK_STORAGE_KEY,
          newValue: serialized,
        }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);
      expect(getStreakSnapshot()).toEqual(updated);

      // Unrelated keys must not trigger notifications or invalidation
      window.dispatchEvent(
        new StorageEvent("storage", { key: "other.key", newValue: "ignored" }),
      );
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(1);

      unsubA();
      expect(
        removeSpy.mock.calls.filter(([t]) => t === "storage"),
      ).toHaveLength(0);

      // Full storage clear (`key === null`) resets snapshot to EMPTY_STREAK
      window.localStorage.clear();
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
      expect(listenerA).toHaveBeenCalledTimes(1);
      expect(listenerB).toHaveBeenCalledTimes(2);
      expect(getStreakSnapshot()).toEqual(EMPTY_STREAK);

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

  it("handles throwing getItem, setItem, and localStorage getter while preserving in-session state", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const listener = vi.fn();
    const unsubscribe = subscribeStreak(listener);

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
          expect(loadStreak()).toEqual(EMPTY_STREAK);
          expect(getStreakSnapshot()).toEqual(EMPTY_STREAK);

          const nextState = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
          saveStreak(nextState);
          expect(listener).toHaveBeenCalledTimes(1);
          expect(getStreakSnapshot()).toBe(nextState);
        },
      );

      resetStreakCache();
      withLocalStorage(
        {
          get() {
            throw new Error("SecurityError: localStorage access denied");
          },
          configurable: true,
        },
        () => {
          expect(getStreakSnapshot()).toEqual(EMPTY_STREAK);
          const nextState = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
          saveStreak(nextState);
          expect(listener).toHaveBeenCalledTimes(2);
          expect(getStreakSnapshot()).toBe(nextState);
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      unsubscribe();
      warnSpy.mockRestore();
    }
  });

  it("preserves in-session streak when localStorage is undefined or setItem throws before prior read / after storage event", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const initial = {
      lastActiveDate: "2026-05-10",
      todayCount: 1,
      streakDays: 2,
    };
    const serializedInitial = JSON.stringify(initial);

    try {
      withLocalStorage(
        { value: undefined, configurable: true, writable: true },
        () => {
          // Without prior getStreakSnapshot() read (cachedRaw === undefined):
          resetStreakCache();
          const immediateState = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
          saveStreak(immediateState);
          expect(getStreakSnapshot()).toBe(immediateState);

          // After a prior getStreakSnapshot() read (cachedRaw === null):
          resetStreakCache();
          expect(getStreakSnapshot()).toEqual(EMPTY_STREAK);
          const nextState = recordDailyTriage(EMPTY_STREAK, "2026-05-10");
          saveStreak(nextState);
          expect(getStreakSnapshot()).toBe(nextState);
        },
      );

      resetStreakCache();
      withMockStorage(
        {
          length: 1,
          getItem: (key: string) =>
            key === STREAK_STORAGE_KEY ? serializedInitial : null,
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
        },
        () => {
          // saveStreak before any getStreakSnapshot() aligns cachedRaw with existing storage
          const nextState = recordDailyTriage(initial, "2026-05-10");
          saveStreak(nextState);
          expect(getStreakSnapshot()).toBe(nextState);

          // Storage event clears cachedRaw -> subsequent failed saveStreak still preserves in-session state
          const listener = vi.fn();
          const unsubscribe = subscribeStreak(listener);
          window.dispatchEvent(
            new StorageEvent("storage", {
              key: STREAK_STORAGE_KEY,
              newValue: serializedInitial,
            }),
          );
          const thirdState = recordDailyTriage(nextState, "2026-05-10");
          saveStreak(thirdState);
          expect(getStreakSnapshot()).toBe(thirdState);
          unsubscribe();
        },
      );
      expect(warnSpy).toHaveBeenCalled();
    } finally {
      warnSpy.mockRestore();
    }
  });
});
