import { describe, expect, it } from "vitest";
import type { Card } from "@/lib/cards/schema";
import { TEST_CARDS } from "./testFixtures";
import { applySprintSlice, selectSprintCardIds } from "./sprint";

function makeDeck(count: number): Card[] {
  return Array.from({ length: count }, (_, index) => ({
    ...TEST_CARDS[index % TEST_CARDS.length],
    id: `sprint-card-${index + 1}`,
    title: `Sprint Concept ${index + 1}`,
  }));
}

describe("sprint slicing helpers", () => {
  it("selectSprintCardIds returns null for 'all' and caps IDs at 5 or 10 without mutating input", () => {
    const deck = makeDeck(12);
    const snapshot = deck.map((card) => card.id);

    expect(selectSprintCardIds(deck, "all")).toBeNull();
    expect(selectSprintCardIds(deck, 5)).toEqual([
      "sprint-card-1",
      "sprint-card-2",
      "sprint-card-3",
      "sprint-card-4",
      "sprint-card-5",
    ]);
    expect(selectSprintCardIds(deck, 10)).toHaveLength(10);
    expect(selectSprintCardIds(deck.slice(0, 3), 5)).toEqual([
      "sprint-card-1",
      "sprint-card-2",
      "sprint-card-3",
    ]);
    expect(selectSprintCardIds([], 5)).toEqual([]);
    expect(deck.map((card) => card.id)).toEqual(snapshot);
  });

  it("applySprintSlice keeps membership pinned to sprintCardIds without refilling removed cards", () => {
    const deck = makeDeck(12);
    const sprintIds = selectSprintCardIds(deck, 5);
    expect(sprintIds).toHaveLength(5);

    // Full pass returns every card regardless of sprintCardIds
    expect(applySprintSlice(deck, "all", sprintIds)).toHaveLength(12);

    // Simulating a queue-isolating triage removing sprint-card-1 shrinks to 4 cards (never refills sprint-card-6)
    const afterRemoval = deck.slice(1);
    const remaining = applySprintSlice(afterRemoval, 5, sprintIds);
    expect(remaining.map((card) => card.id)).toEqual([
      "sprint-card-2",
      "sprint-card-3",
      "sprint-card-4",
      "sprint-card-5",
    ]);

    // When all sprint cards are removed, slice shrinks cleanly to 0 even though cards 6..12 remain
    expect(applySprintSlice(deck.slice(5), 5, sprintIds)).toEqual([]);
  });

  it("applySprintSlice preserves incoming card order (e.g. shuffled session order) and falls back to top N when unlocked", () => {
    const deck = makeDeck(8);
    const reordered = [deck[4], deck[2], deck[0], deck[3], deck[1], deck[5], deck[6], deck[7]];
    const sprintIds = ["sprint-card-1", "sprint-card-2", "sprint-card-3", "sprint-card-4", "sprint-card-5"];

    expect(
      applySprintSlice(reordered, 5, sprintIds).map((card) => card.id),
    ).toEqual([
      "sprint-card-5",
      "sprint-card-3",
      "sprint-card-1",
      "sprint-card-4",
      "sprint-card-2",
    ]);

    // Unlocked sprintCardIds (null) slices top N from incoming filtered order
    expect(applySprintSlice(deck, 5, null).map((card) => card.id)).toEqual([
      "sprint-card-1",
      "sprint-card-2",
      "sprint-card-3",
      "sprint-card-4",
      "sprint-card-5",
    ]);
    expect(applySprintSlice(deck, 5, [])).toEqual([]);
  });

  it("applySprintSlice supports 10-card sprints across >10, <10, and pinned slices", () => {
    const twelveCards = makeDeck(12);
    expect(applySprintSlice(twelveCards, 10, null)).toHaveLength(10);
    expect(applySprintSlice(twelveCards.slice(0, 6), 10, null)).toHaveLength(6);

    const pinnedTen = selectSprintCardIds(twelveCards, 10);
    expect(
      applySprintSlice(twelveCards.slice(3), 10, pinnedTen),
    ).toHaveLength(7);
  });
});
