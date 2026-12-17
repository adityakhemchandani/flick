"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  EMPTY_PROGRESS,
  getProgressSnapshot,
  getServerProgressSnapshot,
  saveProgress,
  subscribeProgress,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import type { PassSize, StatusFilter } from "./constants";
import { useCardNotes } from "./useCardNotes";
import { useDeckBackup } from "./useDeckBackup";
import { useDeckCardView } from "./useDeckCardView";
import { useDeckFilters } from "./useDeckFilters";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";
import { useDeckSession } from "./useDeckSession";
import { useDeckTriage } from "./useDeckTriage";
import { useStudyStreak } from "./useStudyStreak";

/**
 * Optional overlay controls (Quick Search & Shortcuts Help) wired into global keyboard shortcuts.
 */
export interface UseConceptDeckOptions {
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
  isShortcutsOpen?: boolean;
  onToggleShortcuts?: () => void;
}

/**
 * Manages study deck filtering, sprint slicing, localStorage progress sync, session summary,
 * pass shuffling, swipe motion values, 1-step undo snapshots, bookmarking, direct card jumping,
 * and global keyboard shortcuts.
 */
export function useConceptDeck(
  cards: readonly Card[],
  options: UseConceptDeckOptions = {},
) {
  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19
  // set-state-in-effect warnings when reading persisted localStorage progress.
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getServerProgressSnapshot,
  );
  const { dailyStreak, recordTriage, restoreStreak } = useStudyStreak();

  const {
    sessionOrderIds,
    sprintCardIds,
    setSelectedTopic,
    setSelectedDifficulty,
    setPassSize,
    setSessionOrderIds,
    unlockPassOrder,
    lockSprintSlice,
    lockSessionOrder,
    shuffleFilteredOrder,
    resolveJump,
    toggleStatusFilter,
    applyFilters,
    clearFilters,
    ...filterState
  } = useDeckFilters(cards, progress);
  const {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    passSize,
    filteredCards,
    availableCardCount,
    weakestTopic,
    canStudyWeakestTopic,
    canShuffle,
  } = filterState;

  const {
    sessionTriage,
    sessionCompleteReason,
    isSessionComplete,
    sessionSummary,
    setSessionTriage,
    setSessionCompleteReason,
    resetSession,
    clearSessionState,
    restoreSession,
  } = useDeckSession(unlockPassOrder);
  const {
    safeIndex,
    activeCard,
    revealed,
    revealFocusSignal,
    dragX,
    nextCardScale,
    resetCardView,
    restoreCardView,
    handleStep,
    handleReveal,
  } = useDeckCardView(filteredCards, isSessionComplete);
  const {
    notes,
    activeCardNote,
    isNoteEditorOpen,
    noteEditorFocusSignal,
    handleOpenNoteEditor,
    handleCloseNoteEditor,
    handleSaveNote,
    handleDeleteNote,
  } = useCardNotes(isSessionComplete ? undefined : activeCard?.id, revealed);

  const {
    undoSnapshot,
    clearUndoSnapshot,
    handleMark,
    handleBookmark,
    handleUndo,
  } = useDeckTriage({
    cards,
    progress,
    activeCard,
    filteredCards,
    availableCardCount,
    safeIndex,
    revealed,
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    passSize,
    sprintCardIds,
    sessionOrderIds,
    sessionTriage,
    recordTriage,
    restoreStreak,
    lockSessionOrder,
    lockSprintSlice,
    setSessionOrderIds,
    setSessionTriage,
    setSessionCompleteReason,
    restoreSession,
    applyFilters,
    resetCardView,
    restoreCardView,
    handleStep,
  });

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
  const handlePassSizeChange = (nextSize: PassSize) => {
    setPassSize(nextSize);
    restartPass();
  };

  const handleResetFilters = useCallback(() => {
    clearFilters();
    restartPass();
  }, [clearFilters, restartPass]);

  const handleBackupRestored = useCallback(() => {
    clearUndoSnapshot();
    restartPass();
  }, [clearUndoSnapshot, restartPass]);

  const {
    backupImportNotice,
    dismissBackupNotice,
    handleExportBackup,
    handleImportBackup,
  } = useDeckBackup({
    cards,
    restoreStreak,
    onRestored: handleBackupRestored,
  });

  const handleResetProgress = useCallback(() => {
    // Clear only card progress (mastery, review, bookmarks); preserve daily streak, sound, and theme settings.
    saveProgress(EMPTY_PROGRESS);
    clearUndoSnapshot();
    dismissBackupNotice();
    clearFilters();
    restartPass();
    playSound("tick");
  }, [clearFilters, clearUndoSnapshot, dismissBackupNotice, restartPass]);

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

  useDeckKeyboardShortcuts({
    hasActiveCard: Boolean(activeCard) && !isSessionComplete,
    revealed,
    canUndo: Boolean(undoSnapshot),
    canShuffle,
    isSearchOpen: options.isSearchOpen,
    isShortcutsOpen: options.isShortcutsOpen,
    isNoteEditorOpen,
    onReveal: handleReveal,
    onStep: handleStep,
    onMark: handleMark,
    onBookmark: handleBookmark,
    onEditNote: handleOpenNoteEditor,
    onUndo: handleUndo,
    onShuffle: handleShufflePass,
    onToggleSearch: options.onToggleSearch,
    onToggleShortcuts: options.onToggleShortcuts,
  });

  const isBookmarked = Boolean(activeCard && progress.bookmarkedIds.includes(activeCard.id));
  const isMastered = Boolean(activeCard && progress.masteredIds.includes(activeCard.id));
  const isReview = Boolean(activeCard && progress.reviewIds.includes(activeCard.id));

  return {
    ...filterState, sprintCardIds, revealed, revealFocusSignal, undoSnapshot, dragX, nextCardScale,
    progress, notes, activeCardNote, isNoteEditorOpen, noteEditorFocusSignal,
    dailyStreak, safeIndex, activeCard, isBookmarked, isMastered, isReview,
    isSessionComplete, sessionSummary, backupImportNotice, dismissBackupNotice,
    handleTopicChange, handleDifficultyChange, handleStatusFilter, handlePassSizeChange,
    handleResetFilters, handleResetProgress, handleExportBackup, handleImportBackup,
    handleStudyReviewQueue, handleStudyWeakestTopic, handleStudyAgain, handleShufflePass,
    handleJumpToCard, handleStep, handleMark, handleBookmark, handleOpenNoteEditor,
    handleCloseNoteEditor, handleSaveNote, handleDeleteNote, handleUndo, handleReveal,
  };
}
