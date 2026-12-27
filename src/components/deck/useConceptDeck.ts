"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Card } from "@/lib/cards/schema";
import {
  getNotesSnapshot,
  getServerNotesSnapshot,
  subscribeNotes,
} from "@/lib/notes/storage";
import {
  EMPTY_PROGRESS,
  getProgressSnapshot,
  getServerProgressSnapshot,
  saveProgress,
  subscribeProgress,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import { useCardNotes } from "./useCardNotes";
import { useDeckBackup } from "./useDeckBackup";
import { useDeckCardView } from "./useDeckCardView";
import { useDeckFilters } from "./useDeckFilters";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";
import { useDeckPassActions } from "./useDeckPassActions";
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
 * Manages study deck filtering, sprint slicing, localStorage progress & notes sync,
 * session summary, pass shuffling, swipe motion values, 1-step undo snapshots, bookmarking,
 * direct card jumping, and global keyboard shortcuts.
 */
export function useConceptDeck(
  cards: readonly Card[],
  options: UseConceptDeckOptions = {},
) {
  // useSyncExternalStore keeps SSR hydration deterministic (EMPTY_PROGRESS / EMPTY_NOTES)
  // and avoids React 19 set-state-in-effect warnings when reading persisted localStorage stores.
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getServerProgressSnapshot,
  );
  const notes = useSyncExternalStore(
    subscribeNotes,
    getNotesSnapshot,
    getServerNotesSnapshot,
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
  } = useDeckFilters(cards, progress, notes);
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
    filteredCardCount: filteredCards.length,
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

  const {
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
  } = useDeckPassActions({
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
  });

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
    // Clear only card progress (mastery, review, bookmarks); preserve daily streak, notes, sound, and theme settings.
    saveProgress(EMPTY_PROGRESS);
    clearUndoSnapshot();
    dismissBackupNotice();
    clearFilters();
    restartPass();
    playSound("tick");
  }, [clearFilters, clearUndoSnapshot, dismissBackupNotice, restartPass]);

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
