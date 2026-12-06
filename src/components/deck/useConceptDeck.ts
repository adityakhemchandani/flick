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
import type { StatusFilter, TopicStats, UndoSnapshot } from "./constants";
import {
  computeTopicStats,
  filterDeckCards,
  resolveCardJump,
  resolveRestoredUndo,
} from "./filterDeckCards";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";

/**
 * Optional quick-search overlay controls wired into the deck's global keyboard shortcuts.
 */
export interface UseConceptDeckOptions {
  isSearchOpen?: boolean;
  onToggleSearch?: () => void;
}

/**
 * Manages study deck filtering, localStorage progress sync, swipe motion values,
 * 1-step undo snapshots, bookmarking, direct card jumping, and global keyboard shortcuts.
 */
export function useConceptDeck(
  cards: readonly Card[],
  options: UseConceptDeckOptions = {},
) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    Difficulty | "all"
  >("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);

  const dragX = useMotionValue(0);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.96, 0.99]);

  // useSyncExternalStore keeps SSR hydration deterministic and avoids React 19
  // set-state-in-effect warnings when reading persisted localStorage progress.
  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getServerProgressSnapshot,
  );

  const topics = Array.from(new Set(cards.map((card) => card.topic)));

  const filteredCards = filterDeckCards(cards, {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
  });

  const safeIndex =
    filteredCards.length === 0 ? 0 : currentIndex % filteredCards.length;
  const activeCard = filteredCards[safeIndex];

  const resetCardView = useCallback(
    (index = 0) => {
      setCurrentIndex(index);
      setRevealed(false);
      // Reset shared motion value so the newly shown card never inherits a stale drag offset.
      dragX.set(0);
    },
    [dragX],
  );

  const handleTopicChange = (topic: Topic | "all") => {
    setSelectedTopic(topic);
    resetCardView();
  };

  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setSelectedDifficulty(difficulty);
    resetCardView();
  };

  const handleStatusFilter = (next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
    resetCardView();
  };

  const handleResetFilters = useCallback(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setStatusFilter("all");
    resetCardView();
  }, [resetCardView]);

  const handleJumpToCard = useCallback(
    (cardId: string) => {
      const target = resolveCardJump(cards, filteredCards, cardId);
      if (!target) {
        return;
      }
      if (target.resetFilters) {
        // Reset active filters only when the target card is excluded from the current view.
        setSelectedTopic("all");
        setSelectedDifficulty("all");
        setStatusFilter("all");
      }
      resetCardView(target.index);
      playSound("tick");
    },
    [cards, filteredCards, resetCardView],
  );

  const handleStep = useCallback(
    (delta: number) => {
      // Treat stepping on an empty or single-card deck as a no-op so ArrowLeft/ArrowRight
      // never collapses an already-revealed card (matching disabled Previous/Next buttons).
      if (filteredCards.length <= 1) {
        return;
      }
      setCurrentIndex(
        (prev) => (prev + delta + filteredCards.length) % filteredCards.length,
      );
      setRevealed(false);
      dragX.set(0);
    },
    [dragX, filteredCards.length],
  );

  const handleMark = useCallback(
    (status: "mastered" | "review") => {
      if (!activeCard) {
        return;
      }
      playSound(status === "mastered" ? "master" : "review");
      // Snapshot triage sets and filter context (excluding bookmarkedIds) so Undo
      // restores triage across filter switches without erasing later bookmark toggles.
      setUndoSnapshot({
        masteredIds: progress.masteredIds,
        reviewIds: progress.reviewIds,
        index: safeIndex,
        revealed,
        selectedTopic,
        selectedDifficulty,
        statusFilter,
      });
      saveProgress(markCardStatus(progress, activeCard.id, status));

      // Mastering a card inside the review queue removes it from filteredCards immediately;
      // clamp the index in place instead of stepping +1 so the next card is not skipped.
      if (statusFilter === "review" && status === "mastered") {
        const nextLength = filteredCards.length - 1;
        resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
        return;
      }

      if (filteredCards.length <= 1) {
        // Still collapse and re-center the sole card after triage, since handleStep(1) is a no-op.
        setRevealed(false);
        dragX.set(0);
        return;
      }

      handleStep(1);
    },
    [
      activeCard, dragX, filteredCards.length, handleStep, progress,
      resetCardView, revealed, safeIndex, selectedDifficulty, selectedTopic, statusFilter,
    ],
  );

  const handleBookmark = useCallback(() => {
    if (!activeCard) {
      return;
    }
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
    if (!undoSnapshot) {
      return;
    }
    playSound("tick");
    // Merge snapshot triage sets with live bookmarkedIds and clamp index for shrunk bookmark filters.
    const { restoredProgress, clampedIndex } = resolveRestoredUndo(
      cards,
      undoSnapshot,
      progress.bookmarkedIds,
    );

    saveProgress(restoredProgress);
    setSelectedTopic(undoSnapshot.selectedTopic);
    setSelectedDifficulty(undoSnapshot.selectedDifficulty);
    setStatusFilter(undoSnapshot.statusFilter);
    setCurrentIndex(clampedIndex);
    setRevealed(undoSnapshot.revealed);
    setUndoSnapshot(null);
    dragX.set(0);
  }, [cards, dragX, progress.bookmarkedIds, undoSnapshot]);

  const handleReveal = useCallback(() => {
    setRevealed(true);
    playSound("flip");
  }, []);

  useDeckKeyboardShortcuts({
    hasActiveCard: Boolean(activeCard),
    revealed,
    canUndo: Boolean(undoSnapshot),
    isSearchOpen: options.isSearchOpen,
    onReveal: handleReveal,
    onStep: handleStep,
    onMark: handleMark,
    onBookmark: handleBookmark,
    onUndo: handleUndo,
    onToggleSearch: options.onToggleSearch,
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
  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));
  const getTopicStats = (topic: Topic): TopicStats =>
    computeTopicStats(cards, progress.masteredIds, topic);

  return {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    revealed,
    undoSnapshot,
    dragX,
    nextCardScale,
    progress,
    topics,
    filteredCards,
    safeIndex,
    activeCard,
    isBookmarked,
    isMastered,
    isReview,
    peekCount,
    getTopicStats,
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handleResetFilters,
    handleJumpToCard,
    handleStep,
    handleMark,
    handleBookmark,
    handleUndo,
    handleReveal,
  };
}
