import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QuickSearchPalette } from "@/components/deck/QuickSearchPalette";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";

const THREE_CARDS = [...TEST_CARDS, CAP_CARD];
const EMPTY_PROGRESS = {
  masteredIds: [],
  reviewIds: [],
  bookmarkedIds: [],
};

describe("QuickSearchPalette", () => {
  it("exposes dialog, combobox, and listbox ARIA semantics, focuses input, and restores focus on unmount", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Trigger";
    document.body.appendChild(trigger);
    trigger.focus();

    const onSelectCard = vi.fn();
    const onClose = vi.fn();
    const { unmount } = render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-web"
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    expect(document.activeElement).toBe(input);

    const listbox = screen.getByRole("listbox", { name: "Matching concepts" });
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", listbox.id);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
    expect(screen.getByText("Current")).toBeInTheDocument();

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("navigates with ArrowDown/ArrowUp, selects on Enter, filters live, and supports Clear & Escape", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });

    // ArrowDown moves highlight to index 1 ("PostgreSQL MVCC"), ArrowUp wraps back
    fireEvent.keyDown(input, { key: "ArrowDown" });
    let options = screen.getAllByRole("option");
    expect(options[1]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledWith("card-db");

    // ArrowUp from index 1 -> 0, then ArrowUp wraps to last item (index 2)
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    options = screen.getAllByRole("option");
    expect(options[2]).toHaveAttribute("aria-selected", "true");

    // Filter to non-matching query -> empty status message, then clear restores all options
    fireEvent.change(input, { target: { value: "nonexistent-concept" } });
    expect(screen.getByRole("status")).toHaveTextContent(
      /No concepts match.*nonexistent-concept/,
    );
    expect(screen.queryAllByRole("option")).toHaveLength(0);

    // Pressing Enter on Clear button must not call onSelectCard
    const clearButton = screen.getByRole("button", { name: "Clear search" });
    fireEvent.keyDown(clearButton, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledTimes(1);

    fireEvent.click(clearButton);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(document.activeElement).toBe(input);

    // Escape closes the dialog
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("traps Tab focus inside the dialog and closes on backdrop mousedown", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    const closeButton = screen.getByRole("button", { name: "Close search" });

    // Shift+Tab from first focusable (input) wraps to last focusable (Close button)
    input.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(closeButton);

    // Tab from last focusable (Close button) wraps back to input
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(input);

    // Clicking backdrop closes; clicking inside dialog does not
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = dialog.parentElement;
    expect(backdrop).not.toBeNull();
    fireEvent.mouseDown(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("supports pointer hover/click selection, resets highlight index on query change, and closes via Close button", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={{
          masteredIds: ["card-web"],
          reviewIds: ["card-db"],
          bookmarkedIds: ["card-cap"],
        }}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    let options = screen.getAllByRole("option");

    // Pointer hover highlights the hovered option; query change resets highlight back to index 0
    fireEvent.mouseEnter(options[2]);
    expect(options[2]).toHaveAttribute("aria-selected", "true");

    fireEvent.change(input, { target: { value: "Idempotent" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    // Clicking an option selects its card ID
    fireEvent.click(options[0]);
    expect(onSelectCard).toHaveBeenCalledWith("card-web");

    // Close button invokes onClose
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sets aria-expanded=false and clears aria-controls and aria-activedescendant when results are empty, then restores them", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    const initialListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", initialListbox.id);
    expect(input).toHaveAttribute("aria-activedescendant");

    // Non-matching query unmounts the listbox and collapses combobox ARIA state
    fireEvent.change(input, { target: { value: "nonexistent-concept" } });
    expect(
      screen.queryByRole("listbox", { name: "Matching concepts" }),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");

    // Keyboard navigation/selection on empty results must be a safe no-op
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");

    // Restoring matching results via Clear search re-mounts the listbox and restores ARIA state
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    const clearedListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    const clearedOptions = screen.getAllByRole("option");
    expect(clearedOptions).toHaveLength(THREE_CARDS.length);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", clearedListbox.id);
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      clearedOptions[0].id,
    );

    // Narrowing to a non-matching query then typing a matching query also restores ARIA state
    fireEvent.change(input, { target: { value: "zzzznotfound" } });
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");

    fireEvent.change(input, { target: { value: "CAP" } });
    const restoredListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    const restoredOptions = screen.getAllByRole("option");
    expect(restoredOptions).toHaveLength(1);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", restoredListbox.id);
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      restoredOptions[0].id,
    );
  });

  it("renders collapsed combobox ARIA state when initialized with an empty deck", () => {
    render(
      <QuickSearchPalette
        cards={[]}
        progress={EMPTY_PROGRESS}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    expect(
      screen.queryByRole("listbox", { name: "Matching concepts" }),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");
  });

  it("exposes sr-only status labels for mastered, needs-review, and bookmarked results while keeping icons aria-hidden", () => {
    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-web"
        progress={{
          masteredIds: ["card-web"],
          reviewIds: ["card-db"],
          bookmarkedIds: ["card-web", "card-cap"],
        }}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    // Mastered + Bookmarked + Current option exposes cleanly separated accessible status text
    const masteredBookmarkedOption = screen.getByRole("option", {
      name: /Idempotent HTTP Methods.*\bMastered\b.*\bBookmarked\b.*\bCurrent\b/i,
    });
    expect(masteredBookmarkedOption).toHaveAccessibleName(
      expect.stringContaining("Mastered Bookmarked Current"),
    );
    const masteredLabel = within(masteredBookmarkedOption).getByText("Mastered");
    const bookmarkedLabel =
      within(masteredBookmarkedOption).getByText("Bookmarked");
    expect(masteredLabel).toHaveClass("sr-only");
    expect(bookmarkedLabel).toHaveClass("sr-only");
    expect(
      within(masteredBookmarkedOption).queryByText("Needs review"),
    ).not.toBeInTheDocument();
    const masteredSvgs = masteredBookmarkedOption.querySelectorAll("svg");
    expect(masteredSvgs).toHaveLength(2);
    for (const svg of masteredSvgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }

    // Needs review-only option exposes "Needs review" sr-only label and omits other statuses
    const reviewOption = screen.getByRole("option", {
      name: /PostgreSQL MVCC.*Needs review/i,
    });
    expect(within(reviewOption).getByText("Needs review")).toHaveClass(
      "sr-only",
    );
    expect(within(reviewOption).queryByText("Mastered")).not.toBeInTheDocument();
    expect(
      within(reviewOption).queryByText("Bookmarked"),
    ).not.toBeInTheDocument();
    const reviewSvgs = reviewOption.querySelectorAll("svg");
    expect(reviewSvgs).toHaveLength(1);
    expect(reviewSvgs[0]).toHaveAttribute("aria-hidden", "true");

    // Bookmarked-only option exposes "Bookmarked" sr-only label and omits mastered/review statuses
    const bookmarkedOption = screen.getByRole("option", {
      name: /CAP Theorem.*Bookmarked/i,
    });
    expect(within(bookmarkedOption).getByText("Bookmarked")).toHaveClass(
      "sr-only",
    );
    expect(
      within(bookmarkedOption).queryByText("Mastered"),
    ).not.toBeInTheDocument();
    expect(
      within(bookmarkedOption).queryByText("Needs review"),
    ).not.toBeInTheDocument();
    const bookmarkedSvgs = bookmarkedOption.querySelectorAll("svg");
    expect(bookmarkedSvgs).toHaveLength(1);
    expect(bookmarkedSvgs[0]).toHaveAttribute("aria-hidden", "true");
  });

  it("omits status sr-only labels on unseen unbookmarked options", () => {
    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    for (const option of screen.getAllByRole("option")) {
      expect(within(option).queryByText("Mastered")).not.toBeInTheDocument();
      expect(
        within(option).queryByText("Needs review"),
      ).not.toBeInTheDocument();
      expect(within(option).queryByText("Bookmarked")).not.toBeInTheDocument();
      expect(option.querySelectorAll("svg")).toHaveLength(0);
    }
  });

  it("supports Needs review + Bookmarked combinations, avoids duplicate sr-only labels, and tracks aria-activedescendant across keyboard selection", () => {
    const onSelectCard = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-cap"
        progress={{
          masteredIds: ["card-web"],
          reviewIds: ["card-db"],
          bookmarkedIds: ["card-db", "card-cap"],
        }}
        onSelectCard={onSelectCard}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);

    // Mastered-only option (not bookmarked, not active) renders exactly one sr-only label and one hidden icon
    const masteredOnlyOption = options[0];
    expect(within(masteredOnlyOption).getAllByText("Mastered")).toHaveLength(1);
    expect(within(masteredOnlyOption).getByText("Mastered")).toHaveClass(
      "sr-only",
    );
    expect(
      within(masteredOnlyOption).queryByText("Needs review"),
    ).not.toBeInTheDocument();
    expect(
      within(masteredOnlyOption).queryByText("Bookmarked"),
    ).not.toBeInTheDocument();
    expect(
      within(masteredOnlyOption).queryByText("Current"),
    ).not.toBeInTheDocument();
    const masteredOnlySvgs = masteredOnlyOption.querySelectorAll("svg");
    expect(masteredOnlySvgs).toHaveLength(1);
    expect(masteredOnlySvgs[0]).toHaveAttribute("aria-hidden", "true");

    // Needs review + Bookmarked combined option exposes space-separated sr-only labels without duplication
    const reviewBookmarkedOption = options[1];
    expect(reviewBookmarkedOption).toHaveAccessibleName(
      expect.stringContaining("Needs review Bookmarked"),
    );
    expect(
      within(reviewBookmarkedOption).getAllByText("Needs review"),
    ).toHaveLength(1);
    expect(
      within(reviewBookmarkedOption).getAllByText("Bookmarked"),
    ).toHaveLength(1);
    expect(
      within(reviewBookmarkedOption).getByText("Needs review"),
    ).toHaveClass("sr-only");
    expect(
      within(reviewBookmarkedOption).getByText("Bookmarked"),
    ).toHaveClass("sr-only");
    expect(
      within(reviewBookmarkedOption).queryByText("Mastered"),
    ).not.toBeInTheDocument();
    const reviewBookmarkedSvgs = reviewBookmarkedOption.querySelectorAll("svg");
    expect(reviewBookmarkedSvgs).toHaveLength(2);
    for (const svg of reviewBookmarkedSvgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }

    // Keyboard navigation updates aria-activedescendant onto the status-labeled option and Enter selects it
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      masteredOnlyOption.id,
    );
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      reviewBookmarkedOption.id,
    );
    expect(reviewBookmarkedOption).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input).toHaveAttribute("aria-activedescendant", options[2].id);
    expect(options[2]).toHaveAccessibleName(
      expect.stringContaining("Bookmarked Current"),
    );

    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      reviewBookmarkedOption.id,
    );

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledTimes(1);
    expect(onSelectCard).toHaveBeenCalledWith("card-db");
  });

  it("finds cards by explanation and example text, renders subtle match-context hints, and omits hints for primary matches", () => {
    const onSelectCard = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    expect(input).toHaveAttribute(
      "placeholder",
      "Search concepts, explanations, examples, or notes...",
    );

    // Blank query omits all secondary match-context hints
    expect(screen.queryByText(/Matched in/i)).not.toBeInTheDocument();

    // Explanation-only match displays "Matched in explanation" and selects on Enter
    fireEvent.change(input, { target: { value: "consistent snapshots" } });
    let options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("PostgreSQL MVCC");
    expect(
      within(options[0]).getByText("Matched in explanation"),
    ).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledWith("card-db");

    // Example-body match displays "Matched in example" and selects on pointer click
    fireEvent.change(input, { target: { value: "ada@example.com" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("Idempotent HTTP Methods");
    expect(
      within(options[0]).getByText("Matched in example"),
    ).toBeInTheDocument();

    fireEvent.click(options[0]);
    expect(onSelectCard).toHaveBeenCalledWith("card-web");

    // Cross-field explanation + example match displays combined context hint
    fireEvent.change(input, { target: { value: "snapshots 12:03" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(
      within(options[0]).getByText("Matched in explanation & example"),
    ).toBeInTheDocument();

    // Primary field match omits the secondary match-context hint
    fireEvent.change(input, { target: { value: "MVCC" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(within(options[0]).queryByText(/Matched in/i)).not.toBeInTheDocument();
  });

  it("matches example.label, cross-field primary+secondary queries, keyboard-selects lower-ranked secondary hits, and keeps badge rows flex-wrapped", () => {
    const onSelectCard = vi.fn();
    const mixedRankCards = [
      ...THREE_CARDS,
      {
        ...TEST_CARDS[0],
        id: "card-secondary-put",
        title: "Optimistic Concurrency Control",
        prompt: "How do version checks prevent lost updates?",
        explanation: "Clients attach If-Match preconditions on PUT mutations.",
        example: {
          kind: "code" as const,
          label: "Conditional write",
          body: 'If-Match: "v3"',
        },
      },
    ];

    render(
      <QuickSearchPalette
        cards={mixedRankCards}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });

    // example.label match ("Concurrent report") displays "Matched in example"
    fireEvent.change(input, { target: { value: "Concurrent report" } });
    let options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("PostgreSQL MVCC");
    const exampleBadge = within(options[0]).getByText("Matched in example");
    expect(exampleBadge).toBeInTheDocument();
    expect(exampleBadge.parentElement).toHaveClass("flex", "flex-wrap");

    // Cross-field primary (topic "Backend") + secondary (example.body "ada@example.com") match
    fireEvent.change(input, { target: { value: "Backend ada@example.com" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("Idempotent HTTP Methods");
    expect(
      within(options[0]).getByText("Matched in example"),
    ).toBeInTheDocument();

    // Mixed primary + secondary matches: primary hit ranks #1 (no hint), secondary hit ranks #2 ("Matched in explanation")
    fireEvent.change(input, { target: { value: "PUT" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent("Idempotent HTTP Methods");
    expect(
      within(options[0]).queryByText(/Matched in/i),
    ).not.toBeInTheDocument();
    expect(options[1]).toHaveTextContent("Optimistic Concurrency Control");
    expect(
      within(options[1]).getByText("Matched in explanation"),
    ).toBeInTheDocument();

    // ArrowDown moves selection onto the secondary-matched item and Enter selects it
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(options[1]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[1].id);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledWith("card-secondary-put");
  });

  it("preserves cleanly separated sr-only status labels and combobox ARIA alongside match-context badges", () => {
    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-web"
        progress={{
          masteredIds: ["card-web"],
          reviewIds: [],
          bookmarkedIds: ["card-web"],
        }}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    fireEvent.change(input, { target: { value: "/users/42/email" } });

    const listbox = screen.getByRole("listbox", { name: "Matching concepts" });
    const option = screen.getByRole("option", {
      name: /Idempotent HTTP Methods.*\bMastered\b.*\bBookmarked\b.*\bCurrent\b.*\bBeginner Matched in example\b/i,
    });
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", listbox.id);
    expect(input).toHaveAttribute("aria-activedescendant", option.id);
    expect(option).toHaveAccessibleName(
      expect.stringContaining("Mastered Bookmarked Current"),
    );
    expect(option).toHaveAccessibleName(
      expect.stringContaining("Backend & APIs Beginner Matched in example"),
    );
    expect(within(option).getByText("Mastered")).toHaveClass("sr-only");
    expect(within(option).getByText("Bookmarked")).toHaveClass("sr-only");
    const svgs = option.querySelectorAll("svg");
    expect(svgs).toHaveLength(2);
    for (const svg of svgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("matches personal notes with Matched in note badge and exposes sr-only Has note label with space separation", () => {
    const onSelectCard = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-web"
        progress={{
          masteredIds: ["card-web"],
          reviewIds: [],
          bookmarkedIds: ["card-web"],
        }}
        notesByCardId={{
          "card-web": "Retry-safe PUT mental hook",
          "card-db": "Snapshot isolation beats read locks",
        }}
        onSelectCard={onSelectCard}
        onClose={vi.fn()}
      />,
    );

    // Mastered + Bookmarked + Has note + Current labels are cleanly space-separated (LESSONS.md #28)
    const notedWebOption = screen.getByRole("option", {
      name: /Idempotent HTTP Methods.*\bMastered Bookmarked Has note Current\b/i,
    });
    expect(within(notedWebOption).getByText("Has note")).toHaveClass("sr-only");
    const webSvgs = notedWebOption.querySelectorAll("svg");
    expect(webSvgs).toHaveLength(3);
    for (const svg of webSvgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }

    // Unnoted and whitespace-only noted cards omit Has note
    const capOption = screen.getByRole("option", { name: /CAP Theorem/i });
    expect(within(capOption).queryByText("Has note")).not.toBeInTheDocument();

    // Querying whitespace or note-matched text still works cleanly
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    fireEvent.change(input, { target: { value: "mental hook" } });
    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("Idempotent HTTP Methods");
    expect(
      within(options[0]).getByText("Matched in note"),
    ).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledWith("card-web");
  });

  it("ignores whitespace-only entries in notesByCardId for Has note badges and matching", () => {
    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        notesByCardId={{
          "card-web": "   \n  ",
        }}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const webOption = screen.getByRole("option", {
      name: /Idempotent HTTP Methods/i,
    });
    expect(within(webOption).queryByText("Has note")).not.toBeInTheDocument();
  });
});
