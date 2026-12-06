import { describe, expect, it } from "vitest";
import { searchDeckCards } from "@/components/deck/searchDeckCards";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";

const THREE_CARDS = [...TEST_CARDS, CAP_CARD];

describe("searchDeckCards", () => {
  it("returns all cards in deck order when the query is blank or whitespace", () => {
    expect(searchDeckCards(THREE_CARDS, "").map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);
    expect(searchDeckCards(THREE_CARDS, "   ").map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);
  });

  it("matches by card title, prompt, topic slug, and topic display label case-insensitively", () => {
    expect(searchDeckCards(THREE_CARDS, "mvcc").map((c) => c.id)).toEqual([
      "card-db",
    ]);
    expect(
      searchDeckCards(THREE_CARDS, "during a partition").map((c) => c.id),
    ).toEqual(["card-cap"]);
    expect(
      searchDeckCards(THREE_CARDS, "data-storage").map((c) => c.id),
    ).toEqual(["card-db"]);
    expect(
      searchDeckCards(THREE_CARDS, "Backend & APIs").map((c) => c.id),
    ).toEqual(["card-web"]);
  });

  it("requires all whitespace-separated tokens to match across searchable fields", () => {
    expect(
      searchDeckCards(THREE_CARDS, "postgres locks").map((c) => c.id),
    ).toEqual(["card-db"]);
    expect(
      searchDeckCards(THREE_CARDS, "distributed cap").map((c) => c.id),
    ).toEqual(["card-cap"]);
    expect(searchDeckCards(THREE_CARDS, "mvcc partition")).toEqual([]);
  });

  it("ranks title prefix and title matches ahead of prompt-only matches", () => {
    const cards = [
      {
        ...TEST_CARDS[0],
        id: "prompt-only",
        title: "Write Locks",
        prompt: "How does MVCC compare with coarse write locks?",
      },
      {
        ...TEST_CARDS[1],
        id: "title-substring",
        title: "PostgreSQL MVCC",
      },
      {
        ...CAP_CARD,
        id: "title-prefix",
        title: "MVCC Snapshots",
      },
    ];

    expect(searchDeckCards(cards, "mvcc").map((c) => c.id)).toEqual([
      "title-prefix",
      "title-substring",
      "prompt-only",
    ]);
  });
});
