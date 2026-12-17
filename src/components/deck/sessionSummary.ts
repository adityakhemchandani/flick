import type { Card } from "@/lib/cards/schema";
import type {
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
 * (`review`, `mastered`, or `unseen`) has been completed by triaging `activeCardId`.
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

  if (
    removedFromReviewQueue ||
    removedFromMasteredQueue ||
    removedFromUnseenQueue
  ) {
    const remainingCards = filteredCards.filter(
      (card) => card.id !== activeCardId,
    );
    const nextLength = remainingCards.length;
    const nextIndexAfterRemoval =
      nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1);

    // Clearing the final card in Needs review, Mastered, or Unseen completes that queue only
    // when no matching cards remain outside an active sprint; otherwise complete the pass.
    const completeReason: SessionCompleteReason | null =
      nextLength <= 0
        ? hasMoreInQueueAfterRemoval
          ? "deck-pass"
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
