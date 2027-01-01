import type { ComponentProps } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { motionConfigSpy } = vi.hoisted(() => ({
  motionConfigSpy: vi.fn(),
}));

vi.mock("motion/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("motion/react")>();
  return {
    ...actual,
    MotionConfig: (props: ComponentProps<typeof actual.MotionConfig>) => {
      motionConfigSpy(props);
      return <actual.MotionConfig {...props} />;
    },
  };
});
import { visualElementStore } from "motion/react";
import { ConceptDeck } from "@/components/ConceptDeck";
import {
  CAP_CARD,
  getCardArticle,
  TEST_CARDS,
} from "@/components/deck/testFixtures";
import {
  NOTES_STORAGE_KEY,
  resetNotesCache,
} from "@/lib/notes/storage";
import {
  MAX_BACKUP_BYTES,
  serializeProgressBackup,
} from "@/lib/progress/backup";
import {
  EMPTY_PROGRESS,
  PROGRESS_STORAGE_KEY,
  resetProgressCache,
} from "@/lib/progress/storage";
import {
  BLIND_RECALL_STORAGE_KEY,
  resetBlindRecallCache,
} from "@/lib/recall/storage";
import * as sfxModule from "@/lib/sound/sfx";
import {
  SOUND_STORAGE_KEY,
  resetSoundPreferenceCache,
} from "@/lib/sound/storage";
import {
  SRS_STORAGE_KEY,
  resetSrsCache,
} from "@/lib/srs/schedule";
import {
  DAILY_GOAL_STORAGE_KEY,
  STREAK_STORAGE_KEY,
  getLocalDateString,
  resetDailyGoalCache,
  resetStreakCache,
} from "@/lib/streak/storage";
import { THEME_STORAGE_KEY, resetThemeCache } from "@/lib/theme/storage";

describe("ConceptDeck", () => {
  const originalMatchMedia = window.matchMedia;
  let prefersReducedMotion = false;
  const reducedMotionListeners = new Set<EventListenerOrEventListenerObject>();

  const setReducedMotionPreference = (enabled: boolean) => {
    prefersReducedMotion = enabled;
    const changeEvent = new Event("change");
    for (const listener of reducedMotionListeners) {
      if (typeof listener === "function") {
        listener(changeEvent);
      } else {
        listener.handleEvent(changeEvent);
      }
    }
  };

  beforeAll(() => {
    // Provide a live prefers-reduced-motion MediaQueryList before motion/react initializes its singleton listener.
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: (query: string) => {
        const isReducedMotionQuery = query.includes("prefers-reduced-motion");
        return {
          get matches() {
            return isReducedMotionQuery ? prefersReducedMotion : false;
          },
          media: query,
          onchange: null,
          addListener: () => {},
          removeListener: () => {},
          addEventListener: (
            type: string,
            listener: EventListenerOrEventListenerObject,
          ) => {
            if (isReducedMotionQuery && type === "change") {
              reducedMotionListeners.add(listener);
            }
          },
          removeEventListener: (
            type: string,
            listener: EventListenerOrEventListenerObject,
          ) => {
            if (isReducedMotionQuery && type === "change") {
              reducedMotionListeners.delete(listener);
            }
          },
          dispatchEvent: () => true,
        };
      },
    });
  });

  afterAll(() => {
    reducedMotionListeners.clear();
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: originalMatchMedia,
    });
  });

  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
    setReducedMotionPreference(false);
    resetProgressCache();
    resetSrsCache();
    resetNotesCache();
    resetStreakCache();
    resetDailyGoalCache();
    resetBlindRecallCache();
    resetSoundPreferenceCache();
    resetThemeCache();
    motionConfigSpy.mockClear();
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

    // Clicking "Reset filters" in the empty state restores the full unrevealed deck prioritized with unseen before mastered
    const deckSection = screen.getByRole("region", { name: "Concept deck" });
    fireEvent.click(
      within(deckSection).getByRole("button", { name: "Reset filters" }),
    );

    expect(
      screen.queryByText("No cards match the current filter."),
    ).not.toBeInTheDocument();
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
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
      within(mobile).getByRole("button", { name: /All\s*1\/2/i }),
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
      screen.getByRole("heading", { name: "Review queue cleared" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("session-mastered-count")).toHaveTextContent("1");
    expect(screen.getByTestId("session-review-count")).toHaveTextContent("0");
    expect(
      screen.queryByRole("button", { name: /Study review queue/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    // Reset filters brings back the full 2-card deck (unseen PostgreSQL MVCC ahead of mastered card-web) while keeping Undo available
    const deckSection = screen.getByRole("region", { name: "Concept deck" });
    fireEvent.click(
      within(deckSection).getByRole("button", { name: "Reset filters" }),
    );
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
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

    // Triaging the sole card ("Review again" via keyboard "1") collapses it and completes the pass
    fireEvent.keyDown(window, { key: "1" });
    expect(
      screen.queryByText("Repeating PUT yields the same server state."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();

    // Clicking "Study again" returns to the sole card unrevealed
    fireEvent.click(screen.getByRole("button", { name: "Study again" }));
    expect(
      screen.getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();
  });

  it("shows Session Complete summary after a full deck pass with accurate counts and one-click actions", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Card 1 -> mastered, Card 2 -> needs review => completes the 2-card deck pass
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Review again" }),
    );

    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You triaged 2 cards in this session."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("session-mastered-count")).toHaveTextContent("1");
    expect(screen.getByTestId("session-review-count")).toHaveTextContent("1");
    expect(
      screen.getByRole("progressbar", { name: "Session mastery" }),
    ).toHaveAttribute("aria-valuenow", "1");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();

    // Unfiltered pass shows "Study review queue (1)" and "Study again" (no "Reset filters")
    expect(
      screen.queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();
    const studyReviewBtn = screen.getByRole("button", {
      name: "Study review queue (1)",
    });
    expect(studyReviewBtn).toBeInTheDocument();

    // Clicking "Study review queue (1)" switches to Needs review with PostgreSQL MVCC active
    fireEvent.click(studyReviewBtn);
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "true");

    // Mastering the review card clears the queue and renders "Review queue cleared"
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(
      screen.getByRole("heading", { name: "Review queue cleared" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("session-mastered-count")).toHaveTextContent("1");
    expect(screen.getByTestId("session-review-count")).toHaveTextContent("0");
    expect(
      screen.queryByRole("button", { name: /Study review queue/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Study again" }),
    ).not.toBeInTheDocument();
    const deckSection = screen.getByRole("region", { name: "Concept deck" });
    expect(
      within(deckSection).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();
  });

  it("supports Undo via Z shortcut from the Session Complete summary and Study again on filtered decks", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Filter to Backend & APIs (1 card), reveal, and mark mastered -> Session complete
    fireEvent.click(
      screen.getAllByRole("button", { name: /Backend & APIs/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("session-mastered-count")).toHaveTextContent("1");
    expect(screen.getByTestId("session-review-count")).toHaveTextContent("0");
    const summaryCard = screen.getByRole("article", {
      name: "Session complete",
    });
    expect(
      within(summaryCard).getByRole("button", { name: "Study again" }),
    ).toBeInTheDocument();
    expect(
      within(summaryCard).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();

    // Pressing Z undoes back to the revealed card and clears the completion summary
    fireEvent.keyDown(window, { key: "z" });
    expect(
      screen.queryByRole("heading", { name: "Session complete" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    // Re-triaging as "Review again" updates the summary counts to 0 mastered, 1 review
    fireEvent.click(screen.getByRole("button", { name: "Review again" }));
    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You triaged 1 card in this session."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("session-mastered-count")).toHaveTextContent("0");
    expect(screen.getByTestId("session-review-count")).toHaveTextContent("1");
    expect(
      screen.getByRole("button", { name: "Study review queue (1)" }),
    ).toBeInTheDocument();
  });

  it("ignores card shortcuts on the summary card while allowing Quick Search jump to start a fresh pass", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Complete 2-card pass via keyboard shortcuts (Space -> 2, Space -> 2)
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "2" });

    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();

    // Card-specific shortcuts (Space, B, 1, 2, ArrowRight/Left) must be inert on the summary screen
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Bookmarked \(1\)/i }),
    ).not.toBeInTheDocument();

    // Opening Quick Search via "/" and jumping to a card dismisses the summary and starts a fresh pass
    fireEvent.keyDown(window, { key: "/" });
    const searchDialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    fireEvent.click(within(searchDialog).getByText("PostgreSQL MVCC"));

    expect(
      screen.queryByRole("heading", { name: "Session complete" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
  });

  it("excludes stale localStorage card IDs from header, filter badges, and SessionSummaryCard review CTA", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "stale-mastered-1", "stale-mastered-2"],
        reviewIds: ["stale-review-1", "stale-review-2"],
        bookmarkedIds: ["card-db", "stale-bookmark-1"],
      }),
    );

    render(<ConceptDeck cards={TEST_CARDS} />);

    // Header mobile badge and desktop ProgressBar reflect active cards only (1/2, not 3/2)
    expect(screen.getByLabelText("Mastery: 1 of 2 cards")).toHaveTextContent(
      "1/2",
    );
    const masteryBar = screen.getByRole("progressbar", { name: "Deck mastery" });
    expect(masteryBar).toHaveAttribute("aria-valuenow", "1");
    expect(masteryBar).toHaveAttribute("aria-valuemax", "2");

    // Desktop sidebar and mobile filter bar ignore stale review/bookmark/mastered IDs
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /All topics\s*1\/2/i }),
    ).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: /Needs review\s*0/i }),
    ).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: /Bookmarked\s*1/i }),
    ).toBeInTheDocument();

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    expect(
      within(mobile).getByRole("button", { name: "Needs review (0)" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Bookmarked (1)" }),
    ).toBeInTheDocument();

    // Priority ordering puts unseen PostgreSQL MVCC ahead of mastered Idempotent HTTP Methods.
    // Completing the 2-card pass must NOT render "Study review queue" for stale-only reviewIds.
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(mvccCard).getByRole("button", { name: "Got it" }));

    const httpCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(httpCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(httpCard).getByRole("button", { name: "Got it" }));

    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Study review queue/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Deck mastery" }),
    ).toHaveAttribute("aria-valuenow", "2");

    // Undoing and marking 1 active card for review alongside 2 stale reviewIds shows (1), not (3)
    fireEvent.keyDown(window, { key: "z" });
    fireEvent.click(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
        name: "Review again",
      }),
    );
    const reviewQueueBtn = screen.getByRole("button", {
      name: "Study review queue (1)",
    });
    fireEvent.click(reviewQueueBtn);
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
  });

  it("prioritizes Needs review and unseen cards ahead of mastered cards while keeping mid-pass order stable", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    // 1st card: Needs review (CAP Theorem)
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();

    // Marking CAP Theorem mastered advances to unseen PostgreSQL MVCC without reshuffling mid-pass
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();

    // Marking PostgreSQL MVCC for review advances to mastered Idempotent HTTP Methods
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Review again" }),
    );
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    // Completing the pass and clicking "Study again" re-prioritizes with Needs review first
    const httpCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(httpCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(httpCard).getByRole("button", { name: "Got it" }));
    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Study again" }));
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
  });

  it("guards 1, 2, Space, and B shortcuts after a cross-tab storage update empties a revealed filtered deck", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-web"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={TEST_CARDS} />);

    fireEvent.click(screen.getAllByRole("button", { name: /Needs review/i })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    // Cross-tab update clears reviewIds -> deck becomes empty while local revealed state was true
    const cleared = JSON.stringify({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, cleared);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: PROGRESS_STORAGE_KEY,
          newValue: cleared,
        }),
      );
    });

    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    // Pressing Space, B, 1, or 2 must be ignored without creating an undo snapshot or mutating progress
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "2" });
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(cleared);
  });

  it("hydrates SSR HTML deterministically without mismatch errors when localStorage contains priority progress", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    // Server render uses EMPTY_PROGRESS -> static card-web ("Idempotent HTTP Methods") and first-topic weakest CTAs render
    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);
    expect(serverHtml).toContain("Idempotent HTTP Methods");
    expect(serverHtml).toContain("Study weakest topic");
    expect(serverHtml).toContain("Study weakest: Backend &amp; APIs");
    expect(serverHtml).toContain("Backend &amp; APIs");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
      // Post-hydration client snapshot re-prioritizes review card ("CAP Theorem") to the top
      expect(within(container).getByText("CAP Theorem")).toBeInTheDocument();
      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      expect(
        within(desktop).getByRole("button", { name: "Study weakest topic" }),
      ).toHaveAccessibleDescription(/Distributed Systems\s*0\/1/i);
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });
      expect(
        within(mobile).getByRole("button", {
          name: "Study weakest: Distributed Systems",
        }),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("supports one-click Study Weakest Topic from DeckFiltersSidebar, DeckMobileFilters, and SessionSummaryCard and hides it when solely selected or 100% mastered", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });

    // Narrow to another topic + difficulty so Study weakest topic must reset both
    fireEvent.click(within(desktop).getByRole("button", { name: /Backend & APIs/i }));
    fireEvent.click(within(desktop).getByRole("button", { name: "Advanced" }));
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    const sidebarWeakestBtn = within(desktop).getByRole("button", {
      name: "Study weakest topic",
    });
    expect(sidebarWeakestBtn).toHaveAccessibleDescription(
      /Distributed Systems\s*0\/1/i,
    );
    expect(
      within(mobile).getByRole("button", {
        name: "Study weakest: Distributed Systems",
      }),
    ).toBeInTheDocument();

    fireEvent.click(sidebarWeakestBtn);
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: /Distributed Systems/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(within(desktop).getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // Hidden in both desktop sidebar and mobile filters while Distributed Systems is already solely selected
    expect(
      within(desktop).queryByRole("button", { name: "Study weakest topic" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();

    // Narrow via mobile filter to another topic + difficulty + queue status, then trigger Study weakest from DeckMobileFilters
    fireEvent.click(
      within(mobile).getByRole("button", { name: /Backend & APIs\s*1\/1/i }),
    );
    fireEvent.click(within(mobile).getByRole("button", { name: "Advanced" }));
    fireEvent.click(
      within(mobile).getByRole("button", { name: "Bookmarked (0)" }),
    );
    expect(
      within(mobile).getByRole("button", { name: "Bookmarked (0)" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(mobile).getByRole("button", {
        name: "Study weakest: Distributed Systems",
      }),
    );
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", {
        name: /Distributed Systems\s*0\/1/i,
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(mobile).getByRole("button", { name: "All levels" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(mobile).getByRole("button", { name: "Bookmarked (0)" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(mobile).getByRole("button", { name: "Needs review (1)" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(mobile).queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();

    // Marking "Review again" keeps Distributed Systems as weakestTopic (0/1), yet SessionSummaryCard
    // and filters still hide "Study weakest" because Distributed Systems is already solely selected
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Review again" }));
    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();

    // Narrowing difficulty on the weakest topic re-exposes the CTA across sidebar, mobile filters, and summary;
    // clicking the mobile filter CTA while SessionSummaryCard is mounted dismisses summary and resets difficulty
    fireEvent.click(within(desktop).getByRole("button", { name: "Advanced" }));
    expect(
      within(desktop).getByRole("button", { name: "Study weakest topic" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", {
        name: "Study weakest: Distributed Systems",
      }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Review again" }));
    const summaryAfterReview = screen.getByRole("article", {
      name: "Session complete",
    });
    expect(
      within(summaryAfterReview).getByRole("button", {
        name: "Study weakest: Distributed Systems",
      }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(mobile).getByRole("button", {
        name: "Study weakest: Distributed Systems",
      }),
    );
    expect(
      screen.queryByRole("heading", { name: "Session complete" }),
    ).not.toBeInTheDocument();
    expect(within(desktop).getByRole("button", { name: "All" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Master CAP Theorem -> Session complete; weakest topic shifts to Data & Storage (0/1)
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    const summaryAfterMaster = screen.getByRole("article", {
      name: "Session complete",
    });
    expect(
      within(mobile).getByRole("button", {
        name: "Study weakest: Data & Storage",
      }),
    ).toBeInTheDocument();
    const summaryWeakestBtn = within(summaryAfterMaster).getByRole("button", {
      name: "Study weakest: Data & Storage",
    });
    fireEvent.click(summaryWeakestBtn);

    expect(
      screen.queryByRole("heading", { name: "Session complete" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: /Data & Storage/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(desktop).queryByRole("button", { name: "Study weakest topic" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();

    // Keyboard shortcuts immediately work on the newly focused weakest-topic pass -> Space reveals
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(screen.getByText(TEST_CARDS[1].explanation)).toBeInTheDocument();
    // Master PostgreSQL MVCC -> 100% mastered across all topics -> weakest CTA disappears everywhere
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));

    expect(
      screen.getByRole("heading", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Study weakest/i }),
    ).not.toBeInTheDocument();
  });

  it("preserves keyboard focus inside the revealed explanation on button or Space reveal without stealing focus on initial render, stepping, or Undo", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    render(<ConceptDeck cards={threeCards} />);

    // Initial render must not steal focus.
    expect(document.activeElement).toBe(document.body);

    // 1. Activating a focused "Reveal explanation" button via keyboard (Space/Enter keydown -> click)
    // is not hijacked by the global window Space listener and transfers focus into the card's Explanation region.
    const firstCard = getCardArticle("Idempotent HTTP Methods");
    const revealBtn = within(firstCard).getByRole("button", {
      name: "Reveal explanation",
    });
    revealBtn.focus();
    expect(document.activeElement).toBe(revealBtn);
    expect(fireEvent.keyDown(revealBtn, { code: "Space", key: " " })).toBe(
      true,
    );
    expect(
      within(firstCard).queryByRole("region", { name: "Explanation" }),
    ).not.toBeInTheDocument();
    expect(fireEvent.keyDown(revealBtn, { code: "Enter", key: "Enter" })).toBe(
      true,
    );
    fireEvent.click(revealBtn);

    const firstExplanation = within(firstCard).getByRole("region", {
      name: "Explanation",
    });
    expect(firstExplanation).toHaveAttribute("tabindex", "-1");
    expect(firstExplanation).toHaveAccessibleDescription(
      TEST_CARDS[0].explanation,
    );
    expect(document.activeElement).toBe(firstExplanation);
    expect(firstCard).toContainElement(firstExplanation);
    expect(document.activeElement).not.toBe(document.body);

    // Keyboard triage shortcut ("2" = Got it) works immediately while Explanation holds focus.
    fireEvent.keyDown(firstExplanation, { key: "2" });
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();

    // 2. Multi-card Undo (via Z shortcut while Next is focused) restores Card 1 revealed without stealing focus from Next.
    const nextBtn = screen.getByRole("button", { name: "Next" });
    nextBtn.focus();
    fireEvent.keyDown(nextBtn, { key: "z" });
    const restoredCard = getCardArticle("Idempotent HTTP Methods");
    expect(
      within(restoredCard).getByRole("region", { name: "Explanation" }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(nextBtn);

    // 3. Same-card Undo (mark Card 1 -> step back to Card 1 unrevealed -> press Z while Previous is focused)
    // must NOT steal focus when the same mounted card transitions revealed: false -> true.
    fireEvent.click(
      within(restoredCard).getByRole("button", { name: "Got it" }),
    );
    const prevBtn = screen.getByRole("button", { name: "Previous" });
    prevBtn.focus();
    fireEvent.click(prevBtn);
    expect(document.activeElement).toBe(prevBtn);
    expect(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
        name: "Reveal explanation",
      }),
    ).toBeInTheDocument();

    fireEvent.keyDown(prevBtn, { key: "z" });
    expect(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("region", {
        name: "Explanation",
      }),
    ).toBeInTheDocument();
    expect(document.activeElement).toBe(prevBtn);

    // 4. Stepping with Next or ArrowRight keeps focus on Next and does not focus any card region.
    nextBtn.focus();
    fireEvent.click(nextBtn);
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
    expect(document.activeElement).toBe(nextBtn);
    fireEvent.keyDown(nextBtn, { key: "ArrowRight" });
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();
    expect(document.activeElement).toBe(nextBtn);
    fireEvent.keyDown(nextBtn, { key: "ArrowLeft" });
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
    expect(document.activeElement).toBe(nextBtn);

    // 5. Global Space shortcut reveal moves focus cleanly into the active card's Explanation region.
    nextBtn.blur();
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(window, { code: "Space", key: " " });

    const secondCard = getCardArticle("PostgreSQL MVCC");
    const secondExplanation = within(secondCard).getByRole("region", {
      name: "Explanation",
    });
    expect(document.activeElement).toBe(secondExplanation);
    expect(secondCard).toContainElement(secondExplanation);
    expect(secondExplanation).toHaveAccessibleDescription(
      TEST_CARDS[1].explanation,
    );

    // 6. While Explanation holds focus, Space is not preventDefault-blocked (allowing page scroll),
    // B bookmarks in place without losing focus, Quick Search ("/") restores focus on Escape, and "1" triages.
    expect(
      fireEvent.keyDown(secondExplanation, { code: "Space", key: " " }),
    ).toBe(true);
    expect(document.activeElement).toBe(secondExplanation);

    fireEvent.keyDown(secondExplanation, { key: "b" });
    expect(
      within(secondCard).getByRole("button", { name: "Remove bookmark" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(document.activeElement).toBe(secondExplanation);

    fireEvent.keyDown(secondExplanation, { key: "/" });
    const searchDialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    expect(searchDialog).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(secondExplanation);

    fireEvent.keyDown(secondExplanation, { key: "1" });
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();
  });

  it("wraps ConceptDeck in MotionConfig reducedMotion='user' and exposes ThemeToggle tooltip", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    expect(motionConfigSpy).toHaveBeenCalledWith(
      expect.objectContaining({ reducedMotion: "user" }),
    );
    const activeCard = getCardArticle("Idempotent HTTP Methods");
    expect(visualElementStore.get(activeCard)?.shouldReduceMotion).toBe(false);

    // Header ThemeToggle exposes matching tooltip title and aria-label.
    const themeBtn = screen.getByRole("button", {
      name: "Switch to dark mode",
    });
    expect(themeBtn).toHaveAttribute("title", "Switch to dark mode");

    fireEvent.click(themeBtn);
    const toLightBtn = screen.getByRole("button", {
      name: "Switch to light mode",
    });
    expect(toLightBtn).toHaveAttribute("title", "Switch to light mode");
  });

  it("enables VisualElement reduced-motion mode and preserves full study flow when prefers-reduced-motion: reduce is active", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      setReducedMotionPreference(true);
      render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

      expect(motionConfigSpy).toHaveBeenCalledWith(
        expect.objectContaining({ reducedMotion: "user" }),
      );
      const firstCard = getCardArticle("Idempotent HTTP Methods");
      expect(visualElementStore.get(firstCard)?.shouldReduceMotion).toBe(true);

      // Stepping to the next card mounts a reduced-motion VisualElement and settles positional transform to "none".
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      const reducedNextCard = getCardArticle("PostgreSQL MVCC");
      expect(visualElementStore.get(reducedNextCard)?.shouldReduceMotion).toBe(
        true,
      );
      await waitFor(() => {
        expect(reducedNextCard.style.transform).toBe("none");
      });

      // Reveal, triage, and Undo continue working cleanly under reduced motion.
      fireEvent.click(
        within(reducedNextCard).getByRole("button", {
          name: "Reveal explanation",
        }),
      );
      expect(
        within(reducedNextCard).getByRole("region", { name: "Explanation" }),
      ).toBeInTheDocument();

      fireEvent.click(
        within(reducedNextCard).getByRole("button", { name: "Got it" }),
      );
      const thirdCard = getCardArticle("CAP Theorem");
      expect(visualElementStore.get(thirdCard)?.shouldReduceMotion).toBe(true);
      await waitFor(() => {
        expect(thirdCard.style.transform).toBe("none");
      });

      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(getCardArticle("PostgreSQL MVCC")).toBeInTheDocument();
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("updates daily goal and streak indicator in DeckHeader and SessionSummaryCard across triage, Undo, and SSR hydration", () => {
    const todayStr = getLocalDateString();
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: todayStr,
        todayCount: 3,
        streakDays: 2,
      }),
    );

    // SSR renders deterministic EMPTY_STREAK (0/5, no streak) and hydrates cleanly with zero console errors.
    const serverHtml = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    expect(serverHtml).toContain("Daily goal: 0 of 5 cards today");
    expect(serverHtml).not.toContain("2-day streak");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
      expect(
        within(container).getByLabelText(
          "Daily goal: 3 of 5 cards today, 2-day streak",
        ),
      ).toBeInTheDocument();

      // Triaging card 1 increments today's count to 4/5; Undo reverts back to 3/5.
      fireEvent.click(
        within(container).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(container).getByRole("button", { name: "Got it" }),
      );
      expect(
        within(container).getByLabelText(
          "Daily goal: 4 of 5 cards today, 2-day streak",
        ),
      ).toBeInTheDocument();

      fireEvent.click(within(container).getByRole("button", { name: "Undo" }));
      expect(
        within(container).getByLabelText(
          "Daily goal: 3 of 5 cards today, 2-day streak",
        ),
      ).toBeInTheDocument();

      // Completing the 2-card pass brings today's count to 5/5 (goal complete) and renders it in SessionSummaryCard.
      const httpCard = getCardArticle("Idempotent HTTP Methods");
      fireEvent.click(within(httpCard).getByRole("button", { name: "Got it" }));

      const mvccCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(mvccCard).getByRole("button", { name: "Got it" }));

      expect(
        within(container).getByLabelText(
          "Daily goal: 5 of 5 cards today, 2-day streak (goal complete)",
        ),
      ).toBeInTheDocument();
      expect(within(container).getByText("Today: 5/5")).toBeInTheDocument();
      expect(
        within(container).getByRole("progressbar", { name: "Daily study goal" }),
      ).toHaveAttribute("aria-valuenow", "5");
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates Unseen queue count deterministically from SSR, isolates unseen cards without skipping, completes to Unseen queue cleared, and restores on Undo", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: [],
        bookmarkedIds: ["card-db"],
      }),
    );

    // SSR renders deterministic EMPTY_PROGRESS counts (Unseen = 3) and hydrates cleanly to Unseen = 2.
    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    expect(
      within(container).getByRole("button", { name: /Unseen\s*3/i }),
    ).toBeInTheDocument();
    expect(
      within(container).getByRole("button", { name: "Unseen (3)" }),
    ).toBeInTheDocument();

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      const desktopUnseenBtn = within(desktop).getByRole("button", {
        name: /Unseen\s*2/i,
      });
      const mobileUnseenBtn = within(mobile).getByRole("button", {
        name: "Unseen (2)",
      });
      expect(desktopUnseenBtn).toHaveAttribute("aria-pressed", "false");
      expect(mobileUnseenBtn).toHaveAttribute("aria-pressed", "false");

      // Activating Unseen isolates the 2 unstudied cards: PostgreSQL MVCC and CAP Theorem.
      fireEvent.click(desktopUnseenBtn);
      expect(desktopUnseenBtn).toHaveAttribute("aria-pressed", "true");
      expect(mobileUnseenBtn).toHaveAttribute("aria-pressed", "true");
      expect(
        within(container).getByRole("heading", { name: "PostgreSQL MVCC" }),
      ).toBeInTheDocument();

      // Triaging card 1 ("Review again") removes it from Unseen and lands directly on card 2 without skipping.
      const mvccCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Review again" }),
      );
      expect(
        within(container).getByRole("heading", { name: "CAP Theorem" }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Unseen (1)" }),
      ).toHaveAttribute("aria-pressed", "true");

      // Triaging the final unseen card ("Got it") transitions to Unseen queue cleared summary.
      const capCard = getCardArticle("CAP Theorem");
      fireEvent.click(
        within(capCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(capCard).getByRole("button", { name: "Got it" }));
      expect(
        within(container).getByRole("heading", { name: "Unseen queue cleared" }),
      ).toBeInTheDocument();
      expect(within(container).getByText("Queue cleared")).toBeInTheDocument();
      expect(
        within(container).getByRole("button", {
          name: "Study review queue (1)",
        }),
      ).toBeInTheDocument();
      expect(
        within(container).queryByRole("button", { name: "Study again" }),
      ).not.toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Unseen (0)" }),
      ).toHaveAttribute("aria-pressed", "true");

      // 1-step Undo dismisses summary and restores CAP Theorem inside the Unseen queue.
      fireEvent.click(within(container).getByRole("button", { name: "Undo" }));
      expect(
        within(container).queryByRole("heading", {
          name: "Unseen queue cleared",
        }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("heading", { name: "CAP Theorem" }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Unseen (1)" }),
      ).toHaveAttribute("aria-pressed", "true");
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("handles empty Unseen (0) filter state safely and resets filters from both empty state and 100%-mastered Unseen queue cleared summary", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={TEST_CARDS} />);

    const mobile = screen.getByRole("region", { name: "Deck filters" });
    fireEvent.click(within(mobile).getByRole("button", { name: "Unseen (1)" }));
    expect(
      screen.getByRole("heading", { name: "PostgreSQL MVCC" }),
    ).toBeInTheDocument();

    // Mastering the sole remaining unseen card makes the deck 100% mastered (no review queue or weakest topic).
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(mvccCard).getByRole("button", { name: "Got it" }));

    expect(
      screen.getByRole("heading", { name: "Unseen queue cleared" }),
    ).toBeInTheDocument();
    const deckSection = screen.getByRole("region", { name: "Concept deck" });
    const summaryResetBtn = within(deckSection).getByRole("button", {
      name: "Reset filters",
    });
    fireEvent.click(summaryResetBtn);

    expect(
      screen.queryByRole("heading", { name: "Unseen queue cleared" }),
    ).not.toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Unseen (0)" }),
    ).toHaveAttribute("aria-pressed", "false");

    // Selecting Unseen (0) directly shows the empty filter state and guards keyboard shortcuts.
    fireEvent.click(within(mobile).getByRole("button", { name: "Unseen (0)" }));
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: " " });
    fireEvent.keyDown(window, { key: "1" });
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(deckSection).getByRole("button", { name: "Reset filters" }),
    );
    expect(
      screen.queryByText("No cards match the current filter."),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Idempotent HTTP Methods" }),
    ).toBeInTheDocument();
  });

  it("hydrates mobile per-topic mastery counts deterministically from SSR and resets active filters from sidebar and mobile bars", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    // SSR renders deterministic EMPTY_PROGRESS counts (0/3, 0/1) with no Reset filters button.
    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);
    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const ssrMobile = within(container).getByRole("region", {
      name: "Deck filters",
    });
    expect(
      within(ssrMobile).getByRole("button", { name: /All\s*0\/3/i }),
    ).toBeInTheDocument();
    expect(
      within(ssrMobile).getByRole("button", { name: /Backend & APIs\s*0\/1/i }),
    ).toBeInTheDocument();
    expect(
      within(container).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      // Post-hydration mobile topic pills match desktop mastery counts (1/3 total, 1/1 Backend & APIs, 0/1 Data & Storage).
      expect(
        within(mobile).getByRole("button", { name: /All\s*1\/3/i }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: /Backend & APIs\s*1\/1/i }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: /Data & Storage\s*0\/1/i }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", {
          name: /Distributed Systems\s*0\/1/i,
        }),
      ).toBeInTheDocument();

      // Activating a topic + difficulty filter that STILL returns a card exposes Reset filters in both desktop and mobile bars.
      fireEvent.click(
        within(desktop).getByRole("button", { name: /Data & Storage\s*0\/1/i }),
      );
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Intermediate" }),
      );
      expect(
        within(container).getByRole("heading", { name: "PostgreSQL MVCC" }),
      ).toBeInTheDocument();
      expect(
        within(container).getByRole("button", { name: "Next" }),
      ).toBeDisabled();

      // Reset via desktop sidebar clears all filters and hides both Reset filters buttons.
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Reset filters" }),
      );
      expect(
        within(container).getByRole("button", { name: "Next" }),
      ).not.toBeDisabled();
      expect(
        within(desktop).getByRole("button", { name: /All topics\s*1\/3/i }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(desktop).getByRole("button", { name: "All" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(container).queryByRole("button", { name: "Reset filters" }),
      ).not.toBeInTheDocument();

      // Activate a queue filter via mobile bar, then reset via mobile Reset filters button.
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Unseen (2)" }),
      );
      expect(
        within(mobile).getByRole("button", { name: "Unseen (2)" }),
      ).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Reset filters" }),
      );
      expect(
        within(mobile).getByRole("button", { name: "Unseen (2)" }),
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        within(container).queryByRole("button", { name: "Reset filters" }),
      ).not.toBeInTheDocument();

      // Mastering PostgreSQL MVCC updates mobile All and Data & Storage counts live.
      const mvccCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(mvccCard).getByRole("button", { name: "Got it" }));
      expect(
        within(mobile).getByRole("button", { name: /All\s*2\/3/i }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: /Data & Storage\s*1\/1/i }),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates Reset progress deterministically from SSR, supports two-step Cancel/Confirm in sidebar and SessionSummaryCard, and preserves streak/sound/theme", () => {
    const todayStr = getLocalDateString();
    const savedStreak = JSON.stringify({
      lastActiveDate: todayStr,
      todayCount: 2,
      streakDays: 3,
    });
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-web"],
      }),
    );
    window.localStorage.setItem(STREAK_STORAGE_KEY, savedStreak);
    window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    // SSR renders deterministic EMPTY_PROGRESS without Reset progress trigger and hydrates with zero console errors.
    const serverHtml = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    expect(serverHtml).not.toContain("Reset progress");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });

      // Step 1 -> Cancel preserves persisted card progress intact.
      const sidebarResetTrigger = within(desktop).getByRole("button", {
        name: "Reset progress",
      });
      fireEvent.click(sidebarResetTrigger);
      expect(
        within(desktop).getByRole("group", { name: "Reset progress?" }),
      ).toBeInTheDocument();
      fireEvent.click(within(desktop).getByRole("button", { name: "Cancel" }));
      expect(
        within(desktop).queryByRole("group", { name: "Reset progress?" }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "1");

      // Narrow to a topic filter, confirm reset in sidebar -> wipes card progress, clears filters, hides trigger, preserves streak/sound/theme.
      fireEvent.click(
        within(desktop).getByRole("button", { name: /Data & Storage/i }),
      );
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Confirm reset" }),
      );

      expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(
        JSON.stringify(EMPTY_PROGRESS),
      );
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "0");
      expect(
        within(desktop).getByRole("button", { name: /All topics\s*0\/2/i }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(desktop).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("button", { name: "Undo" }),
      ).toBeDisabled();
      expect(
        within(container).getByRole("heading", {
          name: "Idempotent HTTP Methods",
        }),
      ).toBeInTheDocument();
      expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(savedStreak);
      expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

      // Complete a 2-card pass -> SessionSummaryCard also offers confirmed Reset progress.
      const httpCard = getCardArticle("Idempotent HTTP Methods");
      fireEvent.click(
        within(httpCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(httpCard).getByRole("button", { name: "Got it" }));

      const mvccCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(mvccCard).getByRole("button", { name: "Got it" }));

      const summary = within(container).getByRole("article", {
        name: "Session complete",
      });
      fireEvent.click(
        within(summary).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(summary).getByRole("button", { name: "Confirm reset" }),
      );

      expect(
        within(container).queryByRole("heading", { name: "Session complete" }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "0");
      expect(
        within(container).getByRole("button", { name: "Undo" }),
      ).toBeDisabled();
      expect(
        within(container).getByLabelText(
          "Daily goal: 4 of 5 cards today, 3-day streak",
        ),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("supports confirmed Reset progress in DeckMobileFilters with deterministic SSR hydration, Escape focus restore, and streak/notes/settings preservation", () => {
    const todayStr = getLocalDateString();
    const savedStreak = JSON.stringify({
      lastActiveDate: todayStr,
      todayCount: 1,
      streakDays: 2,
    });
    const savedNotes = JSON.stringify({
      "card-web": "PUT updates are idempotent",
    });
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-web"],
      }),
    );
    window.localStorage.setItem(NOTES_STORAGE_KEY, savedNotes);
    window.localStorage.setItem(STREAK_STORAGE_KEY, savedStreak);
    window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    // SSR renders deterministic EMPTY_PROGRESS without Reset progress in desktop or mobile filters.
    const serverHtml = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    expect(serverHtml).not.toContain("Reset progress");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      // Both responsive filter surfaces expose Reset progress post-hydration without conflicting IDs.
      expect(
        within(desktop).getByRole("button", { name: "Reset progress" }),
      ).toBeInTheDocument();
      const mobileTrigger = within(mobile).getByRole("button", {
        name: "Reset progress",
      });
      expect(mobileTrigger.parentElement).toHaveClass("flex-wrap");

      // Step 1 -> Escape cancels cleanly, restores focus to trigger, and preserves persisted progress.
      fireEvent.click(mobileTrigger);
      const mobileConfirmGroup = within(mobile).getByRole("group", {
        name: "Reset progress?",
      });
      expect(document.activeElement).toBe(
        within(mobileConfirmGroup).getByRole("button", { name: "Cancel" }),
      );
      expect(
        within(desktop).queryByRole("group", { name: "Reset progress?" }),
      ).not.toBeInTheDocument();

      fireEvent.keyDown(mobileConfirmGroup, { key: "Escape" });
      expect(
        within(mobile).queryByRole("group", { name: "Reset progress?" }),
      ).not.toBeInTheDocument();
      expect(document.activeElement).toBe(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      );

      // Clicking Cancel button directly in mobile confirmation also cancels and restores focus to trigger.
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(within(mobile).getByRole("button", { name: "Cancel" }));
      expect(
        within(mobile).queryByRole("group", { name: "Reset progress?" }),
      ).not.toBeInTheDocument();
      expect(document.activeElement).toBe(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      );
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "1");

      // Narrow mobile topic + sprint filters, confirm reset -> clears progress & filters, hides trigger on desktop + mobile, preserves streak/notes/sound/theme.
      fireEvent.click(
        within(mobile).getByRole("button", { name: /^Data & Storage/i }),
      );
      fireEvent.click(
        within(mobile).getByRole("button", { name: "5-card sprint" }),
      );
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Confirm reset" }),
      );

      expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(
        JSON.stringify(EMPTY_PROGRESS),
      );
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "0");
      expect(
        within(mobile).getByRole("button", { name: /All\s*0\/2/i }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(mobile).getByRole("button", { name: "All cards" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(mobile).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();
      expect(
        within(desktop).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("button", { name: "Undo" }),
      ).toBeDisabled();
      expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe(savedNotes);
      expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(savedStreak);
      expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

      // Dynamically surfaces in DeckMobileFilters after marking cards from empty state, and resets cleanly even while SessionSummaryCard is mounted.
      const firstCard = getCardArticle("Idempotent HTTP Methods");
      fireEvent.click(
        within(firstCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(firstCard).getByRole("button", { name: "Got it" }));
      expect(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      ).toBeInTheDocument();

      const secondCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(secondCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(secondCard).getByRole("button", { name: "Got it" }));
      expect(
        within(container).getByRole("article", { name: "Session complete" }),
      ).toBeInTheDocument();

      fireEvent.click(
        within(mobile).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Confirm reset" }),
      );
      expect(
        within(container).queryByRole("article", { name: "Session complete" }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("progressbar", { name: "Deck mastery" }),
      ).toHaveAttribute("aria-valuenow", "0");
      expect(
        within(mobile).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();
      expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe(savedNotes);
      expect(
        JSON.parse(window.localStorage.getItem(STREAK_STORAGE_KEY) ?? "{}"),
      ).toEqual({
        lastActiveDate: todayStr,
        todayCount: 3,
        streakDays: 2,
      });
      expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates Shuffle Pass deterministically without Math.random and supports desktop, mobile, S shortcut, and <=1 card guards", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);
    expect(randomSpy).not.toHaveBeenCalled();
    expect(serverHtml).toContain("Shuffle pass");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();
      expect(randomSpy).not.toHaveBeenCalled();
      expect(
        within(container).getByText("Idempotent HTTP Methods"),
      ).toBeInTheDocument();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      // Reveal first card, then click desktop Shuffle pass -> collapses reveal and rotates to PostgreSQL MVCC
      fireEvent.click(
        within(container).getByRole("button", { name: "Reveal explanation" }),
      );
      expect(
        within(container).getByText(
          "Repeating PUT yields the same server state.",
        ),
      ).toBeInTheDocument();

      fireEvent.click(
        within(desktop).getByRole("button", { name: "Shuffle pass" }),
      );
      const mvccArticle = getCardArticle("PostgreSQL MVCC");
      expect(mvccArticle).toBeInTheDocument();
      expect(
        within(mvccArticle).getByRole("button", { name: "Reveal explanation" }),
      ).toBeInTheDocument();

      // Click mobile Shuffle -> rotates to CAP Theorem
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Shuffle pass" }),
      );
      expect(getCardArticle("CAP Theorem")).toBeInTheDocument();

      // Press S shortcut -> rotates back to Idempotent HTTP Methods
      fireEvent.keyDown(window, { key: "s" });
      expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

      // Narrow to a single-card topic -> both Shuffle buttons are disabled and S is inert
      fireEvent.click(
        within(desktop).getByRole("button", { name: /Backend & APIs/i }),
      );
      expect(
        within(desktop).getByRole("button", { name: "Shuffle pass" }),
      ).toBeDisabled();
      expect(
        within(mobile).getByRole("button", { name: "Shuffle pass" }),
      ).toBeDisabled();

      const singleCardArticle = getCardArticle("Idempotent HTTP Methods");
      fireEvent.click(
        within(singleCardArticle).getByRole("button", {
          name: "Reveal explanation",
        }),
      );
      fireEvent.keyDown(window, { key: "s" });
      expect(
        within(singleCardArticle).getByText(
          "Repeating PUT yields the same server state.",
        ),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
      randomSpy.mockRestore();
    }
  });

  it("starts a fresh priority-tier-preserving shuffled pass via S from SessionSummaryCard and disables S when a cleared queue leaves 0 cards", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);

    try {
      render(<ConceptDeck cards={threeCards} />);

      // Complete all 3 cards: card-web -> review, card-db -> mastered, card-cap -> mastered
      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "1" });
      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "2" });
      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "2" });

      expect(
        screen.getByRole("heading", { name: "Session complete" }),
      ).toBeInTheDocument();

      // Pressing S from SessionSummaryCard starts a fresh shuffled pass preserving review tier first (Idempotent HTTP Methods)
      // while shuffling mastered cards behind it (CAP Theorem before PostgreSQL MVCC)
      fireEvent.keyDown(window, { key: "S" });
      expect(
        screen.queryByRole("heading", { name: "Session complete" }),
      ).not.toBeInTheDocument();
      expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "ArrowRight" });
      expect(getCardArticle("CAP Theorem")).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "ArrowRight" });
      expect(getCardArticle("PostgreSQL MVCC")).toBeInTheDocument();

      // Switch to Needs review (1 card: Idempotent HTTP Methods) and master it -> Review queue cleared (0 cards)
      const desktop = screen.getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = screen.getByRole("region", { name: "Deck filters" });
      fireEvent.click(
        within(desktop).getByRole("button", { name: /Needs review/i }),
      );
      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "2" });

      expect(
        screen.getByRole("heading", { name: "Review queue cleared" }),
      ).toBeInTheDocument();
      expect(
        within(desktop).getByRole("button", { name: "Shuffle pass" }),
      ).toBeDisabled();
      expect(
        within(mobile).getByRole("button", { name: "Shuffle pass" }),
      ).toBeDisabled();

      // Pressing S on an empty cleared queue is a clean no-op
      fireEvent.keyDown(window, { key: "s" });
      expect(
        screen.getByRole("heading", { name: "Review queue cleared" }),
      ).toBeInTheDocument();
    } finally {
      randomSpy.mockRestore();
    }
  });

  it("hydrates Mastered queue deterministically, isolates mastered cards, handles review demotion + Undo, and clears cleanly", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "card-db"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const container = document.createElement("div");
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      // SSR renders deterministically from EMPTY_PROGRESS (Mastered count 0 on both desktop and mobile)
      const ssrHtml = renderToString(<ConceptDeck cards={threeCards} />);
      container.innerHTML = ssrHtml;
      const ssrDesktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const ssrMobile = within(container).getByRole("region", {
        name: "Deck filters",
      });
      expect(
        within(ssrDesktop).getByRole("button", { name: /Mastered\s*0/i }),
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        within(ssrMobile).getByRole("button", { name: "Mastered (0)" }),
      ).toHaveAttribute("aria-pressed", "false");

      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      const desktopMasteredBtn = within(desktop).getByRole("button", {
        name: /Mastered\s*2/i,
      });
      const mobileMasteredBtn = within(mobile).getByRole("button", {
        name: "Mastered (2)",
      });
      expect(desktopMasteredBtn).toHaveAttribute("aria-pressed", "false");
      expect(mobileMasteredBtn).toHaveAttribute("aria-pressed", "false");

      // Activating Mastered queue isolates only the 2 mastered cards
      fireEvent.click(desktopMasteredBtn);
      expect(desktopMasteredBtn).toHaveAttribute("aria-pressed", "true");
      expect(mobileMasteredBtn).toHaveAttribute("aria-pressed", "true");
      expect(
        within(container).getByRole("heading", {
          name: "Idempotent HTTP Methods",
        }),
      ).toBeInTheDocument();

      // Marking the first mastered card "Review again" removes it in place and surfaces PostgreSQL MVCC without skipping
      const httpCard = getCardArticle("Idempotent HTTP Methods");
      fireEvent.click(
        within(httpCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(httpCard).getByRole("button", { name: "Review again" }),
      );
      expect(
        within(container).getByRole("heading", { name: "PostgreSQL MVCC" }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Mastered (1)" }),
      ).toBeInTheDocument();

      // Undo restores Idempotent HTTP Methods back into the Mastered queue
      fireEvent.click(within(container).getByRole("button", { name: "Undo" }));
      expect(
        within(container).getByRole("heading", {
          name: "Idempotent HTTP Methods",
        }),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Mastered (2)" }),
      ).toBeInTheDocument();

      // Demote both mastered cards to clear the queue -> shows "Mastered queue cleared"
      fireEvent.click(
        within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
          name: "Review again",
        }),
      );
      const mvccCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(mvccCard).getByRole("button", { name: "Review again" }),
      );

      const summary = within(container).getByRole("article", {
        name: "Mastered queue cleared",
      });
      expect(within(summary).getByText("Queue cleared")).toBeInTheDocument();
      expect(
        within(summary).getByRole("button", { name: "Study review queue (2)" }),
      ).toBeInTheDocument();
      expect(
        within(summary).queryByRole("button", { name: "Study again" }),
      ).not.toBeInTheDocument();

      // Clicking "Study review queue (2)" transitions smoothly into the review queue
      fireEvent.click(
        within(summary).getByRole("button", { name: "Study review queue (2)" }),
      );
      expect(
        within(mobile).getByRole("button", { name: "Needs review (2)" }),
      ).toHaveAttribute("aria-pressed", "true");

      // Selecting Mastered when masteredCount is 0 shows the empty filter state + Reset filters recovery
      fireEvent.click(mobileMasteredBtn);
      expect(
        within(container).getByText("No cards match the current filter."),
      ).toBeInTheDocument();
      fireEvent.click(
        within(
          within(container).getByRole("region", { name: "Concept deck" }),
        ).getByRole("button", { name: "Reset filters" }),
      );
      expect(mobileMasteredBtn).toHaveAttribute("aria-pressed", "false");
      expect(
        within(mobile).getByRole("button", { name: /^All\s*0\/3$/i }),
      ).toHaveAttribute("aria-pressed", "true");
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates personal notes cleanly from EMPTY_NOTES SSR, supports N shortcut, save/edit/delete, drag-guard, Reset progress preservation, and Quick Search note lookup", async () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    // Server render must stay deterministic (EMPTY_NOTES -> Noted queue count 0 and no Noted card badge during SSR)
    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);
    expect(serverHtml).toContain("Noted (0)");
    const ssrArticle = new DOMParser()
      .parseFromString(serverHtml, "text/html")
      .querySelector("article");
    expect(ssrArticle?.textContent ?? "").not.toContain("Noted");

    // Pre-populate persisted notes and progress before client hydration
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({
        "card-db": "Postgres snapshot isolation hook",
      }),
    );
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      await act(async () => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      const hydrationErrors = consoleErrorSpy.mock.calls.filter((args) =>
        args.some(
          (arg) => typeof arg === "string" && /hydrat/i.test(arg),
        ),
      );
      expect(hydrationErrors).toHaveLength(0);

      // Post-hydration priority order places unseen card-db first, showing its Noted badge before reveal
      const dbCard = getCardArticle("PostgreSQL MVCC");
      expect(within(dbCard).getByText("Noted")).toBeInTheDocument();

      // N shortcut is ignored before reveal
      fireEvent.keyDown(window, { key: "n" });
      expect(
        within(container).queryByRole("textbox", { name: "Personal note" }),
      ).not.toBeInTheDocument();

      // Reveal card-db -> shows saved note with select-text/cursor-text, then press N to open and focus editor
      fireEvent.click(
        within(dbCard).getByRole("button", { name: "Reveal explanation" }),
      );
      const savedNoteEl = within(dbCard).getByText(
        "Postgres snapshot isolation hook",
      );
      expect(savedNoteEl).toHaveClass("select-text", "cursor-text");

      fireEvent.keyDown(window, { key: "n" });
      const textarea = within(dbCard).getByRole("textbox", {
        name: "Personal note",
      });
      expect(document.activeElement).toBe(textarea);
      expect(textarea).toHaveValue("Postgres snapshot isolation hook");

      // Typing 'n' inside the textarea is ignored by global shortcut handler; Escape closes ONLY the editor without unrevealing
      fireEvent.keyDown(textarea, { key: "n" });
      expect(
        within(dbCard).getByRole("textbox", { name: "Personal note" }),
      ).toBeInTheDocument();
      fireEvent.keyDown(textarea, { key: "Escape" });
      expect(
        within(dbCard).queryByRole("textbox", { name: "Personal note" }),
      ).not.toBeInTheDocument();
      expect(
        within(dbCard).getByRole("region", { name: "Explanation" }),
      ).toBeInTheDocument();
      expect(document.activeElement).toBe(
        within(dbCard).getByRole("button", { name: "Edit note" }),
      );

      // Re-open with N, edit and save via Cmd+Enter -> persists to flick.notes.v1
      fireEvent.keyDown(window, { key: "n" });
      const reopenedTextarea = within(dbCard).getByRole("textbox", {
        name: "Personal note",
      });
      fireEvent.change(reopenedTextarea, {
        target: { value: "MVCC readers never block writers" },
      });
      fireEvent.keyDown(reopenedTextarea, { key: "Enter", metaKey: true });
      expect(
        within(dbCard).getByText("MVCC readers never block writers"),
      ).toBeInTheDocument();
      expect(
        JSON.parse(window.localStorage.getItem(NOTES_STORAGE_KEY) ?? "{}"),
      ).toEqual({
        "card-db": "MVCC readers never block writers",
      });

      // Mandatory attribution footer stays intact with saved note
      const attributionLink = within(dbCard).getByRole("link", {
        name: TEST_CARDS[1].sourceTitle,
      });
      expect(attributionLink).toHaveAttribute("href", TEST_CARDS[1].sourceUrl);
      expect(
        within(dbCard).getByText(`License: ${TEST_CARDS[1].license}`),
      ).toBeInTheDocument();

      // Reset progress clears card progress but preserves personal notes (Out of Scope invariant)
      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Confirm reset" }),
      );
      expect(
        JSON.parse(window.localStorage.getItem(NOTES_STORAGE_KEY) ?? "{}"),
      ).toEqual({
        "card-db": "MVCC readers never block writers",
      });

      // Quick Search locates card-db by its personal note with "Matched in note" and "Has note", suppresses N while open, then jumps to it
      fireEvent.keyDown(window, { key: "/" });
      fireEvent.keyDown(window, { key: "n" });
      const searchInput = within(container).getByRole("combobox", {
        name: "Search concepts",
      });
      fireEvent.change(searchInput, { target: { value: "never block" } });
      const option = within(container).getByRole("option", {
        name: /PostgreSQL MVCC.*\bHas note\b.*\bMatched in note\b/i,
      });
      fireEvent.click(option);
      expect(
        within(container).getByRole("heading", { name: "PostgreSQL MVCC" }),
      ).toBeInTheDocument();
      expect(
        within(container).queryByRole("textbox", { name: "Personal note" }),
      ).not.toBeInTheDocument();

      // Reveal, save whitespace-only to clear via trim/delete, then re-add and delete via Delete note -> removes Noted badge and updates flick.notes.v1
      const jumpedCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Edit note" }),
      );
      fireEvent.change(
        within(jumpedCard).getByRole("textbox", { name: "Personal note" }),
        { target: { value: "   " } },
      );
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Save note" }),
      );
      expect(within(jumpedCard).queryByText("Noted")).not.toBeInTheDocument();
      expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe("{}");

      // Re-add and delete via Delete note button
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Add note" }),
      );
      fireEvent.change(
        within(jumpedCard).getByRole("textbox", { name: "Personal note" }),
        { target: { value: "Temporary note" } },
      );
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Save note" }),
      );
      expect(within(jumpedCard).getByText("Noted")).toBeInTheDocument();

      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Edit note" }),
      );
      fireEvent.click(
        within(jumpedCard).getByRole("button", { name: "Delete note" }),
      );
      expect(within(jumpedCard).queryByText("Noted")).not.toBeInTheDocument();
      expect(
        within(jumpedCard).getByRole("button", { name: "Add note" }),
      ).toBeInTheDocument();
      expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe("{}");
      expect(
        within(jumpedCard).getByRole("link", {
          name: TEST_CARDS[1].sourceTitle,
        }),
      ).toHaveAttribute("href", TEST_CARDS[1].sourceUrl);
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("opens and closes the shortcuts & gestures help dialog via mobile trigger and ? shortcut with focus restoration, paused deck shortcuts, and deterministic SSR hydration", () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const markup = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    const container = document.createElement("div");
    container.innerHTML = markup;
    document.body.appendChild(container);

    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // Dialog is closed on deterministic SSR hydration
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();

      // Opening via the DeckMobileFilters trigger updates aria-expanded, focuses Close, and pauses deck shortcuts
      const mobileFilters = within(container).getByRole("region", {
        name: "Deck filters",
      });
      const shortcutsTrigger = within(mobileFilters).getByRole("button", {
        name: "Shortcuts & gestures",
      });
      expect(shortcutsTrigger).toHaveAttribute("aria-haspopup", "dialog");
      expect(shortcutsTrigger).toHaveAttribute("aria-expanded", "false");

      shortcutsTrigger.focus();
      fireEvent.click(shortcutsTrigger);

      const dialog = within(container).getByRole("dialog", {
        name: "Shortcuts & gestures",
      });
      expect(shortcutsTrigger).toHaveAttribute("aria-expanded", "true");
      expect(document.activeElement).toBe(
        within(dialog).getByRole("button", { name: "Close shortcuts dialog" }),
      );

      // Deck shortcuts (Space to reveal, ArrowRight to step) are paused while the dialog is open
      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "ArrowRight" });
      expect(
        within(container).getByRole("button", { name: "Reveal explanation" }),
      ).toBeInTheDocument();
      expect(
        within(container).getByRole("heading", {
          name: "Idempotent HTTP Methods",
        }),
      ).toBeInTheDocument();

      // Escape dismisses the dialog and restores focus to the trigger button
      fireEvent.keyDown(window, { key: "Escape" });
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
      expect(shortcutsTrigger).toHaveAttribute("aria-expanded", "false");
      expect(document.activeElement).toBe(shortcutsTrigger);

      // Pressing ? opens the dialog, pressing ? again on the focused Close button toggles it closed and restores focus
      const revealBtn = within(container).getByRole("button", {
        name: "Reveal explanation",
      });
      revealBtn.focus();
      fireEvent.keyDown(revealBtn, { key: "?", shiftKey: true });
      const toggledOpen = within(container).getByRole("dialog", {
        name: "Shortcuts & gestures",
      });
      const toggledCloseBtn = within(toggledOpen).getByRole("button", {
        name: "Close shortcuts dialog",
      });
      expect(document.activeElement).toBe(toggledCloseBtn);
      fireEvent.keyDown(toggledCloseBtn, { key: "?", shiftKey: true });
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
      expect(document.activeElement).toBe(revealBtn);

      // Clicking Done button and clicking backdrop also dismiss the dialog and restore focus
      shortcutsTrigger.focus();
      fireEvent.click(shortcutsTrigger);
      const doneDialog = within(container).getByRole("dialog", {
        name: "Shortcuts & gestures",
      });
      fireEvent.click(
        within(doneDialog).getByRole("button", { name: "Done" }),
      );
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
      expect(document.activeElement).toBe(shortcutsTrigger);

      fireEvent.keyDown(window, { key: "?", shiftKey: true });
      const reopened = within(container).getByRole("dialog", {
        name: "Shortcuts & gestures",
      });
      fireEvent.click(reopened.parentElement!);
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();

      // Opening Quick Search via header button closes Shortcuts dialog so modal focus traps never stack
      fireEvent.click(shortcutsTrigger);
      expect(
        within(container).getByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).toBeInTheDocument();
      fireEvent.click(
        within(container).getByRole("button", { name: "Search concepts" }),
      );
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
      expect(
        within(container).getByRole("dialog", {
          name: "Quick search concepts",
        }),
      ).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });

      // Pressing ? is ignored while Quick Search is open
      fireEvent.keyDown(window, { key: "/" });
      expect(
        within(container).getByRole("dialog", {
          name: "Quick search concepts",
        }),
      ).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "?", shiftKey: true });
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
      fireEvent.keyDown(window, { key: "Escape" });

      // Pressing ? is also ignored while the personal note editor is open
      fireEvent.click(
        within(container).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(container).getByRole("button", { name: "Add note" }),
      );
      expect(
        within(container).getByRole("textbox", { name: "Personal note" }),
      ).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "?", shiftKey: true });
      expect(
        within(container).queryByRole("dialog", {
          name: "Shortcuts & gestures",
        }),
      ).not.toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("retries missed cards from SessionSummaryCard without pulling unrelated review cards, hides redundant Retry missed in full review queue, and resets cleanly", () => {
    const fourCards = [
      ...TEST_CARDS,
      CAP_CARD,
      {
        ...TEST_CARDS[0],
        id: "card-web-2",
        title: "HTTP Caching",
      },
    ];

    // Seed card-cap in global reviewIds before starting a Backend & APIs topic pass
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    render(<ConceptDeck cards={fourCards} />);

    const sidebar = screen.getByRole("complementary", {
      name: "Topics and filters",
    });

    // Narrow to Backend & APIs (2 cards: Idempotent HTTP Methods, HTTP Caching)
    fireEvent.click(
      within(sidebar).getByRole("button", { name: /Backend & APIs/i }),
    );
    const firstCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(firstCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(firstCard).getByRole("button", { name: /Review again/i }),
    );

    const secondCard = getCardArticle("HTTP Caching");
    fireEvent.click(
      within(secondCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(secondCard).getByRole("button", { name: /Got it/i }),
    );

    // SessionSummaryCard offers BOTH Retry missed (1) and Study review queue (2)
    const summary = screen.getByRole("article", { name: "Session complete" });
    const retryBtn = within(summary).getByRole("button", {
      name: "Retry missed (1)",
    });
    expect(
      within(summary).getByRole("button", { name: "Study review queue (2)" }),
    ).toBeInTheDocument();

    // Clicking Retry missed (1) replays ONLY Idempotent HTTP Methods (1 / 1, attribution intact)
    fireEvent.click(retryBtn);
    const retryArticle = getCardArticle("Idempotent HTTP Methods");
    expect(within(retryArticle).getByText("1 / 1")).toBeInTheDocument();
    expect(
      within(retryArticle).getByRole("link", {
        name: /MDN Web Docs — Idempotent/i,
      }),
    ).toHaveAttribute("href", TEST_CARDS[0].sourceUrl);
    expect(
      within(sidebar).getByRole("button", { name: "Reset filters" }),
    ).toBeInTheDocument();

    // Master it -> summary omits Retry missed and still offers Study review queue (1) for card-cap
    fireEvent.click(
      within(retryArticle).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(retryArticle).getByRole("button", { name: /Got it/i }),
    );
    const retrySummary = screen.getByRole("article", {
      name: "Session complete",
    });
    expect(
      within(retrySummary).queryByRole("button", { name: /Retry missed/i }),
    ).not.toBeInTheDocument();

    // Switching to full unfiltered Study review queue (1) and marking Review again suppresses duplicate Retry missed
    fireEvent.click(
      within(retrySummary).getByRole("button", {
        name: "Study review queue (1)",
      }),
    );
    const capArticle = getCardArticle("CAP Theorem");
    fireEvent.click(
      within(capArticle).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(
      within(capArticle).getByRole("button", { name: /Review again/i }),
    );
    const reviewSummary = screen.getByRole("article", {
      name: "Session complete",
    });
    expect(
      within(reviewSummary).getByRole("button", {
        name: "Study review queue (1)",
      }),
    ).toBeInTheDocument();
    expect(
      within(reviewSummary).queryByRole("button", { name: /Retry missed/i }),
    ).not.toBeInTheDocument();

    // Reset filters returns cleanly to the full 4-card deck
    fireEvent.click(
      within(reviewSummary).getByRole("button", { name: "Reset filters" }),
    );
    expect(screen.getByText("1 / 4")).toBeInTheDocument();
  });

  it("hydrates deterministically with EMPTY_PROGRESS and replays missed 5-card sprint cards with Shuffle (S), Undo (Z), and mobile Reset filters", () => {
    const sixCards = [
      ...TEST_CARDS,
      CAP_CARD,
      { ...TEST_CARDS[0], id: "card-web-2", title: "HTTP Caching" },
      { ...TEST_CARDS[1], id: "card-db-2", title: "B-Tree Indexes" },
      { ...CAP_CARD, id: "card-cap-2", title: "Raft Consensus" },
    ];

    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-cap-2"],
        bookmarkedIds: [],
      }),
    );

    // SSR renders deterministic EMPTY_PROGRESS without Retry missed or Reset filters
    const serverHtml = renderToString(<ConceptDeck cards={sixCards} />);
    expect(serverHtml).toContain("Idempotent HTTP Methods");
    expect(serverHtml).not.toContain("Retry missed");
    expect(serverHtml).not.toContain("Reset filters");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);
    expect(within(container).getByText("1 / 6")).toBeInTheDocument();

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={sixCards} />);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });
      fireEvent.click(
        within(mobile).getByRole("button", { name: "5-card sprint" }),
      );
      expect(within(container).getByText("1 / 5")).toBeInTheDocument();

      // Triage 5-card sprint via keyboard: 2 Needs review ("1"), 3 Got it ("2")
      for (let i = 0; i < 5; i++) {
        fireEvent.keyDown(window, { code: "Space", key: " " });
        fireEvent.keyDown(window, { key: i < 2 ? "1" : "2" });
      }

      const summary = within(container).getByRole("article", {
        name: "Session complete",
      });
      expect(within(summary).getByText("5-card sprint")).toBeInTheDocument();
      const retryBtn = within(summary).getByRole("button", {
        name: "Retry missed (2)",
      });
      expect(
        within(summary).getByRole("button", { name: "Next sprint (5)" }),
      ).toBeInTheDocument();

      // Clicking Retry missed (2) exits sprint cap to All cards and scopes deck to 2 missed cards
      fireEvent.click(retryBtn);
      expect(within(container).getByText("1 / 2")).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "All cards" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(mobile).getByRole("button", { name: "Reset filters" }),
      ).toBeInTheDocument();

      // Shuffle pass (S) swaps the 2 cards deterministically (AnimatePresence keeps exiting 1/2 briefly)
      const mainRegion = within(container).getByRole("main");
      const firstTitleBeforeShuffle = within(
        within(mainRegion).getAllByRole("article").at(-1)!,
      ).getByRole("heading", { level: 2 }).textContent;
      fireEvent.keyDown(window, { key: "s" });
      expect(
        within(mainRegion).getAllByText("1 / 2").length,
      ).toBeGreaterThanOrEqual(1);
      expect(
        within(within(mainRegion).getAllByRole("article").at(-1)!).getByRole(
          "heading",
          { level: 2 },
        ).textContent,
      ).not.toBe(firstTitleBeforeShuffle);

      fireEvent.keyDown(window, { code: "Space", key: " " });
      fireEvent.keyDown(window, { key: "2" });
      expect(within(container).getByText("2 / 2")).toBeInTheDocument();

      fireEvent.keyDown(window, { key: "z" });
      expect(
        within(container).getAllByText("1 / 2").length,
      ).toBeGreaterThanOrEqual(1);

      // Mobile Reset filters returns cleanly to the full 6-card deck
      fireEvent.click(
        within(mobile).getByRole("button", { name: "Reset filters" }),
      );
      expect(
        within(container).getAllByText("1 / 6").length,
      ).toBeGreaterThanOrEqual(1);
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      randomSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    }
  });

  it("supports end-to-end Noted queue filtering across desktop and mobile with deterministic SSR, Quick Search reset, and delete-to-empty recovery", async () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    const serverHtml = renderToString(<ConceptDeck cards={threeCards} />);
    expect(serverHtml).toContain("Noted (0)");

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      await act(async () => {
        root = hydrateRoot(container, <ConceptDeck cards={threeCards} />);
      });

      const hydrationErrors = consoleErrorSpy.mock.calls.filter((args) =>
        args.some(
          (arg) => typeof arg === "string" && /hydrat/i.test(arg),
        ),
      );
      expect(hydrationErrors).toHaveLength(0);

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      expect(
        within(desktop).getByRole("button", { name: /Noted\s*0/i }),
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        within(mobile).getByRole("button", { name: "Noted (0)" }),
      ).toHaveAttribute("aria-pressed", "false");

      // Step to card-db ("PostgreSQL MVCC"), reveal, and save a personal note -> Noted count updates to 1
      fireEvent.click(within(container).getByRole("button", { name: "Next" }));
      const dbCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(dbCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(dbCard).getByRole("button", { name: "Add note" }));
      fireEvent.change(
        within(dbCard).getByRole("textbox", { name: "Personal note" }),
        { target: { value: "MVCC readers avoid write locks" } },
      );
      fireEvent.click(
        within(dbCard).getByRole("button", { name: "Save note" }),
      );

      const desktopNotedBtn = within(desktop).getByRole("button", {
        name: /Noted\s*1/i,
      });
      const mobileNotedBtn = within(mobile).getByRole("button", {
        name: "Noted (1)",
      });
      expect(desktopNotedBtn).toBeInTheDocument();
      expect(mobileNotedBtn).toBeInTheDocument();
      // Notes alone do not flip hasProgress -> Reset progress stays hidden.
      expect(
        within(desktop).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();
      expect(
        within(mobile).queryByRole("button", { name: "Reset progress" }),
      ).not.toBeInTheDocument();

      // Activate Noted filter -> isolates PostgreSQL MVCC (1 of 1)
      fireEvent.click(mobileNotedBtn);
      expect(mobileNotedBtn).toHaveAttribute("aria-pressed", "true");
      expect(desktopNotedBtn).toHaveAttribute("aria-pressed", "true");
      expect(
        within(container).getByRole("heading", { name: "PostgreSQL MVCC" }),
      ).toBeInTheDocument();
      expect(within(container).getByText("1 / 1")).toBeInTheDocument();

      // Quick Search jump to unnoted card ("CAP Theorem") resets Noted filter back to "all"
      fireEvent.keyDown(window, { key: "/" });
      const searchInput = within(container).getByRole("combobox", {
        name: "Search concepts",
      });
      fireEvent.change(searchInput, { target: { value: "CAP Theorem" } });
      fireEvent.click(
        within(container).getByRole("option", { name: /CAP Theorem/i }),
      );
      expect(
        within(container).getByRole("heading", { name: "CAP Theorem" }),
      ).toBeInTheDocument();
      expect(mobileNotedBtn).toHaveAttribute("aria-pressed", "false");

      // Re-enter Noted filter via desktop sidebar, reveal, delete the sole note -> empty filter state + Reset filters CTA
      fireEvent.click(desktopNotedBtn);
      const notedCard = getCardArticle("PostgreSQL MVCC");
      fireEvent.click(
        within(notedCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(
        within(notedCard).getByRole("button", { name: "Edit note" }),
      );
      fireEvent.click(
        within(notedCard).getByRole("button", { name: "Delete note" }),
      );
      expect(
        within(container).getByText("No cards match the current filter."),
      ).toBeInTheDocument();
      expect(
        within(mobile).getByRole("button", { name: "Noted (0)" }),
      ).toHaveAttribute("aria-pressed", "true");

      // Recover cleanly via empty-state Reset filters CTA
      fireEvent.click(
        within(
          within(container).getByRole("region", { name: "Concept deck" }),
        ).getByRole("button", { name: "Reset filters" }),
      );
      expect(
        within(mobile).getByRole("button", { name: "Noted (0)" }),
      ).toHaveAttribute("aria-pressed", "false");
      expect(
        within(container).getByRole("heading", {
          name: "Idempotent HTTP Methods",
        }),
      ).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates pre-persisted localStorage notes from deterministic SSR Noted 0 counts and supports blank-save shrink, 5-card sprint, SessionSummaryCard, and Undo in Noted filter", () => {
    const sevenCards = Array.from({ length: 7 }, (_, index) => ({
      ...TEST_CARDS[index % TEST_CARDS.length],
      id: `noted-rtl-${index + 1}`,
      title: `Noted RTL Card ${index + 1}`,
    }));
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({
        "noted-rtl-1": "Note one",
        "noted-rtl-2": "Note two",
        "noted-rtl-3": "Note three",
        "noted-rtl-4": "Note four",
        "noted-rtl-5": "Note five",
        "noted-rtl-6": "Note six",
        "stale-card-id": "Ignored orphan note",
      }),
    );

    // SSR must render deterministic EMPTY_NOTES (Noted 0 / Noted (0)) despite pre-populated localStorage
    const serverHtml = renderToString(<ConceptDeck cards={sevenCards} />);
    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    const ssrDesktop = within(container).getByRole("complementary", {
      name: "Topics and filters",
    });
    const ssrMobile = within(container).getByRole("region", {
      name: "Deck filters",
    });
    expect(
      within(ssrDesktop).getByRole("button", { name: /Noted\s*0/i }),
    ).toBeInTheDocument();
    expect(
      within(ssrMobile).getByRole("button", { name: "Noted (0)" }),
    ).toBeInTheDocument();

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      act(() => {
        root = hydrateRoot(container, <ConceptDeck cards={sevenCards} />);
      });
      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });

      // Post-hydration intersects active cards only (6 of 7; stale-card-id ignored)
      const desktopNotedBtn = within(desktop).getByRole("button", {
        name: /Noted\s*6/i,
      });
      const mobileNotedBtn = within(mobile).getByRole("button", {
        name: "Noted (6)",
      });
      expect(desktopNotedBtn).toHaveAttribute("aria-pressed", "false");
      expect(mobileNotedBtn).toHaveAttribute("aria-pressed", "false");

      // Activate Noted + 5-card sprint -> bounds pass to 5 of 6 noted cards
      fireEvent.click(desktopNotedBtn);
      fireEvent.click(
        within(desktop).getByRole("button", { name: "5-card sprint" }),
      );
      expect(within(container).getByText("1 / 5")).toBeInTheDocument();
      expect(
        within(container).getByRole("heading", { name: "Noted RTL Card 1" }),
      ).toBeInTheDocument();

      // Saving a whitespace-only note deletes the note, locks the sprint slice (shrinking 5 -> 4 without refilling card 6), and resets reveal
      const card1 = getCardArticle("Noted RTL Card 1");
      fireEvent.click(
        within(card1).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(card1).getByRole("button", { name: "Edit note" }));
      fireEvent.change(
        within(card1).getByRole("textbox", { name: "Personal note" }),
        { target: { value: "   \n  " } },
      );
      fireEvent.click(within(card1).getByRole("button", { name: "Save note" }));

      expect(
        within(mobile).getByRole("button", { name: "Noted (5)" }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(within(container).getByText("1 / 4")).toBeInTheDocument();
      expect(
        within(container).getByRole("heading", { name: "Noted RTL Card 2" }),
      ).toBeInTheDocument();
      expect(
        within(container).getByRole("button", { name: "Reveal explanation" }),
      ).toBeInTheDocument();

      // Triage the 4 remaining in-sprint noted cards -> completes with Session complete + 5-card sprint badge
      for (const title of [
        "Noted RTL Card 2",
        "Noted RTL Card 3",
        "Noted RTL Card 4",
        "Noted RTL Card 5",
      ]) {
        const currentCard = getCardArticle(title);
        fireEvent.click(
          within(currentCard).getByRole("button", {
            name: "Reveal explanation",
          }),
        );
        fireEvent.click(
          within(currentCard).getByRole("button", { name: "Got it" }),
        );
      }

      const summary = within(container).getByRole("article", {
        name: "Session complete",
      });
      expect(within(summary).getByText("5-card sprint")).toBeInTheDocument();
      const nextSprintBtn = within(summary).getByRole("button", {
        name: "Next sprint (5)",
      });
      expect(nextSprintBtn).toBeInTheDocument();

      // 1-step Undo from SessionSummaryCard restores Noted RTL Card 5 revealed inside the 4-card sprint
      fireEvent.keyDown(window, { key: "z" });
      expect(
        within(container).queryByRole("article", { name: "Session complete" }),
      ).not.toBeInTheDocument();
      expect(within(container).getByText("4 / 4")).toBeInTheDocument();
      const restoredCard5 = getCardArticle("Noted RTL Card 5");
      expect(
        within(restoredCard5).getByRole("button", { name: "Got it" }),
      ).toBeInTheDocument();

      // Finish sprint again and start Next sprint (5) -> unlocks sprint slice to include all 5 remaining noted cards
      fireEvent.click(
        within(restoredCard5).getByRole("button", { name: "Got it" }),
      );
      fireEvent.click(
        within(container).getByRole("button", { name: "Next sprint (5)" }),
      );
      expect(within(container).getByText("1 / 5")).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("hydrates Blind recall deterministically from SSR and hides card header badges until reveal across desktop and mobile toggles", () => {
    window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "enabled");
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [],
        reviewIds: [TEST_CARDS[0].id],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({
        [TEST_CARDS[0].id]: "Focus on retry safety",
      }),
    );

    // Server render deterministically defaults blindRecall to false (badges visible, toggle not pressed).
    const ssrHtml = renderToString(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);
    expect(ssrHtml).toContain("Blind recall");
    expect(ssrHtml).toContain("Backend &amp; APIs");
    expect(ssrHtml).not.toContain("Hints hidden");

    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const container = document.createElement("div");
    container.innerHTML = ssrHtml;
    document.body.appendChild(container);

    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      act(() => {
        root = hydrateRoot(
          container,
          <ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />,
        );
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      const desktop = within(container).getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = within(container).getByRole("region", {
        name: "Deck filters",
      });
      const desktopToggle = within(desktop).getByRole("button", {
        name: "Blind recall",
      });
      const mobileToggle = within(mobile).getByRole("button", {
        name: "Blind recall",
      });

      // Post-hydration client picks up persisted Blind recall === true across both viewports.
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      expect(mobileToggle).toHaveAttribute("aria-pressed", "true");

      // Active unrevealed card hides topic, difficulty, status, and Noted badges while keeping position, bookmark, prompt, and attribution.
      const firstCard = getCardArticle(TEST_CARDS[0].title);
      expect(within(firstCard).getByText("Hints hidden")).toBeInTheDocument();
      expect(
        within(firstCard).queryByText("Backend & APIs"),
      ).not.toBeInTheDocument();
      expect(
        within(firstCard).queryByText("Beginner"),
      ).not.toBeInTheDocument();
      expect(
        within(firstCard).queryByText("Needs review"),
      ).not.toBeInTheDocument();
      expect(within(firstCard).queryByText("Noted")).not.toBeInTheDocument();
      expect(within(firstCard).getByText("1 / 3")).toBeInTheDocument();
      expect(
        within(firstCard).getByRole("button", { name: "Bookmark card" }),
      ).toBeInTheDocument();
      expect(within(firstCard).getByText(TEST_CARDS[0].prompt)).toBeInTheDocument();
      expect(
        within(firstCard).getByRole("link", { name: TEST_CARDS[0].sourceTitle }),
      ).toBeInTheDocument();

      // Revealing via Space reveals all badges cleanly.
      fireEvent.keyDown(window, { code: "Space", key: " " });
      expect(
        within(firstCard).queryByText("Hints hidden"),
      ).not.toBeInTheDocument();
      expect(within(firstCard).getByText("Backend & APIs")).toBeInTheDocument();
      expect(within(firstCard).getByText("Beginner")).toBeInTheDocument();
      expect(within(firstCard).getByText("Needs review")).toBeInTheDocument();
      expect(within(firstCard).getByText("Noted")).toBeInTheDocument();

      // Advancing to the next unrevealed card hides its topic/difficulty badges again.
      fireEvent.click(within(firstCard).getByRole("button", { name: "Got it" }));
      const secondCard = getCardArticle(TEST_CARDS[1].title);
      expect(within(secondCard).getByText("Hints hidden")).toBeInTheDocument();
      expect(
        within(secondCard).queryByText("Data & Storage"),
      ).not.toBeInTheDocument();
      expect(
        within(secondCard).queryByText("Intermediate"),
      ).not.toBeInTheDocument();

      // Toggling Blind recall off from mobile immediately restores badges on the unrevealed card and syncs desktop.
      fireEvent.click(mobileToggle);
      expect(desktopToggle).toHaveAttribute("aria-pressed", "false");
      expect(mobileToggle).toHaveAttribute("aria-pressed", "false");
      expect(
        within(secondCard).queryByText("Hints hidden"),
      ).not.toBeInTheDocument();
      expect(within(secondCard).getByText("Data & Storage")).toBeInTheDocument();
      expect(within(secondCard).getByText("Intermediate")).toBeInTheDocument();
    } finally {
      act(() => {
        root?.unmount();
      });
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("preserves revealed badges when toggling Blind recall on mid-reveal, hides Mastered on unrevealed step/search, and restores revealed badges on Undo", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [CAP_CARD.id],
        reviewIds: [],
        bookmarkedIds: [TEST_CARDS[0].id],
      }),
    );

    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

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

    // Reveal first card before enabling Blind recall.
    const firstCard = getCardArticle(TEST_CARDS[0].title);
    fireEvent.click(
      within(firstCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(within(firstCard).getByText("Backend & APIs")).toBeInTheDocument();
    expect(within(firstCard).getByText("Beginner")).toBeInTheDocument();

    // Toggling Blind recall on while already revealed keeps current badges visible and syncs both toggles without triggering Reset filters.
    fireEvent.click(desktopToggle);
    expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
    expect(mobileToggle).toHaveAttribute("aria-pressed", "true");
    expect(
      within(desktop).queryByRole("button", { name: "Reset filters" }),
    ).not.toBeInTheDocument();
    expect(
      within(firstCard).queryByText("Hints hidden"),
    ).not.toBeInTheDocument();
    expect(within(firstCard).getByText("Backend & APIs")).toBeInTheDocument();

    // Stepping backward wraps to Mastered CAP_CARD unrevealed: Mastered, topic, and difficulty badges are hidden until reveal.
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    const capCard = getCardArticle(CAP_CARD.title);
    expect(within(capCard).getByText("Hints hidden")).toBeInTheDocument();
    expect(
      within(capCard).queryByText("Distributed Systems"),
    ).not.toBeInTheDocument();
    expect(within(capCard).queryByText("Advanced")).not.toBeInTheDocument();
    expect(within(capCard).queryByText("Mastered")).not.toBeInTheDocument();
    expect(within(capCard).getByText("3 / 3")).toBeInTheDocument();

    // Reveal CAP_CARD -> Mastered badge appears; triage Got it -> wraps to unrevealed Bookmarked card 1 with Hints hidden & Bookmarked preserved.
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(within(capCard).getByText("Mastered")).toBeInTheDocument();
    fireEvent.click(within(capCard).getByRole("button", { name: "Got it" }));

    const wrappedFirstCard = getCardArticle(TEST_CARDS[0].title);
    expect(within(wrappedFirstCard).getByText("Hints hidden")).toBeInTheDocument();
    expect(
      within(wrappedFirstCard).getByRole("button", { name: "Remove bookmark" }),
    ).toHaveTextContent("Bookmarked");

    // 1-step Undo (Z) restores CAP_CARD in its revealed state, so badges reappear immediately without re-revealing.
    fireEvent.keyDown(window, { key: "z" });
    const restoredCapCard = getCardArticle(CAP_CARD.title);
    expect(
      within(restoredCapCard).queryByText("Hints hidden"),
    ).not.toBeInTheDocument();
    expect(
      within(restoredCapCard).getByText("Distributed Systems"),
    ).toBeInTheDocument();
    expect(within(restoredCapCard).getByText("Mastered")).toBeInTheDocument();

    // Quick Search jump lands on target card unrevealed with Hints hidden under Blind recall.
    fireEvent.click(screen.getByRole("button", { name: "Search concepts" }));
    fireEvent.click(
      screen.getByRole("option", { name: new RegExp(TEST_CARDS[1].title, "i") }),
    );
    const jumpedCard = getCardArticle(TEST_CARDS[1].title);
    expect(within(jumpedCard).getByText("Hints hidden")).toBeInTheDocument();
    expect(
      within(jumpedCard).queryByText("Data & Storage"),
    ).not.toBeInTheDocument();
  });

  it("hydrates SSR deterministically before landing silently on ?card=<id> and preserves Copy link, triage, and Undo", async () => {
    const cards = [...TEST_CARDS, CAP_CARD];
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const playSoundSpy = vi
      .spyOn(sfxModule, "playSound")
      .mockImplementation(() => {});
    const originalClipboard = navigator.clipboard;
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    // Server render must stay deterministic (index 0, EMPTY_PROGRESS) even when client URL has ?card=card-cap.
    const ssrHtml = renderToString(<ConceptDeck cards={cards} />);
    expect(ssrHtml).toContain(TEST_CARDS[0].title);
    expect(ssrHtml).not.toContain(CAP_CARD.title);

    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [CAP_CARD.id],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.history.replaceState({}, "", `/?card=${CAP_CARD.id}`);

    const container = document.createElement("div");
    container.innerHTML = ssrHtml;
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      await act(async () => {
        root = hydrateRoot(container, <ConceptDeck cards={cards} />);
      });

      // Zero React hydration warnings, zero auto-SFX, landed silently on CAP Theorem (3 / 3), and did not steal focus.
      expect(consoleErrorSpy).not.toHaveBeenCalled();
      expect(playSoundSpy).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(document.body);
      const capArticle = getCardArticle(CAP_CARD.title);
      expect(within(capArticle).getByText("3 / 3")).toBeInTheDocument();
      expect(within(capArticle).getByText("Mastered")).toBeInTheDocument();
      expect(
        within(capArticle).getByRole("link", { name: CAP_CARD.sourceTitle }),
      ).toHaveAttribute("href", CAP_CARD.sourceUrl);

      // Copy link copies canonical ?card=card-cap URL from the active card header.
      await act(async () => {
        fireEvent.click(
          within(capArticle).getByRole("button", { name: "Copy card link" }),
        );
      });
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/?card=${CAP_CARD.id}`,
      );
      expect(
        within(capArticle).getByRole("button", { name: "Copied card link" }),
      ).toHaveTextContent("Copied");

      // Stepping forward wraps from 3 / 3 to 1 / 3 without snapping back to ?card=card-cap.
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
      const firstCard = getCardArticle(TEST_CARDS[0].title);
      expect(firstCard).toBeInTheDocument();

      // Triage + 1-step Undo continues working seamlessly after deep-link entry.
      fireEvent.click(
        within(firstCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(firstCard).getByRole("button", { name: "Got it" }));
      expect(getCardArticle(TEST_CARDS[1].title)).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(getCardArticle(TEST_CARDS[0].title)).toBeInTheDocument();

      // QuickSearch jump moves to another card without re-jumping back to ?card=card-cap.
      fireEvent.keyDown(window, { key: "k", metaKey: true });
      const searchDialog = screen.getByRole("dialog", { name: /quick search/i });
      fireEvent.click(
        within(searchDialog).getByRole("option", {
          name: new RegExp(TEST_CARDS[1].title),
        }),
      );
      expect(getCardArticle(TEST_CARDS[1].title)).toBeInTheDocument();
    } finally {
      if (root) {
        const mountedRoot = root as ReturnType<typeof hydrateRoot>;
        await act(async () => {
          mountedRoot.unmount();
        });
      }
      container.remove();
      consoleErrorSpy.mockRestore();
      playSoundSpy.mockRestore();
      window.history.replaceState({}, "", "/");
      Object.defineProperty(navigator, "clipboard", {
        value: originalClipboard,
        configurable: true,
        writable: true,
      });
    }
  });

  it("hydrates SSR daily goal deterministically and syncs DeckHeader, SessionSummaryCard, responsive controls, and cross-tab updates live", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const today = getLocalDateString();
    const initialStreak = JSON.stringify({
      lastActiveDate: today,
      todayCount: 3,
      streakDays: 2,
    });

    // Server render must deterministically use the default 5-card daily goal and 0/5 empty streak.
    const ssrHtml = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    expect(ssrHtml).toContain("Daily goal: 0 of 5 cards today");

    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "3");
    window.localStorage.setItem(STREAK_STORAGE_KEY, initialStreak);

    const container = document.createElement("div");
    container.innerHTML = ssrHtml;
    document.body.appendChild(container);
    let root: ReturnType<typeof hydrateRoot> | null = null;

    try {
      await act(async () => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });

      expect(consoleErrorSpy).not.toHaveBeenCalled();

      // Hydrated DeckHeader reflects 3/3 goal completion immediately.
      expect(
        screen.getByLabelText(
          "Daily goal: 3 of 3 cards today, 2-day streak (goal complete)",
        ),
      ).toHaveTextContent("Today:3/3");

      const desktop = screen.getByRole("complementary", {
        name: "Topics and filters",
      });
      const mobile = screen.getByRole("region", { name: "Deck filters" });
      const desktopGoalGroup = within(desktop).getByRole("group", {
        name: "Daily goal",
      });
      const mobileGoalGroup = within(mobile).getByRole("group", {
        name: "Daily goal",
      });

      expect(
        within(desktopGoalGroup).getByRole("button", {
          name: "3 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(mobileGoalGroup).getByRole("button", {
          name: "3 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");

      // Changing goal from mobile to 10 updates DeckHeader and desktop buttons without mutating streak history or exposing Reset filters.
      fireEvent.click(
        within(mobileGoalGroup).getByRole("button", {
          name: "10 cards daily goal",
        }),
      );
      expect(
        screen.getByLabelText("Daily goal: 3 of 10 cards today, 2-day streak"),
      ).toHaveTextContent("Today:3/10");
      expect(
        within(desktopGoalGroup).getByRole("button", {
          name: "10 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(
        within(desktop).queryByRole("button", { name: "Reset filters" }),
      ).not.toBeInTheDocument();
      expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(
        initialStreak,
      );

      // Triage both cards in TEST_CARDS (3 -> 5 today) to mount SessionSummaryCard.
      for (const card of TEST_CARDS) {
        const article = getCardArticle(card.title);
        fireEvent.click(
          within(article).getByRole("button", { name: "Reveal explanation" }),
        );
        fireEvent.click(within(article).getByRole("button", { name: "Got it" }));
      }

      const summary = screen.getByRole("article", { name: "Session complete" });
      expect(within(summary).getByText("Today: 5/10")).toBeInTheDocument();
      const summaryGoalBar = within(summary).getByRole("progressbar", {
        name: "Daily study goal",
      });
      expect(summaryGoalBar).toHaveAttribute("aria-valuenow", "5");
      expect(summaryGoalBar).toHaveAttribute("aria-valuemax", "10");

      // Switching desktop target to 5 completes the goal live across both DeckHeader and SessionSummaryCard.
      fireEvent.click(
        within(desktopGoalGroup).getByRole("button", {
          name: "5 cards daily goal",
        }),
      );
      expect(
        screen.getByLabelText(
          "Daily goal: 5 of 5 cards today, 2-day streak (goal complete)",
        ),
      ).toHaveTextContent("Today:5/5");
      expect(within(summary).getByText("Today: 5/5")).toBeInTheDocument();
      expect(summaryGoalBar).toHaveAttribute("aria-valuenow", "5");
      expect(summaryGoalBar).toHaveAttribute("aria-valuemax", "5");

      // Cross-tab storage update to 15 syncs DeckHeader, SessionSummaryCard, and both control groups live.
      act(() => {
        window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "15");
        window.dispatchEvent(
          new StorageEvent("storage", {
            key: DAILY_GOAL_STORAGE_KEY,
            newValue: "15",
          }),
        );
      });
      expect(
        screen.getByLabelText("Daily goal: 5 of 15 cards today, 2-day streak"),
      ).toHaveTextContent("Today:5/15");
      expect(within(summary).getByText("Today: 5/15")).toBeInTheDocument();
      expect(summaryGoalBar).toHaveAttribute("aria-valuemax", "15");
      expect(
        within(mobileGoalGroup).getByRole("button", {
          name: "15 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");
    } finally {
      if (root) {
        const mountedRoot = root as ReturnType<typeof hydrateRoot>;
        await act(async () => {
          mountedRoot.unmount();
        });
      }
      container.remove();
      consoleErrorSpy.mockRestore();
    }
  });

  it("falls back to 5 on corrupted daily goal storage and preserves a custom goal across UI Reset filters and Reset progress", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "corrupted-goal");

    try {
      render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

      expect(
        screen.getByLabelText("Daily goal: 0 of 5 cards today"),
      ).toHaveTextContent("Today:0/5");

      const desktop = screen.getByRole("complementary", {
        name: "Topics and filters",
      });
      const desktopGoalGroup = within(desktop).getByRole("group", {
        name: "Daily goal",
      });
      expect(
        within(desktopGoalGroup).getByRole("button", {
          name: "5 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");

      // Switch to 15 cards/day, apply a topic filter, and triage 1 card.
      fireEvent.click(
        within(desktopGoalGroup).getByRole("button", {
          name: "15 cards daily goal",
        }),
      );
      expect(
        screen.getByLabelText("Daily goal: 0 of 15 cards today"),
      ).toHaveTextContent("Today:0/15");

      fireEvent.click(
        within(desktop).getByRole("button", { name: /Backend & APIs/i }),
      );
      const firstCard = getCardArticle(TEST_CARDS[0].title);
      fireEvent.click(
        within(firstCard).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(firstCard).getByRole("button", { name: "Got it" }));

      expect(
        screen.getByLabelText(
          "Daily goal: 1 of 15 cards today, 1-day streak",
        ),
      ).toHaveTextContent("Today:1/15");

      // UI Reset filters resets topic selection without resetting the 15-card daily goal.
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Reset filters" }),
      );
      expect(
        within(desktopGoalGroup).getByRole("button", {
          name: "15 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");

      // UI two-step Reset progress clears card mastery while preserving the 15-card daily goal and streak.
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Reset progress" }),
      );
      fireEvent.click(
        within(desktop).getByRole("button", { name: "Confirm reset" }),
      );

      expect(
        screen.getByLabelText("Mastery: 0 of 3 cards"),
      ).toHaveTextContent("0/3");
      expect(
        screen.getByLabelText(
          "Daily goal: 1 of 15 cards today, 1-day streak",
        ),
      ).toHaveTextContent("Today:1/15");
      expect(
        within(desktopGoalGroup).getByRole("button", {
          name: "15 cards daily goal",
        }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("15");
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("toggles Blind recall via H shortcut, plays tick SFX, suppresses H in modals/inputs/modifiers, and keeps shortcuts legends in parity", () => {
    const playSoundSpy = vi
      .spyOn(sfxModule, "playSound")
      .mockImplementation(() => {});

    try {
      render(<ConceptDeck cards={TEST_CARDS} />);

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
      const card = getCardArticle(TEST_CARDS[0].title);

      expect(desktopToggle).toHaveAttribute("aria-pressed", "false");
      expect(desktopToggle).toHaveAttribute(
        "title",
        "Hide topic, difficulty, and status badges until reveal (H)",
      );
      expect(within(card).getByText("Backend & APIs")).toBeInTheDocument();

      // Desktop shortcuts sidebar lists Blind recall -> H.
      const shortcutsSidebar = screen.getByRole("complementary", {
        name: "Shortcuts and gestures",
      });
      expect(
        within(shortcutsSidebar).getByText("Blind recall"),
      ).toBeInTheDocument();
      expect(within(shortcutsSidebar).getByText("H")).toBeInTheDocument();

      // Pressing lowercase h enables Blind recall, hides unrevealed badges, persists storage, and plays tick SFX.
      fireEvent.keyDown(window, { key: "h" });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      expect(mobileToggle).toHaveAttribute("aria-pressed", "true");
      expect(desktopToggle).toHaveAttribute(
        "title",
        "Show topic, difficulty, and status badges before reveal (H)",
      );
      expect(within(card).getByText("Hints hidden")).toBeInTheDocument();
      expect(
        within(card).queryByText("Backend & APIs"),
      ).not.toBeInTheDocument();
      expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
        "enabled",
      );
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      // Modifier chords (Cmd+H, Ctrl+H, Alt+H) do not toggle Blind recall.
      fireEvent.keyDown(window, { key: "h", metaKey: true });
      fireEvent.keyDown(window, { key: "h", ctrlKey: true });
      fireEvent.keyDown(window, { key: "h", altKey: true });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      expect(playSoundSpy).toHaveBeenCalledTimes(1);

      // Open QuickSearchPalette suppresses H.
      fireEvent.keyDown(window, { key: "k", metaKey: true });
      expect(
        screen.getByRole("dialog", { name: /quick search/i }),
      ).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "h" });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      fireEvent.keyDown(window, { key: "Escape" });

      // Open DeckShortcutsDialog lists Blind recall -> H and suppresses H while open.
      fireEvent.keyDown(window, { key: "?", shiftKey: true });
      const shortcutsDialog = screen.getByRole("dialog", {
        name: "Shortcuts & gestures",
      });
      expect(
        within(shortcutsDialog).getByText("Blind recall"),
      ).toBeInTheDocument();
      expect(within(shortcutsDialog).getByText("H")).toBeInTheDocument();
      fireEvent.keyDown(window, { key: "h" });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      fireEvent.keyDown(window, { key: "Escape" });

      // Typing h inside the revealed personal note textarea does not toggle Blind recall.
      fireEvent.click(
        within(card).getByRole("button", { name: "Reveal explanation" }),
      );
      fireEvent.click(within(card).getByRole("button", { name: "Add note" }));
      const noteInput = within(card).getByRole("textbox", {
        name: /personal note/i,
      });
      fireEvent.keyDown(noteInput, { key: "h" });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(within(card).getByRole("button", { name: "Cancel" }));

      // Pressing uppercase H disables Blind recall and updates storage.
      fireEvent.keyDown(window, { key: "H", shiftKey: true });
      expect(desktopToggle).toHaveAttribute("aria-pressed", "false");
      expect(mobileToggle).toHaveAttribute("aria-pressed", "false");
      expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
        "disabled",
      );
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("integrates spaced-repetition Due queue, card badge, interval hint, Study due queue CTA, Undo, Reset progress, and deterministic SSR hydration", () => {
    // 1. Deterministic SSR hydration under EMPTY_SRS (0 Due, zero console/hydration errors).
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.createElement("div");
    document.body.appendChild(container);
    try {
      const ssrHtml = renderToString(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);
      expect(ssrHtml).toContain("Due");
      container.innerHTML = ssrHtml;
      let root: ReturnType<typeof hydrateRoot> | undefined;
      act(() => {
        root = hydrateRoot(
          container,
          <ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />,
        );
      });
      expect(errorSpy).not.toHaveBeenCalled();
      act(() => root?.unmount());
    } finally {
      container.remove();
      errorSpy.mockRestore();
    }

    // 2. Client integration with one overdue mastered card ("card-cap") and two unseen cards.
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-cap"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(
      SRS_STORAGE_KEY,
      JSON.stringify({
        "card-cap": {
          step: 0,
          nextReviewDate: "2020-01-01",
          lastReviewedDate: "2019-12-31",
        },
      }),
    );
    window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "enabled");

    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

    // Overdue mastered card is promoted first, Due badge is hidden before reveal under Blind recall.
    const card = getCardArticle("CAP Theorem");
    expect(within(card).getByText("Hints hidden")).toBeInTheDocument();
    expect(within(card).queryByText("Due")).not.toBeInTheDocument();

    // Desktop and mobile Due filter buttons show count 1.
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const desktopDueBtn = within(desktop).getByRole("button", {
      name: /Due\s*1/i,
    });
    expect(within(mobile).getByRole("button", { name: "Due (1)" })).toBeInTheDocument();

    // Isolate Due queue, reveal card, verify Due badge + 3d interval hint, then mark Got it -> Due queue cleared.
    fireEvent.click(desktopDueBtn);
    expect(desktopDueBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      within(getCardArticle("CAP Theorem")).getByRole("button", {
        name: "Reveal explanation",
      }),
    );
    expect(
      within(getCardArticle("CAP Theorem")).getByText("Due"),
    ).toBeInTheDocument();
    expect(
      within(getCardArticle("CAP Theorem")).getByText(
        "Next review if mastered: 3d",
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      within(getCardArticle("CAP Theorem")).getByRole("button", {
        name: "Got it",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Due queue cleared" }),
    ).toBeInTheDocument();
    const persistedAfterGotIt = JSON.parse(
      window.localStorage.getItem(SRS_STORAGE_KEY) ?? "{}",
    ) as Record<string, { step: number }>;
    expect(persistedAfterGotIt["card-cap"]?.step).toBe(1);

    // 1-step Undo (Z) restores the due card, Due badge, and step 0 schedule.
    fireEvent.keyDown(window, { key: "z" });
    expect(
      within(getCardArticle("CAP Theorem")).getByText("Due"),
    ).toBeInTheDocument();
    const persistedAfterUndo = JSON.parse(
      window.localStorage.getItem(SRS_STORAGE_KEY) ?? "{}",
    ) as Record<string, { step: number }>;
    expect(persistedAfterUndo["card-cap"]?.step).toBe(0);

    // Reset progress clears flick.srs.v1 while preserving Blind recall preference.
    fireEvent.click(
      within(desktop).getByRole("button", { name: "Reset progress" }),
    );
    fireEvent.click(
      within(desktop).getByRole("button", { name: "Confirm reset" }),
    );
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "enabled",
    );
  });

  it("launches Due queue via SessionSummaryCard Study due queue CTA and clamps multi-card Due triage in place", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "card-cap"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(
      SRS_STORAGE_KEY,
      JSON.stringify({
        "card-web": {
          step: 0,
          nextReviewDate: "2020-01-01",
          lastReviewedDate: "2019-12-31",
        },
        "card-cap": {
          step: 1,
          nextReviewDate: "2020-01-02",
          lastReviewedDate: "2020-01-01",
        },
      }),
    );

    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });

    // Complete a Data & Storage pass (unseen card-db) while 2 due cards live in other topics.
    fireEvent.click(
      within(desktop).getByRole("button", { name: /Data & Storage/i }),
    );
    fireEvent.click(
      within(getCardArticle("PostgreSQL MVCC")).getByRole("button", {
        name: "Reveal explanation",
      }),
    );
    fireEvent.click(
      within(getCardArticle("PostgreSQL MVCC")).getByRole("button", {
        name: "Got it",
      }),
    );

    const studyDueBtn = screen.getByRole("button", {
      name: "Study due queue (2)",
    });
    fireEvent.click(studyDueBtn);

    // Resets topic filter and lands on first due card ("Idempotent HTTP Methods").
    expect(
      within(desktop).getByRole("button", { name: /Due\s*2/i }),
    ).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
        name: "Reveal explanation",
      }),
    );
    fireEvent.click(
      within(getCardArticle("Idempotent HTTP Methods")).getByRole("button", {
        name: "Got it",
      }),
    );

    // In-place clamping advances straight to the second due card without skipping.
    expect(
      within(desktop).getByRole("button", { name: /Due\s*1/i }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(getCardArticle("CAP Theorem")).getByRole("button", {
        name: "Reveal explanation",
      }),
    );
    fireEvent.click(
      within(getCardArticle("CAP Theorem")).getByRole("button", {
        name: "Review again",
      }),
    );

    expect(
      screen.getByRole("heading", { name: "Due queue cleared" }),
    ).toBeInTheDocument();
    const persistedSrs = JSON.parse(
      window.localStorage.getItem(SRS_STORAGE_KEY) ?? "{}",
    ) as Record<string, { step: number }>;
    expect(persistedSrs["card-web"]?.step).toBe(1);
    expect(persistedSrs["card-cap"]).toBeUndefined();
  });

  it("clears stale SRS schedules and Due badges/intervals on valid backup import while preserving them on invalid imports", async () => {
    const today = getLocalDateString();
    const staleSrs = JSON.stringify({
      "card-cap": {
        step: 2,
        nextReviewDate: "2020-01-01",
        lastReviewedDate: "2019-12-25",
      },
      "card-web": {
        step: 3,
        nextReviewDate: "2099-01-01",
        lastReviewedDate: today,
      },
    });
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-cap", "card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(SRS_STORAGE_KEY, staleSrs);

    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const main = screen.getByRole("main");

    // Pre-import state surfaces overdue CAP Theorem first with Due count 1 and 14d hint (step 2 -> step 3).
    expect(
      within(desktop).getByRole("button", { name: /Due\s*1/i }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Due (1)" }),
    ).toBeInTheDocument();
    const capCardBefore = getCardArticle("CAP Theorem");
    expect(within(capCardBefore).getByText("Due")).toBeInTheDocument();
    fireEvent.click(
      within(capCardBefore).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(capCardBefore).getByText("Next review if mastered: 14d"),
    ).toBeInTheDocument();

    const sidebarFileInput = within(desktop).getByLabelText(
      "Import backup JSON file",
    );

    // Malformed JSON import shows inline alert and preserves flick.srs.v1 and Due UI.
    fireEvent.change(sidebarFileInput, {
      target: {
        files: [new File(["{bad-json"], "bad.json", { type: "application/json" })],
      },
    });
    await waitFor(() => {
      expect(within(desktop).getByRole("alert")).toHaveTextContent(
        /not valid JSON/i,
      );
    });
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe(staleSrs);
    expect(
      within(desktop).getByRole("button", { name: /Due\s*1/i }),
    ).toBeInTheDocument();

    // Oversized file import updates inline alert and preserves flick.srs.v1.
    fireEvent.change(sidebarFileInput, {
      target: {
        files: [
          new File(["a".repeat(MAX_BACKUP_BYTES + 1)], "huge.json", {
            type: "application/json",
          }),
        ],
      },
    });
    await waitFor(() => {
      expect(within(desktop).getByRole("alert")).toHaveTextContent(/too large/i);
    });
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe(staleSrs);

    // Schema-invalid / unsupported-version import updates inline alert and preserves flick.srs.v1.
    fireEvent.change(sidebarFileInput, {
      target: {
        files: [
          new File(
            [
              JSON.stringify({
                version: 99,
                exportedAt: "2026-04-15T12:00:00.000Z",
                progress: { masteredIds: [], reviewIds: [], bookmarkedIds: [] },
                streak: { lastActiveDate: null, todayCount: 0, streakDays: 0 },
              }),
            ],
            "v99.json",
            { type: "application/json" },
          ),
        ],
      },
    });
    await waitFor(() => {
      expect(within(desktop).getByRole("alert")).toHaveTextContent(
        /unsupported/i,
      );
    });
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe(staleSrs);

    // Valid backup import clears flick.srs.v1, drops Due count to 0, and resets restored intervals to 1d.
    const validPayload = serializeProgressBackup(
      {
        masteredIds: ["card-cap"],
        reviewIds: ["card-web"],
        bookmarkedIds: [],
      },
      {
        lastActiveDate: today,
        todayCount: 2,
        streakDays: 3,
      },
      "2026-04-15T12:00:00.000Z",
    );
    fireEvent.change(sidebarFileInput, {
      target: {
        files: [
          new File([validPayload], "backup.json", { type: "application/json" }),
        ],
      },
    });

    await waitFor(() => {
      expect(within(main).getByRole("status")).toHaveTextContent(
        /Backup imported \(1 mastered, 1 review, 3d streak\)\./i,
      );
    });
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(
      within(desktop).getByRole("button", { name: /Due\s*0/i }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Due (0)" }),
    ).toBeInTheDocument();
    // Review priority surfaces restored card-web ("Idempotent HTTP Methods") first.
    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

    // Switching to Mastered confirms restored CAP Theorem has no Due badge and starts fresh at 1d.
    fireEvent.click(
      within(desktop).getByRole("button", { name: /Mastered\s*1/i }),
    );
    const capCardAfter = getCardArticle("CAP Theorem");
    expect(within(capCardAfter).queryByText("Due")).not.toBeInTheDocument();
    fireEvent.click(
      within(capCardAfter).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(capCardAfter).getByText("Next review if mastered: 1d"),
    ).toBeInTheDocument();
  });
});
