import { describe, expect, it } from "vitest";
import {
  searchDeckCardMatches,
  searchDeckCards,
} from "@/components/deck/searchDeckCards";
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
    expect(
      searchDeckCardMatches(THREE_CARDS, "").every(
        (entry) => entry.matchContext === undefined,
      ),
    ).toBe(true);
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

  it("matches explanation, example.label, and example.body case-insensitively with accurate matchContext", () => {
    expect(
      searchDeckCardMatches(THREE_CARDS, "CONSISTENT SNAPSHOTS").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "explanation" }]);

    expect(
      searchDeckCardMatches(THREE_CARDS, "concurrent report").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "example" }]);

    expect(
      searchDeckCardMatches(THREE_CARDS, "ADA@EXAMPLE.COM").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-web", matchContext: "example" }]);
  });

  it("requires all whitespace-separated tokens to match across primary, explanation, and example fields", () => {
    expect(
      searchDeckCards(THREE_CARDS, "postgres locks").map((c) => c.id),
    ).toEqual(["card-db"]);
    expect(
      searchDeckCards(THREE_CARDS, "distributed cap").map((c) => c.id),
    ).toEqual(["card-cap"]);
    expect(
      searchDeckCardMatches(THREE_CARDS, "postgres snapshots").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "explanation" }]);
    expect(
      searchDeckCardMatches(THREE_CARDS, "postgres 12:03").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "example" }]);
    expect(
      searchDeckCardMatches(THREE_CARDS, "snapshots 12:03").map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "explanation-and-example" }]);
    expect(searchDeckCards(THREE_CARDS, "mvcc partition")).toEqual([]);
    expect(searchDeckCards(THREE_CARDS, "snapshots 42")).toEqual([]);
  });

  it("ranks title, topic, and prompt matches strictly ahead of explanation, example.label, and example.body fallbacks", () => {
    const cards = [
      {
        ...TEST_CARDS[0],
        id: "example-body-only",
        title: "HTTP Caching",
        prompt: "How do clients validate cached responses?",
        explanation: "Conditional requests save bandwidth.",
        example: {
          kind: "code" as const,
          label: "Conditional GET",
          body: "HTTP/1.1 304 Not Modified",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "example-label-only",
        title: "Browser Cache Validation",
        prompt: "When does a browser reuse a cached asset?",
        explanation: "Revalidation avoids re-downloading unchanged bodies.",
        example: {
          kind: "code" as const,
          label: "304 revalidation flow",
          body: "GET /app.js If-None-Match: v1",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "explanation-only",
        title: "ETag Fingerprints",
        prompt: "How do ETags avoid transferring unchanged payloads?",
        explanation: "The server responds with 304 Not Modified.",
        example: {
          kind: "code" as const,
          label: "ETag header",
          body: 'ETag: "v4-9a8b7c"',
        },
      },
      {
        ...TEST_CARDS[0],
        id: "prompt-only",
        title: "Conditional GET Semantics",
        prompt: "When should an API return 304 instead of 200?",
        explanation: "Return it when the representation has not changed.",
        example: {
          kind: "scenario" as const,
          label: "Feed refresh",
          body: "Unchanged timeline skips payload transfer.",
        },
      },
      {
        ...TEST_CARDS[1],
        id: "title-substring",
        title: "HTTP 304 Not Modified",
        prompt: "How does cache revalidation work?",
        explanation: "Signals cached entity is still fresh.",
        example: {
          kind: "code" as const,
          label: "Cache hit",
          body: "GET /feed",
        },
      },
      {
        ...CAP_CARD,
        id: "title-prefix",
        title: "304 Conditional Caching",
        prompt: "Why do CDNs rely on validators?",
        explanation: "Validators cut egress.",
        example: {
          kind: "scenario" as const,
          label: "CDN edge",
          body: "Edge revalidates with origin.",
        },
      },
    ];

    const matches = searchDeckCardMatches(cards, "304");
    expect(matches.map((entry) => entry.card.id)).toEqual([
      "title-prefix",
      "title-substring",
      "prompt-only",
      "explanation-only",
      "example-label-only",
      "example-body-only",
    ]);
    expect(matches.map((entry) => entry.matchContext)).toEqual([
      undefined,
      undefined,
      undefined,
      "explanation",
      "example",
      "example",
    ]);
  });

  it("ranks primary multi-token matches ahead of explanation and example phrase fallbacks", () => {
    const cards = [
      {
        ...TEST_CARDS[0],
        id: "explanation-phrase",
        title: "Response Validators",
        prompt: "Why validate cached payloads?",
        explanation: "Use postgres locks carefully during migrations.",
        example: {
          kind: "scenario" as const,
          label: "Migration",
          body: "Keep transactions short.",
        },
      },
      {
        ...TEST_CARDS[1],
        id: "primary-cross-field",
        title: "PostgreSQL MVCC",
        prompt: "How does MVCC avoid read locks?",
      },
    ];

    const matches = searchDeckCardMatches(cards, "postgres locks");
    expect(matches.map((entry) => entry.card.id)).toEqual([
      "primary-cross-field",
      "explanation-phrase",
    ]);
    expect(matches.map((entry) => entry.matchContext)).toEqual([
      undefined,
      "explanation",
    ]);
  });

  it("orders multi-token secondary tiers (explanation phrase -> explanation tokens -> example label -> example body -> example tokens -> cross-field) and handles repeated whitespace", () => {
    const cards = [
      {
        ...TEST_CARDS[0],
        id: "tier-11-explanation-and-example",
        title: "Card One",
        prompt: "General question",
        explanation: "Handles alpha gracefully during deploys.",
        example: {
          kind: "scenario" as const,
          label: "Rollout",
          body: "Observes omega latency spikes.",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "tier-10-example-cross-label-body",
        title: "Card Two",
        prompt: "General question",
        explanation: "Unrelated summary.",
        example: {
          kind: "code" as const,
          label: "Alpha handler",
          body: "return omega();",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "tier-9-example-body-phrase",
        title: "Card Three",
        prompt: "General question",
        explanation: "Unrelated summary.",
        example: {
          kind: "code" as const,
          label: "Handler",
          body: "const pair = 'alpha omega';",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "tier-8-example-label-phrase",
        title: "Card Four",
        prompt: "General question",
        explanation: "Unrelated summary.",
        example: {
          kind: "scenario" as const,
          label: "Alpha omega scenario",
          body: "Unrelated body.",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "tier-7-explanation-tokens",
        title: "Card Five",
        prompt: "General question",
        explanation: "Combines alpha semantics with omega guarantees.",
        example: {
          kind: "scenario" as const,
          label: "Scenario",
          body: "Unrelated body.",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "tier-6-explanation-phrase",
        title: "Card Six",
        prompt: "General question",
        explanation: "Provides alpha omega guarantees.",
        example: {
          kind: "scenario" as const,
          label: "Scenario",
          body: "Unrelated body.",
        },
      },
    ];

    const matches = searchDeckCardMatches(cards, "   ALPHA omega  ");
    expect(matches.map((entry) => entry.card.id)).toEqual([
      "tier-6-explanation-phrase",
      "tier-7-explanation-tokens",
      "tier-8-example-label-phrase",
      "tier-9-example-body-phrase",
      "tier-10-example-cross-label-body",
      "tier-11-explanation-and-example",
    ]);
    expect(matches.map((entry) => entry.matchContext)).toEqual([
      "explanation",
      "explanation",
      "example",
      "example",
      "example",
      "explanation-and-example",
    ]);
    expect(searchDeckCards(cards, "   ALPHA omega  ").map((c) => c.id)).toEqual(
      matches.map((entry) => entry.card.id),
    );
    // Repeated internal whitespace still matches all 6 cards via multi-token AND
    expect(searchDeckCards(cards, "ALPHA    omega")).toHaveLength(6);
  });

  it("attributes matchContext to explanation when a missing secondary token matches both explanation and example", () => {
    const dualSecondaryCard = {
      ...TEST_CARDS[0],
      id: "dual-secondary",
      title: "Retry Budgets",
      prompt: "How do retry budgets prevent overload?",
      explanation: "Cap attempts using a token-bucket ratio.",
      example: {
        kind: "code" as const,
        label: "token-bucket config",
        body: "maxRatio: 0.1 // token-bucket",
      },
    };

    expect(
      searchDeckCardMatches([dualSecondaryCard], "retry token-bucket"),
    ).toEqual([
      {
        card: dualSecondaryCard,
        matchContext: "explanation",
      },
    ]);
  });

  it("preserves original deck order deterministically when secondary-field scores tie", () => {
    const cards = [
      {
        ...TEST_CARDS[0],
        id: "first-example-tie",
        title: "Card Alpha",
        prompt: "First prompt",
        explanation: "First explanation",
        example: {
          kind: "code" as const,
          label: "Alpha snippet",
          body: "compare-and-swap(ptr, expected, next)",
        },
      },
      {
        ...TEST_CARDS[1],
        id: "second-example-tie",
        title: "Card Beta",
        prompt: "Second prompt",
        explanation: "Second explanation",
        example: {
          kind: "code" as const,
          label: "Beta snippet",
          body: "retry compare-and-swap loop",
        },
      },
    ];

    expect(
      searchDeckCards(cards, "compare-and-swap").map((card) => card.id),
    ).toEqual(["first-example-tie", "second-example-tie"]);
  });

  it("matches personal notes below primary, explanation, and example tiers and sets matchContext to note", () => {
    const notesByCardId = {
      "card-web": "Interview mnemonic: retry-safe webhook delivery",
      "card-db": "Compare with Oracle rollback segments during snapshots",
      "card-cap": "   ",
    };

    // Note-only match surfaces matchContext: "note"
    expect(
      searchDeckCardMatches(THREE_CARDS, "WEBHOOK", notesByCardId).map(
        (entry) => ({ id: entry.card.id, matchContext: entry.matchContext }),
      ),
    ).toEqual([{ id: "card-web", matchContext: "note" }]);

    // Multi-token note match (non-contiguous) surfaces matchContext: "note"
    expect(
      searchDeckCardMatches(
        THREE_CARDS,
        "mnemonic delivery",
        notesByCardId,
      ).map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-web", matchContext: "note" }]);

    // Cross-field primary + note and explanation + note both attribute matchContext: "note"
    expect(
      searchDeckCardMatches(
        THREE_CARDS,
        "idempotent webhook",
        notesByCardId,
      ).map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-web", matchContext: "note" }]);

    expect(
      searchDeckCardMatches(
        THREE_CARDS,
        "consistent rollback",
        notesByCardId,
      ).map((entry) => ({
        id: entry.card.id,
        matchContext: entry.matchContext,
      })),
    ).toEqual([{ id: "card-db", matchContext: "note" }]);

    // Ranking keeps primary > explanation > example > note
    const rankingCards = [
      {
        ...TEST_CARDS[0],
        id: "note-hit",
        title: "Card Alpha",
        prompt: "General prompt",
        explanation: "General explanation",
        example: { kind: "scenario" as const, label: "Ex", body: "General body" },
      },
      {
        ...TEST_CARDS[0],
        id: "example-hit",
        title: "Card Beta",
        prompt: "General prompt",
        explanation: "General explanation",
        example: {
          kind: "scenario" as const,
          label: "Ex",
          body: "Mentions quorum here",
        },
      },
      {
        ...TEST_CARDS[0],
        id: "explanation-hit",
        title: "Card Gamma",
        prompt: "General prompt",
        explanation: "Explains quorum reads.",
        example: { kind: "scenario" as const, label: "Ex", body: "General body" },
      },
      {
        ...TEST_CARDS[0],
        id: "title-hit",
        title: "Quorum Consensus",
        prompt: "General prompt",
        explanation: "General explanation",
        example: { kind: "scenario" as const, label: "Ex", body: "General body" },
      },
    ];
    const rankingMatches = searchDeckCardMatches(rankingCards, "quorum", {
      "note-hit": "Remember quorum N/2 + 1",
      "title-hit": "Also mentions quorum in note",
    });
    expect(rankingMatches.map((entry) => entry.card.id)).toEqual([
      "title-hit",
      "explanation-hit",
      "example-hit",
      "note-hit",
    ]);
    expect(rankingMatches.map((entry) => entry.matchContext)).toEqual([
      undefined,
      "explanation",
      "example",
      "note",
    ]);

    // Existing callers omitting notesByCardId ignore note text
    expect(searchDeckCardMatches(THREE_CARDS, "webhook")).toEqual([]);
  });
});
