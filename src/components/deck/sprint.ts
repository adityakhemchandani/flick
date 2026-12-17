import type { Card } from "@/lib/cards/schema";
import type { PassSize } from "./constants";

/**
 * Captures up to `passSize` card IDs from an already priority-ordered, filtered deck.
 * Returns `null` when `passSize === "all"` (no sprint cap active).
 */
export function selectSprintCardIds(
  filteredCards: readonly Card[],
  passSize: PassSize,
): string[] | null {
  if (passSize === "all") {
    return null;
  }
  return filteredCards.slice(0, passSize).map((card) => card.id);
}

/**
 * Restricts `filteredCards` to the active sprint slice without mutating the input array.
 *
 * Keeping membership pinned to `sprintCardIds` ensures queue-isolating filters (`unseen`,
 * `review`, `mastered`, `bookmarked`) shrink cleanly down to 0 cards instead of refilling
 * past `N` cards mid-sprint. When `sprintCardIds` is unlocked (`null`), falls back to slicing
 * the top `passSize` cards so freshly restored progress derives a sprint slice immediately.
 */
export function applySprintSlice(
  filteredCards: readonly Card[],
  passSize: PassSize,
  sprintCardIds: readonly string[] | null,
): Card[] {
  if (passSize === "all") {
    return [...filteredCards];
  }
  if (sprintCardIds === null) {
    return filteredCards.slice(0, passSize);
  }
  const sprintIdSet = new Set(sprintCardIds);
  return filteredCards.filter((card) => sprintIdSet.has(card.id));
}
