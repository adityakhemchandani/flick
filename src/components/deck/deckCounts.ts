import type { Card, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import type { ProgressState } from "@/lib/progress/storage";
import type { TopicStats } from "./constants";

/**
 * Active-card progress and personal-note counts derived by intersecting persisted IDs
 * with the loaded deck.
 */
export interface DeckProgressCounts {
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
  notedCount: number;
}

/**
 * Returns true when `cardId` has a non-blank personal note as an own property on `notes`.
 */
export function hasCardNote(notes: NotesMap, cardId: string): boolean {
  // Check own property to guard against inherited Object.prototype keys (e.g., "toString", "constructor").
  return (
    Object.prototype.hasOwnProperty.call(notes, cardId) &&
    typeof notes[cardId] === "string" &&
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

  // Intersect notes against unique active card IDs without touching localStorage so SSR stays deterministic.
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
