import type { Card, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import type { ProgressState } from "@/lib/progress/storage";
import type { TopicStats } from "./constants";

/**
 * Active-card progress and note counts derived by intersecting persisted IDs with the loaded deck.
 */
export interface DeckProgressCounts {
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
  notedCount: number;
}

/**
 * Returns true when `cardId` has an own, non-empty trimmed personal note in `notes`.
 * Uses `hasOwnProperty` so prototype keys like `toString` or `constructor` never match.
 */
export function hasCardNote(notes: NotesMap, cardId: string): boolean {
  return (
    Object.prototype.hasOwnProperty.call(notes, cardId) &&
    notes[cardId].trim().length > 0
  );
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
 * Counts unique persisted progress IDs and non-empty personal notes present in the active
 * card set so stale, blank, or duplicate `localStorage` entries never inflate queue badges.
 */
export function computeProgressCounts(
  cards: readonly Card[],
  progress: ProgressState,
  notes: NotesMap = EMPTY_NOTES,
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
  let notedCount = 0;
  for (const id of activeCardIds) {
    if (hasCardNote(notes, id)) {
      notedCount += 1;
    }
  }

  return {
    masteredCount: activeMastered.size,
    reviewCount: activeReview.size,
    bookmarkedCount: activeBookmarked.size,
    unseenCount: cards.length - activeSeen.size,
    notedCount,
  };
}
