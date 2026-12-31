"use client";

import { useCallback, useSyncExternalStore } from "react";
import { playSound } from "@/lib/sound";
import {
  getDailyGoalSnapshot,
  getServerDailyGoalSnapshot,
  saveDailyGoal,
  subscribeDailyGoal,
  type DailyGoalTarget,
} from "@/lib/streak/goal";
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
 * Daily study streak state, configurable daily goal target, and mutation callbacks returned by `useStudyStreak`.
 */
export interface UseStudyStreakResult {
  dailyStreak: DailyStreakSummary;
  dailyGoal: DailyGoalTarget;
  handleDailyGoalChange: (goal: DailyGoalTarget) => void;
  recordTriage: () => StreakState;
  restoreStreak: (previous: StreakState) => void;
}

/**
 * Subscribes to the local-first daily study streak and daily goal stores via `useSyncExternalStore`
 * and exposes actions to update the daily target, record card triages, and restore snapshots on 1-step Undo.
 */
export function useStudyStreak(): UseStudyStreakResult {
  // useSyncExternalStore keeps SSR hydration deterministic (EMPTY_STREAK / 5-card goal) and avoids
  // React 19 set-state-in-effect warnings when reading persisted localStorage data.
  const streak = useSyncExternalStore(
    subscribeStreak,
    getStreakSnapshot,
    getServerStreakSnapshot,
  );
  const dailyGoal = useSyncExternalStore(
    subscribeDailyGoal,
    getDailyGoalSnapshot,
    getServerDailyGoalSnapshot,
  );

  const dailyStreak = resolveDailyStreak(streak, undefined, dailyGoal);

  const handleDailyGoalChange = useCallback((nextGoal: DailyGoalTarget) => {
    // Skip redundant persistence and SFX when the selected daily goal is already active.
    if (getDailyGoalSnapshot() === nextGoal) {
      return;
    }
    saveDailyGoal(nextGoal);
    playSound("tick");
  }, []);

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
    dailyGoal,
    handleDailyGoalChange,
    recordTriage,
    restoreStreak,
  };
}
