import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import { resetProgressCache } from "@/lib/progress/storage";

describe("ConceptDeck", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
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

  it("resets all active filters from the empty state and updates mobile mastery count", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Initial mobile mastery count reflects 0/2
    const mobileMastery = screen.getByLabelText("Mastery: 0 of 2 cards");
    expect(mobileMastery).toHaveTextContent("0/2");
    expect(mobileMastery).toHaveClass("sm:hidden");

    // Master the first card -> mobile mastery count updates to 1/2
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByLabelText("Mastery: 1 of 2 cards")).toHaveTextContent(
      "1/2",
    );

    // Combine topic, difficulty, and status filters to reach the empty state
    fireEvent.click(
      screen.getAllByRole("button", { name: /Backend & APIs/i })[0],
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Advanced" })[0]);
    fireEvent.click(
      screen.getAllByRole("button", { name: /Needs review/i })[0],
    );

    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    // Clicking "Reset filters" restores the full unrevealed deck starting at card 1
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));

    expect(
      screen.queryByText("No cards match the current filter."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).not.toBeDisabled();

    // Scoped filter pills reflect reset aria-pressed state across desktop and mobile
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /All topics/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(desktop).getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      within(desktop).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "false");

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    expect(
      within(mobile).getByRole("button", { name: "All (2)" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(mobile).getByRole("button", { name: "All levels" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("recovers from emptying the Needs review queue via Reset filters while preserving Undo", () => {
    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-web"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={TEST_CARDS} />);

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(within(desktop).getByRole("button", { name: /Needs review/i }));
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    // Mastering the final review card empties the filtered deck and updates mobile mastery
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(screen.getByLabelText("Mastery: 1 of 2 cards")).toHaveTextContent(
      "1/2",
    );
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    // Reset filters brings back the full 2-card deck while keeping Undo available
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).not.toBeDisabled();
    expect(
      within(desktop).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "false");

    // Undo still restores the pre-triage Needs review snapshot, revealed state, and mastery count
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(
      within(desktop).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Mastery: 0 of 2 cards")).toHaveTextContent(
      "0/2",
    );
  });

  it("does not skip the next card when mastering a card in the Needs review queue", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];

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

  it("keeps revealed explanation open on ArrowLeft/ArrowRight in a 1-card deck and resets on triage", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Filter to a single-card topic ("Backend & APIs")
    fireEvent.click(screen.getAllByRole("button", { name: /Backend & APIs/i })[0]);
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    // ArrowRight / ArrowLeft must not collapse the revealed explanation
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    // Triaging the sole card ("Review again" via keyboard "1") must still collapse it
    fireEvent.keyDown(window, { key: "1" });
    expect(
      screen.queryByText("Repeating PUT yields the same server state."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();
  });
});
