"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  parseProgressBackup, serializeProgressBackup, type ProgressBackupParseResult,
} from "@/lib/progress/backup";
import {
  EMPTY_PROGRESS, getProgressSnapshot, getServerProgressSnapshot,
  markCardStatus, saveProgress, subscribeProgress, toggleBookmark,
} from "@/lib/progress/storage";
import { getStreakSnapshot } from "@/lib/streak/storage";
import { playSound } from "@/lib/sound";
import type {
  SessionCompleteReason, SessionTriageMap, StatusFilter, UndoSnapshot,
} from "./constants";
import { resolveRestoredUndo } from "./filterDeckCards";
import { buildSessionSummary, resolveSessionTriageTransition } from "./sessionSummary";
import { useDeckCardView } from "./useDeckCardView";
import { useDeckFilters } from "./useDeckFilters";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";
import { useStudyStreak } from "./useStudyStreak";

/**
 * Optional quick-search overlay controls wired into the deck's global keyboard shortcuts.
 */
export interface UseConceptDeckOptions {
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
}

/**
 * Manages study deck filtering, localStorage progress sync, session triage summary,
 * pass shuffling, swipe motion values, 1-step undo snapshots, bookmarking, direct card jumping,
 * and global keyboard shortcuts.
 */
export function useConceptDeck(
  cards: readonly Card[],
  options: UseConceptDeckOptions = {},
) {
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [sessionTriage, setSessionTriage] = useState<SessionTriageMap>({});
  const [sessionCompleteReason, setSessionCompleteReason] =
    useState<SessionCompleteReason | null>(null);

  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19
  // set-state-in-effect warnings when reading persisted localStorage progress.
  const progress = useSyncExternalStore(
    subscribeProgress, getProgressSnapshot, getServerProgressSnapshot,
  );
  const { dailyStreak, recordTriage, restoreStreak } = useStudyStreak();

  const {
    sessionOrderIds, setSelectedTopic, setSelectedDifficulty, setSessionOrderIds,
    lockSessionOrder, shuffleFilteredOrder, resolveJump, toggleStatusFilter,
    applyFilters, clearFilters, ...filterState
  } = useDeckFilters(cards, progress);
  const {
    selectedTopic, selectedDifficulty, statusFilter, filteredCards,
    weakestTopic, canStudyWeakestTopic, canShuffle,
  } = filterState;

  const isSessionComplete = sessionCompleteReason !== null;
  const {
    safeIndex, activeCard, revealed, revealFocusSignal, dragX, nextCardScale,
    resetCardView, restoreCardView, handleStep, handleReveal,
  } = useDeckCardView(filteredCards, isSessionComplete);

  const resetSession = useCallback(() => {
    setSessionTriage({});
    setSessionCompleteReason(null);
    // Unlock session order so the new pass re-prioritizes cards from live progress.
    setSessionOrderIds(null);
  }, [setSessionOrderIds]);

  const restartPass = useCallback(() => {
    resetSession();
    resetCardView();
  }, [resetCardView, resetSession]);

  const handleTopicChange = (topic: Topic | "all") => {
    setSelectedTopic(topic);
    restartPass();
  };
  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setSelectedDifficulty(difficulty);
    restartPass();
  };
  const handleStatusFilter = (next: StatusFilter) => {
    toggleStatusFilter(next);
    restartPass();
  };

  const handleResetFilters = useCallback(() => {
    clearFilters();
    restartPass();
  }, [clearFilters, restartPass]);

  const handleResetProgress = useCallback(() => {
    // Clear only card progress (mastery, review, bookmarks); preserve daily streak, sound, and theme settings.
    saveProgress(EMPTY_PROGRESS);
    setUndoSnapshot(null);
    clearFilters();
    restartPass();
    playSound("tick");
  }, [clearFilters, restartPass]);

  const handleExportBackup = useCallback((): string => {
    // Read live store snapshots so exports right after a triage never capture stale state.
    const serialized = serializeProgressBackup(getProgressSnapshot(), getStreakSnapshot());
    playSound("tick");
    return serialized;
  }, []);

  const handleImportBackup = useCallback(
    (rawJson: string): ProgressBackupParseResult => {
      const result = parseProgressBackup(rawJson);
      if (!result.ok) return result;
      // Restore both stores and clear stale undo/session/card state cleanly without touching filters.
      saveProgress(result.data.progress);
      restoreStreak(result.data.streak);
      setUndoSnapshot(null);
      restartPass();
      playSound("tick");
      return result;
    },
    [restartPass, restoreStreak],
  );

  const handleStudyReviewQueue = useCallback(() => {
    // Clear topic/difficulty narrowing so every card in progress.reviewIds is immediately reachable.
    applyFilters({ selectedTopic: "all", selectedDifficulty: "all", statusFilter: "review" });
    restartPass();
    playSound("tick");
  }, [applyFilters, restartPass]);

  const handleStudyWeakestTopic = useCallback(() => {
    if (!weakestTopic || !canStudyWeakestTopic) return;
    // Reset difficulty and queue filters so every card in the weakest topic is immediately reachable.
    applyFilters({ selectedTopic: weakestTopic, selectedDifficulty: "all", statusFilter: "all" });
    restartPass();
    playSound("tick");
  }, [applyFilters, canStudyWeakestTopic, restartPass, weakestTopic]);

  const handleStudyAgain = useCallback(() => {
    restartPass();
    playSound("tick");
  }, [restartPass]);

  const handleShufflePass = useCallback(() => {
    if (!shuffleFilteredOrder()) return;
    // Start a fresh pass over the shuffled filtered cards so stale triage or completion state is cleared.
    setSessionTriage({});
    setSessionCompleteReason(null);
    resetCardView();
    playSound("tick");
  }, [resetCardView, shuffleFilteredOrder]);

  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const target = resolveJump(cardId, sessionCompleteReason !== null);
      if (!target) return;
      if (target.resetFilters) {
        // Reset active filters only when the target card is excluded from the current view.
        clearFilters();
        resetSession();
      } else if (sessionCompleteReason) {
        // Jumping out of a completed session starts a fresh pass so stale triage counts do not re-trigger completion.
        resetSession();
      }
      resetCardView(target.index);
      playSound("tick");
    },
    [clearFilters, resetCardView, resetSession, resolveJump, sessionCompleteReason],
  );

  const handleMark = useCallback(
    (status: "mastered" | "review") => {
      if (!activeCard) return;
      playSound(status === "mastered" ? "master" : "review");
      const previousStreak = recordTriage();
      // Snapshot triage sets, streak state, session order, and filter context (excluding
      // bookmarkedIds) so Undo restores triage and summary state without erasing later bookmarks.
      setUndoSnapshot({
        masteredIds: progress.masteredIds,
        reviewIds: progress.reviewIds,
        previousStreak,
        sessionTriage,
        sessionOrderIds,
        index: safeIndex,
        revealed,
        selectedTopic,
        selectedDifficulty,
        statusFilter,
      });
      lockSessionOrder();

      const transition = resolveSessionTriageTransition(
        filteredCards, activeCard.id, safeIndex, statusFilter, status, sessionTriage,
      );
      setSessionTriage(transition.nextSessionTriage);
      saveProgress(markCardStatus(progress, activeCard.id, status));

      if (transition.completeReason) {
        setSessionCompleteReason(transition.completeReason);
        resetCardView(transition.removedFromQueue ? transition.nextIndexAfterRemoval : 0);
        return;
      }
      if (transition.removedFromQueue) {
        // Triaging a card out of the active queue (mastering in review, reviewing in mastered,
        // or any triage in unseen) removes it immediately; clamp index in place so the next card is not skipped.
        resetCardView(transition.nextIndexAfterRemoval);
        return;
      }
      handleStep(1);
    },
    [
      activeCard, filteredCards, handleStep, lockSessionOrder, progress, recordTriage,
      resetCardView, revealed, safeIndex, selectedDifficulty, selectedTopic, sessionOrderIds,
      sessionTriage, statusFilter,
    ],
  );

  const handleBookmark = useCallback(() => {
    if (!activeCard) return;
    playSound("tick");
    const removedFromBookmarkedQueue =
      statusFilter === "bookmarked" &&
      progress.bookmarkedIds.includes(activeCard.id);

    saveProgress(toggleBookmark(progress, activeCard.id));

    // When unbookmarking shrinks the bookmarked view, clamp the index and reset card state
    // so the revealed explanation does not bleed onto the next card.
    if (removedFromBookmarkedQueue) {
      const nextLength = filteredCards.length - 1;
      resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
    }
  }, [activeCard, filteredCards.length, progress, resetCardView, safeIndex, statusFilter]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    playSound("tick");
    // Merge snapshot triage sets with live bookmarkedIds and clamp index for shrunk bookmark filters.
    const { restoredProgress, clampedIndex } = resolveRestoredUndo(
      cards, undoSnapshot, progress.bookmarkedIds,
    );

    saveProgress(restoredProgress);
    restoreStreak(undoSnapshot.previousStreak);
    applyFilters({
      selectedTopic: undoSnapshot.selectedTopic,
      selectedDifficulty: undoSnapshot.selectedDifficulty,
      statusFilter: undoSnapshot.statusFilter,
    });
    restoreCardView(clampedIndex, undoSnapshot.revealed);
    setSessionTriage(undoSnapshot.sessionTriage);
    setSessionOrderIds(undoSnapshot.sessionOrderIds);
    setSessionCompleteReason(null);
    setUndoSnapshot(null);
  }, [applyFilters, cards, progress.bookmarkedIds, restoreCardView, restoreStreak, setSessionOrderIds, undoSnapshot]);

  const sessionSummary = sessionCompleteReason
    ? buildSessionSummary(sessionTriage, sessionCompleteReason)
    : null;

  useDeckKeyboardShortcuts({
    hasActiveCard: Boolean(activeCard) && !isSessionComplete,
    revealed,
    canUndo: Boolean(undoSnapshot),
    canShuffle,
    isSearchOpen: options.isSearchOpen,
    onReveal: handleReveal,
    onStep: handleStep,
    onMark: handleMark,
    onBookmark: handleBookmark,
    onUndo: handleUndo,
    onShuffle: handleShufflePass,
    onToggleSearch: options.onToggleSearch,
  });

  const isBookmarked = Boolean(activeCard && progress.bookmarkedIds.includes(activeCard.id));
  const isMastered = Boolean(activeCard && progress.masteredIds.includes(activeCard.id));
  const isReview = Boolean(activeCard && progress.reviewIds.includes(activeCard.id));

  return {
    ...filterState, revealed, revealFocusSignal, undoSnapshot, dragX, nextCardScale,
    progress, dailyStreak, safeIndex, activeCard, isBookmarked, isMastered, isReview,
    isSessionComplete, sessionSummary, handleTopicChange, handleDifficultyChange,
    handleStatusFilter, handleResetFilters, handleResetProgress, handleExportBackup,
    handleImportBackup, handleStudyReviewQueue, handleStudyWeakestTopic, handleStudyAgain,
    handleShufflePass, handleJumpToCard, handleStep, handleMark, handleBookmark,
    handleUndo, handleReveal,
  };
}
