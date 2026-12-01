import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import type { Card } from "@/lib/cards/schema";

const TEST_CARDS: Card[] = [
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
      body: "PUT /users/42/email { \"email\": \"ada@example.com\" }",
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

describe("ConceptDeck", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders source link, license attribution, and concrete example on reveal", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    const link = screen.getByRole("link", {
      name: "MDN Web Docs — Idempotent",
    });
    expect(link).toHaveAttribute(
      "href",
      "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent",
    );
    expect(screen.getByText("License: CC-BY-SA-2.5")).toBeInTheDocument();

    expect(
      screen.queryByText("Repeating PUT yields the same server state."),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));

    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();
    expect(screen.getByText(/PUT \/users\/42\/email/)).toBeInTheDocument();
  });

  it("supports marking mastered, 1-step undo, and topic/difficulty/bookmark filters", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    fireEvent.click(screen.getByRole("button", { name: "Bookmark card" }));
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Bookmarked (1)" }));
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Advanced" })[0]);
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();
  });

  it("does not skip the next card when mastering a card in the Needs review queue", () => {
    const threeCards: Card[] = [
      ...TEST_CARDS,
      {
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
      },
    ];

    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-web", "card-db"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    fireEvent.click(screen.getAllByRole("button", { name: /Needs review/i })[0]);
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    // Master card 1 -> must show card 2 ("PostgreSQL MVCC"), not skip it
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
  });

  it("does not hijack Space on interactive elements or modifier-key navigation", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    const bookmarkBtn = screen.getByRole("button", { name: "Bookmark card" });
    bookmarkBtn.focus();
    fireEvent.keyDown(bookmarkBtn, { code: "Space", key: " " });

    expect(
      screen.queryByText("Repeating PUT yields the same server state."),
    ).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: "ArrowRight", altKey: true });
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
  });
});
