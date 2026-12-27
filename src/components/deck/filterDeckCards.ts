import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import { orderCardsByPriority } from "@/lib/progress/priority";
import type { ProgressState } from "@/lib/progress/storage";
import type { PassSize, StatusFilter, UndoSnapshot } from "./constants";
import { hasCardNote } from "./deckCounts";
import { applySprintSlice } from "./sprint";

export {
  computeProgressCounts,
  computeTopicStats,
  findWeakestTopic,
  hasCardNote,
  type DeckProgressCounts,
} from "./deckCounts";

/**
 * Filter criteria applied to the study deck.
 */
export interface DeckFilterCriteria {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  progress: ProgressState;
  notes?: NotesMap;
}

/**
 * Resolved deck target when jumping directly to a card via Quick Search.
 */
export interface CardJumpTarget {
  index: number;
  resetFilters: boolean;
}

/**
 * Filters concept cards by active topic, difficulty, and unseen/mastered/review/bookmark/noted queue status.
 */
export function filterDeckCards(
  cards: readonly Card[],
  {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
    notes = EMPTY_NOTES,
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
    if (statusFilter === "noted" && !hasCardNote(notes, card.id)) {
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
 * Merges an undo triage snapshot with live bookmark IDs and notes, clamping the restored index
 * against the resulting filtered deck length to prevent wrap-around when bookmarks or notes shrink.
 */
export function resolveRestoredUndo(
  cards: readonly Card[],
  snapshot: UndoSnapshot,
  liveBookmarkedIds: ProgressState["bookmarkedIds"],
  liveNotes: NotesMap = EMPTY_NOTES,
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
    notes: liveNotes,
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
