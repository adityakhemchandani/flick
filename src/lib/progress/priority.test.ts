import { describe, expect, it } from "vitest";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import type { Card } from "@/lib/cards/schema";
import {
  applyCardOrder,
  getCardPriorityTier,
  orderCardsByPriority,
  shuffleCards,
} from "./priority";
import { EMPTY_PROGRESS } from "./storage";

const FOUR_CARDS: readonly Card[] = [
  ...TEST_CARDS,
  CAP_CARD,
  { ...CAP_CARD, id: "card-raft", title: "Raft Consensus" },
];

describe("getCardPriorityTier", () => {
  it("classifies review, unseen, and mastered cards with review taking precedence on overlap", () => {
    const progress = {
      masteredIds: ["card-web", "card-overlap"],
      reviewIds: ["card-db", "card-overlap"],
    };

    expect(getCardPriorityTier("card-db", progress)).toBe("review");
    expect(getCardPriorityTier("card-cap", progress)).toBe("unseen");
    expect(getCardPriorityTier("card-web", progress)).toBe("mastered");
    expect(getCardPriorityTier("card-overlap", progress)).toBe("review");
  });
});

describe("orderCardsByPriority", () => {
  it("orders cards by review -> unseen -> mastered while preserving relative order within each tier", () => {
    const ordered = orderCardsByPriority(FOUR_CARDS, {
      masteredIds: ["card-web", "card-cap"],
      reviewIds: ["card-raft"],
    });

    expect(ordered.map((card) => card.id)).toEqual([
      "card-raft", // review
      "card-db", // unseen
      "card-web", // mastered (1st original)
      "card-cap", // mastered (2nd original)
    ]);
    // Input array is never mutated
    expect(FOUR_CARDS.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
      "card-raft",
    ]);
  });

  it("preserves static input order when progress is empty (SSR baseline)", () => {
    const ordered = orderCardsByPriority(FOUR_CARDS, EMPTY_PROGRESS);

    expect(ordered.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
      "card-raft",
    ]);
  });

  it("preserves relative order across multiple cards in every tier and ignores stale or duplicate IDs", () => {
    const sixCards: readonly Card[] = [
      ...FOUR_CARDS,
      { ...CAP_CARD, id: "card-5", title: "Consistent Hashing" },
      { ...CAP_CARD, id: "card-6", title: "Circuit Breaker" },
    ];

    const ordered = orderCardsByPriority(sixCards, {
      masteredIds: ["card-web", "card-5", "stale-mastered", "card-web"],
      reviewIds: ["stale-review", "card-cap", "card-6", "card-cap"],
    });

    expect(ordered.map((card) => card.id)).toEqual([
      "card-cap", // review (1st)
      "card-6", // review (2nd)
      "card-db", // unseen (1st)
      "card-raft", // unseen (2nd)
      "card-web", // mastered (1st)
      "card-5", // mastered (2nd)
    ]);
  });

  it("prioritizes review over mastered when a card ID appears in both sets", () => {
    const ordered = orderCardsByPriority(FOUR_CARDS, {
      masteredIds: ["card-web", "card-cap"],
      reviewIds: ["card-cap"],
    });

    expect(ordered.map((card) => card.id)).toEqual([
      "card-cap",
      "card-db",
      "card-raft",
      "card-web",
    ]);
  });

  it("handles empty and single-card decks cleanly", () => {
    expect(orderCardsByPriority([], EMPTY_PROGRESS)).toEqual([]);
    expect(
      orderCardsByPriority([CAP_CARD], {
        masteredIds: ["card-cap"],
        reviewIds: [],
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);
  });
});

describe("applyCardOrder", () => {
  it("reorders cards by a captured ID list, ignores stale/duplicate IDs, and appends new cards", () => {
    const ordered = applyCardOrder(FOUR_CARDS, [
      "card-cap",
      "stale-id",
      "card-web",
      "card-cap",
    ]);

    expect(ordered.map((card) => card.id)).toEqual([
      "card-cap",
      "card-web",
      "card-db",
      "card-raft",
    ]);
  });
});

describe("shuffleCards", () => {
  it("shuffles cards deterministically with a supplied RNG without mutating the input array", () => {
    // Fisher-Yates from i=3..1 with random()=0 rotates index 0 to the end: [1, 2, 3, 0]
    const shuffled = shuffleCards(FOUR_CARDS, () => 0);

    expect(shuffled.map((card) => card.id)).toEqual([
      "card-db",
      "card-cap",
      "card-raft",
      "card-web",
    ]);
    expect(shuffled).not.toBe(FOUR_CARDS);
    // Input array stays untouched
    expect(FOUR_CARDS.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
      "card-raft",
    ]);

    // Deterministic seeded sequence preserves exact card set
    const values = [0.5, 0.2, 0.9];
    let step = 0;
    const seeded = shuffleCards(FOUR_CARDS, () => values[step++] ?? 0);
    expect(seeded).toHaveLength(FOUR_CARDS.length);
    expect([...seeded.map((c) => c.id)].sort()).toEqual(
      [...FOUR_CARDS.map((c) => c.id)].sort(),
    );
  });

  it("handles empty, single-card, and out-of-range or NaN RNG outputs safely", () => {
    expect(shuffleCards([], () => 0)).toEqual([]);
    expect(shuffleCards([CAP_CARD], () => 0).map((c) => c.id)).toEqual([
      "card-cap",
    ]);

    const boundaryValues = [1, -0.5, Number.NaN];
    let idx = 0;
    const clamped = shuffleCards(FOUR_CARDS, () => boundaryValues[idx++] ?? 1);
    expect(clamped).toHaveLength(FOUR_CARDS.length);
    expect([...clamped.map((c) => c.id)].sort()).toEqual(
      [...FOUR_CARDS.map((c) => c.id)].sort(),
    );
  });
});
