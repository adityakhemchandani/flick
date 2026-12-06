import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
import type { StatusFilter } from "./constants";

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
