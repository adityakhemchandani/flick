"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  getServerStreakSnapshot,
  getStreakSnapshot,
  recordDailyTriage,
  resolveDailyStreak,
  saveStreak,
  subscribeStreak,
  type DailyStreakSummary,
  type StreakState,
} from "@/lib/streak/storage";

/**
 * Daily study streak state and mutation callbacks returned by `useStudyStreak`.
 */
export interface UseStudyStreakResult {
  dailyStreak: DailyStreakSummary;
  recordTriage: () => StreakState;
  restoreStreak: (previous: StreakState) => void;
}

/**
 * Subscribes to the local-first daily study streak store via `useSyncExternalStore`
 * and exposes actions to record card triages and restore snapshots on 1-step Undo.
 */
export function useStudyStreak(): UseStudyStreakResult {
  // useSyncExternalStore keeps SSR hydration deterministic (EMPTY_STREAK) and avoids
  // React 19 set-state-in-effect warnings when reading persisted localStorage data.
  const streak = useSyncExternalStore(
    subscribeStreak,
    getStreakSnapshot,
    getServerStreakSnapshot,
  );

  const dailyStreak = resolveDailyStreak(streak);

  const recordTriage = useCallback((): StreakState => {
    // Read the live snapshot so back-to-back triages within one render tick never reuse stale state.
    const previous = getStreakSnapshot();
    saveStreak(recordDailyTriage(previous));
    return previous;
  }, []);

  const restoreStreak = useCallback((previous: StreakState) => {
    saveStreak(previous);
  }, []);

  return {
    dailyStreak,
    recordTriage,
    restoreStreak,
  };
}
