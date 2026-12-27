import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import { orderCardsByPriority } from "@/lib/progress/priority";
import type { ProgressState } from "@/lib/progress/storage";
import type { PassSize, StatusFilter, TopicStats, UndoSnapshot } from "./constants";
import { applySprintSlice } from "./sprint";

/**
 * Filter criteria applied to the study deck.
 */
export interface DeckFilterCriteria {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  progress: ProgressState;
  retryCardIds?: readonly string[] | null;
}

/**
 * Resolved deck target when jumping directly to a card via Quick Search.
 */
export interface CardJumpTarget {
  index: number;
  resetFilters: boolean;
}

/**
 * Active-card progress counts derived by intersecting persisted IDs with the loaded deck.
 */
export interface DeckProgressCounts {
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
}

/**
 * Filters concept cards by active topic, difficulty, and unseen/mastered/review/bookmark queue status.
 */
export function filterDeckCards(
  cards: readonly Card[],
  {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
    retryCardIds = null,
  }: DeckFilterCriteria,
): Card[] {
  if (retryCardIds !== null) {
    // When replaying missed cards from a completed pass, restrict exclusively to those IDs
    // so cards previously missed inside unseen/mastered passes remain reachable after entering reviewIds.
    const retryIdSet = new Set(retryCardIds);
    return cards.filter((card) => retryIdSet.has(card.id));
  }

  return cards.filter((card) => {
    if (selectedTopic !== "all" && card.topic !== selectedTopic) {
      return false;
    }
    if (
      selectedDifficulty !== "all" &&
      card.difficulty !== selectedDifficulty
    ) {
      return false;
    }
    if (
      statusFilter === "unseen" &&
      (progress.masteredIds.includes(card.id) ||
        progress.reviewIds.includes(card.id))
    ) {
      return false;
    }
    if (
      statusFilter === "mastered" &&
      !progress.masteredIds.includes(card.id)
    ) {
      return false;
    }
    if (statusFilter === "review" && !progress.reviewIds.includes(card.id)) {
      return false;
    }
    if (
      statusFilter === "bookmarked" &&
      !progress.bookmarkedIds.includes(card.id)
    ) {
      return false;
    }
    return true;
  });
}

/**
 * Resolves the target deck index for a direct card jump, keeping current filters intact
 * when the card is already visible and signaling a filter reset otherwise.
 */
export function resolveCardJump(
  cards: readonly Card[],
  filteredCards: readonly Card[],
  cardId: string,
): CardJumpTarget | null {
  const existingIndex = filteredCards.findIndex((card) => card.id === cardId);
  if (existingIndex !== -1) {
    return { index: existingIndex, resetFilters: false };
  }

  const fullIndex = cards.findIndex((card) => card.id === cardId);
  if (fullIndex === -1) {
    return null;
  }

  return { index: fullIndex, resetFilters: true };
}

/**
 * Resolves a Quick Search jump against priority-ordered cards when filters must reset
 * or when starting a fresh pass/sprint from a completed session summary.
 */
export function resolveDeckJump(
  cards: readonly Card[],
  filteredCards: readonly Card[],
  criteria: DeckFilterCriteria,
  isSessionComplete: boolean,
  cardId: string,
  passSize: PassSize = "all",
): CardJumpTarget | null {
  const freshOrderedCards = orderCardsByPriority(cards, criteria.progress);
  const jumpFilteredCards = isSessionComplete
    ? applySprintSlice(
        filterDeckCards(freshOrderedCards, criteria),
        passSize,
        null,
      )
    : filteredCards;
  return resolveCardJump(freshOrderedCards, jumpFilteredCards, cardId);
}

/**
 * Computes mastered vs. total card counts for a single topic.
 */
export function computeTopicStats(
  cards: readonly Card[],
  masteredIds: readonly string[],
  topic: Topic,
): TopicStats {
  const topicCards = cards.filter((card) => card.topic === topic);
  const mastered = topicCards.filter((card) =>
    masteredIds.includes(card.id),
  ).length;
  return { mastered, total: topicCards.length };
}

/**
 * Counts unique persisted progress IDs present in the active card set so stale
 * or duplicate `localStorage` entries never inflate mastery or queue badges.
 */
export function computeProgressCounts(
  cards: readonly Card[],
  progress: ProgressState,
): DeckProgressCounts {
  const activeCardIds = new Set(cards.map((card) => card.id));
  const collectActiveIds = (ids: readonly string[]) => {
    const matched = new Set<string>();
    for (const id of ids) {
      if (activeCardIds.has(id)) {
        matched.add(id);
      }
    }
    return matched;
  };

  const activeMastered = collectActiveIds(progress.masteredIds);
  const activeReview = collectActiveIds(progress.reviewIds);
  const activeBookmarked = collectActiveIds(progress.bookmarkedIds);
  // Union mastered and review IDs before subtracting so any overlapping persisted
  // entries are never double-subtracted from the active deck count.
  const activeSeen = new Set([...activeMastered, ...activeReview]);

  return {
    masteredCount: activeMastered.size,
    reviewCount: activeReview.size,
    bookmarkedCount: activeBookmarked.size,
    unseenCount: cards.length - activeSeen.size,
  };
}

/**
 * Identifies the topic with the lowest `mastered / total` ratio, breaking ties by
 * highest active `reviewIds` count in that topic and then stable deck topic order.
 * Returns `null` when the deck is empty or every topic is 100% mastered.
 */
export function findWeakestTopic(
  cards: readonly Card[],
  progress: ProgressState,
): Topic | null {
  if (cards.length === 0) {
    return null;
  }

  const masteredSet = new Set(progress.masteredIds);
  const reviewSet = new Set(progress.reviewIds);
  // Map preserves first-seen deck topic order for deterministic tie-breaking.
  const topicMetrics = new Map<
    Topic,
    { mastered: number; review: number; total: number }
  >();

  for (const card of cards) {
    const entry = topicMetrics.get(card.topic) ?? {
      mastered: 0,
      review: 0,
      total: 0,
    };
    entry.total += 1;
    if (masteredSet.has(card.id)) {
      entry.mastered += 1;
    }
    if (reviewSet.has(card.id)) {
      entry.review += 1;
    }
    topicMetrics.set(card.topic, entry);
  }

  let weakestTopic: Topic | null = null;
  let weakestStats: { mastered: number; review: number; total: number } | null =
    null;

  for (const [topic, stats] of topicMetrics) {
    if (stats.mastered >= stats.total) {
      continue;
    }

    if (!weakestStats) {
      weakestTopic = topic;
      weakestStats = stats;
      continue;
    }

    // Cross-multiply integer ratios to avoid floating-point rounding drift when comparing fractions.
    const candidateCross = stats.mastered * weakestStats.total;
    const currentCross = weakestStats.mastered * stats.total;

    if (
      candidateCross < currentCross ||
      (candidateCross === currentCross && stats.review > weakestStats.review)
    ) {
      weakestTopic = topic;
      weakestStats = stats;
    }
  }

  return weakestTopic;
}

/**
 * Merges an undo triage snapshot with live bookmark IDs and clamps the restored index
 * against the resulting filtered deck length to prevent wrap-around when bookmarks shrink.
 */
export function resolveRestoredUndo(
  cards: readonly Card[],
  snapshot: UndoSnapshot,
  liveBookmarkedIds: ProgressState["bookmarkedIds"],
): { restoredProgress: ProgressState; clampedIndex: number } {
  const restoredProgress: ProgressState = {
    masteredIds: snapshot.masteredIds,
    reviewIds: snapshot.reviewIds,
    bookmarkedIds: liveBookmarkedIds,
  };
  const filtered = filterDeckCards(cards, {
    selectedTopic: snapshot.selectedTopic,
    selectedDifficulty: snapshot.selectedDifficulty,
    statusFilter: snapshot.statusFilter,
    progress: restoredProgress,
    retryCardIds: snapshot.retryCardIds ?? null,
  });
  // Respect the snapshotted sprint slice so Undo clamps against the restored sprint length.
  const restoredLength = applySprintSlice(
    filtered,
    snapshot.passSize,
    snapshot.sprintCardIds,
  ).length;
  const clampedIndex =
    restoredLength <= 0 ? 0 : Math.min(snapshot.index, restoredLength - 1);

  return { restoredProgress, clampedIndex };
}
