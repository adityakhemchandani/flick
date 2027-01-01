import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import { orderCardsByPriority } from "@/lib/progress/priority";
import type { ProgressState } from "@/lib/progress/storage";
import {
  EMPTY_SRS,
  hasSrsEntries,
  isCardDue,
  type SrsMap,
} from "@/lib/srs/schedule";
import { getLocalDateString } from "@/lib/streak/calendar";
import type { PassSize, StatusFilter, UndoSnapshot } from "./constants";
import { hasCardNote } from "./deckCounts";
import { applySprintSlice } from "./sprint";

export {
  computeProgressCounts,
  computeTopicStats,
  hasCardNote,
  resolveActiveCardMeta,
  type ActiveCardMeta,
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
  srs?: SrsMap;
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
 * Filters concept cards by active topic, difficulty, and due/unseen/mastered/review/bookmark/noted queue status.
 */
export function filterDeckCards(
  cards: readonly Card[],
  {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
    notes = EMPTY_NOTES,
    srs = EMPTY_SRS,
    retryCardIds = null,
  }: DeckFilterCriteria,
): Card[] {
  if (retryCardIds !== null) {
    // When replaying missed cards from a completed pass, restrict exclusively to those IDs
    // so cards previously missed inside unseen/mastered passes remain reachable after entering reviewIds.
    const retryIdSet = new Set(retryCardIds);
    return cards.filter((card) => retryIdSet.has(card.id));
  }

  // Resolve today once only when filtering the due queue with persisted SRS entries (SSR-safe).
  const resolvedToday =
    statusFilter === "due" && hasSrsEntries(srs)
      ? getLocalDateString()
      : undefined;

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
      statusFilter === "due" &&
      (progress.reviewIds.includes(card.id) ||
        !progress.masteredIds.includes(card.id) ||
        !isCardDue(srs, card.id, resolvedToday))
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
  const freshOrderedCards = orderCardsByPriority(
    cards,
    criteria.progress,
    criteria.srs,
  );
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
 * Merges an undo triage snapshot with live bookmark IDs, notes, and restored SRS state, clamping
 * the restored index against the resulting filtered deck length to prevent wrap-around when queues shrink.
 */
export function resolveRestoredUndo(
  cards: readonly Card[],
  snapshot: UndoSnapshot,
  liveBookmarkedIds: ProgressState["bookmarkedIds"],
  liveNotes: NotesMap = EMPTY_NOTES,
  liveSrs: SrsMap = EMPTY_SRS,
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
    srs: snapshot.previousSrs ?? liveSrs,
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
