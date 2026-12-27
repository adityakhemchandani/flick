"use client";

import { useCallback } from "react";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import { playSound } from "@/lib/sound";
import type { PassSize, SessionCompleteReason, StatusFilter } from "./constants";
import type { CardJumpTarget } from "./filterDeckCards";
import type { DeckFilterPatch } from "./useDeckFilters";

/**
 * Dependencies required to coordinate filter changes, pass restarts, shuffles, and Quick Search jumps.
 */
export interface UseDeckPassActionsOptions {
  weakestTopic: Topic | null;
  canStudyWeakestTopic: boolean;
  sessionCompleteReason: SessionCompleteReason | null;
  setSelectedTopic: (topic: Topic | "all") => void;
  setSelectedDifficulty: (difficulty: Difficulty | "all") => void;
  setPassSize: (size: PassSize) => void;
  toggleStatusFilter: (next: StatusFilter) => void;
  applyFilters: (patch: DeckFilterPatch) => void;
  clearFilters: () => void;
  shuffleFilteredOrder: () => boolean;
  resolveJump: (cardId: string, isSessionComplete: boolean) => CardJumpTarget | null;
  resetSession: () => void;
  clearSessionState: () => void;
  resetCardView: (index?: number) => void;
}

/**
 * Encapsulates user-initiated filter transitions, study-pass restarts, priority-preserving
 * shuffles, and Quick Search card jumps for `useConceptDeck`.
 */
export function useDeckPassActions({
  weakestTopic,
  canStudyWeakestTopic,
  sessionCompleteReason,
  setSelectedTopic,
  setSelectedDifficulty,
  setPassSize,
  toggleStatusFilter,
  applyFilters,
  clearFilters,
  shuffleFilteredOrder,
  resolveJump,
  resetSession,
  clearSessionState,
  resetCardView,
}: UseDeckPassActionsOptions) {
  const restartPass = useCallback(() => {
    resetSession();
    resetCardView();
  }, [resetCardView, resetSession]);

  const handleTopicChange = useCallback(
    (topic: Topic | "all") => {
      setSelectedTopic(topic);
      restartPass();
    },
    [restartPass, setSelectedTopic],
  );

  const handleDifficultyChange = useCallback(
    (difficulty: Difficulty | "all") => {
      setSelectedDifficulty(difficulty);
      restartPass();
    },
    [restartPass, setSelectedDifficulty],
  );

  const handleStatusFilter = useCallback(
    (next: StatusFilter) => {
      toggleStatusFilter(next);
      restartPass();
    },
    [restartPass, toggleStatusFilter],
  );

  const handlePassSizeChange = useCallback(
    (nextSize: PassSize) => {
      setPassSize(nextSize);
      restartPass();
    },
    [restartPass, setPassSize],
  );

  const handleResetFilters = useCallback(() => {
    clearFilters();
    restartPass();
  }, [clearFilters, restartPass]);

  const handleStudyReviewQueue = useCallback(() => {
    // Clear topic/difficulty narrowing so every card in progress.reviewIds is immediately reachable.
    applyFilters({
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "review",
    });
    restartPass();
    playSound("tick");
  }, [applyFilters, restartPass]);

  const handleStudyWeakestTopic = useCallback(() => {
    if (!weakestTopic || !canStudyWeakestTopic) return;
    // Reset difficulty and queue filters so every card in the weakest topic is immediately reachable.
    applyFilters({
      selectedTopic: weakestTopic,
      selectedDifficulty: "all",
      statusFilter: "all",
    });
    restartPass();
    playSound("tick");
  }, [applyFilters, canStudyWeakestTopic, restartPass, weakestTopic]);

  const handleStudyAgain = useCallback(() => {
    // Restart unlocks sprintCardIds so the next sprint draws freshly against updated progress.
    restartPass();
    playSound("tick");
  }, [restartPass]);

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
        // Reset active filters and sprint size only when the target card is excluded from the current view.
        clearFilters();
        resetSession();
      } else if (sessionCompleteReason) {
        // Jumping out of a completed session unlocks the sprint slice and clears stale triage counts.
        resetSession();
      }
      resetCardView(target.index);
      playSound("tick");
    },
    [clearFilters, resetCardView, resetSession, resolveJump, sessionCompleteReason],
  );

  return {
    restartPass,
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handlePassSizeChange,
    handleResetFilters,
    handleStudyReviewQueue,
    handleStudyWeakestTopic,
    handleStudyAgain,
    handleShufflePass,
    handleJumpToCard,
  };
}
