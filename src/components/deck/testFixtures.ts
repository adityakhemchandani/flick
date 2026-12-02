import { screen } from "@testing-library/react";
import type { Card } from "@/lib/cards/schema";

/**
 * Two-card baseline fixture covering code and scenario examples across topics.
 */
export const TEST_CARDS: Card[] = [
  {
    id: "card-web",
    title: "Idempotent HTTP Methods",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt: "Why is PUT idempotent?",
    explanation: "Repeating PUT yields the same server state.",
    example: {
      kind: "code",
      label: "PUT request",
      language: "http",
      body: 'PUT /users/42/email { "email": "ada@example.com" }',
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent",
    sourceTitle: "MDN Web Docs — Idempotent",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "card-db",
    title: "PostgreSQL MVCC",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt: "How does MVCC avoid read locks?",
    explanation: "Transactions read consistent snapshots.",
    example: {
      kind: "scenario",
      label: "Concurrent report",
      body: "A reader sees the 12:00 snapshot while writers update rows at 12:03.",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/mvcc-intro.html",
    sourceTitle: "PostgreSQL Documentation — Introduction to MVCC",
    license: "PostgreSQL",
  },
];

/**
 * Third card fixture used to exercise 3-card stacks, clamping, and advanced filters.
 */
export const CAP_CARD: Card = {
  id: "card-cap",
  title: "CAP Theorem",
  topic: "distributed-systems",
  difficulty: "advanced",
  prompt: "What does CAP force during a partition?",
  explanation: "Choose between consistency and availability.",
  example: {
    kind: "scenario",
    label: "Partition",
    body: "CP refuses writes on the isolated side; AP accepts both.",
  },
  sourceUrl: "https://en.wikipedia.org/wiki/CAP_theorem",
  sourceTitle: "Wikipedia — CAP theorem",
  license: "CC-BY-SA-4.0",
};

/**
 * Locates the rendered study card `<article>` element by its heading title.
 */
export function getCardArticle(title: string): HTMLElement {
  const heading = screen.getByRole("heading", { name: title });
  const article = heading.closest("article");
  if (!article) {
    throw new Error(`Expected card article for "${title}"`);
  }
  return article;
}
