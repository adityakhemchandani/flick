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
  type ProgressState,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import type { StatusFilter, TopicStats, UndoSnapshot } from "./constants";
import { filterDeckCards } from "./filterDeckCards";
import { useDeckKeyboardShortcuts } from "./useDeckKeyboardShortcuts";

/**
 * Manages study deck filtering, localStorage progress sync, swipe motion values,
 * 1-step undo snapshots, bookmarking, and global keyboard shortcuts.
 */
export function useConceptDeck(cards: readonly Card[]) {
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

  const handleTopicChange = (topic: Topic | "all") => {
    setSelectedTopic(topic);
    setCurrentIndex(0);
    setRevealed(false);
    // Reset shared motion value so the newly shown card never inherits a stale drag offset.
    dragX.set(0);
  };

  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setSelectedDifficulty(difficulty);
    setCurrentIndex(0);
    setRevealed(false);
    dragX.set(0);
  };

  const handleStatusFilter = (next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
    setCurrentIndex(0);
    setRevealed(false);
    dragX.set(0);
  };

  const handleResetFilters = useCallback(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setStatusFilter("all");
    setCurrentIndex(0);
    setRevealed(false);
    // Reset shared motion value so restored cards never inherit a stale drag offset.
    dragX.set(0);
  }, [dragX]);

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
      const removedFromReviewQueue =
        statusFilter === "review" && status === "mastered";
      if (removedFromReviewQueue) {
        const remainingLength = filteredCards.length - 1;
        setCurrentIndex(
          remainingLength <= 0 ? 0 : Math.min(safeIndex, remainingLength - 1),
        );
        setRevealed(false);
        dragX.set(0);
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
      activeCard,
      dragX,
      filteredCards.length,
      handleStep,
      progress,
      revealed,
      safeIndex,
      selectedDifficulty,
      selectedTopic,
      statusFilter,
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
      const remainingLength = filteredCards.length - 1;
      setCurrentIndex(
        remainingLength <= 0 ? 0 : Math.min(safeIndex, remainingLength - 1),
      );
      setRevealed(false);
      dragX.set(0);
    }
  }, [
    activeCard,
    dragX,
    filteredCards.length,
    progress,
    safeIndex,
    statusFilter,
  ]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) {
      return;
    }
    playSound("tick");
    // Merge snapshot triage sets with live bookmarkedIds so Undo stays scoped to triage.
    const restoredProgress: ProgressState = {
      masteredIds: undoSnapshot.masteredIds,
      reviewIds: undoSnapshot.reviewIds,
      bookmarkedIds: progress.bookmarkedIds,
    };
    // Clamp index against the restored deck length in case bookmarks were removed while
    // returning to a bookmarked filter view (preventing modulo wrap-around to card 0).
    const restoredLength = filterDeckCards(cards, {
      selectedTopic: undoSnapshot.selectedTopic,
      selectedDifficulty: undoSnapshot.selectedDifficulty,
      statusFilter: undoSnapshot.statusFilter,
      progress: restoredProgress,
    }).length;
    const clampedIndex =
      restoredLength <= 0
        ? 0
        : Math.min(undoSnapshot.index, restoredLength - 1);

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
    onReveal: handleReveal,
    onStep: handleStep,
    onMark: handleMark,
    onBookmark: handleBookmark,
    onUndo: handleUndo,
  });

  const isBookmarked = activeCard
    ? progress.bookmarkedIds.includes(activeCard.id)
    : false;
  const isMastered = activeCard
    ? progress.masteredIds.includes(activeCard.id)
    : false;
  const isReview = activeCard
    ? progress.reviewIds.includes(activeCard.id)
    : false;

  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));

  const getTopicStats = (topic: Topic): TopicStats => {
    const topicCards = cards.filter((c) => c.topic === topic);
    const mastered = topicCards.filter((c) =>
      progress.masteredIds.includes(c.id),
    ).length;
    return { mastered, total: topicCards.length };
  };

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
    handleStep,
    handleMark,
    handleBookmark,
    handleUndo,
    handleReveal,
  };
}
