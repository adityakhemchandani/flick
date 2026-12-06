import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
import type { StatusFilter, TopicStats, UndoSnapshot } from "./constants";

/**
 * Filter criteria applied to the study deck.
 */
export interface DeckFilterCriteria {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  progress: ProgressState;
}

/**
 * Resolved deck target when jumping directly to a card via Quick Search.
 */
export interface CardJumpTarget {
  index: number;
  resetFilters: boolean;
}

/**
 * Filters concept cards by active topic, difficulty, and review/bookmark queue status.
 */
export function filterDeckCards(
  cards: readonly Card[],
  {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
  }: DeckFilterCriteria,
): Card[] {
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
  const restoredLength = filterDeckCards(cards, {
    selectedTopic: snapshot.selectedTopic,
    selectedDifficulty: snapshot.selectedDifficulty,
    statusFilter: snapshot.statusFilter,
    progress: restoredProgress,
  }).length;
  const clampedIndex =
    restoredLength <= 0 ? 0 : Math.min(snapshot.index, restoredLength - 1);

  return { restoredProgress, clampedIndex };
}
