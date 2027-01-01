import { z } from "zod";
import {
  diffLocalCalendarDays,
  getLocalDateString,
  LocalDateSchema,
} from "@/lib/streak/calendar";

/**
 * Leitner spaced-repetition intervals in local calendar days (`1d -> 3d -> 7d -> 14d -> 30d`).
 */
export const SRS_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;

/**
 * Allowed spaced-repetition interval duration in local calendar days.
 */
export type SrsIntervalDays = (typeof SRS_INTERVAL_DAYS)[number];

const MAX_SRS_STEP = SRS_INTERVAL_DAYS.length - 1;
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Zod boundary schema validating a single persisted spaced-repetition schedule entry.
 */
export const SrsEntrySchema = z.object({
  step: z.number().int().min(0).max(MAX_SRS_STEP),
  nextReviewDate: LocalDateSchema,
  lastReviewedDate: LocalDateSchema,
});

/**
 * Persisted spaced-repetition schedule metadata for one mastered concept card.
 */
export type SrsEntry = z.infer<typeof SrsEntrySchema>;

/**
 * Zod boundary schema validating persisted per-card SRS schedules from `localStorage`,
 * trimming keys and dropping empty or prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
 */
export const SrsMapSchema = z
  .record(z.string(), SrsEntrySchema)
  .transform((entries): Record<string, SrsEntry> => {
    const cleanEntries: Array<[string, SrsEntry]> = [];
    for (const [cardId, entry] of Object.entries(entries)) {
      const trimmedKey = cardId.trim();
      if (trimmedKey.length > 0 && !FORBIDDEN_KEYS.has(trimmedKey)) {
        cleanEntries.push([trimmedKey, entry]);
      }
    }
    return Object.fromEntries(cleanEntries);
  });

/**
 * Read-only map of concept card IDs to their persisted spaced-repetition schedule entries.
 */
export type SrsMap = Readonly<Record<string, SrsEntry>>;

/**
 * Deterministic empty SRS schedule map used during SSR and when persisted data is absent or invalid.
 */
export const EMPTY_SRS: SrsMap = Object.freeze({});

/**
 * Safely looks up an own SRS entry for `cardId`, ignoring inherited `Object.prototype` keys.
 */
export function getSrsEntry(srs: SrsMap, cardId: string): SrsEntry | undefined {
  return Object.prototype.hasOwnProperty.call(srs, cardId)
    ? srs[cardId]
    : undefined;
}

/**
 * Returns `true` when `srs` contains at least one own card schedule entry.
 */
export function hasSrsEntries(srs: SrsMap): boolean {
  if (srs === EMPTY_SRS) {
    return false;
  }
  for (const key in srs) {
    if (Object.prototype.hasOwnProperty.call(srs, key)) {
      return true;
    }
  }
  return false;
}

/**
 * Adds a whole number of calendar days to a `YYYY-MM-DD` local date using `Date.UTC`
 * so 23h/25h DST transitions never skew the resulting calendar date.
 */
export function addLocalCalendarDays(baseDate: string, days: number): string {
  const match = LOCAL_DATE_PATTERN.exec(baseDate);
  if (!match) {
    return baseDate;
  }

  // Compute day offsets in UTC midnight space so local DST boundaries cannot shift dates.
  const utc = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days),
  );
  const year = String(utc.getUTCFullYear()).padStart(4, "0");
  const month = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const day = String(utc.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Returns `true` when `cardId` has a persisted SRS entry whose `nextReviewDate` is on or before `today`.
 * Early-returns `false` before reading `new Date()` when `srs` is `EMPTY_SRS` or has no entry for `cardId`
 * so SSR prerendering under Next.js `cacheComponents` stays deterministic.
 */
export function isCardDue(
  srs: SrsMap,
  cardId: string,
  today?: string,
): boolean {
  if (srs === EMPTY_SRS) {
    return false;
  }

  const entry = getSrsEntry(srs, cardId);
  if (!entry) {
    return false;
  }

  const currentDate = today ?? getLocalDateString();
  return diffLocalCalendarDays(entry.nextReviewDate, currentDate) >= 0;
}

function resolveNextMasteryStep(
  srs: SrsMap,
  cardId: string,
  isAlreadyMastered: boolean,
  today?: string,
): number {
  if (!isAlreadyMastered) {
    return 0;
  }

  const entry = getSrsEntry(srs, cardId);
  if (!entry) {
    return 0;
  }

  // Only advance the Leitner step when the card is actually due; non-due re-confirmations
  // keep the current step to prevent same-day spam inflation.
  return isCardDue(srs, cardId, today)
    ? Math.min(entry.step + 1, MAX_SRS_STEP)
    : entry.step;
}

/**
 * Returns the next Leitner interval in days if `cardId` is marked `Got it` right now.
 * Early-returns `1` without calling `new Date()` when the card is unmastered or unscheduled.
 */
export function getNextMasteryIntervalDays(
  srs: SrsMap,
  cardId: string,
  isAlreadyMastered: boolean,
  today?: string,
): SrsIntervalDays {
  const nextStep = resolveNextMasteryStep(
    srs,
    cardId,
    isAlreadyMastered,
    today,
  );
  return SRS_INTERVAL_DAYS[nextStep];
}

/**
 * Computes the next `SrsMap` after marking `cardId` as `Got it`:
 * - Unscheduled or non-mastered (`review` / `unseen`) cards start at `step = 0` (`+1d`).
 * - Already-mastered due cards (`nextReviewDate <= today`) advance `step = Math.min(step + 1, 4)`.
 * - Non-due mastered cards keep their current `step` and reset `nextReviewDate` from `today`.
 */
export function scheduleCardMastered(
  srs: SrsMap,
  cardId: string,
  isAlreadyMastered: boolean,
  today: string = getLocalDateString(),
): SrsMap {
  const trimmedKey = cardId.trim();
  if (trimmedKey.length === 0 || FORBIDDEN_KEYS.has(trimmedKey)) {
    return srs;
  }

  const nextStep = resolveNextMasteryStep(
    srs,
    trimmedKey,
    isAlreadyMastered,
    today,
  );
  const intervalDays = SRS_INTERVAL_DAYS[nextStep];

  return {
    ...srs,
    [trimmedKey]: {
      step: nextStep,
      nextReviewDate: addLocalCalendarDays(today, intervalDays),
      lastReviewedDate: today,
    },
  };
}

/**
 * Removes any persisted spaced-repetition schedule for `cardId` (e.g., on `Review again`)
 * so the card returns cleanly to `Needs review` and restarts at `1d` when mastered again.
 */
export function clearCardSchedule(srs: SrsMap, cardId: string): SrsMap {
  const trimmedKey = cardId.trim();
  if (
    trimmedKey.length === 0 ||
    FORBIDDEN_KEYS.has(trimmedKey) ||
    !Object.prototype.hasOwnProperty.call(srs, trimmedKey)
  ) {
    return srs;
  }

  const remainingEntries = Object.entries(srs).filter(
    ([key]) => key !== trimmedKey,
  );
  return remainingEntries.length === 0
    ? EMPTY_SRS
    : Object.fromEntries(remainingEntries);
}
