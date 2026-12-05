import { fireEvent, render, screen, within } from "@testing-library/react";
import { motionValue } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { ActiveStudyCard } from "@/components/deck/ActiveStudyCard";
import { DeckFiltersSidebar } from "@/components/deck/DeckFiltersSidebar";
import { DeckHeader } from "@/components/deck/DeckHeader";
import { DeckMobileFilters } from "@/components/deck/DeckMobileFilters";
import { DeckShortcutsSidebar } from "@/components/deck/DeckShortcutsSidebar";
import { TEST_CARDS } from "@/components/deck/testFixtures";

describe("Extracted ConceptDeck sub-components", () => {
  it("renders DeckHeader mastery counter, progress bar, and DeckShortcutsSidebar legend", () => {
    render(
      <>
        <DeckHeader masteredCount={12} totalCount={50} />
        <DeckShortcutsSidebar />
      </>,
    );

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
    expect(within(shortcuts).getByText("Space")).toBeInTheDocument();
    expect(within(shortcuts).getByText("M")).toBeInTheDocument();
    expect(within(shortcuts).getByText("Swipe Gesture")).toBeInTheDocument();
  });

  it("wires topic, difficulty, and queue callbacks in DeckFiltersSidebar and DeckMobileFilters", () => {
    const onTopicChange = vi.fn();
    const onDifficultyChange = vi.fn();
    const onStatusFilter = vi.fn();
    const sharedProps = {
      topics: ["backend-apis", "data-storage"] as const,
      totalCards: 10,
      reviewCount: 3,
      bookmarkedCount: 2,
      selectedTopic: "backend-apis" as const,
      selectedDifficulty: "intermediate" as const,
      statusFilter: "review" as const,
      onTopicChange,
      onDifficultyChange,
      onStatusFilter,
    };

    render(
      <>
        <DeckFiltersSidebar
          {...sharedProps}
          masteredCount={4}
          getTopicStats={() => ({ mastered: 2, total: 5 })}
        />
        <DeckMobileFilters {...sharedProps} />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(within(desktop).getByRole("button", { name: /All topics/i }));
    expect(onTopicChange).toHaveBeenCalledWith("all");

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    fireEvent.click(
      within(mobile).getByRole("button", { name: "All levels" }),
    );
    expect(onDifficultyChange).toHaveBeenCalledWith("all");

    fireEvent.click(
      within(mobile).getByRole("button", { name: "Bookmarked (2)" }),
    );
    expect(onStatusFilter).toHaveBeenCalledWith("bookmarked");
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
});
