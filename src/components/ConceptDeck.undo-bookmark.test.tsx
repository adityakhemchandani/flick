import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import {
  CAP_CARD,
  getCardArticle,
  TEST_CARDS,
} from "@/components/deck/testFixtures";
import type { Card } from "@/lib/cards/schema";
import { resetProgressCache } from "@/lib/progress/storage";

describe("ConceptDeck bookmark & undo queue transitions", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
  });

  it("resets revealed state and clamps index when unbookmarking in the Bookmarked filter", () => {
    const threeCards: Card[] = [...TEST_CARDS, CAP_CARD];

    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: ["card-web", "card-db", "card-cap"],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    fireEvent.click(screen.getAllByRole("button", { name: /Bookmarked/i })[0]);
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();

    // Navigate to the last bookmarked card (3 / 3), reveal it, then unbookmark via button.
    // Must clamp to card 2 ("PostgreSQL MVCC", 2 / 2) instead of wrapping to card 1, and start unrevealed.
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const capCard = getCardArticle("CAP Theorem");
    expect(within(capCard).getByText("3 / 3")).toBeInTheDocument();

    fireEvent.click(
      within(capCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(capCard).getByText(
        "Choose between consistency and availability.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      within(capCard).getByRole("button", { name: "Remove bookmark" }),
    );
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).queryByText("Transactions read consistent snapshots."),
    ).not.toBeInTheDocument();
    expect(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();

    // Go to card 1 ("Idempotent HTTP Methods"), reveal it, then unbookmark via 'B' shortcut.
    // Must advance cleanly to card 2 ("PostgreSQL MVCC", 1 / 1) unrevealed.
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const webCard = getCardArticle("Idempotent HTTP Methods");
    expect(within(webCard).getByText("1 / 2")).toBeInTheDocument();

    fireEvent.click(
      within(webCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(webCard).getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "b" });
    const remainingCard = getCardArticle("PostgreSQL MVCC");
    expect(within(remainingCard).getByText("1 / 1")).toBeInTheDocument();
    expect(
      within(remainingCard).queryByText(
        "Transactions read consistent snapshots.",
      ),
    ).not.toBeInTheDocument();
    expect(
      within(remainingCard).getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();

    // Unbookmark the final card -> renders empty state cleanly.
    fireEvent.click(
      within(remainingCard).getByRole("button", { name: "Remove bookmark" }),
    );
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();
  });

  it("preserves currentIndex and revealed state when toggling bookmark outside Bookmarked filter", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Bookmark card" }),
    );
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Remove bookmark" }),
    );
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();
  });

  it("restores prior filter context, card view, and progress when undoing after switching filters", () => {
    const cards: Card[] = [
      ...TEST_CARDS,
      {
        id: "card-db-indexes",
        title: "B-Tree Indexes",
        topic: "data-storage",
        difficulty: "intermediate",
        prompt: "Why do B-Tree indexes support range scans?",
        explanation: "Keys stay sorted in leaf pages linked sequentially.",
        example: {
          kind: "code",
          label: "Range query",
          language: "sql",
          body: "SELECT * FROM orders WHERE created_at >= '2026-01-01';",
        },
        sourceUrl: "https://www.postgresql.org/docs/current/btree.html",
        sourceTitle: "PostgreSQL Documentation — B-Tree Indexes",
        license: "PostgreSQL",
      },
      {
        id: "card-web-cors",
        title: "CORS Preflight",
        topic: "backend-apis",
        difficulty: "beginner",
        prompt: "When does a browser send an OPTIONS preflight?",
        explanation: "Before non-simple cross-origin requests.",
        example: {
          kind: "code",
          label: "Preflight header",
          language: "http",
          body: "OPTIONS /api/items HTTP/1.1",
        },
        sourceUrl:
          "https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request",
        sourceTitle: "MDN Web Docs — Preflight request",
        license: "CC-BY-SA-2.5",
      },
    ];

    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-db", "card-db-indexes"],
        bookmarkedIds: ["card-web", "card-web-cors"],
      }),
    );

    render(<ConceptDeck cards={cards} />);

    const filters = screen.getByRole("complementary", { name: "Topics and filters" });

    fireEvent.click(within(filters).getByRole("button", { name: /Data & Storage/i }));
    fireEvent.click(within(filters).getByRole("button", { name: "Intermediate" }));
    fireEvent.click(within(filters).getByRole("button", { name: /Needs review/i }));

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const btreeCard = getCardArticle("B-Tree Indexes");
    expect(within(btreeCard).getByText("2 / 2")).toBeInTheDocument();
    fireEvent.click(within(btreeCard).getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(within(btreeCard).getByRole("button", { name: "Got it" }));

    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: ["card-db-indexes"],
      reviewIds: ["card-db"],
      bookmarkedIds: ["card-web", "card-web-cors"],
    });

    fireEvent.click(within(filters).getByRole("button", { name: /Backend & APIs/i }));
    fireEvent.click(within(filters).getByRole("button", { name: "Beginner" }));
    fireEvent.click(within(filters).getByRole("button", { name: /Bookmarked/i }));

    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    const restoredCard = getCardArticle("B-Tree Indexes");
    expect(within(restoredCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredCard).getByText(
        "Keys stay sorted in leaf pages linked sequentially.",
      ),
    ).toBeInTheDocument();
    expect(within(restoredCard).getByText("Needs review")).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /Data & Storage/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: "Intermediate" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: /Backend & APIs/i }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(filters).getByRole("button", { name: /Bookmarked/i }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();

    // Verify Undo via 'Z' shortcut works when switched into an empty filtered deck
    fireEvent.click(
      within(restoredCard).getByRole("button", { name: "Got it" }),
    );
    fireEvent.click(within(filters).getByRole("button", { name: "Advanced" }));
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "z" });

    const restoredAfterKey = getCardArticle("B-Tree Indexes");
    expect(within(restoredAfterKey).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: "Intermediate" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("restores default 'all' filters and prior index when undoing a Review mark after switching filters", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    const filters = screen.getByRole("complementary", {
      name: "Topics and filters",
    });

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.keyDown(window, { key: "1" });

    fireEvent.click(
      within(filters).getByRole("button", { name: /Backend & APIs/i }),
    );
    fireEvent.click(within(filters).getByRole("button", { name: "Beginner" }));
    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    const restoredMvcc = getCardArticle("PostgreSQL MVCC");
    expect(within(restoredMvcc).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredMvcc).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /All topics/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: "All" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });

  it("preserves bookmarks toggled between triage and Undo across button and Z shortcut", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Master card 1 (advances to card 2), bookmark card 2, then click Undo
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Bookmark card" }),
    );
    expect(
      screen.getAllByRole("button", { name: "Bookmarked (1)" })[0],
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    // Card 1 is restored unmastered, while card 2's bookmark remains intact
    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Bookmarked (1)" })[0],
    ).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: ["card-db"],
    });

    // Mark card 1 for review (advances to card 2), unbookmark card 2, then press Z to Undo
    fireEvent.click(screen.getByRole("button", { name: "Review again" }));
    const mvccCardAgain = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCardAgain).getByRole("button", { name: "Remove bookmark" }),
    );

    fireEvent.keyDown(window, { key: "z" });

    // Card 1 review mark is undone and card 2 stays unbookmarked
    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Bookmarked (0)" })[0],
    ).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });

  it("clamps restored position cleanly when undoing after unbookmarking inside the Bookmarked filter", () => {
    const threeCards: Card[] = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: ["card-web", "card-db", "card-cap"],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    const filters = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(within(filters).getByRole("button", { name: /Bookmarked/i }));

    // Step to 3 / 3 (CAP Theorem), reveal it, and mark mastered -> wraps to 1 / 3 (card-web)
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const capCard = getCardArticle("CAP Theorem");
    expect(within(capCard).getByText("3 / 3")).toBeInTheDocument();
    fireEvent.click(
      within(capCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(capCard).getByRole("button", { name: "Got it" }));

    // Unbookmark card-web inside Bookmarked filter -> 2 bookmarked cards remain
    const webCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(webCard).getByRole("button", { name: "Remove bookmark" }),
    );
    expect(
      within(filters).getByRole("button", { name: /Bookmarked\s*2/i }),
    ).toBeInTheDocument();

    // Undo restores mastery + revealed state and clamps index 2 -> 1 (2 / 2: CAP Theorem)
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    const restoredCap = getCardArticle("CAP Theorem");
    expect(within(restoredCap).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredCap).getByText(
        "Choose between consistency and availability.",
      ),
    ).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /Bookmarked\s*2/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: ["card-db", "card-cap"],
    });
  });

  it("renders empty bookmarked state cleanly when all bookmarks are removed before Undo", () => {
    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: ["card-web", "card-db"],
      }),
    );

    render(<ConceptDeck cards={TEST_CARDS} />);

    const filters = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(within(filters).getByRole("button", { name: /Bookmarked/i }));

    const webCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(webCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(webCard).getByRole("button", { name: "Got it" }));

    // Unbookmark both remaining cards so the bookmarked deck is empty before undoing
    fireEvent.click(
      within(getCardArticle("PostgreSQL MVCC")).getByRole("button", {
        name: "Remove bookmark",
      }),
    );
    fireEvent.click(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
        name: "Remove bookmark",
      }),
    );
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /Bookmarked\s*0/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });
});
