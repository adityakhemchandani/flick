"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  clearCardSchedule,
  EMPTY_SRS,
  getServerSrsSnapshot,
  getSrsSnapshot,
  saveSrs,
  scheduleCardMastered,
  subscribeSrs,
  type SrsMap,
} from "@/lib/srs/schedule";

/**
 * Local-first spaced-repetition schedule state and triage/restore callbacks returned by `useReviewSchedule`.
 */
export interface UseReviewScheduleResult {
  srs: SrsMap;
  recordSrsTriage: (
    cardId: string,
    status: "mastered" | "review",
    isAlreadyMastered: boolean,
  ) => SrsMap;
  restoreSrs: (previous: SrsMap) => void;
  resetSrs: () => void;
}

/**
 * Subscribes to the local-first spaced-repetition schedule store (`flick.srs.v1`) via
 * `useSyncExternalStore` and exposes actions to schedule `Got it` intervals, clear schedules
 * on `Review again`, restore snapshots on 1-step `Undo`, and clear schedules on `Reset progress`.
 */
export function useReviewSchedule(): UseReviewScheduleResult {
  // useSyncExternalStore keeps SSR hydration deterministic (EMPTY_SRS) and avoids
  // React 19 set-state-in-effect warnings when reading persisted localStorage schedules.
  const srs = useSyncExternalStore(
    subscribeSrs,
    getSrsSnapshot,
    getServerSrsSnapshot,
  );

  const recordSrsTriage = useCallback(
    (
      cardId: string,
      status: "mastered" | "review",
      isAlreadyMastered: boolean,
    ): SrsMap => {
      // Read the live snapshot so back-to-back triages within one render tick never reuse stale state.
      const previous = getSrsSnapshot();
      const next =
        status === "mastered"
          ? scheduleCardMastered(previous, cardId, isAlreadyMastered)
          : clearCardSchedule(previous, cardId);
      saveSrs(next);
      return previous;
    },
    [],
  );

  const restoreSrs = useCallback((previous: SrsMap) => {
    saveSrs(previous);
  }, []);

  const resetSrs = useCallback(() => {
    saveSrs(EMPTY_SRS);
  }, []);

  return {
    srs,
    recordSrsTriage,
    restoreSrs,
    resetSrs,
  };
}
