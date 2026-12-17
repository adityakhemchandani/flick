import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import type { Card } from "@/lib/cards/schema";
import { serializeProgressBackup } from "@/lib/progress/backup";
import { resetProgressCache, saveProgress } from "@/lib/progress/storage";
import { EMPTY_STREAK, resetStreakCache } from "@/lib/streak/storage";
import { DeckFiltersSidebar } from "./DeckFiltersSidebar";
import { DeckMobileFilters } from "./DeckMobileFilters";
import { PassSizeControl } from "./PassSizeControl";
import { SessionSummaryCard } from "./SessionSummaryCard";
import { CAP_CARD, TEST_CARDS } from "./testFixtures";
import { useConceptDeck } from "./useConceptDeck";

function buildTwelveCardDeck(): Card[] {
  const templates = [TEST_CARDS[0], TEST_CARDS[1], CAP_CARD];
  return Array.from({ length: 12 }, (_, index) => {
    const base = templates[index % templates.length];
    return {
      ...base,
      id: `deck-card-${index + 1}`,
      title: `Concept Card ${index + 1}`,
    };
  });
}

describe("PassSizeControl & study sprint modes", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
    resetStreakCache();
  });

  it("renders accessible PassSizeControl in sidebar and mobile layouts with aria-pressed and flex-wrap", () => {
    const onPassSizeChange = vi.fn();

    const { rerender } = render(
      <div>
        <div data-testid="sidebar-host">
          <PassSizeControl
            passSize="all"
            onPassSizeChange={onPassSizeChange}
            layout="sidebar"
          />
        </div>
        <div data-testid="mobile-host">
          <PassSizeControl
            passSize={5}
            onPassSizeChange={onPassSizeChange}
            layout="mobile"
          />
        </div>
      </div>,
    );

    const sidebarGroup = within(screen.getByTestId("sidebar-host")).getByRole(
      "group",
      { name: "Pass size" },
    );
    expect(sidebarGroup.className).toContain("flex-wrap");
    expect(
      within(sidebarGroup).getByRole("button", { name: "All cards" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(sidebarGroup).getByRole("button", { name: "5-card sprint" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(sidebarGroup).getByRole("button", { name: "10-card sprint" }),
    ).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(
      within(sidebarGroup).getByRole("button", { name: "5-card sprint" }),
    );
    expect(onPassSizeChange).toHaveBeenLastCalledWith(5);

    const mobileGroup = within(screen.getByTestId("mobile-host")).getByRole(
      "group",
      { name: "Pass size" },
    );
    expect(mobileGroup.className).toContain("flex-wrap");
    expect(
      within(mobileGroup).getByRole("button", { name: "5-card sprint" }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      within(mobileGroup).getByRole("button", { name: "10-card sprint" }),
    );
    expect(onPassSizeChange).toHaveBeenLastCalledWith(10);

    rerender(
      <PassSizeControl
        passSize={10}
        onPassSizeChange={onPassSizeChange}
        layout="sidebar"
      />,
    );
    expect(
      screen.getByRole("button", { name: "10-card sprint" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("wires PassSizeControl in DeckFiltersSidebar, DeckMobileFilters, and sprint CTA in SessionSummaryCard", () => {
    const onPassSizeChange = vi.fn();
    const onStudyAgain = vi.fn();
    const sharedProps = {
      topics: ["backend-apis", "data-storage"] as const,
      totalCards: 12,
      masteredCount: 0,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 12,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      passSize: 5 as const,
      weakestTopic: null,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 0, total: 6 }),
      onTopicChange: vi.fn(),
      onDifficultyChange: vi.fn(),
      onStatusFilter: vi.fn(),
      onPassSizeChange,
      onStudyWeakestTopic: vi.fn(),
      onShufflePass: vi.fn(),
      onResetFilters: vi.fn(),
    };

    render(
      <div>
        <DeckFiltersSidebar {...sharedProps} onResetProgress={vi.fn()} />
        <DeckMobileFilters {...sharedProps} />
        <SessionSummaryCard
          summary={{
            masteredCount: 4,
            reviewCount: 1,
            totalTriaged: 5,
            reason: "deck-pass",
          }}
          reviewQueueCount={0}
          weakestTopic={null}
          hasActiveFilters={true}
          canStudyAgain={true}
          passSize={5}
          nextSprintCount={5}
          onStudyReviewQueue={vi.fn()}
          onStudyWeakestTopic={vi.fn()}
          onStudyAgain={onStudyAgain}
          onResetFilters={vi.fn()}
        />
      </div>,
    );

    // Active sprint shows Reset filters in both desktop and mobile
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    expect(
      within(desktop).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();

    fireEvent.click(
      within(desktop).getByRole("button", { name: "10-card sprint" }),
    );
    expect(onPassSizeChange).toHaveBeenLastCalledWith(10);

    fireEvent.click(
      within(mobile).getByRole("button", { name: "All cards" }),
    );
    expect(onPassSizeChange).toHaveBeenLastCalledWith("all");

    // SessionSummaryCard shows sprint badge and Next sprint (5) button
    expect(screen.getByText("5-card sprint")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next sprint (5)" }));
    expect(onStudyAgain).toHaveBeenCalledTimes(1);
  });

  it("useConceptDeck runs priority-ordered 5/10 sprints, drains queue-isolating sprints without refilling, and chains next sprints", () => {
    const deck = buildTwelveCardDeck();
    saveProgress({
      masteredIds: ["deck-card-1", "deck-card-2"],
      reviewIds: ["deck-card-11", "deck-card-12"],
      bookmarkedIds: [],
    });

    const { result } = renderHook(() => useConceptDeck(deck));

    // Default passSize is "all"
    expect(result.current.passSize).toBe("all");
    expect(result.current.filteredCards).toHaveLength(12);

    // Selecting 5-card sprint prioritizes review (11, 12) then unseen (3, 4, 5)
    act(() => {
      result.current.handlePassSizeChange(5);
    });
    expect(result.current.passSize).toBe(5);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "deck-card-11",
      "deck-card-12",
      "deck-card-3",
      "deck-card-4",
      "deck-card-5",
    ]);

    // Switching to 10-card sprint caps at 10 priority-ordered cards
    act(() => {
      result.current.handlePassSizeChange(10);
    });
    expect(result.current.filteredCards).toHaveLength(10);
    expect(result.current.filteredCards[0].id).toBe("deck-card-11");
    expect(result.current.filteredCards[9].id).toBe("deck-card-10");

    // Switch to Unseen queue (8 unseen cards: 3..10) + 5-card sprint -> pins [3, 4, 5, 6, 7]
    act(() => {
      result.current.handleStatusFilter("unseen");
      result.current.handlePassSizeChange(5);
    });
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "deck-card-3",
      "deck-card-4",
      "deck-card-5",
      "deck-card-6",
      "deck-card-7",
    ]);

    // Triaging 4 cards shrinks the active sprint down 5 -> 4 -> 3 -> 2 -> 1 without refilling deck-card-8
    for (let i = 0; i < 4; i += 1) {
      act(() => {
        result.current.handleMark("mastered");
      });
    }
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "deck-card-7",
    ]);
    expect(result.current.isSessionComplete).toBe(false);

    // Triaging the 5th card completes with "deck-pass" (NOT "unseen-cleared") because 3 unseen cards remain
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 5,
      reviewCount: 0,
      totalTriaged: 5,
      reason: "deck-pass",
    });
    expect(result.current.availableCardCount).toBe(3);
    expect(result.current.nextSprintCount).toBe(3);

    // Starting the next sprint draws the remaining 3 unseen cards [8, 9, 10]
    act(() => {
      result.current.handleStudyAgain();
    });
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "deck-card-8",
      "deck-card-9",
      "deck-card-10",
    ]);

    // Triaging all 3 remaining unseen cards genuinely clears the unseen queue
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        result.current.handleMark("mastered");
      });
    }
    expect(result.current.sessionSummary?.reason).toBe("unseen-cleared");
    expect(result.current.availableCardCount).toBe(0);
  });

  it("useConceptDeck supports Shuffle within sprint, 1-step Undo restoring passSize/sprintCardIds, Quick Search jump, and backup refresh", () => {
    const deck = buildTwelveCardDeck();
    saveProgress({
      masteredIds: [],
      reviewIds: ["deck-card-11", "deck-card-12"],
      bookmarkedIds: [],
    });

    const { result } = renderHook(() => useConceptDeck(deck));

    act(() => {
      result.current.handlePassSizeChange(5);
    });
    const initialSprintIds = result.current.filteredCards.map((c) => c.id);
    expect(initialSprintIds).toEqual([
      "deck-card-11",
      "deck-card-12",
      "deck-card-1",
      "deck-card-2",
      "deck-card-3",
    ]);

    // Shuffle stays strictly within the 5-card sprint while preserving priority tiers (review first)
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      act(() => {
        result.current.handleShufflePass();
      });
    } finally {
      randomSpy.mockRestore();
    }
    const shuffledIds = result.current.filteredCards.map((c) => c.id);
    expect(shuffledIds).toHaveLength(5);
    expect(new Set(shuffledIds)).toEqual(new Set(initialSprintIds));
    expect(shuffledIds.slice(0, 2).sort()).toEqual(["deck-card-11", "deck-card-12"]);

    // Mark 1st card, switch passSize to "all", then Undo -> restores passSize: 5 and exact sprintCardIds
    const firstCardBeforeMark = result.current.activeCard!.id;
    act(() => {
      result.current.handleMark("mastered");
    });
    act(() => {
      result.current.handlePassSizeChange("all");
    });
    expect(result.current.passSize).toBe("all");
    expect(result.current.filteredCards).toHaveLength(12);

    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.passSize).toBe(5);
    expect(result.current.filteredCards).toHaveLength(5);
    expect(result.current.activeCard?.id).toBe(firstCardBeforeMark);

    // Quick Search jump inside sprint preserves passSize: 5
    act(() => {
      result.current.handleJumpToCard("deck-card-3");
    });
    expect(result.current.passSize).toBe(5);
    expect(result.current.activeCard?.id).toBe("deck-card-3");

    // Quick Search jump outside sprint resets passSize to "all" and lands on the jumped card
    act(() => {
      result.current.handleJumpToCard("deck-card-9");
    });
    expect(result.current.passSize).toBe("all");
    expect(result.current.filteredCards).toHaveLength(12);
    expect(result.current.activeCard?.id).toBe("deck-card-9");

    // Backup import while in a 5-card sprint refreshes sprintCardIds against restored progress
    act(() => {
      result.current.handlePassSizeChange(5);
    });
    const backupJson = serializeProgressBackup(
      {
        masteredIds: [],
        reviewIds: ["deck-card-8", "deck-card-9"],
        bookmarkedIds: [],
      },
      EMPTY_STREAK,
    );
    act(() => {
      result.current.handleImportBackup(backupJson);
    });
    expect(result.current.passSize).toBe(5);
    expect(result.current.filteredCards.slice(0, 2).map((c) => c.id)).toEqual([
      "deck-card-8",
      "deck-card-9",
    ]);
  });

  it("hydrates ConceptDeck SSR deterministically with passSize='all' and runs full desktop/mobile sprint flow", () => {
    const deck = buildTwelveCardDeck();
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    document.body.appendChild(container);

    try {
      const ssrHtml = renderToString(<ConceptDeck cards={deck} />);
      container.innerHTML = ssrHtml;

      const ssrDesktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      expect(
        within(ssrDesktop).getByRole("button", { name: "All cards" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(within(container).getByText("1 / 12")).toBeInTheDocument();

      let root: ReturnType<typeof hydrateRoot> | null = null;
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={deck} />);
      });
      expect(errorSpy).not.toHaveBeenCalled();

      // Activate 5-card sprint from mobile filter bar -> updates stack counter to 1 / 5
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });
      fireEvent.click(
        within(mobile).getByRole("button", { name: "5-card sprint" }),
      );
      expect(within(container).getByText("1 / 5")).toBeInTheDocument();

      // Complete all 5 cards in the sprint
      for (let i = 0; i < 5; i += 1) {
        fireEvent.keyDown(window, { code: "Space", key: " " });
        fireEvent.keyDown(window, { key: "2" });
      }
      expect(
        within(container).getByRole("heading", { name: "Session complete" }),
      ).toBeInTheDocument();
      expect(within(container).getByText("5-card sprint")).toBeInTheDocument();

      // Undo via Z from SessionSummaryCard restores the 5th card inside the 5-card sprint
      fireEvent.keyDown(window, { key: "z" });
      expect(within(container).getByText("5 / 5")).toBeInTheDocument();
      expect(
        within(container).getByRole("heading", { name: "Concept Card 5" }),
      ).toBeInTheDocument();

      // Re-complete 5th card and click Next sprint (5) -> draws cards 6..10
      fireEvent.keyDown(window, { key: "2" });
      fireEvent.click(
        within(container).getByRole("button", { name: "Next sprint (5)" }),
      );
      expect(within(container).getByText("1 / 5")).toBeInTheDocument();
      expect(
        within(container).getByRole("heading", { name: "Concept Card 6" }),
      ).toBeInTheDocument();

      // Open Quick Search (/) and jump to Concept Card 12 (outside sprint 6..10) -> resets passSize to All
      fireEvent.keyDown(window, { key: "/" });
      const searchInput = within(container).getByRole("combobox");
      fireEvent.change(searchInput, { target: { value: "Concept Card 12" } });
      fireEvent.keyDown(searchInput, { key: "Enter" });

      expect(
        within(container).getByRole("heading", { name: "Concept Card 12" }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "All cards" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(within(container).getByText(/\/ 12$/)).toBeInTheDocument();

      act(() => {
        root?.unmount();
      });
    } finally {
      errorSpy.mockRestore();
      container.remove();
    }
  });
});
