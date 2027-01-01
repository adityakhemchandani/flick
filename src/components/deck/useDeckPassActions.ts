"use client";

import { useCallback } from "react";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import { EMPTY_PROGRESS, saveProgress } from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import { EMPTY_SRS, saveSrs } from "@/lib/srs/schedule";
import type {
  PassSize,
  SessionCompleteReason,
  StatusFilter,
} from "./constants";
import type { CardJumpTarget } from "./filterDeckCards";
import type { DeckFilterPatch } from "./useDeckFilters";

/**
 * Inputs for coordinating filter changes, missed-card replay, pass restarts, shuffles,
 * progress resets, and Quick Search card jumps.
 */
export interface UseDeckPassActionsOptions {
  weakestTopic: Topic | null;
  canStudyWeakestTopic: boolean;
  actionableMissedCardIds: readonly string[];
  sessionCompleteReason: SessionCompleteReason | null;
  setSelectedTopic: (topic: Topic | "all") => void;
  setSelectedDifficulty: (difficulty: Difficulty | "all") => void;
  toggleStatusFilter: (next: StatusFilter) => void;
  setPassSize: (size: PassSize) => void;
  setRetryCardIds: (ids: readonly string[] | null) => void;
  applyFilters: (patch: DeckFilterPatch) => void;
  clearFilters: () => void;
  shuffleFilteredOrder: () => boolean;
  resolveJump: (
    cardId: string,
    isSessionComplete: boolean,
  ) => CardJumpTarget | null;
  resetSession: () => void;
  clearSessionState: () => void;
  resetCardView: (index?: number) => void;
  clearUndoSnapshot: () => void;
  dismissBackupNotice: () => void;
}

/**
 * Encapsulates filter/pass transitions (topic, difficulty, queue, sprint size, missed-card retry,
 * shuffle, weakest topic, review queue, progress reset, and Quick Search card jumps) with
 * consistent session/card-view resets and `"tick"` SFX feedback.
 */
export function useDeckPassActions({
  weakestTopic,
  canStudyWeakestTopic,
  actionableMissedCardIds,
  sessionCompleteReason,
  setSelectedTopic,
  setSelectedDifficulty,
  toggleStatusFilter,
  setPassSize,
  setRetryCardIds,
  applyFilters,
  clearFilters,
  shuffleFilteredOrder,
  resolveJump,
  resetSession,
  clearSessionState,
  resetCardView,
  clearUndoSnapshot,
  dismissBackupNotice,
}: UseDeckPassActionsOptions) {
  const restartPass = useCallback(() => {
    resetSession();
    resetCardView();
  }, [resetCardView, resetSession]);

  const handleTopicChange = (topic: Topic | "all") => {
    setRetryCardIds(null);
    setSelectedTopic(topic);
    restartPass();
  };

  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setRetryCardIds(null);
    setSelectedDifficulty(difficulty);
    restartPass();
  };

  const handleStatusFilter = (next: StatusFilter) => {
    setRetryCardIds(null);
    toggleStatusFilter(next);
    restartPass();
  };

  const handlePassSizeChange = (nextSize: PassSize) => {
    setRetryCardIds(null);
    setPassSize(nextSize);
    restartPass();
  };

  const handleResetFilters = useCallback(() => {
    clearFilters();
    restartPass();
  }, [clearFilters, restartPass]);

  const handleResetProgress = useCallback(() => {
    // Clear card progress (mastery, review, bookmarks) and SRS schedules; preserve daily streak,
    // daily goal, notes, blind recall, sound, and theme preferences.
    saveProgress(EMPTY_PROGRESS);
    saveSrs(EMPTY_SRS);
    clearUndoSnapshot();
    dismissBackupNotice();
    clearFilters();
    restartPass();
    playSound("tick");
  }, [clearFilters, clearUndoSnapshot, dismissBackupNotice, restartPass]);

  const handleStudyReviewQueue = useCallback(() => {
    // Clear topic/difficulty/retry narrowing so every card in progress.reviewIds is immediately reachable.
    applyFilters({
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "review",
      retryCardIds: null,
    });
    restartPass();
    playSound("tick");
  }, [applyFilters, restartPass]);

  const handleStudyDueQueue = useCallback(() => {
    // Clear topic/difficulty/retry narrowing so every mastered card due today is immediately reachable.
    applyFilters({
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "due",
      retryCardIds: null,
    });
    restartPass();
    playSound("tick");
  }, [applyFilters, restartPass]);

  const handleStudyWeakestTopic = useCallback(() => {
    if (!weakestTopic || !canStudyWeakestTopic) return;
    // Reset difficulty, queue, and retry filters so every card in the weakest topic is immediately reachable.
    applyFilters({
      selectedTopic: weakestTopic,
      selectedDifficulty: "all",
      statusFilter: "all",
      retryCardIds: null,
    });
    restartPass();
    playSound("tick");
  }, [applyFilters, canStudyWeakestTopic, restartPass, weakestTopic]);

  const handleStudyAgain = useCallback(() => {
    // Restart unlocks sprintCardIds so the next sprint draws freshly against updated progress.
    restartPass();
    playSound("tick");
  }, [restartPass]);

  const handleRetryMissed = useCallback(() => {
    if (actionableMissedCardIds.length === 0) return;
    // Scope the fresh pass strictly to the cards marked "review" in the just-completed pass,
    // clearing queue-isolating filters (e.g. unseen/mastered) and sprint caps so every missed card is reachable.
    applyFilters({
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "all",
      passSize: "all",
      sprintCardIds: null,
      retryCardIds: actionableMissedCardIds,
    });
    restartPass();
    playSound("tick");
  }, [actionableMissedCardIds, applyFilters, restartPass]);

  const handleShufflePass = useCallback(() => {
    if (!shuffleFilteredOrder()) return;
    // Start a fresh pass over the shuffled filtered cards so stale triage or completion state is cleared.
    clearSessionState();
    resetCardView();
    playSound("tick");
  }, [clearSessionState, resetCardView, shuffleFilteredOrder]);

  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const target = resolveJump(cardId, sessionCompleteReason !== null);
      if (!target) return;
      if (target.resetFilters) {
        // Reset active filters, retry subset, and sprint size only when the target card is excluded from the current view.
        clearFilters();
        resetSession();
      } else if (sessionCompleteReason) {
        // Jumping out of a completed session unlocks the sprint slice and clears stale triage counts.
        resetSession();
      }
      resetCardView(target.index);
      playSound("tick");
    },
    [
      clearFilters,
      resetCardView,
      resetSession,
      resolveJump,
      sessionCompleteReason,
    ],
  );

  return {
    restartPass,
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handlePassSizeChange,
    handleResetFilters,
    handleResetProgress,
    handleStudyReviewQueue,
    handleStudyDueQueue,
    handleStudyWeakestTopic,
    handleStudyAgain,
    handleRetryMissed,
    handleShufflePass,
    handleJumpToCard,
  };
}
