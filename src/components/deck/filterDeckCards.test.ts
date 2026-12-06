import { describe, expect, it } from "vitest";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import type { ProgressState } from "@/lib/progress/storage";
import { filterDeckCards } from "./filterDeckCards";

const ALL_CARDS = [...TEST_CARDS, CAP_CARD];

const EMPTY_PROGRESS: ProgressState = {
  masteredIds: [],
  reviewIds: [],
  bookmarkedIds: [],
};

describe("filterDeckCards", () => {
  it("returns all cards when topic, difficulty, and status filters are 'all'", () => {
    const result = filterDeckCards(ALL_CARDS, {
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "all",
      progress: EMPTY_PROGRESS,
    });

    expect(result.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);
  });

  it("filters by topic and difficulty independently and in combination", () => {
    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "data-storage",
        selectedDifficulty: "all",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }).map((card) => card.id),
    ).toEqual(["card-db"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "advanced",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "backend-apis",
        selectedDifficulty: "advanced",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }),
    ).toEqual([]);
  });

  it("filters by review and bookmarked queues combined with topic/difficulty", () => {
    const progress: ProgressState = {
      masteredIds: ["card-web"],
      reviewIds: ["card-db", "card-cap"],
      bookmarkedIds: ["card-web", "card-cap"],
    };

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "review",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-db", "card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "distributed-systems",
        selectedDifficulty: "advanced",
        statusFilter: "bookmarked",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);
  });

  it("returns an empty array when given no cards", () => {
    expect(
      filterDeckCards([], {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }),
    ).toEqual([]);
  });
});
