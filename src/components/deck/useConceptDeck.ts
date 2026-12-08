"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { useMotionValue, useTransform } from "motion/react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  getProgressSnapshot,
  getServerProgressSnapshot,
  markCardStatus,
  saveProgress,
  subscribeProgress,
  toggleBookmark,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import type {
  SessionCompleteReason,
  SessionTriageMap,
  StatusFilter,
  UndoSnapshot,
} from "./constants";
import { computeProgressCounts, resolveCardJump, resolveRestoredUndo } from "./filterDeckCards";
import {
  buildSessionSummary,
  resolveSessionTriageTransition,
} from "./sessionSummary";
import { useDeckFilters } from "./useDeckFilters";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";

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
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [sessionTriage, setSessionTriage] = useState<SessionTriageMap>({});
  const [sessionCompleteReason, setSessionCompleteReason] =
    useState<SessionCompleteReason | null>(null);

  const dragX = useMotionValue(0);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.96, 0.99]);

  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19
  // set-state-in-effect warnings when reading persisted localStorage progress.
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getServerProgressSnapshot,
  );

  const {
    selectedTopic, selectedDifficulty, statusFilter, topics, filteredCards,
    hasActiveFilters, setSelectedTopic, setSelectedDifficulty,
    toggleStatusFilter, applyFilters, clearFilters, getTopicStats,
  } = useDeckFilters(cards, progress);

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
  }, []);

  const handleTopicChange = (topic: Topic | "all") => {
    setSelectedTopic(topic);
    resetSession();
    resetCardView();
  };
  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setSelectedDifficulty(difficulty);
    resetSession();
    resetCardView();
  };
  const handleStatusFilter = (next: StatusFilter) => {
    toggleStatusFilter(next);
    resetSession();
    resetCardView();
  };

  const handleResetFilters = useCallback(() => {
    clearFilters();
    resetSession();
    resetCardView();
  }, [clearFilters, resetCardView, resetSession]);

  const handleStudyReviewQueue = useCallback(() => {
    // Clear topic/difficulty narrowing so every card in progress.reviewIds is immediately reachable.
    applyFilters({ selectedTopic: "all", selectedDifficulty: "all", statusFilter: "review" });
    resetSession();
    resetCardView();
    playSound("tick");
  }, [applyFilters, resetCardView, resetSession]);

  const handleStudyAgain = useCallback(() => {
    resetSession();
    resetCardView();
    playSound("tick");
  }, [resetCardView, resetSession]);

  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const target = resolveCardJump(cards, filteredCards, cardId);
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
    [cards, clearFilters, filteredCards, resetCardView, resetSession, sessionCompleteReason],
  );

  const handleStep = useCallback(
    (delta: number) => {
      // Treat stepping on a completed summary or empty/single-card deck as a no-op so
      // ArrowLeft/ArrowRight never collapses an already-revealed card or mutates a hidden card.
      if (sessionCompleteReason || filteredCards.length <= 1) {
        return;
      }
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
      // Snapshot triage sets, session map, and filter context (excluding bookmarkedIds) so Undo
      // restores triage and summary state without erasing later bookmark toggles.
      setUndoSnapshot({
        masteredIds: progress.masteredIds,
        reviewIds: progress.reviewIds,
        sessionTriage,
        index: safeIndex,
        revealed: effectiveRevealed,
        selectedTopic,
        selectedDifficulty,
        statusFilter,
      });

      const transition = resolveSessionTriageTransition(
        filteredCards,
        activeCard.id,
        safeIndex,
        statusFilter,
        status,
        sessionTriage,
      );
      setSessionTriage(transition.nextSessionTriage);
      saveProgress(markCardStatus(progress, activeCard.id, status));

      if (transition.completeReason) {
        setSessionCompleteReason(transition.completeReason);
        resetCardView(
          transition.removedFromReviewQueue ? transition.nextIndexAfterRemoval : 0,
        );
        return;
      }

      if (transition.removedFromReviewQueue) {
        // Mastering a card inside the review queue removes it immediately; clamp index in place.
        resetCardView(transition.nextIndexAfterRemoval);
        return;
      }

      handleStep(1);
    },
    [
      activeCard, effectiveRevealed, filteredCards, handleStep, progress, resetCardView,
      safeIndex, selectedDifficulty, selectedTopic, sessionTriage, statusFilter,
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
      cards,
      undoSnapshot,
      progress.bookmarkedIds,
    );

    saveProgress(restoredProgress);
    applyFilters({
      selectedTopic: undoSnapshot.selectedTopic,
      selectedDifficulty: undoSnapshot.selectedDifficulty,
      statusFilter: undoSnapshot.statusFilter,
    });
    setCurrentIndex(clampedIndex);
    setRevealed(undoSnapshot.revealed);
    setSessionTriage(undoSnapshot.sessionTriage);
    setSessionCompleteReason(null);
    setUndoSnapshot(null);
    dragX.set(0);
  }, [applyFilters, cards, dragX, progress.bookmarkedIds, undoSnapshot]);

  const handleReveal = useCallback(() => {
    if (!activeCard) return;
    setRevealed(true);
    playSound("flip");
  }, [activeCard]);

  const isSessionComplete = sessionCompleteReason !== null;
  const sessionSummary = sessionCompleteReason
    ? buildSessionSummary(sessionTriage, sessionCompleteReason)
    : null;
  // Intersect persisted IDs with active cards so stale localStorage entries cannot inflate counts or badges.
  const { masteredCount, reviewCount, bookmarkedCount } =
    computeProgressCounts(cards, progress);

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
  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));

  return {
    selectedTopic, selectedDifficulty, statusFilter, revealed: effectiveRevealed,
    undoSnapshot, dragX, nextCardScale, progress, masteredCount, reviewCount,
    bookmarkedCount, topics, filteredCards, safeIndex, activeCard,
    isBookmarked, isMastered, isReview, isSessionComplete, sessionSummary,
    hasActiveFilters, peekCount, getTopicStats,
    handleTopicChange, handleDifficultyChange, handleStatusFilter,
    handleResetFilters, handleStudyReviewQueue, handleStudyAgain,
    handleJumpToCard, handleStep, handleMark, handleBookmark, handleUndo, handleReveal,
  };
}
