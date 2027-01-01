"use client";

import { useCallback, useState } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import {
  applyCardOrder,
  orderCardsByPriority,
  shuffleCardsByPriority,
} from "@/lib/progress/priority";
import type { ProgressState } from "@/lib/progress/storage";
import { EMPTY_SRS, type SrsMap } from "@/lib/srs/schedule";
import type { PassSize, StatusFilter, TopicStats } from "./constants";
import {
  computeProgressCounts,
  computeTopicStats,
  filterDeckCards,
  findWeakestTopic,
  resolveDeckJump,
} from "./filterDeckCards";
import { applySprintSlice, selectSprintCardIds } from "./sprint";

/**
 * Filter state snapshot applied atomically during resets, review queue switches, or undo.
 */
export interface DeckFilterPatch {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  passSize?: PassSize;
  sprintCardIds?: readonly string[] | null;
  retryCardIds?: readonly string[] | null;
}

/**
 * Manages active topic, difficulty, queue status, and sprint pass-size filters along with
 * priority-ordered cards, session-locked ordering, derived topic lists, and mastery stats.
 */
export function useDeckFilters(
  cards: readonly Card[],
  progress: ProgressState,
  notes: NotesMap = EMPTY_NOTES,
  srs: SrsMap = EMPTY_SRS,
) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    Difficulty | "all"
  >("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  // Default to "all" so SSR hydration and existing full-deck study flows stay deterministic.
  const [passSize, setPassSize] = useState<PassSize>("all");
  // Unlocked (null) between passes so batched filter changes and live progress always derive
  // the freshest priority slice; pinned on first triage, shuffle, or bookmarked removal.
  const [sprintCardIds, setSprintCardIds] = useState<readonly string[] | null>(
    null,
  );
  const [sessionOrderIds, setSessionOrderIds] = useState<
    readonly string[] | null
  >(null);
  // Null during SSR and normal passes; populated only when retrying missed cards from SessionSummaryCard.
  const [retryCardIds, setRetryCardIds] = useState<readonly string[] | null>(
    null,
  );

  // Derive topic list from static cards so sidebar topic buttons stay in a stable order.
  const topics = Array.from(new Set(cards.map((card) => card.topic)));
  // Prioritize review -> due -> unseen -> mastered from live progress & SRS until a triage pass locks
  // sessionOrderIds; during SSR progress/srs are EMPTY so hydration stays deterministic.
  const orderedCards = sessionOrderIds
    ? applyCardOrder(cards, sessionOrderIds)
    : orderCardsByPriority(cards, progress, srs);
  const baseFilteredCards = filterDeckCards(orderedCards, {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
    notes,
    srs,
    retryCardIds,
  });
  const filteredCards = applySprintSlice(
    baseFilteredCards,
    passSize,
    sprintCardIds,
  );
  const availableCardCount = baseFilteredCards.length;
  const nextSprintCount =
    passSize === "all"
      ? availableCardCount
      : Math.min(passSize, availableCardCount);
  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));
  const canShuffle = filteredCards.length > 1;
  const isRetryPass = retryCardIds !== null;
  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    statusFilter !== "all" ||
    passSize !== "all" ||
    isRetryPass;
  // Intersect persisted IDs, SRS due entries, and notes with active cards so stale storage entries cannot inflate counts.
  const {
    masteredCount,
    reviewCount,
    bookmarkedCount,
    unseenCount,
    notedCount,
    dueCount,
  } = computeProgressCounts(cards, progress, notes, srs);
  // Keep hasProgress scoped strictly to card progress (Reset progress preserves personal notes).
  const hasProgress =
    masteredCount > 0 || reviewCount > 0 || bookmarkedCount > 0;
  const weakestTopic = findWeakestTopic(cards, progress);
  // Only expose the one-click weakest-topic action when it would change or broaden the active filter view.
  const canStudyWeakestTopic =
    weakestTopic !== null &&
    !(
      selectedTopic === weakestTopic &&
      selectedDifficulty === "all" &&
      statusFilter === "all" &&
      !isRetryPass
    );

  const applyFilters = useCallback((patch: DeckFilterPatch) => {
    setSelectedTopic(patch.selectedTopic);
    setSelectedDifficulty(patch.selectedDifficulty);
    setStatusFilter(patch.statusFilter);
    if (patch.passSize !== undefined) {
      setPassSize(patch.passSize);
    }
    if (patch.sprintCardIds !== undefined) {
      setSprintCardIds(patch.sprintCardIds);
    }
    if (patch.retryCardIds !== undefined) {
      setRetryCardIds(patch.retryCardIds);
    }
  }, []);

  const clearFilters = useCallback(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setStatusFilter("all");
    setPassSize("all");
    setSprintCardIds(null);
    setRetryCardIds(null);
  }, []);

  const toggleStatusFilter = useCallback((next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
  }, []);

  const unlockPassOrder = useCallback(() => {
    setSessionOrderIds(null);
    setSprintCardIds(null);
  }, []);

  const lockSprintSlice = useCallback(() => {
    if (passSize === "all") return;
    // Pin the current sprint IDs before mutating progress so queue removals never refill past N.
    setSprintCardIds(
      (prev) => prev ?? selectSprintCardIds(filteredCards, passSize),
    );
  }, [filteredCards, passSize]);

  const lockSessionOrder = useCallback(() => {
    // Freeze the active priority order for the current pass so triaging never reshuffles mid-step.
    setSessionOrderIds((prev) => prev ?? orderedCards.map((card) => card.id));
    lockSprintSlice();
  }, [lockSprintSlice, orderedCards]);

  const shuffleFilteredOrder = useCallback(() => {
    if (filteredCards.length <= 1) return false;
    // Shuffle within each priority tier (review -> due -> unseen -> mastered) into sessionOrderIds
    // on explicit user action only so SSR hydration stays deterministic and active sprints stay bounded.
    setSessionOrderIds(
      shuffleCardsByPriority(filteredCards, progress, Math.random, srs),
    );
    lockSprintSlice();
    return true;
  }, [filteredCards, lockSprintSlice, progress, srs]);

  const resolveJump = useCallback(
    (cardId: string, isSessionComplete: boolean) =>
      resolveDeckJump(
        cards,
        filteredCards,
        {
          selectedTopic,
          selectedDifficulty,
          statusFilter,
          progress,
          notes,
          srs,
          retryCardIds,
        },
        isSessionComplete,
        cardId,
        passSize,
      ),
    [
      cards,
      filteredCards,
      notes,
      passSize,
      progress,
      retryCardIds,
      selectedDifficulty,
      selectedTopic,
      srs,
      statusFilter,
    ],
  );

  const getTopicStats = (topic: Topic): TopicStats =>
    computeTopicStats(cards, progress.masteredIds, topic);

  return {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    passSize,
    sprintCardIds,
    retryCardIds,
    isRetryPass,
    sessionOrderIds,
    topics,
    filteredCards,
    availableCardCount,
    nextSprintCount,
    peekCount,
    canShuffle,
    hasActiveFilters,
    hasProgress,
    masteredCount,
    reviewCount,
    bookmarkedCount,
    unseenCount,
    notedCount,
    dueCount,
    weakestTopic,
    canStudyWeakestTopic,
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
    getTopicStats,
  };
}
