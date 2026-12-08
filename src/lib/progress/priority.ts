import type { Card } from "@/lib/cards/schema";
import type { ProgressState } from "./storage";

/**
 * Study priority tier used to order concept cards in the default deck.
 */
export type CardPriorityTier = "review" | "unseen" | "mastered";

/**
 * Minimal progress slice required to classify a card's study priority tier.
 */
export type CardPriorityProgress = Pick<
  ProgressState,
  "reviewIds" | "masteredIds"
>;

/**
 * Classifies a card into its retention priority tier (`review` -> `unseen` -> `mastered`).
 * If a malformed storage payload lists a card in both sets, `review` takes precedence.
 */
export function getCardPriorityTier(
  cardId: string,
  progress: CardPriorityProgress,
): CardPriorityTier {
  if (progress.reviewIds.includes(cardId)) {
    return "review";
  }
  if (progress.masteredIds.includes(cardId)) {
    return "mastered";
  }
  return "unseen";
}

/**
 * Deterministically orders cards by priority tier (`review` -> `unseen` -> `mastered`),
 * preserving relative card order within each tier without mutating the input array.
 */
export function orderCardsByPriority(
  cards: readonly Card[],
  progress: CardPriorityProgress,
): Card[] {
  if (cards.length <= 1) {
    return [...cards];
  }

  const reviewSet = new Set(progress.reviewIds);
  const masteredSet = new Set(progress.masteredIds);

  const reviewCards: Card[] = [];
  const unseenCards: Card[] = [];
  const masteredCards: Card[] = [];

  for (const card of cards) {
    // Check review before mastered so corrupted overlapping storage payloads never hide review cards.
    if (reviewSet.has(card.id)) {
      reviewCards.push(card);
    } else if (masteredSet.has(card.id)) {
      masteredCards.push(card);
    } else {
      unseenCards.push(card);
    }
  }

  return [...reviewCards, ...unseenCards, ...masteredCards];
}

/**
 * Reorders `cards` to match a previously captured session ID sequence so triaging a card
 * does not reshuffle the deck mid-pass. Any cards absent from `orderedIds` are appended
 * in their original relative order.
 */
export function applyCardOrder(
  cards: readonly Card[],
  orderedIds: readonly string[],
): Card[] {
  const cardById = new Map<string, Card>();
  for (const card of cards) {
    cardById.set(card.id, card);
  }

  const ordered: Card[] = [];
  const placedIds = new Set<string>();

  for (const id of orderedIds) {
    if (placedIds.has(id)) {
      continue;
    }
    const card = cardById.get(id);
    if (card) {
      ordered.push(card);
      placedIds.add(id);
    }
  }

  for (const card of cards) {
    if (!placedIds.has(card.id)) {
      ordered.push(card);
    }
  }

  return ordered;
}
