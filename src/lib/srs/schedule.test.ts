import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addLocalCalendarDays,
  clearCardSchedule,
  EMPTY_SRS,
  getNextMasteryIntervalDays,
  getServerSrsSnapshot,
  getSrsSnapshot,
  isCardDue,
  loadSrs,
  resetSrsCache,
  saveSrs,
  scheduleCardMastered,
  SRS_INTERVAL_DAYS,
  SRS_STORAGE_KEY,
  SrsEntrySchema,
  SrsMapSchema,
  subscribeSrs,
  type SrsMap,
} from "./schedule";

function withMockedLocalStorage(
  stub: Partial<Storage> | undefined,
  run: () => void,
) {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");
  try {
    Object.defineProperty(window, "localStorage", {
      value: stub,
      configurable: true,
      writable: true,
    });
    run();
  } finally {
    if (original) {
      Object.defineProperty(window, "localStorage", original);
    }
  }
}

describe("SRS spaced-repetition scheduling and storage (flick.srs.v1)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSrsCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes expanding Leitner intervals [1, 3, 7, 14, 30] and validates Zod schemas", () => {
    expect(SRS_INTERVAL_DAYS).toEqual([1, 3, 7, 14, 30]);

    expect(
      SrsEntrySchema.safeParse({
        step: 2,
        nextReviewDate: "2026-04-12",
        lastReviewedDate: "2026-04-05",
      }).success,
    ).toBe(true);

    // Rejects invalid step bounds, non-integer steps, and impossible calendar dates.
    expect(
      SrsEntrySchema.safeParse({
        step: -1,
        nextReviewDate: "2026-04-12",
        lastReviewedDate: "2026-04-05",
      }).success,
    ).toBe(false);
    expect(
      SrsEntrySchema.safeParse({
        step: 5,
        nextReviewDate: "2026-04-12",
        lastReviewedDate: "2026-04-05",
      }).success,
    ).toBe(false);
    expect(
      SrsEntrySchema.safeParse({
        step: 1.5,
        nextReviewDate: "2026-04-12",
        lastReviewedDate: "2026-04-05",
      }).success,
    ).toBe(false);
    expect(
      SrsEntrySchema.safeParse({
        step: 0,
        nextReviewDate: "2026-02-30",
        lastReviewedDate: "2026-02-28",
      }).success,
    ).toBe(false);

    // Strips blank and prototype-pollution keys while trimming valid card IDs.
    const rawMap = JSON.parse(
      '{"  card-a  ":{"step":0,"nextReviewDate":"2026-04-02","lastReviewedDate":"2026-04-01"},"   ":{"step":0,"nextReviewDate":"2026-04-02","lastReviewedDate":"2026-04-01"},"__proto__":{"step":0,"nextReviewDate":"2026-04-02","lastReviewedDate":"2026-04-01"},"constructor":{"step":0,"nextReviewDate":"2026-04-02","lastReviewedDate":"2026-04-01"},"prototype":{"step":0,"nextReviewDate":"2026-04-02","lastReviewedDate":"2026-04-01"}}',
    ) as unknown;
    const parsed = SrsMapSchema.parse(rawMap);
    expect(Object.keys(parsed)).toEqual(["card-a"]);
    expect(Object.prototype.hasOwnProperty.call(parsed, "constructor")).toBe(
      false,
    );
    expect(Object.prototype.hasOwnProperty.call(parsed, "prototype")).toBe(
      false,
    );
  });

  it("performs DST-safe UTC calendar date arithmetic across month, year, and leap-year boundaries", () => {
    expect(addLocalCalendarDays("2024-02-28", 1)).toBe("2024-02-29");
    expect(addLocalCalendarDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addLocalCalendarDays("2026-12-31", 1)).toBe("2027-01-01");
    // Spring-forward / fall-back DST windows still advance by exact calendar days.
    expect(addLocalCalendarDays("2026-03-07", 3)).toBe("2026-03-10");
    expect(addLocalCalendarDays("2026-11-01", 30)).toBe("2026-12-01");
  });

  it("early-returns false in isCardDue and 1d in getNextMasteryIntervalDays for EMPTY_SRS without reading Date", () => {
    const dateSpy = vi.spyOn(globalThis, "Date");
    expect(isCardDue(EMPTY_SRS, "card-a")).toBe(false);
    expect(getNextMasteryIntervalDays(EMPTY_SRS, "card-a", false)).toBe(1);
    expect(getNextMasteryIntervalDays(EMPTY_SRS, "card-a", true)).toBe(1);
    expect(dateSpy).not.toHaveBeenCalled();

    // Prototype keys never match as due cards.
    const srs: SrsMap = {
      "card-a": {
        step: 0,
        nextReviewDate: "2026-04-02",
        lastReviewedDate: "2026-04-01",
      },
    };
    expect(isCardDue(srs, "toString", "2026-04-02")).toBe(false);
    expect(isCardDue(srs, "constructor", "2026-04-02")).toBe(false);
    expect(isCardDue(srs, "card-a", "2026-04-01")).toBe(false);
    expect(isCardDue(srs, "card-a", "2026-04-02")).toBe(true);
    expect(isCardDue(srs, "card-a", "2026-04-10")).toBe(true);
  });

  it("implements pure Leitner scheduling rules (1d -> 3d -> 7d -> 14d -> 30d cap, same-day non-inflation, and Review again reset)", () => {
    // 1. Unscheduled / unseen card -> step 0 (+1d).
    expect(getNextMasteryIntervalDays(EMPTY_SRS, "card-a", false, "2026-04-01")).toBe(1);
    let srs = scheduleCardMastered(EMPTY_SRS, "card-a", false, "2026-04-01");
    expect(srs["card-a"]).toEqual({
      step: 0,
      nextReviewDate: "2026-04-02",
      lastReviewedDate: "2026-04-01",
    });

    // 2. Non-due mastered card same-day re-confirmation preserves step 0 (no spam inflation).
    expect(getNextMasteryIntervalDays(srs, "card-a", true, "2026-04-01")).toBe(1);
    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-01");
    expect(srs["card-a"]).toEqual({
      step: 0,
      nextReviewDate: "2026-04-02",
      lastReviewedDate: "2026-04-01",
    });

    // 3. Due on 2026-04-02 -> step 1 (+3d -> 2026-04-05).
    expect(getNextMasteryIntervalDays(srs, "card-a", true, "2026-04-02")).toBe(3);
    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-02");
    expect(srs["card-a"]).toEqual({
      step: 1,
      nextReviewDate: "2026-04-05",
      lastReviewedDate: "2026-04-02",
    });

    // 4. Non-due mastered card re-confirmed early on 2026-04-03 preserves step 1 and resets +3d from today.
    expect(getNextMasteryIntervalDays(srs, "card-a", true, "2026-04-03")).toBe(3);
    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-03");
    expect(srs["card-a"]).toEqual({
      step: 1,
      nextReviewDate: "2026-04-06",
      lastReviewedDate: "2026-04-03",
    });

    // 5. Advance through remaining intervals: 7d -> 14d -> 30d -> 30d cap.
    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-06");
    expect(srs["card-a"]).toEqual({
      step: 2,
      nextReviewDate: "2026-04-13",
      lastReviewedDate: "2026-04-06",
    });

    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-13");
    expect(srs["card-a"]).toEqual({
      step: 3,
      nextReviewDate: "2026-04-27",
      lastReviewedDate: "2026-04-13",
    });

    srs = scheduleCardMastered(srs, "card-a", true, "2026-04-27");
    expect(srs["card-a"]).toEqual({
      step: 4,
      nextReviewDate: "2026-05-27",
      lastReviewedDate: "2026-04-27",
    });

    expect(getNextMasteryIntervalDays(srs, "card-a", true, "2026-06-01")).toBe(30);
    srs = scheduleCardMastered(srs, "card-a", true, "2026-06-01");
    expect(srs["card-a"]).toEqual({
      step: 4,
      nextReviewDate: "2026-07-01",
      lastReviewedDate: "2026-06-01",
    });

    // 6. Marking Review again removes the SRS entry; re-mastering restarts at step 0 (+1d).
    const cleared = clearCardSchedule(srs, "card-a");
    expect(cleared).toBe(EMPTY_SRS);
    const restarted = scheduleCardMastered(cleared, "card-a", false, "2026-06-02");
    expect(restarted["card-a"]).toEqual({
      step: 0,
      nextReviewDate: "2026-06-03",
      lastReviewedDate: "2026-06-02",
    });
  });

  it("persists to localStorage, falls back safely on invalid/throwing storage, and obeys LESSONS #17", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(getServerSrsSnapshot()).toBe(EMPTY_SRS);
    expect(loadSrs()).toBe(EMPTY_SRS);

    const payload: SrsMap = {
      "card-a": {
        step: 1,
        nextReviewDate: "2026-04-05",
        lastReviewedDate: "2026-04-02",
      },
    };
    saveSrs(payload);
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe(
      JSON.stringify(payload),
    );
    expect(getSrsSnapshot()).toBe(payload);

    // Invalid JSON or invalid Zod schema resets cleanly to EMPTY_SRS.
    window.localStorage.setItem(SRS_STORAGE_KEY, "{bad-json");
    resetSrsCache();
    expect(loadSrs()).toBe(EMPTY_SRS);
    expect(warnSpy).toHaveBeenCalled();

    window.localStorage.setItem(
      SRS_STORAGE_KEY,
      JSON.stringify({ "card-a": { step: 99, nextReviewDate: "bad", lastReviewedDate: "bad" } }),
    );
    resetSrsCache();
    expect(loadSrs()).toBe(EMPTY_SRS);

    // LESSONS #17: saveSrs before first snapshot when setItem throws keeps in-memory snapshot.
    resetSrsCache();
    withMockedLocalStorage(
      {
        getItem: () => null,
        setItem: () => {
          throw new DOMException("QuotaExceededError");
        },
      },
      () => {
        saveSrs(payload);
        expect(getSrsSnapshot()).toEqual(payload);
      },
    );

    // When localStorage is absent, saveSrs still retains in-memory snapshot.
    resetSrsCache();
    withMockedLocalStorage(undefined, () => {
      saveSrs(payload);
      expect(getSrsSnapshot()).toEqual(payload);
    });
  });

  it("shares a single window storage listener across subscribers and reacts to cross-tab updates", () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");

    const listenerA = vi.fn();
    const listenerB = vi.fn();
    const unsubA = subscribeSrs(listenerA);
    const unsubB = subscribeSrs(listenerB);

    const storageAdds = addSpy.mock.calls.filter(([type]) => type === "storage");
    expect(storageAdds).toHaveLength(1);

    // Unrelated key is ignored.
    window.dispatchEvent(new StorageEvent("storage", { key: "other.key" }));
    expect(listenerA).not.toHaveBeenCalled();
    expect(listenerB).not.toHaveBeenCalled();

    // Target key invalidates cache and notifies both subscribers once.
    const nextPayload: SrsMap = {
      "card-b": {
        step: 2,
        nextReviewDate: "2026-04-12",
        lastReviewedDate: "2026-04-05",
      },
    };
    window.localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(nextPayload));
    window.dispatchEvent(new StorageEvent("storage", { key: SRS_STORAGE_KEY }));
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledTimes(1);
    expect(getSrsSnapshot()).toEqual(nextPayload);

    // `key === null` (`localStorage.clear()`) invalidates cache as well.
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    expect(listenerA).toHaveBeenCalledTimes(2);
    expect(getSrsSnapshot()).toBe(EMPTY_SRS);

    unsubA();
    expect(
      removeSpy.mock.calls.filter(([type]) => type === "storage"),
    ).toHaveLength(0);
    unsubB();
    expect(
      removeSpy.mock.calls.filter(([type]) => type === "storage"),
    ).toHaveLength(1);
  });
});
