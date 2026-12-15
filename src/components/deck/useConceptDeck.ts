"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useMotionValue, useTransform } from "motion/react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  EMPTY_PROGRESS, getProgressSnapshot, getServerProgressSnapshot,
  markCardStatus, saveProgress, subscribeProgress, toggleBookmark,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import type {
  SessionCompleteReason, SessionTriageMap, StatusFilter, UndoSnapshot,
} from "./constants";
import { resolveRestoredUndo } from "./filterDeckCards";
import { buildSessionSummary, resolveSessionTriageTransition } from "./sessionSummary";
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
 * swipe motion values, 1-step undo snapshots, bookmarking, direct card jumping,
 * and global keyboard shortcuts.
 */
export function useConceptDeck(
  cards: readonly Card[],
  options: UseConceptDeckOptions = {},
) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [revealFocusSignal, setRevealFocusSignal] = useState(0);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [sessionTriage, setSessionTriage] = useState<SessionTriageMap>({});
  const [sessionCompleteReason, setSessionCompleteReason] =
    useState<SessionCompleteReason | null>(null);

  const dragX = useMotionValue(0);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.96, 0.99]);

  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19
  // set-state-in-effect warnings when reading persisted localStorage progress.
  const progress = useSyncExternalStore(
    subscribeProgress, getProgressSnapshot, getServerProgressSnapshot,
  );
  const { dailyStreak, recordTriage, restoreStreak } = useStudyStreak();

  const {
    sessionOrderIds, setSelectedTopic, setSelectedDifficulty, setSessionOrderIds,
    lockSessionOrder, resolveJump, toggleStatusFilter, applyFilters, clearFilters,
    ...filterState
  } = useDeckFilters(cards, progress);
  const {
    selectedTopic, selectedDifficulty, statusFilter, filteredCards,
    weakestTopic, canStudyWeakestTopic,
  } = filterState;

  const safeIndex =
    filteredCards.length === 0 ? 0 : currentIndex % filteredCards.length;
  const activeCard = filteredCards[safeIndex];
  // Derive effective revealed state so external cross-tab storage updates emptying the deck never leave reveal active.
  const effectiveRevealed = Boolean(activeCard) && revealed;

  const resetCardView = useCallback(
    (index = 0) => {
      setCurrentIndex(index);
      setRevealed(false);
      // Reset shared motion value so the newly shown card never inherits a stale drag offset.
      dragX.set(0);
    },
    [dragX],
  );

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

  const handleStep = useCallback(
    (delta: number) => {
      // Treat stepping on a completed summary or empty/single-card deck as a no-op so
      // ArrowLeft/ArrowRight never collapses an already-revealed card or mutates a hidden card.
      if (sessionCompleteReason || filteredCards.length <= 1) return;
      setCurrentIndex(
        (prev) => (prev + delta + filteredCards.length) % filteredCards.length,
      );
      setRevealed(false);
      dragX.set(0);
    },
    [dragX, filteredCards.length, sessionCompleteReason],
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
        revealed: effectiveRevealed,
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
      activeCard, effectiveRevealed, filteredCards, handleStep, lockSessionOrder, progress,
      recordTriage, resetCardView, safeIndex, selectedDifficulty, selectedTopic, sessionOrderIds,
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
    setCurrentIndex(clampedIndex);
    setRevealed(undoSnapshot.revealed);
    setSessionTriage(undoSnapshot.sessionTriage);
    setSessionOrderIds(undoSnapshot.sessionOrderIds);
    setSessionCompleteReason(null);
    setUndoSnapshot(null);
    dragX.set(0);
  }, [applyFilters, cards, dragX, progress.bookmarkedIds, restoreStreak, setSessionOrderIds, undoSnapshot]);

  const handleReveal = useCallback(() => {
    if (!activeCard || effectiveRevealed) return;
    setRevealed(true);
    // Increment only on explicit reveal actions so ActiveStudyCard never steals focus on Undo or mount.
    setRevealFocusSignal((prev) => prev + 1);
    playSound("flip");
  }, [activeCard, effectiveRevealed]);

  const isSessionComplete = sessionCompleteReason !== null;
  const sessionSummary = sessionCompleteReason
    ? buildSessionSummary(sessionTriage, sessionCompleteReason)
    : null;

  useDeckKeyboardShortcuts({
    hasActiveCard: Boolean(activeCard) && !isSessionComplete,
    revealed: effectiveRevealed,
    canUndo: Boolean(undoSnapshot),
    isSearchOpen: options.isSearchOpen,
    onReveal: handleReveal,
    onStep: handleStep,
    onMark: handleMark,
    onBookmark: handleBookmark,
    onUndo: handleUndo,
    onToggleSearch: options.onToggleSearch,
  });

  const isBookmarked = Boolean(activeCard && progress.bookmarkedIds.includes(activeCard.id));
  const isMastered = Boolean(activeCard && progress.masteredIds.includes(activeCard.id));
  const isReview = Boolean(activeCard && progress.reviewIds.includes(activeCard.id));

  return {
    ...filterState, revealed: effectiveRevealed, revealFocusSignal, undoSnapshot, dragX, nextCardScale,
    progress, dailyStreak, safeIndex, activeCard, isBookmarked, isMastered, isReview,
    isSessionComplete, sessionSummary, handleTopicChange, handleDifficultyChange,
    handleStatusFilter, handleResetFilters, handleResetProgress, handleStudyReviewQueue,
    handleStudyWeakestTopic, handleStudyAgain, handleJumpToCard, handleStep,
    handleMark, handleBookmark, handleUndo, handleReveal,
  };
}
