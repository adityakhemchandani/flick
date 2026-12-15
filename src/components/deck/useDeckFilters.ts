"use client";

import { useCallback, useState } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  applyCardOrder,
  orderCardsByPriority,
  shuffleCardsByPriority,
} from "@/lib/progress/priority";
import type { ProgressState } from "@/lib/progress/storage";
import type { StatusFilter, TopicStats } from "./constants";
import {
  computeProgressCounts,
  computeTopicStats,
  filterDeckCards,
  findWeakestTopic,
  resolveDeckJump,
} from "./filterDeckCards";

/**
 * Filter state snapshot applied atomically during resets, review queue switches, or undo.
 */
export interface DeckFilterPatch {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
}

/**
 * Manages active topic, difficulty, and queue status filters along with priority-ordered
 * cards, session-locked ordering, derived topic lists, and per-topic mastery statistics.
 */
export function useDeckFilters(
  cards: readonly Card[],
  progress: ProgressState,
) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    Difficulty | "all"
  >("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sessionOrderIds, setSessionOrderIds] = useState<
    readonly string[] | null
  >(null);

  // Derive topic list from static cards so sidebar topic buttons stay in a stable order.
  const topics = Array.from(new Set(cards.map((card) => card.topic)));
  // Prioritize review -> unseen -> mastered from live progress until a triage pass locks
  // sessionOrderIds; during SSR progress is EMPTY_PROGRESS so hydration stays deterministic.
  const orderedCards = sessionOrderIds
    ? applyCardOrder(cards, sessionOrderIds)
    : orderCardsByPriority(cards, progress);
  const filteredCards = filterDeckCards(orderedCards, {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
  });
  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));
  const canShuffle = filteredCards.length > 1;
  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    statusFilter !== "all";
  // Intersect persisted IDs with active cards so stale localStorage entries cannot inflate counts or badges.
  const { masteredCount, reviewCount, bookmarkedCount, unseenCount } =
    computeProgressCounts(cards, progress);
  const hasProgress =
    masteredCount > 0 || reviewCount > 0 || bookmarkedCount > 0;
  const weakestTopic = findWeakestTopic(cards, progress);
  // Only expose the one-click weakest-topic action when it would change or broaden the active filter view.
  const canStudyWeakestTopic =
    weakestTopic !== null &&
    !(
      selectedTopic === weakestTopic &&
      selectedDifficulty === "all" &&
      statusFilter === "all"
    );

  const applyFilters = useCallback((patch: DeckFilterPatch) => {
    setSelectedTopic(patch.selectedTopic);
    setSelectedDifficulty(patch.selectedDifficulty);
    setStatusFilter(patch.statusFilter);
  }, []);

  const clearFilters = useCallback(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setStatusFilter("all");
  }, []);

  const toggleStatusFilter = useCallback((next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
  }, []);

  const lockSessionOrder = useCallback(() => {
    // Freeze the active priority order for the current pass so triaging never reshuffles mid-step.
    setSessionOrderIds((prev) =>
      prev ?? orderedCards.map((card) => card.id),
    );
  }, [orderedCards]);

  const shuffleFilteredOrder = useCallback(() => {
    if (filteredCards.length <= 1) {
      return false;
    }
    // Shuffle within each priority tier (review -> unseen -> mastered) into sessionOrderIds
    // on explicit user action only so SSR hydration stays deterministic and mid-pass triage stays stable.
    setSessionOrderIds(shuffleCardsByPriority(filteredCards, progress));
    return true;
  }, [filteredCards, progress]);

  const resolveJump = useCallback(
    (cardId: string, isSessionComplete: boolean) =>
      resolveDeckJump(
        cards,
        filteredCards,
        { selectedTopic, selectedDifficulty, statusFilter, progress },
        isSessionComplete,
        cardId,
      ),
    [cards, filteredCards, progress, selectedDifficulty, selectedTopic, statusFilter],
  );

  const getTopicStats = (topic: Topic): TopicStats =>
    computeTopicStats(cards, progress.masteredIds, topic);

  return {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    sessionOrderIds,
    topics,
    filteredCards,
    peekCount,
    canShuffle,
    hasActiveFilters,
    hasProgress,
    masteredCount,
    reviewCount,
    bookmarkedCount,
    unseenCount,
    weakestTopic,
    canStudyWeakestTopic,
    setSelectedTopic,
    setSelectedDifficulty,
    setSessionOrderIds,
    lockSessionOrder,
    shuffleFilteredOrder,
    resolveJump,
    toggleStatusFilter,
    applyFilters,
    clearFilters,
    getTopicStats,
  };
}
