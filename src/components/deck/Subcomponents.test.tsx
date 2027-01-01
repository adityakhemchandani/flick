import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { motionValue } from "motion/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ActiveStudyCard } from "@/components/deck/ActiveStudyCard";
import { DailyGoalControl } from "@/components/deck/DailyGoalControl";
import { DeckFiltersSidebar } from "@/components/deck/DeckFiltersSidebar";
import { DeckHeader } from "@/components/deck/DeckHeader";
import { DeckMobileFilters } from "@/components/deck/DeckMobileFilters";
import { DeckShortcutsSidebar } from "@/components/deck/DeckShortcutsSidebar";
import { ResetProgressControl } from "@/components/deck/ResetProgressControl";
import { SessionSummaryCard } from "@/components/deck/SessionSummaryCard";
import {
  DECK_SHORTCUTS,
  DECK_SWIPE_GESTURES,
  SWIPE_GESTURE_HINT,
} from "@/components/deck/shortcuts";
import { TEST_CARDS } from "@/components/deck/testFixtures";

describe("Extracted ConceptDeck sub-components", () => {
  it("renders DeckHeader mastery counter, search button, progress bar, and DeckShortcutsSidebar legend", () => {
    const onOpenSearch = vi.fn();
    render(
      <>
        <DeckHeader
          masteredCount={12}
          totalCount={50}
          isSearchOpen={false}
          onOpenSearch={onOpenSearch}
        />
        <DeckShortcutsSidebar />
      </>,
    );

    const searchBtn = screen.getByRole("button", { name: "Search concepts" });
    expect(searchBtn).toHaveAttribute("aria-haspopup", "dialog");
    expect(searchBtn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(searchBtn);
    expect(onOpenSearch).toHaveBeenCalledTimes(1);

    expect(screen.getAllByText("12/50")).toHaveLength(2);
    const mobileMastery = screen.getByLabelText("Mastery: 12 of 50 cards");
    expect(mobileMastery).toHaveTextContent("12/50");
    expect(mobileMastery).toHaveClass("sm:hidden");
    expect(
      screen.getByRole("progressbar", { name: "Deck mastery" }),
    ).toHaveAttribute("aria-valuenow", "12");
    expect(
      screen.getByRole("button", { name: /sound effects/i }),
    ).toBeInTheDocument();

    const shortcuts = screen.getByRole("complementary", {
      name: "Shortcuts and gestures",
    });
    const shortcutsList = within(shortcuts).getByRole("list");
    expect(DECK_SHORTCUTS).toContainEqual({
      label: "Blind recall",
      keys: ["H"],
    });
    for (const item of DECK_SHORTCUTS) {
      expect(within(shortcutsList).getByText(item.label)).toBeInTheDocument();
      for (const key of item.keys) {
        expect(
          within(shortcutsList).getAllByText(key).length,
        ).toBeGreaterThanOrEqual(1);
      }
    }
    expect(within(shortcuts).getByText("Swipe Gesture")).toBeInTheDocument();
    for (const gesture of DECK_SWIPE_GESTURES) {
      expect(
        within(shortcuts).getAllByText(gesture.label).length,
      ).toBeGreaterThanOrEqual(1);
    }
    expect(within(shortcuts).getByText(SWIPE_GESTURE_HINT)).toBeInTheDocument();
    for (const svg of shortcuts.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("wires topic, difficulty, queue, and reset callbacks in DeckFiltersSidebar and DeckMobileFilters", () => {
    const onTopicChange = vi.fn();
    const onDifficultyChange = vi.fn();
    const onStatusFilter = vi.fn();
    const onStudyWeakestTopic = vi.fn();
    const onShufflePass = vi.fn();
    const onResetFilters = vi.fn();
    const onOpenShortcuts = vi.fn();
    const getTopicStats = (topic: string) =>
      topic === "backend-apis"
        ? { mastered: 2, total: 5 }
        : { mastered: 1, total: 5 };
    const sharedProps = {
      topics: ["backend-apis", "data-storage"] as const,
      totalCards: 10,
      masteredCount: 4,
      reviewCount: 3,
      bookmarkedCount: 2,
      unseenCount: 4,
      notedCount: 3,
      selectedTopic: "backend-apis" as const,
      selectedDifficulty: "intermediate" as const,
      statusFilter: "review" as const,
      weakestTopic: "data-storage" as const,
      canShuffle: true,
      getTopicStats,
      onTopicChange,
      onDifficultyChange,
      onStatusFilter,
      onStudyWeakestTopic,
      onShufflePass,
      onResetFilters,
    };

    render(
      <>
        <DeckFiltersSidebar {...sharedProps} onResetProgress={vi.fn()} />
        <DeckMobileFilters
          {...sharedProps}
          isShortcutsOpen={false}
          onOpenShortcuts={onOpenShortcuts}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(within(desktop).getByRole("button", { name: /All topics/i }));
    expect(onTopicChange).toHaveBeenCalledWith("all");

    const desktopResetBtn = within(desktop).getByRole("button", {
      name: "Reset filters",
    });
    expect(desktopResetBtn).toHaveTextContent("Reset");
    expect(desktopResetBtn).not.toHaveAttribute("aria-pressed");
    expect(desktopResetBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(desktopResetBtn);
    expect(onResetFilters).toHaveBeenCalledTimes(1);

    const weakestBtn = within(desktop).getByRole("button", {
      name: "Study weakest topic",
    });
    expect(weakestBtn).toHaveAccessibleDescription(/Data & Storage\s*1\/5/i);
    fireEvent.click(weakestBtn);
    expect(onStudyWeakestTopic).toHaveBeenCalledTimes(1);

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const mobileAllBtn = within(mobile).getByRole("button", {
      name: /All\s*4\/10/i,
    });
    expect(mobileAllBtn).toHaveClass("max-w-full", "rounded-full");
    expect(
      within(mobile).getByRole("button", { name: /Backend & APIs\s*2\/5/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(mobile).getByRole("button", { name: /Data & Storage\s*1\/5/i }),
    ).toHaveAttribute("aria-pressed", "false");

    const mobileResetBtn = within(mobile).getByRole("button", {
      name: "Reset filters",
    });
    expect(mobileResetBtn).toHaveTextContent("Reset");
    expect(mobileResetBtn).not.toHaveAttribute("aria-pressed");
    expect(mobileResetBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(mobileResetBtn);
    expect(onResetFilters).toHaveBeenCalledTimes(2);

    const mobileWeakestBtn = within(mobile).getByRole("button", {
      name: "Study weakest: Data & Storage",
    });
    expect(mobileWeakestBtn).toHaveClass("max-w-full");
    expect(mobileWeakestBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(mobileWeakestBtn);
    expect(onStudyWeakestTopic).toHaveBeenCalledTimes(2);

    fireEvent.click(
      within(mobile).getByRole("button", { name: "All levels" }),
    );
    expect(onDifficultyChange).toHaveBeenCalledWith("all");

    fireEvent.click(
      within(mobile).getByRole("button", { name: "Bookmarked (2)" }),
    );
    expect(onStatusFilter).toHaveBeenCalledWith("bookmarked");

    const desktopUnseenBtn = within(desktop).getByRole("button", {
      name: /Unseen\s*4/i,
    });
    expect(desktopUnseenBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(desktopUnseenBtn);
    expect(onStatusFilter).toHaveBeenCalledWith("unseen");

    const mobileUnseenBtn = within(mobile).getByRole("button", {
      name: "Unseen (4)",
    });
    expect(mobileUnseenBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mobileUnseenBtn);
    expect(onStatusFilter).toHaveBeenLastCalledWith("unseen");

    const desktopShuffleBtn = within(desktop).getByRole("button", {
      name: "Shuffle pass",
    });
    expect(desktopShuffleBtn).not.toBeDisabled();
    expect(desktopShuffleBtn).not.toHaveAttribute("aria-pressed");
    expect(desktopShuffleBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(desktopShuffleBtn);
    expect(onShufflePass).toHaveBeenCalledTimes(1);

    const mobileShuffleBtn = within(mobile).getByRole("button", {
      name: "Shuffle pass",
    });
    expect(mobileShuffleBtn).not.toBeDisabled();
    expect(mobileShuffleBtn).not.toHaveAttribute("aria-pressed");
    expect(mobileShuffleBtn.parentElement).toHaveClass("flex-wrap");
    expect(mobileShuffleBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(mobileShuffleBtn);
    expect(onShufflePass).toHaveBeenCalledTimes(2);

    const mobileShortcutsBtn = within(mobile).getByRole("button", {
      name: "Shortcuts & gestures",
    });
    expect(mobileShortcutsBtn).toHaveAttribute("aria-haspopup", "dialog");
    expect(mobileShortcutsBtn).toHaveAttribute("aria-expanded", "false");
    expect(mobileShortcutsBtn).toHaveAttribute("aria-keyshortcuts", "?");
    expect(mobileShortcutsBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(mobileShortcutsBtn);
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);

    const desktopMasteredBtn = within(desktop).getByRole("button", {
      name: /Mastered\s*4/i,
    });
    expect(desktopMasteredBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(desktopMasteredBtn);
    expect(onStatusFilter).toHaveBeenLastCalledWith("mastered");

    const mobileMasteredBtn = within(mobile).getByRole("button", {
      name: "Mastered (4)",
    });
    expect(mobileMasteredBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(mobileMasteredBtn);
    expect(onStatusFilter).toHaveBeenLastCalledWith("mastered");

    const desktopNotedBtn = within(desktop).getByRole("button", {
      name: /Noted\s*3/i,
    });
    expect(desktopNotedBtn).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(desktopNotedBtn);
    expect(onStatusFilter).toHaveBeenLastCalledWith("noted");

    const mobileNotedBtn = within(mobile).getByRole("button", {
      name: "Noted (3)",
    });
    expect(mobileNotedBtn).toHaveAttribute("aria-pressed", "false");
    expect(mobileNotedBtn.parentElement).toHaveClass("flex-wrap");
    fireEvent.click(mobileNotedBtn);
    expect(onStatusFilter).toHaveBeenLastCalledWith("noted");
  });

  it("hides Study weakest topic in DeckFiltersSidebar when solely selected or null, and wires SessionSummaryCard weakest CTA", () => {
    const onStudyWeakestTopic = vi.fn();
    const noop = vi.fn();

    const { rerender } = render(
      <DeckFiltersSidebar
        topics={["backend-apis", "data-storage"]}
        totalCards={4}
        masteredCount={1}
        reviewCount={0}
        bookmarkedCount={0}
        unseenCount={3}
        selectedTopic="data-storage"
        selectedDifficulty="all"
        statusFilter="all"
        weakestTopic="data-storage"
        canShuffle={true}
        getTopicStats={() => ({ mastered: 0, total: 2 })}
        onTopicChange={noop}
        onDifficultyChange={noop}
        onStatusFilter={noop}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onShufflePass={noop}
        onResetFilters={noop}
        onResetProgress={noop}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Study weakest topic" }),
    ).not.toBeInTheDocument();

    // Visible again when weakestTopic is selected alongside a non-"all" difficulty or statusFilter
    rerender(
      <DeckFiltersSidebar
        topics={["backend-apis", "data-storage"]}
        totalCards={4}
        masteredCount={1}
        reviewCount={1}
        bookmarkedCount={0}
        unseenCount={2}
        selectedTopic="data-storage"
        selectedDifficulty="all"
        statusFilter="review"
        weakestTopic="data-storage"
        canShuffle={false}
        getTopicStats={() => ({ mastered: 0, total: 2 })}
        onTopicChange={noop}
        onDifficultyChange={noop}
        onStatusFilter={noop}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onShufflePass={noop}
        onResetFilters={noop}
        onResetProgress={noop}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Study weakest topic" }),
    ).toBeInTheDocument();

    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 2,
          reviewCount: 0,
          totalTriaged: 2,
          reason: "deck-pass",
        }}
        reviewQueueCount={0}
        weakestTopic="distributed-systems"
        hasActiveFilters={true}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onStudyAgain={noop}
        onResetFilters={noop}
      />,
    );

    const summaryWeakestBtn = screen.getByRole("button", {
      name: "Study weakest: Distributed Systems",
    });
    expect(summaryWeakestBtn).toHaveClass("bg-accent");
    fireEvent.click(summaryWeakestBtn);
    expect(onStudyWeakestTopic).toHaveBeenCalledTimes(1);

    // Demotes weakest CTA to secondary when reviewQueueCount > 0 (review queue CTA takes primary)
    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 1,
          reviewCount: 1,
          totalTriaged: 2,
          reason: "deck-pass",
        }}
        reviewQueueCount={1}
        weakestTopic="distributed-systems"
        hasActiveFilters={false}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onStudyAgain={noop}
        onResetFilters={noop}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Study review queue (1)" }),
    ).toHaveClass("bg-accent");
    expect(
      screen.getByRole("button", { name: "Study weakest: Distributed Systems" }),
    ).not.toHaveClass("bg-accent");

    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 2,
          reviewCount: 0,
          totalTriaged: 2,
          reason: "deck-pass",
        }}
        reviewQueueCount={0}
        weakestTopic={null}
        hasActiveFilters={false}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onStudyAgain={noop}
        onResetFilters={noop}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();
  });

  it("applies actionable weakest-topic and active-filter reset guards in DeckFiltersSidebar and DeckMobileFilters", () => {
    const onStudyWeakestTopic = vi.fn();
    const onResetFilters = vi.fn();
    const noop = vi.fn();

    const baseProps = {
      topics: ["backend-apis", "data-storage"] as const,
      totalCards: 4,
      masteredCount: 1,
      reviewCount: 1,
      bookmarkedCount: 0,
      unseenCount: 2,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 0, total: 2 }),
      onTopicChange: noop,
      onDifficultyChange: noop,
      onStatusFilter: noop,
      onStudyWeakestTopic,
      onShufflePass: noop,
      onResetFilters,
    };

    // Hidden weakest CTA when solely selected, while Reset filters IS visible because selectedTopic !== "all"
    const { rerender } = render(
      <>
        <DeckFiltersSidebar
          {...baseProps}
          onResetProgress={noop}
          selectedTopic="data-storage"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="data-storage"
        />
        <DeckMobileFilters
          {...baseProps}
          selectedTopic="data-storage"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="data-storage"
        />
      </>,
    );
    expect(
      screen.queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: "Reset filters" }),
    ).toHaveLength(2);

    // Both weakest CTA and Reset filters hidden when all filters are "all" and weakestTopic is null
    rerender(
      <>
        <DeckFiltersSidebar
          {...baseProps}
          onResetProgress={noop}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic={null}
        />
        <DeckMobileFilters
          {...baseProps}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic={null}
        />
      </>,
    );
    expect(
      screen.queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();

    // Visible when selectedDifficulty !== "all" alone
    rerender(
      <>
        <DeckFiltersSidebar
          {...baseProps}
          onResetProgress={noop}
          selectedTopic="all"
          selectedDifficulty="advanced"
          statusFilter="all"
          weakestTopic={null}
        />
        <DeckMobileFilters
          {...baseProps}
          selectedTopic="all"
          selectedDifficulty="advanced"
          statusFilter="all"
          weakestTopic={null}
        />
      </>,
    );
    expect(
      screen.getAllByRole("button", { name: "Reset filters" }),
    ).toHaveLength(2);

    // Visible when statusFilter !== "all" alone
    rerender(
      <>
        <DeckFiltersSidebar
          {...baseProps}
          onResetProgress={noop}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="bookmarked"
          weakestTopic={null}
        />
        <DeckMobileFilters
          {...baseProps}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="bookmarked"
          weakestTopic={null}
        />
      </>,
    );
    expect(
      screen.getAllByRole("button", { name: "Reset filters" }),
    ).toHaveLength(2);

    // Visible when weakestTopic is selected alongside a non-"all" difficulty
    rerender(
      <DeckMobileFilters
        {...baseProps}
        selectedTopic="data-storage"
        selectedDifficulty="advanced"
        statusFilter="all"
        weakestTopic="data-storage"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Study weakest: Data & Storage" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();

    // Visible when weakestTopic is selected alongside a non-"all" status filter
    rerender(
      <DeckMobileFilters
        {...baseProps}
        selectedTopic="data-storage"
        selectedDifficulty="all"
        statusFilter="review"
        weakestTopic="data-storage"
      />,
    );
    const mobileWeakestBtn = screen.getByRole("button", {
      name: "Study weakest: Data & Storage",
    });
    expect(mobileWeakestBtn).not.toHaveAttribute("aria-pressed");
    fireEvent.click(mobileWeakestBtn);
    expect(onStudyWeakestTopic).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it("renders ActiveStudyCard status badges, attribution, and triage callbacks when revealed", () => {
    const onReveal = vi.fn();
    const onMark = vi.fn();
    const onBookmark = vi.fn();
    const dragX = motionValue(0);

    render(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={true}
        isBookmarked={true}
        isMastered={true}
        isReview={false}
        dragX={dragX}
        onReveal={onReveal}
        onMark={onMark}
        onBookmark={onBookmark}
      />,
    );

    expect(screen.getByText("Mastered")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Remove bookmark" }),
    ).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Review again" }));
    expect(onMark).toHaveBeenCalledWith("review", -1);

    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(onMark).toHaveBeenCalledWith("mastered", 1);

    const sourceLink = screen.getByRole("link", {
      name: "MDN Web Docs — Idempotent",
    });
    expect(sourceLink).toHaveAttribute("target", "_blank");
    expect(sourceLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByText("License: CC-BY-SA-2.5")).toBeInTheDocument();
  });

  it("allows text selection and stops pointerDown propagation on revealed explanation and code/scenario ExampleBlocks", () => {
    const onReveal = vi.fn();
    const onMark = vi.fn();
    const onBookmark = vi.fn();
    const dragX = motionValue(0);

    const { rerender } = render(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={false}
        isBookmarked={false}
        isMastered={false}
        isReview={false}
        dragX={dragX}
        onReveal={onReveal}
        onMark={onMark}
        onBookmark={onBookmark}
      />,
    );

    const unrevealedArticle = screen.getByRole("article");
    expect(unrevealedArticle).toHaveClass("select-none");
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    expect(onReveal).toHaveBeenCalledTimes(1);

    // Reveal code-example card
    rerender(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={true}
        isBookmarked={false}
        isMastered={false}
        isReview={false}
        dragX={dragX}
        onReveal={onReveal}
        onMark={onMark}
        onBookmark={onBookmark}
      />,
    );

    const codeArticle = screen.getByRole("article");
    expect(codeArticle).toHaveClass("select-none");

    const nativePointerDown = vi.fn();
    codeArticle.addEventListener("pointerdown", nativePointerDown);

    // Control check: non-selectable card prompt still propagates pointerdown to the draggable article.
    const promptEl = screen.getByText(TEST_CARDS[0].prompt);
    expect(promptEl).not.toHaveClass("select-text");
    fireEvent.pointerDown(promptEl);
    expect(nativePointerDown).toHaveBeenCalledTimes(1);

    // Revealed explanation exposes select-text/cursor-text and stops pointerdown before the article's drag listener.
    const codeExplanation = screen.getByText(TEST_CARDS[0].explanation);
    expect(codeExplanation).toHaveClass("select-text", "cursor-text");
    fireEvent.pointerDown(codeExplanation);
    expect(nativePointerDown).toHaveBeenCalledTimes(1);

    // Code ExampleBlock exposes select-text, cursor-text on <pre>, select-none on Copy button, and stops pointerdown.
    const codeSnippet = screen.getByText(TEST_CARDS[0].example.body);
    expect(codeSnippet.closest(".select-text")).not.toBeNull();
    expect(codeSnippet.closest("pre")).toHaveClass("cursor-text");
    fireEvent.pointerDown(codeSnippet);
    expect(nativePointerDown).toHaveBeenCalledTimes(1);

    const copyBtn = screen.getByRole("button", { name: "Copy example" });
    expect(copyBtn).toHaveClass("select-none");
    fireEvent.pointerDown(copyBtn);
    expect(nativePointerDown).toHaveBeenCalledTimes(1);

    // Triage callbacks continue working alongside text-selection guards.
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(onMark).toHaveBeenCalledWith("mastered", 1);

    codeArticle.removeEventListener("pointerdown", nativePointerDown);

    // Switch to scenario-example card
    rerender(
      <ActiveStudyCard
        card={TEST_CARDS[1]}
        cardPosition={2}
        totalFiltered={2}
        revealed={true}
        isBookmarked={false}
        isMastered={false}
        isReview={false}
        dragX={dragX}
        onReveal={onReveal}
        onMark={onMark}
        onBookmark={onBookmark}
      />,
    );

    const scenarioArticle = screen.getByRole("article");
    expect(scenarioArticle).toHaveClass("select-none");

    const scenarioPointerDown = vi.fn();
    scenarioArticle.addEventListener("pointerdown", scenarioPointerDown);

    const scenarioExplanation = screen.getByText(TEST_CARDS[1].explanation);
    expect(scenarioExplanation).toHaveClass("select-text", "cursor-text");
    fireEvent.pointerDown(scenarioExplanation);
    expect(scenarioPointerDown).not.toHaveBeenCalled();

    const scenarioBody = screen.getByText(TEST_CARDS[1].example.body);
    const scenarioWrapper = scenarioBody.closest(".select-text");
    expect(scenarioWrapper).not.toBeNull();
    expect(scenarioWrapper).toHaveClass("cursor-text");
    fireEvent.pointerDown(scenarioBody);
    expect(scenarioPointerDown).not.toHaveBeenCalled();

    scenarioArticle.removeEventListener("pointerdown", scenarioPointerDown);
  });

  it("moves focus to the revealed explanation region on explicit reveal without stealing focus on initial render or prop updates", () => {
    const onReveal = vi.fn();
    const onMark = vi.fn();
    const onBookmark = vi.fn();
    const dragX = motionValue(0);

    // Initial render with revealed={true} must NOT steal focus from an external element.
    const externalButton = document.createElement("button");
    document.body.appendChild(externalButton);
    externalButton.focus();

    try {
      const { rerender, unmount } = render(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={true}
          revealFocusSignal={0}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );

      const initialRegion = screen.getByRole("region", { name: "Explanation" });
      const initialParagraph = screen.getByText(TEST_CARDS[0].explanation);
      expect(initialRegion).toHaveAttribute("tabindex", "-1");
      expect(initialRegion).toHaveAttribute("aria-label", "Explanation");
      expect(initialRegion).toHaveAttribute(
        "aria-describedby",
        initialParagraph.id,
      );
      expect(initialRegion).toHaveAccessibleDescription(
        TEST_CARDS[0].explanation,
      );
      expect(initialRegion).toHaveClass(
        "focus:outline-none",
        "focus-visible:outline-solid",
        "focus-visible:outline-2",
        "focus-visible:outline-offset-4",
        "focus-visible:outline-foreground",
      );
      expect(document.activeElement).toBe(externalButton);

      // Switching cards while revealed={true} must NOT steal focus either.
      rerender(
        <ActiveStudyCard
          card={TEST_CARDS[1]}
          cardPosition={2}
          totalFiltered={2}
          revealed={true}
          revealFocusSignal={0}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      expect(document.activeElement).toBe(externalButton);
      unmount();

      // Starting unrevealed: activating "Reveal explanation" moves focus into the explanation region with preventScroll.
      const { rerender: rerenderCard } = render(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={false}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );

      const revealBtn = screen.getByRole("button", {
        name: "Reveal explanation",
      });
      expect(revealBtn.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      revealBtn.focus();
      expect(document.activeElement).toBe(revealBtn);

      const focusSpy = vi.spyOn(HTMLElement.prototype, "focus");
      try {
        fireEvent.click(revealBtn);

        rerenderCard(
          <ActiveStudyCard
            card={TEST_CARDS[0]}
            cardPosition={1}
            totalFiltered={2}
            revealed={true}
            isBookmarked={false}
            isMastered={false}
            isReview={false}
            dragX={dragX}
            onReveal={onReveal}
            onMark={onMark}
            onBookmark={onBookmark}
          />,
        );

        expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      } finally {
        focusSpy.mockRestore();
      }

      const article = screen.getByRole("article");
      const explanationRegion = screen.getByRole("region", {
        name: "Explanation",
      });
      expect(document.activeElement).toBe(explanationRegion);
      expect(article).toContainElement(explanationRegion);
      expect(document.activeElement).not.toBe(document.body);

      // Unrevealing and re-revealing via prop alone (e.g., Undo) without a reveal signal must NOT steal focus.
      rerenderCard(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={false}
          revealFocusSignal={1}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      externalButton.focus();

      // Clicking "Reveal explanation" when a concurrent card switch occurs must discard pending focus and never leak onto TEST_CARDS[1].
      fireEvent.click(
        screen.getByRole("button", { name: "Reveal explanation" }),
      );
      rerenderCard(
        <ActiveStudyCard
          card={TEST_CARDS[1]}
          cardPosition={2}
          totalFiltered={2}
          revealed={true}
          revealFocusSignal={1}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      expect(document.activeElement).toBe(externalButton);

      // Returning to unrevealed and re-revealing via prop alone still does NOT steal focus.
      rerenderCard(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={false}
          revealFocusSignal={1}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      rerenderCard(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={true}
          revealFocusSignal={1}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      expect(document.activeElement).toBe(externalButton);

      // Incrementing revealFocusSignal (e.g., global Space reveal) moves focus into the explanation region.
      rerenderCard(
        <ActiveStudyCard
          card={TEST_CARDS[0]}
          cardPosition={1}
          totalFiltered={2}
          revealed={true}
          revealFocusSignal={2}
          isBookmarked={false}
          isMastered={false}
          isReview={false}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
        />,
      );
      expect(document.activeElement).toBe(
        screen.getByRole("region", { name: "Explanation" }),
      );
    } finally {
      externalButton.remove();
    }
  });

  it("renders DeckHeader daily streak badge states and SessionSummaryCard daily goal progress", () => {
    const noop = vi.fn();
    const { rerender } = render(
      <DeckHeader
        masteredCount={2}
        totalCount={50}
        dailyStreak={{
          todayCount: 0,
          goalCards: 5,
          streakDays: 0,
          isGoalComplete: false,
          studiedToday: false,
        }}
      />,
    );

    const idleBadge = screen.getByLabelText("Daily goal: 0 of 5 cards today");
    expect(idleBadge).toHaveAttribute("title", "Daily goal: 0 of 5 cards today");
    expect(idleBadge).toHaveClass("whitespace-nowrap", "bg-transparent");
    expect(within(idleBadge).getByText("0/5")).toBeInTheDocument();
    expect(within(idleBadge).queryByText(/streak/i)).not.toBeInTheDocument();

    // Preserved active streak before today's first triage renders warning badge with mobile & desktop labels
    rerender(
      <DeckHeader
        masteredCount={2}
        totalCount={50}
        dailyStreak={{
          todayCount: 0,
          goalCards: 5,
          streakDays: 3,
          isGoalComplete: false,
          studiedToday: false,
        }}
      />,
    );

    const preservedBadge = screen.getByLabelText(
      "Daily goal: 0 of 5 cards today, 3-day streak",
    );
    expect(preservedBadge).toHaveClass("bg-amber-500/10");
    expect(within(preservedBadge).getByText("3d")).toHaveClass("sm:hidden");
    expect(within(preservedBadge).getByText("3-day streak")).toHaveClass(
      "hidden",
      "sm:inline",
    );

    // Partial daily progress in SessionSummaryCard renders warning streak badge and exact progressbar value
    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 1,
          reviewCount: 1,
          totalTriaged: 2,
          reason: "deck-pass",
        }}
        dailyStreak={{
          todayCount: 2,
          goalCards: 5,
          streakDays: 1,
          isGoalComplete: false,
          studiedToday: true,
        }}
        reviewQueueCount={1}
        weakestTopic={null}
        hasActiveFilters={false}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={noop}
        onStudyAgain={noop}
        onResetFilters={noop}
      />,
    );

    expect(screen.getByText("Today: 2/5")).toBeInTheDocument();
    const partialStreakBadge = screen.getByText("1-day streak");
    expect(partialStreakBadge).toHaveClass("bg-amber-500/10");
    expect(
      screen.getByRole("progressbar", { name: "Daily study goal" }),
    ).toHaveAttribute("aria-valuenow", "2");

    // Zero-streak summary state omits the streak badge while keeping Today: 0/5 progressbar at 0
    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 1,
          reviewCount: 0,
          totalTriaged: 1,
          reason: "deck-pass",
        }}
        dailyStreak={{
          todayCount: 0,
          goalCards: 5,
          streakDays: 0,
          isGoalComplete: false,
          studiedToday: false,
        }}
        reviewQueueCount={0}
        weakestTopic={null}
        hasActiveFilters={false}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={noop}
        onStudyAgain={noop}
        onResetFilters={noop}
      />,
    );
    expect(screen.queryByText(/-day streak/i)).not.toBeInTheDocument();
    expect(screen.getByText("Today: 0/5")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Daily study goal" }),
    ).toHaveAttribute("aria-valuenow", "0");

    // Goal-complete state switches to success badge and SessionSummaryCard clamps progressbar valuenow
    rerender(
      <>
        <DeckHeader
          masteredCount={8}
          totalCount={50}
          dailyStreak={{
            todayCount: 6,
            goalCards: 5,
            streakDays: 4,
            isGoalComplete: true,
            studiedToday: true,
          }}
        />
        <SessionSummaryCard
          summary={{
            masteredCount: 2,
            reviewCount: 0,
            totalTriaged: 2,
            reason: "deck-pass",
          }}
          dailyStreak={{
            todayCount: 6,
            goalCards: 5,
            streakDays: 4,
            isGoalComplete: true,
            studiedToday: true,
          }}
          reviewQueueCount={0}
          weakestTopic={null}
          hasActiveFilters={false}
          canStudyAgain={true}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
        />
      </>,
    );

    const completeBadge = screen.getByLabelText(
      "Daily goal: 6 of 5 cards today, 4-day streak (goal complete)",
    );
    expect(completeBadge).toHaveClass("bg-emerald-500/10");

    expect(screen.getByText("Today: 6/5")).toBeInTheDocument();
    const dailyBar = screen.getByRole("progressbar", {
      name: "Daily study goal",
    });
    expect(dailyBar).toHaveAttribute("aria-valuenow", "5");
    expect(dailyBar).toHaveAttribute("aria-valuemax", "5");
  });

  it("renders active Unseen filter toggle states and unseen-cleared SessionSummaryCard heading", () => {
    const noop = vi.fn();
    render(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={2}
          reviewCount={1}
          bookmarkedCount={1}
          unseenCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="unseen"
          weakestTopic={null}
          canShuffle={false}
          getTopicStats={() => ({ mastered: 2, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={2}
          reviewCount={1}
          bookmarkedCount={1}
          unseenCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="unseen"
          weakestTopic={null}
          canShuffle={false}
          getTopicStats={() => ({ mastered: 2, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
        />
        <SessionSummaryCard
          summary={{
            masteredCount: 1,
            reviewCount: 1,
            totalTriaged: 2,
            reason: "unseen-cleared",
          }}
          reviewQueueCount={1}
          weakestTopic={null}
          hasActiveFilters={true}
          canStudyAgain={false}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /Unseen\s*2/i }),
    ).toHaveAttribute("aria-pressed", "true");

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const mobileUnseenBtn = within(mobile).getByRole("button", {
      name: "Unseen (2)",
    });
    expect(mobileUnseenBtn).toHaveAttribute("aria-pressed", "true");
    expect(mobileUnseenBtn.parentElement).toHaveClass("flex-wrap");
    expect(
      within(desktop).getByRole("button", { name: "Shuffle pass" }),
    ).toBeDisabled();
    expect(
      within(mobile).getByRole("button", { name: "Shuffle pass" }),
    ).toBeDisabled();

    const summaryCard = screen.getByRole("article", {
      name: "Unseen queue cleared",
    });
    expect(within(summaryCard).getByText("Queue cleared")).toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("heading", { name: "Unseen queue cleared" }),
    ).toBeInTheDocument();
    expect(
      within(summaryCard).queryByRole("button", { name: "Study again" }),
    ).not.toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("button", {
        name: "Study review queue (1)",
      }),
    ).toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
  });

  it("enforces two-step confirmation, Escape/Cancel focus restore, and empty-progress hiding in ResetProgressControl", () => {
    const onConfirmReset = vi.fn();
    const { rerender } = render(
      <ResetProgressControl hasProgress={false} onConfirmReset={onConfirmReset} />,
    );

    expect(
      screen.queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();

    // Initial render with hasProgress=true shows trigger without stealing focus
    rerender(
      <ResetProgressControl hasProgress={true} onConfirmReset={onConfirmReset} />,
    );
    const triggerBtn = screen.getByRole("button", { name: "Reset progress" });
    expect(triggerBtn).toBeInTheDocument();
    expect(triggerBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(document.activeElement).toBe(document.body);

    // Step 1 click enters confirmation state and focuses Cancel safely without calling onConfirmReset
    fireEvent.click(triggerBtn);
    expect(onConfirmReset).not.toHaveBeenCalled();

    const confirmGroup = screen.getByRole("group", { name: "Reset progress?" });
    expect(confirmGroup).toHaveAccessibleDescription(
      /Clears mastery, review, and bookmarks\. Keeps your daily streak and settings\./i,
    );
    const cancelBtn = within(confirmGroup).getByRole("button", {
      name: "Cancel",
    });
    const confirmBtn = within(confirmGroup).getByRole("button", {
      name: "Confirm reset",
    });
    expect(document.activeElement).toBe(cancelBtn);
    expect(confirmBtn).toBeInTheDocument();

    // Clicking Cancel exits confirmation without resetting and restores focus to Reset progress
    fireEvent.click(cancelBtn);
    expect(onConfirmReset).not.toHaveBeenCalled();
    const restoredTrigger = screen.getByRole("button", {
      name: "Reset progress",
    });
    expect(document.activeElement).toBe(restoredTrigger);

    // Pressing Escape inside the confirmation group also cancels cleanly
    fireEvent.click(restoredTrigger);
    const escapeGroup = screen.getByRole("group", { name: "Reset progress?" });
    fireEvent.keyDown(escapeGroup, { key: "Escape" });
    expect(onConfirmReset).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Reset progress" }),
    ).toBeInTheDocument();

    // Unmounting confirmation when hasProgress flips false resets internal confirmation state
    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    expect(
      screen.getByRole("group", { name: "Reset progress?" }),
    ).toBeInTheDocument();
    rerender(
      <ResetProgressControl hasProgress={false} onConfirmReset={onConfirmReset} />,
    );
    rerender(
      <ResetProgressControl hasProgress={true} onConfirmReset={onConfirmReset} />,
    );
    expect(
      screen.queryByRole("group", { name: "Reset progress?" }),
    ).not.toBeInTheDocument();

    // Confirming calls onConfirmReset exactly once
    fireEvent.click(screen.getByRole("button", { name: "Reset progress" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm reset" }));
    expect(onConfirmReset).toHaveBeenCalledTimes(1);
  });

  it("wires ResetProgressControl in DeckFiltersSidebar, DeckMobileFilters, and SessionSummaryCard only when progress exists", () => {
    const onResetProgress = vi.fn();
    const noop = vi.fn();

    const { rerender } = render(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="backend-apis"
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="backend-apis"
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
        <SessionSummaryCard
          summary={{
            masteredCount: 0,
            reviewCount: 0,
            totalTriaged: 0,
            reason: "deck-pass",
          }}
          reviewQueueCount={0}
          weakestTopic={null}
          hasActiveFilters={false}
          hasProgress={false}
          canStudyAgain={true}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
      </>,
    );

    expect(
      screen.queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();

    // Standalone DeckMobileFilters without onResetProgress keeps Reset progress hidden even with active counts.
    rerender(
      <DeckMobileFilters
        topics={["backend-apis"]}
        totalCards={5}
        masteredCount={1}
        reviewCount={0}
        bookmarkedCount={0}
        unseenCount={4}
        selectedTopic="all"
        selectedDifficulty="all"
        statusFilter="all"
        weakestTopic="backend-apis"
        canShuffle={true}
        getTopicStats={() => ({ mastered: 1, total: 5 })}
        onTopicChange={noop}
        onDifficultyChange={noop}
        onStatusFilter={noop}
        onStudyWeakestTopic={noop}
        onShufflePass={noop}
        onResetFilters={noop}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();

    // Review-only or bookmark-only progress also surfaces mobile Reset progress inside a flex-wrap row.
    for (const counts of [
      { masteredCount: 0, reviewCount: 1, bookmarkedCount: 0 },
      { masteredCount: 0, reviewCount: 0, bookmarkedCount: 1 },
    ]) {
      rerender(
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={counts.masteredCount}
          reviewCount={counts.reviewCount}
          bookmarkedCount={counts.bookmarkedCount}
          unseenCount={4}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="backend-apis"
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />,
      );
      const mobileTrigger = screen.getByRole("button", {
        name: "Reset progress",
      });
      expect(mobileTrigger.parentElement).toHaveClass("flex-wrap");
    }

    rerender(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={1}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={4}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="backend-apis"
          canShuffle={true}
          getTopicStats={() => ({ mastered: 1, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={1}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={4}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic="backend-apis"
          canShuffle={true}
          getTopicStats={() => ({ mastered: 1, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
        <SessionSummaryCard
          summary={{
            masteredCount: 1,
            reviewCount: 0,
            totalTriaged: 1,
            reason: "deck-pass",
          }}
          reviewQueueCount={0}
          weakestTopic={null}
          hasActiveFilters={false}
          hasProgress={true}
          canStudyAgain={true}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
          onResetProgress={onResetProgress}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const summary = screen.getByRole("article", { name: "Session complete" });

    fireEvent.click(within(desktop).getByRole("button", { name: "Reset progress" }));
    fireEvent.click(within(desktop).getByRole("button", { name: "Confirm reset" }));
    expect(onResetProgress).toHaveBeenCalledTimes(1);

    // Mobile confirmation is compact, full-width inside flex-wrap, restores focus on Escape, and confirms independently.
    const mobileResetBtn = within(mobile).getByRole("button", {
      name: "Reset progress",
    });
    expect(mobileResetBtn).not.toHaveClass("w-full");
    expect(mobileResetBtn.parentElement).toHaveClass("flex-wrap");
    fireEvent.click(mobileResetBtn);
    const mobileConfirmGroup = within(mobile).getByRole("group", {
      name: "Reset progress?",
    });
    expect(mobileConfirmGroup).toHaveClass("w-full", "p-2.5");
    expect(document.activeElement).toBe(
      within(mobileConfirmGroup).getByRole("button", { name: "Cancel" }),
    );
    fireEvent.keyDown(mobileConfirmGroup, { key: "Escape" });
    expect(
      within(mobile).queryByRole("group", { name: "Reset progress?" }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(
      within(mobile).getByRole("button", { name: "Reset progress" }),
    );
    expect(onResetProgress).toHaveBeenCalledTimes(1);

    fireEvent.click(within(mobile).getByRole("button", { name: "Reset progress" }));
    fireEvent.click(within(mobile).getByRole("button", { name: "Confirm reset" }));
    expect(onResetProgress).toHaveBeenCalledTimes(2);

    fireEvent.click(within(summary).getByRole("button", { name: "Reset progress" }));
    fireEvent.click(within(summary).getByRole("button", { name: "Confirm reset" }));
    expect(onResetProgress).toHaveBeenCalledTimes(3);
  });

  it("disables Shuffle pass buttons in DeckFiltersSidebar and DeckMobileFilters when canShuffle is false", () => {
    const onShufflePass = vi.fn();
    const noop = vi.fn();
    const props = {
      topics: ["backend-apis"] as const,
      totalCards: 1,
      masteredCount: 0,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 1,
      selectedTopic: "backend-apis" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      weakestTopic: null,
      canShuffle: false,
      getTopicStats: () => ({ mastered: 0, total: 1 }),
      onTopicChange: noop,
      onDifficultyChange: noop,
      onStatusFilter: noop,
      onStudyWeakestTopic: noop,
      onShufflePass,
      onResetFilters: noop,
    };

    render(
      <>
        <DeckFiltersSidebar {...props} onResetProgress={noop} />
        <DeckMobileFilters {...props} />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const desktopBtn = within(desktop).getByRole("button", {
      name: "Shuffle pass",
    });
    const mobileBtn = within(mobile).getByRole("button", {
      name: "Shuffle pass",
    });

    expect(desktopBtn).toBeDisabled();
    expect(mobileBtn).toBeDisabled();
    fireEvent.click(desktopBtn);
    fireEvent.click(mobileBtn);
    expect(onShufflePass).not.toHaveBeenCalled();
  });

  it("renders active Mastered filter toggle states and mastered-cleared SessionSummaryCard heading", () => {
    const noop = vi.fn();
    render(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={2}
          reviewCount={1}
          bookmarkedCount={1}
          unseenCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="mastered"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 2, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={2}
          reviewCount={1}
          bookmarkedCount={1}
          unseenCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="mastered"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 2, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
        />
        <SessionSummaryCard
          summary={{
            masteredCount: 0,
            reviewCount: 2,
            totalTriaged: 2,
            reason: "mastered-cleared",
          }}
          reviewQueueCount={2}
          weakestTopic={null}
          hasActiveFilters={true}
          canStudyAgain={false}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /Mastered\s*2/i }),
    ).toHaveAttribute("aria-pressed", "true");

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const mobileMasteredBtn = within(mobile).getByRole("button", {
      name: "Mastered (2)",
    });
    expect(mobileMasteredBtn).toHaveAttribute("aria-pressed", "true");
    expect(mobileMasteredBtn.parentElement).toHaveClass("flex-wrap");

    const summaryCard = screen.getByRole("article", {
      name: "Mastered queue cleared",
    });
    expect(within(summaryCard).getByText("Queue cleared")).toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("heading", {
        name: "Mastered queue cleared",
      }),
    ).toBeInTheDocument();
    expect(
      within(summaryCard).queryByRole("button", { name: "Study again" }),
    ).not.toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("button", {
        name: "Study review queue (2)",
      }),
    ).toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
  });

  it("renders Noted badge before and after reveal, CardNotePanel only when revealed, and preserves CardAttributionFooter", () => {
    const onSaveNote = vi.fn();
    const onDeleteNote = vi.fn();
    const dragX = motionValue(0);

    const { rerender } = render(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={false}
        isBookmarked={false}
        isMastered={false}
        isReview={false}
        note="Remember retry safety"
        dragX={dragX}
        onReveal={vi.fn()}
        onMark={vi.fn()}
        onBookmark={vi.fn()}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );

    // Noted badge is visible before reveal, while note panel stays hidden until revealed
    expect(screen.getByText("Noted")).toBeInTheDocument();
    expect(screen.queryByText("Remember retry safety")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /MDN Web Docs — Idempotent/i }),
    ).toHaveAttribute("href", TEST_CARDS[0].sourceUrl);
    expect(screen.getByText("License: CC-BY-SA-2.5")).toBeInTheDocument();

    // After reveal, both Noted badge and CardNotePanel render
    rerender(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={true}
        isBookmarked={false}
        isMastered={false}
        isReview={false}
        note="Remember retry safety"
        dragX={dragX}
        onReveal={vi.fn()}
        onMark={vi.fn()}
        onBookmark={vi.fn()}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );

    expect(screen.getByText("Noted")).toBeInTheDocument();
    expect(screen.getByText("Remember retry safety")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Edit note" }),
    ).toBeInTheDocument();
  });

  it("renders Retry missed (N) in SessionSummaryCard, omits it when empty, and surfaces Reset in filters during a retry pass", () => {
    const onRetryMissed = vi.fn();
    const onResetFilters = vi.fn();
    const summary = {
      masteredCount: 3,
      reviewCount: 2,
      totalTriaged: 5,
      reason: "deck-pass" as const,
    };

    // Deterministic SSR renders Retry missed (2) cleanly when missedCardIds is passed.
    const ssrHtml = renderToString(
      <SessionSummaryCard
        summary={summary}
        missedCardIds={["card-web", "card-db"]}
        reviewQueueCount={4}
        weakestTopic="backend-apis"
        hasActiveFilters={false}
        canStudyAgain={true}
        onRetryMissed={onRetryMissed}
        onStudyReviewQueue={vi.fn()}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={onResetFilters}
      />,
    );
    expect(ssrHtml).toContain("Retry missed (2)");

    const { rerender } = render(
      <SessionSummaryCard
        summary={summary}
        missedCardIds={["card-web", "card-db"]}
        reviewQueueCount={4}
        weakestTopic="backend-apis"
        hasActiveFilters={false}
        canStudyAgain={true}
        onRetryMissed={onRetryMissed}
        onStudyReviewQueue={vi.fn()}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={onResetFilters}
      />,
    );

    const retryBtn = screen.getByRole("button", { name: "Retry missed (2)" });
    expect(retryBtn).toHaveClass("bg-accent");
    expect(retryBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(retryBtn);
    expect(onRetryMissed).toHaveBeenCalledTimes(1);
    const secondaryReviewBtn = screen.getByRole("button", {
      name: "Study review queue (4)",
    });
    expect(secondaryReviewBtn).toHaveClass("bg-surface");

    // Empty missedCardIds (or omitted onRetryMissed) omits Retry missed and promotes Study review queue to primary.
    rerender(
      <SessionSummaryCard
        summary={summary}
        missedCardIds={[]}
        reviewQueueCount={4}
        weakestTopic="backend-apis"
        hasActiveFilters={false}
        canStudyAgain={true}
        onRetryMissed={onRetryMissed}
        onStudyReviewQueue={vi.fn()}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={onResetFilters}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /Retry missed/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Study review queue (4)" }),
    ).toHaveClass("bg-accent");

    rerender(
      <SessionSummaryCard
        summary={summary}
        missedCardIds={["card-web"]}
        reviewQueueCount={4}
        weakestTopic="backend-apis"
        hasActiveFilters={false}
        canStudyAgain={true}
        onStudyReviewQueue={vi.fn()}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={onResetFilters}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /Retry missed/i }),
    ).not.toBeInTheDocument();

    // hasRetryFilter surfaces Reset filters in both desktop sidebar and mobile filters.
    const sharedFilterProps = {
      topics: ["backend-apis", "data-storage"] as const,
      totalCards: 2,
      masteredCount: 0,
      reviewCount: 2,
      bookmarkedCount: 0,
      unseenCount: 0,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      hasRetryFilter: true,
      weakestTopic: null,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 0, total: 1 }),
      onTopicChange: vi.fn(),
      onDifficultyChange: vi.fn(),
      onStatusFilter: vi.fn(),
      onStudyWeakestTopic: vi.fn(),
      onShufflePass: vi.fn(),
      onResetFilters,
      onResetProgress: vi.fn(),
    };

    render(
      <>
        <DeckFiltersSidebar {...sharedFilterProps} />
        <DeckMobileFilters {...sharedFilterProps} />
      </>,
    );

    const sidebar = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    expect(
      within(sidebar).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
  });

  it("renders active Noted queue filter states, hides Reset progress when only notes exist, and keeps SSR Noted counts at 0", () => {
    const noop = vi.fn();
    const ssrMarkup = renderToString(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          notedCount={0}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          notedCount={0}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="all"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
      </>,
    );
    expect(ssrMarkup).toContain("Noted (0)");
    expect(ssrMarkup).toContain("<span>Noted</span>");

    render(
      <>
        <DeckFiltersSidebar
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          notedCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="noted"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
        <DeckMobileFilters
          topics={["backend-apis"]}
          totalCards={5}
          masteredCount={0}
          reviewCount={0}
          bookmarkedCount={0}
          unseenCount={5}
          notedCount={2}
          selectedTopic="all"
          selectedDifficulty="all"
          statusFilter="noted"
          weakestTopic={null}
          canShuffle={true}
          getTopicStats={() => ({ mastered: 0, total: 5 })}
          onTopicChange={noop}
          onDifficultyChange={noop}
          onStatusFilter={noop}
          onStudyWeakestTopic={noop}
          onShufflePass={noop}
          onResetFilters={noop}
          onResetProgress={noop}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const desktopNotedBtn = within(desktop).getByRole("button", {
      name: /Noted\s*2/i,
    });
    expect(desktopNotedBtn).toHaveAttribute("aria-pressed", "true");
    expect(desktopNotedBtn).toHaveClass("bg-accent");
    // Reset filters is shown because statusFilter === "noted", while Reset progress stays hidden (0 progress).
    expect(
      within(desktop).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
    expect(
      within(desktop).queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const mobileNotedBtn = within(mobile).getByRole("button", {
      name: "Noted (2)",
    });
    expect(mobileNotedBtn).toHaveAttribute("aria-pressed", "true");
    expect(mobileNotedBtn).toHaveClass("bg-accent");
    expect(mobileNotedBtn.parentElement).toHaveClass("flex-wrap");
    expect(
      within(mobile).queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();
  });

  it("wires Blind recall toggle across DeckFiltersSidebar and DeckMobileFilters with deterministic SSR defaults", () => {
    const noop = () => {};
    const onToggleBlindRecall = vi.fn();
    const sharedProps = {
      topics: ["backend-apis"] as const,
      totalCards: 5,
      masteredCount: 1,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 4,
      notedCount: 0,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      weakestTopic: null,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 1, total: 5 }),
      onTopicChange: noop,
      onDifficultyChange: noop,
      onStatusFilter: noop,
      onStudyWeakestTopic: noop,
      onShufflePass: noop,
      onResetFilters: noop,
      onResetProgress: noop,
      onToggleBlindRecall,
    };

    const ssrMarkup = renderToString(
      <>
        <DeckFiltersSidebar {...sharedProps} blindRecall={false} />
        <DeckMobileFilters {...sharedProps} blindRecall={false} />
      </>,
    );
    expect(ssrMarkup).toContain("Blind recall");
    expect(ssrMarkup).toContain('aria-pressed="false"');

    const { rerender } = render(
      <>
        <DeckFiltersSidebar {...sharedProps} blindRecall={false} />
        <DeckMobileFilters {...sharedProps} blindRecall={false} />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });

    const desktopToggle = within(desktop).getByRole("button", {
      name: "Blind recall",
    });
    const mobileToggle = within(mobile).getByRole("button", {
      name: "Blind recall",
    });

    expect(desktopToggle).toHaveAttribute("aria-pressed", "false");
    expect(desktopToggle).toHaveTextContent("Off");
    expect(desktopToggle).toHaveAttribute(
      "title",
      "Hide topic, difficulty, and status badges until reveal (H)",
    );
    expect(desktopToggle.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(mobileToggle).toHaveAttribute("aria-pressed", "false");
    expect(mobileToggle).toHaveAttribute(
      "title",
      "Hide topic, difficulty, and status badges until reveal (H)",
    );
    expect(mobileToggle.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(mobileToggle.parentElement).toHaveClass("flex-wrap");

    fireEvent.click(desktopToggle);
    fireEvent.click(mobileToggle);
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);

    rerender(
      <>
        <DeckFiltersSidebar {...sharedProps} blindRecall={true} />
        <DeckMobileFilters {...sharedProps} blindRecall={true} />
      </>,
    );
    expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
    expect(desktopToggle).toHaveClass("bg-accent");
    expect(desktopToggle).toHaveTextContent("On");
    expect(desktopToggle).toHaveAttribute(
      "title",
      "Show topic, difficulty, and status badges before reveal (H)",
    );
    expect(mobileToggle).toHaveAttribute("aria-pressed", "true");
    expect(mobileToggle).toHaveClass("bg-accent");
    expect(mobileToggle).toHaveAttribute(
      "title",
      "Show topic, difficulty, and status badges before reveal (H)",
    );

    // Blind recall is a study preference, not a filter or progress count: enabling it alone never shows Reset filters or Reset progress.
    const zeroProgressProps = {
      ...sharedProps,
      masteredCount: 0,
      unseenCount: 5,
    };
    rerender(
      <>
        <DeckFiltersSidebar {...zeroProgressProps} blindRecall={true} />
        <DeckMobileFilters {...zeroProgressProps} blindRecall={true} />
      </>,
    );
    expect(
      within(desktop).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();
    expect(
      within(desktop).queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).queryByRole("button", { name: "Reset progress" }),
    ).not.toBeInTheDocument();
  });

  it("hides topic, difficulty, status, and note badges in ActiveStudyCard while blindRecall is enabled and unrevealed", () => {
    const dragX = motionValue(0);
    const onBookmark = vi.fn();
    const baseProps = {
      card: TEST_CARDS[0],
      cardPosition: 1,
      totalFiltered: 2,
      blindRecall: true,
      isBookmarked: true,
      isMastered: true,
      isReview: true,
      note: "Remember PUT vs POST",
      dragX,
      onReveal: vi.fn(),
      onMark: vi.fn(),
      onBookmark,
    };

    const { rerender } = render(
      <ActiveStudyCard {...baseProps} revealed={false} />,
    );

    // Unrevealed under Blind recall: all five metadata/status badges are hidden behind an accessible placeholder.
    const hintsHiddenBadge = screen.getByText("Hints hidden");
    expect(hintsHiddenBadge).toBeInTheDocument();
    expect(hintsHiddenBadge.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(screen.queryByText("Backend & APIs")).not.toBeInTheDocument();
    expect(screen.queryByText("Beginner")).not.toBeInTheDocument();
    expect(screen.queryByText("Mastered")).not.toBeInTheDocument();
    expect(screen.queryByText("Needs review")).not.toBeInTheDocument();
    expect(screen.queryByText("Noted")).not.toBeInTheDocument();

    // Card position, bookmarked state/control, title, prompt, and attribution remain visible and usable.
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: TEST_CARDS[0].title }),
    ).toBeInTheDocument();
    expect(screen.getByText(TEST_CARDS[0].prompt)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: TEST_CARDS[0].sourceTitle }),
    ).toBeInTheDocument();
    const bookmarkBtn = screen.getByRole("button", { name: "Remove bookmark" });
    expect(bookmarkBtn).toHaveAttribute("aria-pressed", "true");
    expect(bookmarkBtn).toHaveTextContent("Bookmarked");
    fireEvent.click(bookmarkBtn);
    expect(onBookmark).toHaveBeenCalledTimes(1);

    // Once revealed, all badges appear and the hidden placeholder unmounts.
    rerender(<ActiveStudyCard {...baseProps} revealed={true} />);
    expect(screen.queryByText("Hints hidden")).not.toBeInTheDocument();
    expect(screen.getByText("Backend & APIs")).toBeInTheDocument();
    expect(screen.getByText("Beginner")).toBeInTheDocument();
    expect(screen.getByText("Mastered")).toBeInTheDocument();
    expect(screen.getByText("Needs review")).toBeInTheDocument();
    expect(screen.getByText("Noted")).toBeInTheDocument();
  });

  it("copies canonical card share URLs from CardHeaderBar with accessible feedback, drag-guard, and clipboard error fallback", async () => {
    vi.useFakeTimers();
    const originalClipboard = navigator.clipboard;
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });
    window.history.replaceState({}, "", "/?utm=slack&card=old#hash");

    try {
      const dragX = motionValue(0);
      const baseProps = {
        card: TEST_CARDS[0],
        cardPosition: 1,
        totalFiltered: 2,
        revealed: false,
        isBookmarked: false,
        isMastered: false,
        isReview: false,
        dragX,
        onReveal: vi.fn(),
        onMark: vi.fn(),
        onBookmark: vi.fn(),
      };

      const { rerender, unmount } = render(<ActiveStudyCard {...baseProps} />);

      const article = screen.getByRole("article");
      const nativePointerDown = vi.fn();
      article.addEventListener("pointerdown", nativePointerDown);

      const copyBtn = screen.getByRole("button", { name: "Copy card link" });
      expect(copyBtn).toHaveTextContent("Copy link");
      expect(copyBtn.parentElement).toHaveClass("flex-wrap");
      expect(copyBtn.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );

      // Stopping pointerdown prevents Copy link taps from starting a swipe drag.
      fireEvent.pointerDown(copyBtn);
      expect(nativePointerDown).not.toHaveBeenCalled();

      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/?card=${TEST_CARDS[0].id}`,
      );
      const copiedBtn = screen.getByRole("button", {
        name: "Copied card link",
      });
      expect(copiedBtn).toHaveTextContent("Copied");
      expect(copiedBtn.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );

      // Feedback clears automatically after 1500ms.
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      expect(
        screen.getByRole("button", { name: "Copy card link" }),
      ).toHaveTextContent("Copy link");

      // Switching cards clears any active copied feedback immediately.
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy card link" }));
      });
      expect(
        screen.getByRole("button", { name: "Copied card link" }),
      ).toBeInTheDocument();
      rerender(<ActiveStudyCard {...baseProps} card={TEST_CARDS[1]} />);
      expect(
        screen.getByRole("button", { name: "Copy card link" }),
      ).toHaveTextContent("Copy link");

      // Clipboard rejection never throws or fakes Copied feedback.
      writeText.mockRejectedValueOnce(new Error("Clipboard denied"));
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy card link" }));
      });
      expect(
        screen.queryByRole("button", { name: "Copied card link" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy card link" }),
      ).toHaveTextContent("Copy link");

      // URL-encodes special characters in card IDs cleanly.
      rerender(
        <ActiveStudyCard
          {...baseProps}
          card={{ ...TEST_CARDS[0], id: "foo/bar?baz" }}
        />,
      );
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy card link" }));
      });
      expect(writeText).toHaveBeenLastCalledWith(
        `${window.location.origin}/?card=foo%2Fbar%3Fbaz`,
      );
      expect(
        screen.getByRole("button", { name: "Copied card link" }),
      ).toBeInTheDocument();

      // Unavailable clipboard API fails gracefully without throwing or showing Copied feedback.
      rerender(<ActiveStudyCard {...baseProps} card={TEST_CARDS[0]} />);
      Object.defineProperty(navigator, "clipboard", {
        value: undefined,
        configurable: true,
        writable: true,
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy card link" }));
      });
      expect(
        screen.queryByRole("button", { name: "Copied card link" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy card link" }),
      ).toHaveTextContent("Copy link");

      // Restore mock clipboard to exercise active timer cleanup on unmount.
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText },
        configurable: true,
        writable: true,
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Copy card link" }));
      });
      article.removeEventListener("pointerdown", nativePointerDown);
      unmount();
      act(() => {
        vi.advanceTimersByTime(2000);
      });
    } finally {
      vi.useRealTimers();
      window.history.replaceState({}, "", "/");
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
        writable: true,
      });
    }
  });

  it("renders accessible DailyGoalControl groups in DeckFiltersSidebar and DeckMobileFilters without triggering Reset filters", () => {
    const onDailyGoalChange = vi.fn();
    const sharedProps = {
      topics: ["backend-apis"] as const,
      totalCards: 4,
      masteredCount: 0,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 4,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      dailyGoal: 10 as const,
      weakestTopic: null,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 0, total: 4 }),
      onTopicChange: vi.fn(),
      onDifficultyChange: vi.fn(),
      onStatusFilter: vi.fn(),
      onDailyGoalChange,
      onStudyWeakestTopic: vi.fn(),
      onShufflePass: vi.fn(),
      onResetFilters: vi.fn(),
    };

    render(
      <>
        <DeckFiltersSidebar {...sharedProps} onResetProgress={vi.fn()} />
        <DeckMobileFilters {...sharedProps} />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });

    // Customizing dailyGoal is a study preference and must not surface Reset filters.
    expect(
      within(desktop).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();

    const desktopGroup = within(desktop).getByRole("group", {
      name: "Daily goal",
    });
    const mobileGroup = within(mobile).getByRole("group", {
      name: "Daily goal",
    });
    expect(desktopGroup.getAttribute("aria-labelledby")).toBeTruthy();
    expect(mobileGroup).toHaveClass("max-w-full", "flex-wrap");

    for (const target of [3, 5, 10, 15] as const) {
      const label = `${target} cards daily goal`;
      const desktopBtn = within(desktopGroup).getByRole("button", {
        name: label,
      });
      const mobileBtn = within(mobileGroup).getByRole("button", {
        name: label,
      });
      expect(desktopBtn).toHaveTextContent(String(target));
      expect(mobileBtn).toHaveTextContent(String(target));
      expect(desktopBtn).toHaveAttribute(
        "aria-pressed",
        target === 10 ? "true" : "false",
      );
      expect(mobileBtn).toHaveAttribute(
        "aria-pressed",
        target === 10 ? "true" : "false",
      );
    }

    fireEvent.click(
      within(desktopGroup).getByRole("button", { name: "3 cards daily goal" }),
    );
    expect(onDailyGoalChange).toHaveBeenCalledWith(3);

    fireEvent.click(
      within(mobileGroup).getByRole("button", { name: "15 cards daily goal" }),
    );
    expect(onDailyGoalChange).toHaveBeenLastCalledWith(15);
  });

  it("assigns distinct per-instance heading IDs across multiple DailyGoalControl sidebar mounts and clamps SessionSummaryCard goal progress on overflow", () => {
    const { unmount } = render(
      <>
        <div data-testid="goal-sidebar-a">
          <DailyGoalControl
            dailyGoal={3}
            onDailyGoalChange={vi.fn()}
            layout="sidebar"
          />
        </div>
        <div data-testid="goal-sidebar-b">
          <DailyGoalControl
            dailyGoal={15}
            onDailyGoalChange={vi.fn()}
            layout="sidebar"
          />
        </div>
      </>,
    );

    const groupA = within(screen.getByTestId("goal-sidebar-a")).getByRole(
      "group",
      { name: "Daily goal" },
    );
    const groupB = within(screen.getByTestId("goal-sidebar-b")).getByRole(
      "group",
      { name: "Daily goal" },
    );
    const idA = groupA.getAttribute("aria-labelledby");
    const idB = groupB.getAttribute("aria-labelledby");
    expect(idA).toBeTruthy();
    expect(idB).toBeTruthy();
    expect(idA).not.toBe(idB);
    unmount();

    render(
      <SessionSummaryCard
        summary={{
          masteredCount: 5,
          reviewCount: 0,
          totalTriaged: 5,
          reason: "deck-pass",
        }}
        dailyStreak={{
          todayCount: 5,
          goalCards: 3,
          streakDays: 3,
          isGoalComplete: true,
          studiedToday: true,
        }}
        reviewQueueCount={0}
        weakestTopic={null}
        hasActiveFilters={false}
        canStudyAgain
        onStudyReviewQueue={vi.fn()}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={vi.fn()}
      />,
    );

    expect(screen.getByText("Today: 5/3")).toBeInTheDocument();
    const goalBar = screen.getByRole("progressbar", {
      name: "Daily study goal",
    });
    expect(goalBar).toHaveAttribute("aria-valuenow", "3");
    expect(goalBar).toHaveAttribute("aria-valuemax", "3");
  });

  it("renders Due queue buttons, Due badge with Blind recall hiding, next interval hint without altering triage button names, and Due queue summary controls", () => {
    const onStatusFilter = vi.fn();
    const onStudyDueQueue = vi.fn();
    const baseFilterProps = {
      topics: ["backend-apis"] as const,
      totalCards: 4,
      masteredCount: 2,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 2,
      dueCount: 2,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "due" as const,
      weakestTopic: null,
      canShuffle: true,
      getTopicStats: () => ({ mastered: 2, total: 4 }),
      onTopicChange: vi.fn(),
      onDifficultyChange: vi.fn(),
      onStatusFilter,
      onStudyWeakestTopic: vi.fn(),
      onShufflePass: vi.fn(),
      onResetFilters: vi.fn(),
      onResetProgress: vi.fn(),
    };

    const { rerender } = render(
      <>
        <DeckFiltersSidebar {...baseFilterProps} />
        <DeckMobileFilters {...baseFilterProps} />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const desktopDueBtn = within(desktop).getByRole("button", {
      name: /Due\s*2/i,
    });
    const mobileDueBtn = within(mobile).getByRole("button", {
      name: "Due (2)",
    });
    expect(desktopDueBtn).toHaveAttribute("aria-pressed", "true");
    expect(mobileDueBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(mobileDueBtn);
    expect(onStatusFilter).toHaveBeenCalledWith("due");

    // ActiveStudyCard hides Due badge before reveal when Blind recall is active, then shows Due + next interval hint on reveal.
    const dragX = motionValue(0);
    rerender(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed={false}
        blindRecall
        isBookmarked={false}
        isMastered
        isReview={false}
        isDue
        nextMasteryIntervalDays={3}
        dragX={dragX}
        onReveal={vi.fn()}
        onMark={vi.fn()}
        onBookmark={vi.fn()}
      />,
    );
    expect(screen.getByText("Hints hidden")).toBeInTheDocument();
    expect(screen.queryByText("Due")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Next review if mastered:/i),
    ).not.toBeInTheDocument();

    rerender(
      <ActiveStudyCard
        card={TEST_CARDS[0]}
        cardPosition={1}
        totalFiltered={2}
        revealed
        blindRecall
        isBookmarked={false}
        isMastered
        isReview={false}
        isDue
        nextMasteryIntervalDays={3}
        dragX={dragX}
        onReveal={vi.fn()}
        onMark={vi.fn()}
        onBookmark={vi.fn()}
      />,
    );
    expect(screen.getByText("Due")).toBeInTheDocument();
    expect(
      screen.getByText("Next review if mastered: 3d"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Got it" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Review again" }),
    ).toBeInTheDocument();

    // SessionSummaryCard renders "Due queue cleared" and Study due queue (N) CTA.
    rerender(
      <SessionSummaryCard
        summary={{
          masteredCount: 2,
          reviewCount: 0,
          totalTriaged: 2,
          reason: "due-cleared",
        }}
        reviewQueueCount={0}
        dueQueueCount={2}
        weakestTopic={null}
        hasActiveFilters
        canStudyAgain={false}
        onStudyReviewQueue={vi.fn()}
        onStudyDueQueue={onStudyDueQueue}
        onStudyWeakestTopic={vi.fn()}
        onStudyAgain={vi.fn()}
        onResetFilters={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("heading", { name: "Due queue cleared" }),
    ).toBeInTheDocument();
    const studyDueBtn = screen.getByRole("button", {
      name: "Study due queue (2)",
    });
    fireEvent.click(studyDueBtn);
    expect(onStudyDueQueue).toHaveBeenCalledTimes(1);
  });
});
