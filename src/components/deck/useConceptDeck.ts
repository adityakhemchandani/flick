"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Card } from "@/lib/cards/schema";
import {
  getProgressSnapshot,
  getServerProgressSnapshot,
  subscribeProgress,
} from "@/lib/progress/storage";
import { extractMissedCardIds, shouldShowRetryMissed } from "./sessionSummary";
import { useCardNotes } from "./useCardNotes";
import { useDeckActions } from "./useDeckActions";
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
 * Manages study deck filtering, sprint slicing, missed-card replay, localStorage progress sync,
 * session summary, pass shuffling, swipe motion values, 1-step undo snapshots, bookmarking,
 * direct card jumping, and global keyboard shortcuts.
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
    retryCardIds,
    setSelectedTopic,
    setSelectedDifficulty,
    setPassSize,
    setRetryCardIds,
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
    isRetryPass,
    filteredCards,
    availableCardCount,
    reviewCount,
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
    retryCardIds,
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

  // Derive missed card IDs from the completed pass during render (empty on SSR) and suppress
  // Retry missed when it would identically duplicate Study review queue.
  const missedCardIds = isSessionComplete
    ? extractMissedCardIds(sessionTriage, cards)
    : [];
  const actionableMissedCardIds = shouldShowRetryMissed({
    missedCardIds,
    reviewQueueCount: reviewCount,
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    passSize,
    isRetryPass,
  })
    ? missedCardIds
    : [];

  const handleBackupRestored = useCallback(() => {
    // Exit any ephemeral missed-card replay pass when restoring external backup state.
    setRetryCardIds(null);
    clearUndoSnapshot();
    resetSession();
    resetCardView();
  }, [clearUndoSnapshot, resetCardView, resetSession, setRetryCardIds]);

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

  const {
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handlePassSizeChange,
    handleResetFilters,
    handleResetProgress,
    handleStudyReviewQueue,
    handleStudyWeakestTopic,
    handleStudyAgain,
    handleRetryMissed,
    handleShufflePass,
    handleJumpToCard,
  } = useDeckActions({
    weakestTopic,
    canStudyWeakestTopic,
    actionableMissedCardIds,
    sessionCompleteReason,
    setSelectedTopic,
    setSelectedDifficulty,
    setPassSize,
    setRetryCardIds,
    toggleStatusFilter,
    applyFilters,
    clearFilters,
    shuffleFilteredOrder,
    resolveJump,
    resetSession,
    clearSessionState,
    resetCardView,
    clearUndoSnapshot,
    dismissBackupNotice,
  });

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

  const isBookmarked = Boolean(
    activeCard && progress.bookmarkedIds.includes(activeCard.id),
  );
  const isMastered = Boolean(
    activeCard && progress.masteredIds.includes(activeCard.id),
  );
  const isReview = Boolean(
    activeCard && progress.reviewIds.includes(activeCard.id),
  );

  return {
    ...filterState, sprintCardIds, retryCardIds, missedCardIds, actionableMissedCardIds,
    revealed, revealFocusSignal, undoSnapshot, dragX, nextCardScale,
    progress, notes, activeCardNote, isNoteEditorOpen, noteEditorFocusSignal,
    dailyStreak, safeIndex, activeCard, isBookmarked, isMastered, isReview,
    isSessionComplete, sessionSummary, backupImportNotice, dismissBackupNotice,
    handleTopicChange, handleDifficultyChange, handleStatusFilter, handlePassSizeChange,
    handleResetFilters, handleResetProgress, handleExportBackup, handleImportBackup,
    handleStudyReviewQueue, handleStudyWeakestTopic, handleStudyAgain, handleRetryMissed,
    handleShufflePass, handleJumpToCard, handleStep, handleMark, handleBookmark,
    handleOpenNoteEditor, handleCloseNoteEditor, handleSaveNote, handleDeleteNote,
    handleUndo, handleReveal,
  };
}
