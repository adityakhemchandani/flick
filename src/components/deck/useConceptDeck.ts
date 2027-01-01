"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Card } from "@/lib/cards/schema";
import {
  getProgressSnapshot,
  getServerProgressSnapshot,
  subscribeProgress,
} from "@/lib/progress/storage";
import { resolveActiveCardMeta } from "./deckCounts";
import { resolveSessionMissedCards } from "./sessionSummary";
import { useBlindRecall } from "./useBlindRecall";
import { useCardDeepLink } from "./useCardDeepLink";
import { useCardNotes, useNotesSnapshot } from "./useCardNotes";
import { useDeckBackup } from "./useDeckBackup";
import { useDeckCardView } from "./useDeckCardView";
import { useDeckFilters } from "./useDeckFilters";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";
import { useDeckPassActions } from "./useDeckPassActions";
import { useDeckSession } from "./useDeckSession";
import { useDeckTriage } from "./useDeckTriage";
import { useReviewSchedule } from "./useReviewSchedule";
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
 * Manages study deck filtering, sprint slicing, missed-card replay, localStorage progress/notes sync,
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
  // Subscribe once before filtering so Noted counts, due priority, queue filtering, and card editor share one store snapshot.
  const notes = useNotesSnapshot();
  const { srs, recordSrsTriage, restoreSrs, resetSrs } = useReviewSchedule();
  const { blindRecall, handleToggleBlindRecall } = useBlindRecall();
  const {
    dailyStreak,
    dailyGoal,
    handleDailyGoalChange,
    recordTriage,
    restoreStreak,
  } = useStudyStreak();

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
  } = useDeckFilters(cards, progress, notes, srs);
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
  const deepLinkIndex = useCardDeepLink(cards, resolveJump);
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
  } = useDeckCardView(filteredCards, isSessionComplete, deepLinkIndex);
  const {
    activeCardNote,
    isNoteEditorOpen,
    noteEditorFocusSignal,
    handleOpenNoteEditor,
    handleCloseNoteEditor,
    handleSaveNote,
    handleDeleteNote,
  } = useCardNotes({
    notes,
    activeCardId: isSessionComplete ? undefined : activeCard?.id,
    revealed,
    statusFilter,
    filteredCount: filteredCards.length,
    safeIndex,
    lockSprintSlice,
    resetCardView,
  });

  const {
    undoSnapshot,
    clearUndoSnapshot,
    handleMark,
    handleBookmark,
    handleUndo,
  } = useDeckTriage({
    cards,
    progress,
    notes,
    srs,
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
    recordSrsTriage,
    restoreSrs,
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

  const { missedCardIds, actionableMissedCardIds } = resolveSessionMissedCards(
    isSessionComplete,
    sessionTriage,
    cards,
    {
      reviewQueueCount: reviewCount,
      selectedTopic,
      selectedDifficulty,
      statusFilter,
      passSize,
      isRetryPass,
    },
  );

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
    resetSrs,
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
    handleStudyDueQueue,
    handleStudyWeakestTopic,
    handleStudyAgain,
    handleRetryMissed,
    handleShufflePass,
    handleJumpToCard,
  } = useDeckPassActions({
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
    onToggleBlindRecall: handleToggleBlindRecall,
    onToggleSearch: options.onToggleSearch,
    onToggleShortcuts: options.onToggleShortcuts,
  });

  const activeCardMeta = resolveActiveCardMeta(activeCard, progress, srs);

  return {
    ...filterState, ...activeCardMeta, sprintCardIds, retryCardIds, missedCardIds,
    actionableMissedCardIds, blindRecall, revealed, revealFocusSignal, undoSnapshot,
    dragX, nextCardScale, progress, notes, srs, activeCardNote, isNoteEditorOpen,
    noteEditorFocusSignal, dailyStreak, dailyGoal, safeIndex, activeCard,
    isSessionComplete, sessionSummary, backupImportNotice, dismissBackupNotice,
    handleTopicChange, handleDifficultyChange, handleStatusFilter, handlePassSizeChange,
    handleDailyGoalChange, handleToggleBlindRecall, handleResetFilters,
    handleResetProgress, handleExportBackup, handleImportBackup, handleStudyReviewQueue,
    handleStudyDueQueue, handleStudyWeakestTopic, handleStudyAgain, handleRetryMissed,
    handleShufflePass, handleJumpToCard, handleStep, handleMark, handleBookmark,
    handleOpenNoteEditor, handleCloseNoteEditor, handleSaveNote, handleDeleteNote,
    handleUndo, handleReveal,
  };
}
