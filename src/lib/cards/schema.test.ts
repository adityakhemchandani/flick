import { describe, expect, it } from "vitest";
import { SEED_CARDS } from "@/data/cards";
import { BACKEND_API_CARDS } from "@/data/topics/backend-apis";
import { CONCURRENCY_RUNTIME_CARDS } from "@/data/topics/concurrency-runtime";
import { DATA_STORAGE_CARDS } from "@/data/topics/data-storage";
import { DISTRIBUTED_SYSTEMS_CARDS } from "@/data/topics/distributed-systems";
import { FRONTEND_WEB_CARDS } from "@/data/topics/frontend-web";
import {
  CardSchema,
  DifficultySchema,
  TopicSchema,
  parseCards,
  type Card,
  type Topic,
} from "@/lib/cards/schema";

const APPROVED_OPEN_LICENSES = new Set([
  "CC-BY-SA-4.0",
  "CC-BY-SA-2.5",
  "CC-BY-4.0",
  "CC0-1.0",
  "PostgreSQL",
  "MIT",
  "Apache-2.0",
  "MIT OR Apache-2.0",
]);

const TOPIC_MODULES: ReadonlyArray<{ topic: Topic; cards: readonly Card[] }> = [
  { topic: "backend-apis", cards: BACKEND_API_CARDS },
  { topic: "data-storage", cards: DATA_STORAGE_CARDS },
  { topic: "distributed-systems", cards: DISTRIBUTED_SYSTEMS_CARDS },
  { topic: "frontend-web", cards: FRONTEND_WEB_CARDS },
  { topic: "concurrency-runtime", cards: CONCURRENCY_RUNTIME_CARDS },
];

describe("CardSchema & SEED_CARDS", () => {
  it("validates 60 curated seed cards (12 per topic, balanced across difficulties) with required examples and attribution", () => {
    expect(SEED_CARDS).toHaveLength(60);

    const countsByTopic = new Map<string, number>();
    const countsByDifficulty = new Map<string, number>();
    const seenTitles = new Set<string>();

    for (const card of SEED_CARDS) {
      expect(card.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(seenTitles.has(card.title)).toBe(false);
      seenTitles.add(card.title);

      countsByTopic.set(card.topic, (countsByTopic.get(card.topic) ?? 0) + 1);
      countsByDifficulty.set(
        card.difficulty,
        (countsByDifficulty.get(card.difficulty) ?? 0) + 1,
      );

      expect(card.example.label.length).toBeGreaterThan(0);
      expect(card.example.body.length).toBeGreaterThan(0);
      if (card.example.kind === "code") {
        expect(card.example.language?.length).toBeGreaterThan(0);
      } else {
        expect(card.example.language).toBeUndefined();
      }

      const parsedUrl = new URL(card.sourceUrl);
      expect(parsedUrl.protocol).toBe("https:");
      expect(card.sourceTitle.length).toBeGreaterThan(0);
      expect(APPROVED_OPEN_LICENSES.has(card.license)).toBe(true);
    }

    for (const topic of TopicSchema.options) {
      expect(countsByTopic.get(topic)).toBe(12);
    }
    for (const difficulty of DifficultySchema.options) {
      expect(countsByDifficulty.get(difficulty)).toBe(20);
    }
  });

  it("enforces topic-module purity and 4/4/4 difficulty balance within every topic module", () => {
    for (const { topic, cards } of TOPIC_MODULES) {
      expect(cards).toHaveLength(12);

      const perDifficulty = new Map<string, number>();
      for (const card of cards) {
        expect(card.topic).toBe(topic);
        perDifficulty.set(
          card.difficulty,
          (perDifficulty.get(card.difficulty) ?? 0) + 1,
        );
      }

      for (const difficulty of DifficultySchema.options) {
        expect(perDifficulty.get(difficulty)).toBe(4);
      }
    }
  });

  it("rejects cards missing example, non-https sourceUrl, whitespace-only fields, or empty decks", () => {
    const base = {
      id: "test-card",
      title: "Test Card",
      topic: "backend-apis",
      difficulty: "beginner",
      prompt: "What is X?",
      explanation: "X is Y.",
      example: {
        kind: "scenario",
        label: "Example",
        body: "When X happens, Y responds.",
      },
      sourceUrl: "https://example.com/x",
      sourceTitle: "Example",
      license: "CC-BY-SA-4.0",
    };

    expect(CardSchema.safeParse({ ...base, example: undefined }).success).toBe(
      false,
    );
    expect(CardSchema.safeParse({ ...base, sourceUrl: "" }).success).toBe(
      false,
    );
    expect(
      CardSchema.safeParse({ ...base, sourceUrl: "http://example.com/x" })
        .success,
    ).toBe(false);
    expect(
      CardSchema.safeParse({ ...base, sourceUrl: "javascript:alert(1)" })
        .success,
    ).toBe(false);
    expect(CardSchema.safeParse({ ...base, license: "   " }).success).toBe(
      false,
    );
    expect(CardSchema.safeParse({ ...base, id: "   " }).success).toBe(false);
    expect(CardSchema.safeParse({ ...base, prompt: "   " }).success).toBe(
      false,
    );
    expect(
      CardSchema.safeParse({
        ...base,
        example: { ...base.example, body: "   " },
      }).success,
    ).toBe(false);

    expect(() => parseCards([])).toThrow();
  });

  it("rejects duplicate card IDs with exact Zod issue path", () => {
    const sample = SEED_CARDS[0];
    expect(() => parseCards([sample, sample])).toThrow(/Duplicate card id/);

    try {
      parseCards([sample, sample]);
      expect.unreachable("Expected parseCards to throw on duplicate IDs");
    } catch (error) {
      expect(error).toMatchObject({
        issues: [
          expect.objectContaining({
            path: [1, "id"],
            message: `Duplicate card id "${sample.id}"`,
          }),
        ],
      });
    }
  });
});
