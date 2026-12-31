import { z } from "zod";

/**
 * Target number of triaged concept cards for the daily study goal.
 */
export const DAILY_GOAL_CARDS = 5;

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/**
 * Validates that a string is a real `YYYY-MM-DD` calendar date (rejecting e.g. `2026-02-30`).
 */
export function isValidLocalDateString(value: string): boolean {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

/**
 * Zod boundary schema validating local calendar date strings (`YYYY-MM-DD`).
 */
export const LocalDateSchema = z
  .string()
  .refine(isValidLocalDateString, "Expected a valid YYYY-MM-DD local date");

/**
 * Zod boundary schema validating persisted daily study streak payloads from `localStorage`.
 */
export const StreakStateSchema = z
  .object({
    lastActiveDate: LocalDateSchema.nullable(),
    todayCount: z.number().int().nonnegative(),
    streakDays: z.number().int().nonnegative(),
  })
  .refine(
    (state) =>
      state.lastActiveDate === null
        ? state.todayCount === 0 && state.streakDays === 0
        : state.todayCount >= 1 && state.streakDays >= 1,
    "Inconsistent streak state for lastActiveDate",
  );

/**
 * Persisted local-first study streak snapshot keyed to the learner's last active local calendar date.
 */
export type StreakState = z.infer<typeof StreakStateSchema>;

/**
 * Effective daily study goal and consecutive-day streak metrics resolved for a local calendar date.
 */
export interface DailyStreakSummary {
  todayCount: number;
  goalCards: number;
  streakDays: number;
  isGoalComplete: boolean;
  studiedToday: boolean;
}

/**
 * Default empty streak state used during SSR and when persisted data is absent or invalid.
 */
export const EMPTY_STREAK: StreakState = {
  lastActiveDate: null,
  todayCount: 0,
  streakDays: 0,
};

/**
 * Formats a `Date` as a local calendar date (`YYYY-MM-DD`) without UTC `toISOString()` rollover.
 */
export function getLocalDateString(date: Date = new Date()): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Computes the signed whole-day difference (`toDate - fromDate`) between two `YYYY-MM-DD` local dates.
 */
export function diffLocalCalendarDays(
  fromDate: string,
  toDate: string,
): number {
  const fromMatch = LOCAL_DATE_PATTERN.exec(fromDate);
  const toMatch = LOCAL_DATE_PATTERN.exec(toDate);
  if (!fromMatch || !toMatch) {
    return Number.NaN;
  }

  // Convert already-local (Y, M, D) tuples to UTC midnight so DST 23h/25h days never skew day math.
  const fromUtc = Date.UTC(
    Number(fromMatch[1]),
    Number(fromMatch[2]) - 1,
    Number(fromMatch[3]),
  );
  const toUtc = Date.UTC(
    Number(toMatch[1]),
    Number(toMatch[2]) - 1,
    Number(toMatch[3]),
  );

  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Resolves effective today count, configured daily goal completion, and active streak for `today`,
 * preserving yesterday's streak before today's first triage and resetting cleanly when the gap exceeds 1 local calendar day.
 */
export function resolveDailyStreak(
  state: StreakState,
  today?: string,
  goalCards: number = DAILY_GOAL_CARDS,
): DailyStreakSummary {
  // Guard non-positive or non-integer caller inputs back to the default daily target.
  const targetGoal =
    Number.isInteger(goalCards) && goalCards >= 1
      ? goalCards
      : DAILY_GOAL_CARDS;

  // Early-return for EMPTY_STREAK before reading the clock so SSR prerender stays deterministic
  // under Next.js cacheComponents without calling new Date() on the server.
  if (state.lastActiveDate === null) {
    return {
      todayCount: 0,
      goalCards: targetGoal,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    };
  }

  const currentDate = today ?? getLocalDateString();
  const gapDays = diffLocalCalendarDays(state.lastActiveDate, currentDate);

  if (gapDays === 0) {
    return {
      todayCount: state.todayCount,
      goalCards: targetGoal,
      streakDays: state.streakDays,
      isGoalComplete: state.todayCount >= targetGoal,
      studiedToday: state.todayCount > 0,
    };
  }

  if (gapDays === 1) {
    // Yesterday was active: surface the active streak before today's first triage.
    return {
      todayCount: 0,
      goalCards: targetGoal,
      streakDays: state.streakDays,
      isGoalComplete: false,
      studiedToday: false,
    };
  }

  // Gap > 1 local calendar day (or invalid backward clock drift): reset streak cleanly.
  return {
    todayCount: 0,
    goalCards: targetGoal,
    streakDays: 0,
    isGoalComplete: false,
    studiedToday: false,
  };
}

/**
 * Records a single card triage on `today`, incrementing today's count and advancing
 * or resetting the consecutive-day streak according to local calendar day boundaries.
 */
export function recordDailyTriage(
  state: StreakState,
  today: string = getLocalDateString(),
): StreakState {
  if (state.lastActiveDate === null) {
    return {
      lastActiveDate: today,
      todayCount: 1,
      streakDays: 1,
    };
  }

  const gapDays = diffLocalCalendarDays(state.lastActiveDate, today);

  if (gapDays === 0) {
    return {
      lastActiveDate: today,
      todayCount: state.todayCount + 1,
      streakDays: Math.max(state.streakDays, 1),
    };
  }

  if (gapDays === 1) {
    return {
      lastActiveDate: today,
      todayCount: 1,
      streakDays: state.streakDays + 1,
    };
  }

  // Gap > 1 local calendar day (or invalid backward clock drift): start a fresh 1-day streak.
  return {
    lastActiveDate: today,
    todayCount: 1,
    streakDays: 1,
  };
}
