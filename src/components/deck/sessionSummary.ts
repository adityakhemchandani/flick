import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import type {
  PassSize,
  SessionCompleteReason,
  SessionSummary,
  SessionTriageMap,
  StatusFilter,
} from "./constants";

/**
 * Outcome of applying a triage action to the current session pass.
 */
export interface SessionTriageTransition {
  nextSessionTriage: SessionTriageMap;
  completeReason: SessionCompleteReason | null;
  removedFromQueue: boolean;
  nextIndexAfterRemoval: number;
}

/**
 * Returns true when every card in the provided deck has been triaged at least once
 * during the current session pass.
 */
export function hasCompletedDeckPass(
  deckCards: readonly Card[],
  sessionTriage: SessionTriageMap,
): boolean {
  return (
    deckCards.length > 0 &&
    deckCards.every((card) => Boolean(sessionTriage[card.id]))
  );
}

/**
 * Computes the next session triage map and whether the current pass or active queue
 * (`due`, `review`, `mastered`, or `unseen`) has been completed by triaging `activeCardId`.
 * Pass `hasMoreInQueueAfterRemoval = true` when an active sprint slice hits 0 cards
 * while additional matching cards remain outside the sprint so the pass completes
 * without falsely reporting the entire queue cleared.
 */
export function resolveSessionTriageTransition(
  filteredCards: readonly Card[],
  activeCardId: string,
  safeIndex: number,
  statusFilter: StatusFilter,
  status: "mastered" | "review",
  sessionTriage: SessionTriageMap,
  hasMoreInQueueAfterRemoval = false,
): SessionTriageTransition {
  const nextSessionTriage: SessionTriageMap = {
    ...sessionTriage,
    [activeCardId]: status,
  };

  const removedFromReviewQueue =
    statusFilter === "review" && status === "mastered";
  const removedFromMasteredQueue =
    statusFilter === "mastered" && status === "review";
  const removedFromUnseenQueue = statusFilter === "unseen";
  // Any triage inside Due removes the card from today's due queue (either scheduled forward or moved to review).
  const removedFromDueQueue = statusFilter === "due";

  if (
    removedFromReviewQueue ||
    removedFromMasteredQueue ||
    removedFromUnseenQueue ||
    removedFromDueQueue
  ) {
    const remainingCards = filteredCards.filter(
      (card) => card.id !== activeCardId,
    );
    const nextLength = remainingCards.length;
    const nextIndexAfterRemoval =
      nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1);

    // Clearing the final card in Due, Needs review, Mastered, or Unseen completes that queue only
    // when no matching cards remain outside an active sprint; otherwise complete the pass.
    const completeReason: SessionCompleteReason | null =
      nextLength <= 0
        ? hasMoreInQueueAfterRemoval
          ? "deck-pass"
          : removedFromDueQueue
            ? "due-cleared"
            : removedFromUnseenQueue
              ? "unseen-cleared"
              : removedFromMasteredQueue
                ? "mastered-cleared"
                : "review-cleared"
        : hasCompletedDeckPass(remainingCards, nextSessionTriage)
          ? "deck-pass"
          : null;

    return {
      nextSessionTriage,
      completeReason,
      removedFromQueue: true,
      nextIndexAfterRemoval,
    };
  }

  return {
    nextSessionTriage,
    completeReason: hasCompletedDeckPass(filteredCards, nextSessionTriage)
      ? "deck-pass"
      : null,
    removedFromQueue: false,
    nextIndexAfterRemoval: 0,
  };
}

/**
 * Derives mastered, needs-review, and total triaged counts for the active session pass.
 */
export function buildSessionSummary(
  sessionTriage: SessionTriageMap,
  reason: SessionCompleteReason,
): SessionSummary {
  let masteredCount = 0;
  let reviewCount = 0;

  for (const outcome of Object.values(sessionTriage)) {
    if (outcome === "mastered") {
      masteredCount += 1;
    } else {
      reviewCount += 1;
    }
  }

  return {
    masteredCount,
    reviewCount,
    totalTriaged: masteredCount + reviewCount,
    reason,
  };
}

/**
 * Extracts active card IDs marked `"review"` during the current session pass,
 * intersecting against loaded `cards` so stale IDs are excluded deterministically.
 */
export function extractMissedCardIds(
  sessionTriage: SessionTriageMap,
  cards: readonly Card[],
): string[] {
  const activeCardIds = new Set(cards.map((card) => card.id));
  const missed: string[] = [];
  for (const [cardId, outcome] of Object.entries(sessionTriage)) {
    if (outcome === "review" && activeCardIds.has(cardId)) {
      missed.push(cardId);
    }
  }
  return missed;
}

/**
 * Inputs for deciding whether `Retry missed (N)` adds value alongside `Study review queue`.
 */
export interface RetryMissedVisibilityInput {
  missedCardIds: readonly string[];
  reviewQueueCount: number;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  passSize: PassSize;
  isRetryPass: boolean;
}

/**
 * Returns `true` when `Retry missed (N)` should be surfaced in `SessionSummaryCard`,
 * suppressing it when zero cards were missed or when it would identically duplicate
 * `Study review queue (N)` (completing the full unfiltered `review` queue with `passSize === "all"`).
 */
export function shouldShowRetryMissed({
  missedCardIds,
  reviewQueueCount,
  selectedTopic,
  selectedDifficulty,
  statusFilter,
  passSize,
  isRetryPass,
}: RetryMissedVisibilityInput): boolean {
  if (missedCardIds.length === 0) {
    return false;
  }

  // When already studying the full unfiltered Needs review queue without a sprint cap,
  // every remaining review card equals the missed cards from this pass, making Retry missed redundant.
  const isFullUnfilteredReviewQueue =
    !isRetryPass &&
    selectedTopic === "all" &&
    selectedDifficulty === "all" &&
    statusFilter === "review" &&
    passSize === "all";

  if (
    isFullUnfilteredReviewQueue &&
    missedCardIds.length === reviewQueueCount
  ) {
    return false;
  }

  return true;
}

/**
 * Derives both all missed card IDs from a completed pass and the actionable subset shown on `Retry missed`,
 * returning empty arrays while a pass is still in progress (including SSR).
 */
export function resolveSessionMissedCards(
  isSessionComplete: boolean,
  sessionTriage: SessionTriageMap,
  cards: readonly Card[],
  visibility: Omit<RetryMissedVisibilityInput, "missedCardIds">,
): { missedCardIds: string[]; actionableMissedCardIds: string[] } {
  if (!isSessionComplete) {
    return { missedCardIds: [], actionableMissedCardIds: [] };
  }
  const missedCardIds = extractMissedCardIds(sessionTriage, cards);
  const actionableMissedCardIds = shouldShowRetryMissed({
    missedCardIds,
    ...visibility,
  })
    ? missedCardIds
    : [];
  return { missedCardIds, actionableMissedCardIds };
}
