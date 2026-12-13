import { describe, expect, it } from "vitest";
import { SEED_CARDS } from "@/data/cards";
import {
  CardSchema,
  DifficultySchema,
  TopicSchema,
  parseCards,
} from "@/lib/cards/schema";

describe("CardSchema & SEED_CARDS", () => {
  it("validates 60 curated seed cards (12 per topic, balanced across difficulties) with required examples and attribution", () => {
    expect(SEED_CARDS).toHaveLength(60);

    const countsByTopic = new Map<string, number>();
    const countsByDifficulty = new Map<string, number>();
    for (const card of SEED_CARDS) {
      countsByTopic.set(card.topic, (countsByTopic.get(card.topic) ?? 0) + 1);
      countsByDifficulty.set(
        card.difficulty,
        (countsByDifficulty.get(card.difficulty) ?? 0) + 1,
      );
      expect(card.example.body.length).toBeGreaterThan(0);
      if (card.example.kind === "code") {
        expect(card.example.language?.length).toBeGreaterThan(0);
      }
      expect(card.sourceUrl).toMatch(/^https:\/\//);
      expect(card.sourceTitle.length).toBeGreaterThan(0);
      expect(card.license.length).toBeGreaterThan(0);
    }

    for (const topic of TopicSchema.options) {
      expect(countsByTopic.get(topic)).toBe(12);
    }
    for (const difficulty of DifficultySchema.options) {
      expect(countsByDifficulty.get(difficulty)).toBe(20);
    }
  });

  it("rejects cards missing example, sourceUrl, or license", () => {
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

    const withoutExample = { ...base, example: undefined };
    expect(CardSchema.safeParse(withoutExample).success).toBe(false);

    const withoutSource = { ...base, sourceUrl: "" };
    expect(CardSchema.safeParse(withoutSource).success).toBe(false);

    const httpSource = { ...base, sourceUrl: "http://example.com/x" };
    expect(CardSchema.safeParse(httpSource).success).toBe(false);

    const withoutLicense = { ...base, license: "   " };
    expect(CardSchema.safeParse(withoutLicense).success).toBe(false);
  });

  it("rejects duplicate card IDs", () => {
    const sample = SEED_CARDS[0];
    expect(() => parseCards([sample, sample])).toThrow(/Duplicate card id/);
  });
});
