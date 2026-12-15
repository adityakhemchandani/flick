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

/**
 * Returns a new array containing the same cards in uniformly shuffled order
 * using the Fisher-Yates algorithm without mutating the input array.
 * Accepts an optional RNG returning values in `[0, 1)` for deterministic tests.
 */
export function shuffleCards(
  cards: readonly Card[],
  random: () => number = Math.random,
): Card[] {
  if (cards.length <= 1) {
    return [...cards];
  }

  const shuffled = [...cards];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const raw = random();
    // Clamp RNG output into [0, 1) so malformed or boundary stubs never index outside [0, i].
    const clamped = Number.isFinite(raw)
      ? Math.min(Math.max(raw, 0), 1 - Number.EPSILON)
      : 0;
    const j = Math.min(i, Math.floor(clamped * (i + 1)));
    const temp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = temp;
  }

  return shuffled;
}

/**
 * Shuffles cards independently within each retention priority tier
 * (`review` -> `unseen` -> `mastered`) without mutating the input array and returns
 * the resulting `sessionOrderIds`. Matches `orderCardsByPriority` overlap precedence
 * (`review` wins over `mastered`). Accepts an optional RNG in `[0, 1)` for deterministic tests.
 */
export function shuffleCardsByPriority(
  cards: readonly Card[],
  progress: CardPriorityProgress,
  random: () => number = Math.random,
): string[] {
  if (cards.length <= 1) {
    return cards.map((card) => card.id);
  }

  const reviewSet = new Set(progress.reviewIds);
  const masteredSet = new Set(progress.masteredIds);

  const reviewCards: Card[] = [];
  const unseenCards: Card[] = [];
  const masteredCards: Card[] = [];

  for (const card of cards) {
    // Check review before mastered so overlapping storage payloads keep review priority consistent.
    if (reviewSet.has(card.id)) {
      reviewCards.push(card);
    } else if (masteredSet.has(card.id)) {
      masteredCards.push(card);
    } else {
      unseenCards.push(card);
    }
  }

  return [
    ...shuffleCards(reviewCards, random),
    ...shuffleCards(unseenCards, random),
    ...shuffleCards(masteredCards, random),
  ].map((card) => card.id);
}
