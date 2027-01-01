import { act, fireEvent, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import { useConceptDeck } from "@/components/deck/useConceptDeck";
import { useDeckBackup } from "@/components/deck/useDeckBackup";
import { NOTES_STORAGE_KEY, resetNotesCache } from "@/lib/notes/storage";
import {
  parseProgressBackup,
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
import {
  SOUND_STORAGE_KEY,
  resetSoundPreferenceCache,
} from "@/lib/sound/storage";
import {
  EMPTY_SRS,
  SRS_STORAGE_KEY,
  getSrsSnapshot,
  resetSrsCache,
} from "@/lib/srs/schedule";
import {
  DAILY_GOAL_CARDS,
  DAILY_GOAL_STORAGE_KEY,
  STREAK_STORAGE_KEY,
  getLocalDateString,
  resetDailyGoalCache,
  resetStreakCache,
} from "@/lib/streak/storage";
import { THEME_STORAGE_KEY, resetThemeCache } from "@/lib/theme/storage";
import * as sfxModule from "@/lib/sound/sfx";

describe("useConceptDeck", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/");
    window.localStorage.clear();
    resetProgressCache();
    resetSrsCache();
    resetNotesCache();
    resetStreakCache();
    resetDailyGoalCache();
    resetBlindRecallCache();
    resetSoundPreferenceCache();
    resetThemeCache();
  });

  it("derives topics, peekCount, and per-topic mastery stats from cards and progress", () => {
    const fourCards = [
      ...TEST_CARDS,
      CAP_CARD,
      { ...CAP_CARD, id: "card-cap-2", title: "Pacelc Theorem" },
    ];
    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: ["card-cap"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(fourCards));

    expect(result.current.topics).toEqual([
      "backend-apis",
      "data-storage",
      "distributed-systems",
    ]);
    // 4 cards -> 3 peek cards behind the active top card
    expect(result.current.peekCount).toBe(3);
    expect(result.current.getTopicStats("distributed-systems")).toEqual({
      mastered: 1,
      total: 2,
    });
    expect(result.current.getTopicStats("backend-apis")).toEqual({
      mastered: 0,
      total: 1,
    });
  });

  it("resets dragX motion value, revealed state, and index on filter changes, step, and undo", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Simulate non-zero drag offset and revealed state before changing topic
    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(85);
    });
    expect(result.current.revealed).toBe(true);
    expect(result.current.dragX.get()).toBe(85);

    act(() => {
      result.current.handleTopicChange("data-storage");
    });
    expect(result.current.selectedTopic).toBe("data-storage");
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Reset topic to "all", then step backward (-1 wraps to index 1) and verify dragX resets
    act(() => {
      result.current.handleTopicChange("all");
    });
    act(() => {
      result.current.dragX.set(-60);
      result.current.handleStep(-1);
    });
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.dragX.get()).toBe(0);

    // Toggle statusFilter on then off (clicking same status resets to "all")
    act(() => {
      result.current.dragX.set(42);
      result.current.handleStatusFilter("review");
    });
    expect(result.current.statusFilter).toBe("review");
    expect(result.current.dragX.get()).toBe(0);

    act(() => {
      result.current.handleStatusFilter("review");
    });
    expect(result.current.statusFilter).toBe("all");

    // Mark card mastered, dirty dragX, then undo -> restores snapshot and resets dragX to 0
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.undoSnapshot).not.toBeNull();

    act(() => {
      result.current.dragX.set(120);
      result.current.handleUndo();
    });
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.undoSnapshot).toBeNull();
    expect(result.current.progress.masteredIds).toEqual([]);
  });

  it("safely no-ops step, mark, bookmark, and undo when filtered deck is empty", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Filter to "advanced" -> 0 matching cards in TEST_CARDS
    act(() => {
      result.current.handleDifficultyChange("advanced");
    });
    expect(result.current.filteredCards).toHaveLength(0);
    expect(result.current.activeCard).toBeUndefined();
    expect(result.current.peekCount).toBe(0);
    expect(result.current.isBookmarked).toBe(false);
    expect(result.current.isMastered).toBe(false);
    expect(result.current.isReview).toBe(false);

    act(() => {
      result.current.handleStep(1);
      result.current.handleMark("mastered");
      result.current.handleBookmark();
      result.current.handleUndo();
    });

    expect(result.current.safeIndex).toBe(0);
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });

  it("resets all filters, non-zero index, revealed state, and dragX via handleResetFilters", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));
    act(() => {
      result.current.handleTopicChange("data-storage");
      result.current.handleDifficultyChange("advanced");
      result.current.handleStatusFilter("bookmarked");
      result.current.dragX.set(-90);
    });
    expect(result.current.activeCard).toBeUndefined();
    act(() => result.current.handleResetFilters());
    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.dragX.get()).toBe(0);

    // Verify non-zero currentIndex and revealed=true also reset when called directly
    act(() => {
      result.current.handleStep(1);
      result.current.handleReveal();
      result.current.dragX.set(75);
    });
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.revealed).toBe(true);
    act(() => result.current.handleResetFilters());
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-web");
  });

  it("treats handleStep as a no-op on a 1-card deck while still resetting state on handleMark", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Narrow to a single-card topic filter ("backend-apis" -> 1 card)
    act(() => {
      result.current.handleTopicChange("backend-apis");
    });
    expect(result.current.filteredCards).toHaveLength(1);
    expect(result.current.activeCard?.id).toBe("card-web");

    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(55);
    });
    expect(result.current.revealed).toBe(true);

    // Stepping forward or backward on a 1-card deck must preserve revealed state and dragX
    act(() => {
      result.current.handleStep(1);
      result.current.handleStep(-1);
    });
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.revealed).toBe(true);
    expect(result.current.dragX.get()).toBe(55);

    // Marking "review" on the sole card must still collapse revealed and reset dragX
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.progress.reviewIds).toEqual(["card-web"]);

    // Marking "mastered" on the sole card collapses revealed, and Undo restores revealed: true
    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(-40);
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.progress.masteredIds).toEqual(["card-web"]);

    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.revealed).toBe(true);
    expect(result.current.progress.masteredIds).toEqual([]);
    expect(result.current.progress.reviewIds).toEqual(["card-web"]);

    // Inside the 1-card review queue, marking "review" again must also reset revealed and dragX
    act(() => {
      result.current.handleTopicChange("all");
      result.current.handleStatusFilter("review");
    });
    expect(result.current.filteredCards).toHaveLength(1);

    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(-90);
    });
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.progress.reviewIds).toEqual(["card-web"]);
  });

  it("retains in-session mark, bookmark, and undo updates when localStorage throws", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "localStorage",
    );
    const brokenStorage: Storage = {
      get length() {
        return 0;
      },
      clear() {},
      getItem() {
        throw new Error("SecurityError");
      },
      key() {
        return null;
      },
      removeItem() {},
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };

    Object.defineProperty(window, "localStorage", {
      value: brokenStorage,
      configurable: true,
      writable: true,
    });

    try {
      const { result } = renderHook(() => useConceptDeck(TEST_CARDS));
      expect(result.current.progress).toEqual({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: [],
      });

      act(() => {
        result.current.handleBookmark();
      });
      expect(result.current.progress.bookmarkedIds).toEqual(["card-web"]);

      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.progress.masteredIds).toEqual(["card-web"]);
      expect(result.current.dailyStreak.todayCount).toBe(1);
      expect(result.current.dailyStreak.streakDays).toBe(1);

      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.progress.masteredIds).toEqual([]);
      expect(result.current.progress.bookmarkedIds).toEqual(["card-web"]);
      expect(result.current.dailyStreak.todayCount).toBe(0);
      expect(result.current.dailyStreak.streakDays).toBe(0);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });

  it("preserves bookmarks added or removed between handleMark and handleUndo", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Mark card-web mastered (advances to card-db), then bookmark card-db before Undo
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.activeCard?.id).toBe("card-db");

    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.progress.bookmarkedIds).toEqual(["card-db"]);

    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: ["card-db"],
    });
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.revealed).toBe(true);

    // Mark card-web for review (advances to card-db), then unbookmark card-db before Undo
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.activeCard?.id).toBe("card-db");

    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.progress.bookmarkedIds).toEqual([]);

    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
    expect(result.current.activeCard?.id).toBe("card-web");
  });

  it("clamps restored index when undoing into a shrunk or emptied bookmarked filter", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: ["card-web", "card-db", "card-cap"],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(threeCards));

    // Filter to bookmarked, move to last card (index 2: card-cap), reveal, and mark mastered
    act(() => {
      result.current.handleStatusFilter("bookmarked");
    });
    act(() => {
      result.current.handleStep(-1);
    });
    expect(result.current.safeIndex).toBe(2);
    expect(result.current.activeCard?.id).toBe("card-cap");

    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    // Wraps to index 0 (card-web); unbookmark card-web so only 2 bookmarked cards remain
    expect(result.current.activeCard?.id).toBe("card-web");
    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.progress.bookmarkedIds).toEqual([
      "card-db",
      "card-cap",
    ]);

    // Switch filter and dirty dragX, then Undo -> restores bookmarked filter, clamps index 2 -> 1
    act(() => {
      result.current.handleStatusFilter("bookmarked");
      result.current.dragX.set(95);
    });
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.statusFilter).toBe("bookmarked");
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.revealed).toBe(true);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: ["card-db", "card-cap"],
    });

    // Triage card-cap again, then remove ALL remaining bookmarks before Undo -> clamps to empty (0)
    act(() => {
      result.current.handleMark("review");
    });
    act(() => {
      result.current.handleBookmark();
    });
    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.filteredCards).toHaveLength(0);

    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.statusFilter).toBe("bookmarked");
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard).toBeUndefined();
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });

  it("jumps to visible cards in-place and resets filters when jumping to a filtered-out card", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const { result } = renderHook(() => useConceptDeck(threeCards));

    // Jump within unfiltered deck -> updates index, collapses reveal, resets dragX
    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(80);
    });
    act(() => {
      result.current.handleJumpToCard("card-cap");
    });
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);

    // Filter to data-storage (only card-db visible), then jump to card-db -> preserves filter
    act(() => {
      result.current.handleTopicChange("data-storage");
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleJumpToCard("card-db");
    });
    expect(result.current.selectedTopic).toBe("data-storage");
    expect(result.current.activeCard?.id).toBe("card-db");
    expect(result.current.revealed).toBe(false);

    // Jump to card-web while filtered to data-storage -> resets filters so card-web is active
    act(() => {
      result.current.handleDifficultyChange("intermediate");
      result.current.dragX.set(-65);
    });
    act(() => {
      result.current.handleJumpToCard("card-web");
    });
    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.dragX.get()).toBe(0);

    // Unknown card ID is a safe no-op
    act(() => {
      result.current.handleJumpToCard("does-not-exist");
    });
    expect(result.current.activeCard?.id).toBe("card-web");
  });

  it("tracks session completion, clears filters on handleStudyReviewQueue, and resets on handleStudyAgain or jump", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Complete a 2-card deck pass (1 mastered, 1 review)
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(false);

    act(() => result.current.handleMark("review"));
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "deck-pass",
    });

    // Stepping while session summary is active is a no-op
    act(() => result.current.handleStep(1));
    expect(result.current.isSessionComplete).toBe(true);

    // handleStudyAgain restarts current pass with fresh session state
    act(() => result.current.handleStudyAgain());
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.sessionSummary).toBeNull();
    expect(result.current.safeIndex).toBe(0);

    // Filter to a 1-card topic, complete it, then jump to review queue via handleStudyReviewQueue
    act(() => result.current.handleTopicChange("backend-apis"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.hasActiveFilters).toBe(true);

    act(() => result.current.handleStudyReviewQueue());
    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.statusFilter).toBe("review");
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Mastering the final review card completes with "review-cleared"
    act(() => result.current.handleMark("mastered"));
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 1,
      reviewCount: 0,
      totalTriaged: 1,
      reason: "review-cleared",
    });

    // Jumping to a card from a completed summary resets filters (if excluded) and clears session state
    act(() => result.current.handleJumpToCard("card-db"));
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.sessionSummary).toBeNull();
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.activeCard?.id).toBe("card-db");

    // Complete unfiltered pass again, then jump in-place to card-web -> clears session summary & triage map
    act(() => result.current.handleMark("mastered"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(true);

    act(() => result.current.handleJumpToCard("card-web"));
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.sessionSummary).toBeNull();
    // Triaging only card-web must not re-trigger completion from stale sessionTriage
    act(() => result.current.handleMark("review"));
    expect(result.current.isSessionComplete).toBe(false);
  });

  it("preserves prior sessionTriage entries when undoing from a multi-card session summary", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    act(() => result.current.handleMark("mastered"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary?.masteredCount).toBe(2);

    // Undo final card -> exits summary while keeping card 1's mastered triage in sessionTriage
    act(() => result.current.handleUndo());
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Re-triaging card 2 as "review" immediately completes the 2-card pass with 1 mastered, 1 review
    act(() => result.current.handleMark("review"));
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "deck-pass",
    });
  });

  it("computes masteredCount, reviewCount, and bookmarkedCount from active cards only", () => {
    const rawProgress = JSON.stringify({
      masteredIds: ["card-web", "stale-1", "stale-2", "card-web"],
      reviewIds: ["stale-review", "card-db"],
      bookmarkedIds: ["stale-bookmark-1", "stale-bookmark-2", "card-web"],
    });
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, rawProgress);

    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    expect(result.current.masteredCount).toBe(1);
    expect(result.current.reviewCount).toBe(1);
    expect(result.current.bookmarkedCount).toBe(1);
    // Out of scope: persisted localStorage payload is never mutated or pruned on load
    expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(rawProgress);
  });

  it("derives revealed as false and ignores 1/2/reveal when cross-tab storage empties activeCard", () => {
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-web"],
        bookmarkedIds: [],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    act(() => {
      result.current.handleStatusFilter("review");
    });
    expect(result.current.activeCard?.id).toBe("card-web");

    act(() => {
      result.current.handleReveal();
    });
    expect(result.current.revealed).toBe(true);

    // Another tab clears reviewIds and notifies this tab via a storage event
    const nextRaw = JSON.stringify({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, nextRaw);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: PROGRESS_STORAGE_KEY,
          newValue: nextRaw,
        }),
      );
    });

    expect(result.current.activeCard).toBeUndefined();
    expect(result.current.revealed).toBe(false);

    // Pressing 1/2 or invoking handleReveal while empty must be inert
    act(() => {
      fireEvent.keyDown(window, { key: "1" });
      fireEvent.keyDown(window, { key: "2" });
      result.current.handleReveal();
    });

    expect(result.current.revealed).toBe(false);
    expect(result.current.progress).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
    expect(result.current.undoSnapshot).toBeNull();
  });

  it("prioritizes review -> unseen -> mastered, locks order mid-pass, and resolves jumps against priority order", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(threeCards));

    // Initial priority order: card-cap (review) -> card-db (unseen) -> card-web (mastered)
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-cap",
      "card-db",
      "card-web",
    ]);
    expect(result.current.activeCard?.id).toBe("card-cap");

    // Marking card-cap mastered locks session order so card-db is next (no mid-step reshuffle)
    act(() => result.current.handleMark("mastered"));
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-cap",
      "card-db",
      "card-web",
    ]);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Filtering to backend-apis and jumping to card-db resets filters and lands on card-db's priority index
    act(() => result.current.handleTopicChange("backend-apis"));
    expect(result.current.activeCard?.id).toBe("card-web");

    act(() => result.current.handleJumpToCard("card-db"));
    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.activeCard?.id).toBe("card-db");
    // Unseen card-db now precedes mastered card-web and card-cap in fresh priority order
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-db",
      "card-web",
      "card-cap",
    ]);
  });

  it("restores locked sessionOrderIds on 2nd-triage undo and unlocks priority order on filter changes or completed-session jumps", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const { result } = renderHook(() => useConceptDeck(threeCards));

    // Triage #1: mark card-web (index 0) mastered -> locks sessionOrderIds to [card-web, card-db, card-cap]
    act(() => result.current.handleMark("mastered"));
    expect(result.current.activeCard?.id).toBe("card-db");

    // Triage #2: reveal and mark card-db (index 1) for review -> advances to card-cap (index 2)
    act(() => result.current.handleReveal());
    act(() => result.current.handleMark("review"));
    expect(result.current.activeCard?.id).toBe("card-cap");

    // Change filter (which unlocks live sessionOrderIds), then Undo triage #2:
    // restoring snapshot.sessionOrderIds ensures index 1 lands back on card-db rather than shifting
    act(() => result.current.handleDifficultyChange("advanced"));
    expect(result.current.activeCard?.id).toBe("card-cap");

    act(() => result.current.handleUndo());
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-db");
    expect(result.current.revealed).toBe(true);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);

    // Finish the pass: mark card-db for review and card-cap mastered -> Session Complete
    act(() => result.current.handleMark("review"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(true);

    // Jumping in-place from a completed session unlocks priority order (card-db review -> card-web, card-cap mastered)
    act(() => result.current.handleJumpToCard("card-web"));
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-db",
      "card-web",
      "card-cap",
    ]);
  });

  it("focuses weakestTopic via handleStudyWeakestTopic, resets filters/session, plays tick, and no-ops when solely selected or fully mastered", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-cap"],
        bookmarkedIds: [],
      }),
    );

    try {
      const { result } = renderHook(() => useConceptDeck(threeCards));

      // backend-apis is 1/1; data-storage (0/1, 0 review) vs distributed-systems (0/1, 1 review) -> distributed-systems
      expect(result.current.weakestTopic).toBe("distributed-systems");
      expect(result.current.canStudyWeakestTopic).toBe(true);

      // Narrow to another topic + difficulty, complete its 1-card pass, and dirty dragX
      act(() => {
        result.current.handleTopicChange("backend-apis");
        result.current.handleDifficultyChange("beginner");
      });
      act(() => {
        result.current.handleMark("mastered");
        result.current.dragX.set(60);
      });
      expect(result.current.isSessionComplete).toBe(true);

      playSoundSpy.mockClear();
      act(() => {
        result.current.handleStudyWeakestTopic();
      });

      expect(result.current.selectedTopic).toBe("distributed-systems");
      expect(result.current.selectedDifficulty).toBe("all");
      expect(result.current.statusFilter).toBe("all");
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.revealed).toBe(false);
      expect(result.current.dragX.get()).toBe(0);
      expect(result.current.activeCard?.id).toBe("card-cap");
      expect(result.current.canStudyWeakestTopic).toBe(false);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      // Already solely selected -> handleStudyWeakestTopic is a no-op (no tick, preserves revealed state)
      playSoundSpy.mockClear();
      act(() => {
        result.current.handleReveal();
      });
      playSoundSpy.mockClear();
      act(() => {
        result.current.handleStudyWeakestTopic();
      });
      expect(result.current.revealed).toBe(true);
      expect(playSoundSpy).not.toHaveBeenCalled();

      // Narrowing difficulty OR queue status on the weakest topic makes canStudyWeakestTopic true again and resets both on click
      act(() => {
        result.current.handleDifficultyChange("beginner");
      });
      expect(result.current.filteredCards).toHaveLength(0);
      expect(result.current.canStudyWeakestTopic).toBe(true);

      act(() => {
        result.current.handleStudyWeakestTopic();
      });
      expect(result.current.selectedTopic).toBe("distributed-systems");
      expect(result.current.selectedDifficulty).toBe("all");
      expect(result.current.activeCard?.id).toBe("card-cap");
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      playSoundSpy.mockClear();
      act(() => {
        result.current.handleStatusFilter("bookmarked");
      });
      expect(result.current.selectedTopic).toBe("distributed-systems");
      expect(result.current.selectedDifficulty).toBe("all");
      expect(result.current.statusFilter).toBe("bookmarked");
      expect(result.current.canStudyWeakestTopic).toBe(true);

      act(() => {
        result.current.handleStudyWeakestTopic();
      });
      expect(result.current.selectedTopic).toBe("distributed-systems");
      expect(result.current.statusFilter).toBe("all");
      expect(result.current.canStudyWeakestTopic).toBe(false);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      // Mastering all remaining cards makes weakestTopic null and canStudyWeakestTopic false
      act(() => {
        result.current.handleMark("mastered");
        result.current.handleTopicChange("data-storage");
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.weakestTopic).toBeNull();
      expect(result.current.canStudyWeakestTopic).toBe(false);

      playSoundSpy.mockClear();
      act(() => {
        result.current.handleStudyWeakestTopic();
      });
      expect(playSoundSpy).not.toHaveBeenCalled();
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("increments revealFocusSignal only on explicit unrevealed -> revealed transitions, never on empty decks, repeat reveal, stepping, bookmarking, filtering, or undo", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    try {
      const { result: emptyResult } = renderHook(() => useConceptDeck([]));
      act(() => emptyResult.current.handleReveal());
      expect(emptyResult.current.revealed).toBe(false);
      expect(emptyResult.current.revealFocusSignal).toBe(0);
      expect(playSoundSpy).not.toHaveBeenCalled();

      const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

      expect(result.current.revealFocusSignal).toBe(0);

      // Explicit reveal increments signal once and plays flip sound once.
      act(() => result.current.handleReveal());
      expect(result.current.revealed).toBe(true);
      expect(result.current.revealFocusSignal).toBe(1);
      expect(playSoundSpy).toHaveBeenCalledTimes(1);
      expect(playSoundSpy).toHaveBeenCalledWith("flip");

      // Repeat handleReveal while already revealed is a no-op (no extra signal or flip sound).
      playSoundSpy.mockClear();
      act(() => result.current.handleReveal());
      expect(result.current.revealFocusSignal).toBe(1);
      expect(playSoundSpy).not.toHaveBeenCalled();

      // Bookmarking, triage, step, undo, jump, and filter changes never increment revealFocusSignal.
      act(() => result.current.handleBookmark());
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleMark("mastered"));
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleStep(-1));
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleUndo());
      expect(result.current.revealed).toBe(true);
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleJumpToCard(TEST_CARDS[1].id));
      expect(result.current.revealed).toBe(false);
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleTopicChange("data-storage"));
      expect(result.current.revealFocusSignal).toBe(1);

      act(() => result.current.handleResetFilters());
      expect(result.current.revealFocusSignal).toBe(1);

      // Empty filtered view ignores handleReveal without incrementing revealFocusSignal.
      act(() => result.current.handleStatusFilter("review"));
      expect(result.current.activeCard).toBeUndefined();
      playSoundSpy.mockClear();
      act(() => result.current.handleReveal());
      expect(result.current.revealFocusSignal).toBe(1);
      expect(playSoundSpy).not.toHaveBeenCalled();

      // Revealing again after returning to an active unrevealed card increments to 2.
      act(() => result.current.handleResetFilters());
      expect(result.current.revealed).toBe(false);
      act(() => result.current.handleReveal());
      expect(result.current.revealFocusSignal).toBe(2);
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("records daily study streak on handleMark, reverts it cleanly on handleUndo, and continues yesterday's streak", () => {
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterdayDate);
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: yesterdayStr,
        todayCount: 5,
        streakDays: 3,
      }),
    );

    const { result } = renderHook(() => useConceptDeck([...TEST_CARDS, CAP_CARD]));

    // Before today's first triage: yesterday's 3-day streak is preserved with todayCount = 0.
    expect(result.current.dailyStreak).toEqual({
      todayCount: 0,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 3,
      isGoalComplete: false,
      studiedToday: false,
    });

    // Triaging card 1 advances streakDays to 4 and todayCount to 1.
    act(() => result.current.handleMark("mastered"));
    expect(result.current.dailyStreak).toEqual({
      todayCount: 1,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 4,
      isGoalComplete: false,
      studiedToday: true,
    });

    // 1-step Undo restores yesterday's streak snapshot (3-day streak, 0 today).
    act(() => result.current.handleUndo());
    expect(result.current.dailyStreak).toEqual({
      todayCount: 0,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 3,
      isGoalComplete: false,
      studiedToday: false,
    });

    // Re-triaging two cards increments todayCount to 2 while keeping streakDays at 4.
    act(() => result.current.handleMark("review"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.dailyStreak).toEqual({
      todayCount: 2,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 4,
      isGoalComplete: false,
      studiedToday: true,
    });
  });

  it("resets stale (>1-day gap) streaks on triage, restores resolved zero streak on Undo, and toggles goal completion at 5 cards", () => {
    const threeDaysAgo = new Date();
    threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: getLocalDateString(threeDaysAgo),
        todayCount: 5,
        streakDays: 9,
      }),
    );

    const { result, unmount } = renderHook(() =>
      useConceptDeck([...TEST_CARDS, CAP_CARD]),
    );

    // Stale >1-day streak resolves to 0 before today's first triage.
    expect(result.current.dailyStreak).toEqual({
      todayCount: 0,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });

    // First triage starts a fresh 1-day streak; Undo reverts to the stale snapshot (0 effective streak).
    act(() => result.current.handleMark("mastered"));
    expect(result.current.dailyStreak).toMatchObject({
      todayCount: 1,
      streakDays: 1,
      studiedToday: true,
    });

    act(() => result.current.handleUndo());
    expect(result.current.dailyStreak).toEqual({
      todayCount: 0,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 0,
      isGoalComplete: false,
      studiedToday: false,
    });
    unmount();

    // Goal boundary: 4/5 -> handleMark -> 5/5 (isGoalComplete: true) -> handleUndo -> 4/5 (false)
    resetStreakCache();
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: getLocalDateString(),
        todayCount: 4,
        streakDays: 2,
      }),
    );

    const goalHook = renderHook(() => useConceptDeck([...TEST_CARDS, CAP_CARD]));
    expect(goalHook.result.current.dailyStreak.isGoalComplete).toBe(false);

    act(() => goalHook.result.current.handleMark("mastered"));
    expect(goalHook.result.current.dailyStreak).toEqual({
      todayCount: 5,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 2,
      isGoalComplete: true,
      studiedToday: true,
    });

    act(() => goalHook.result.current.handleUndo());
    expect(goalHook.result.current.dailyStreak).toEqual({
      todayCount: 4,
      goalCards: DAILY_GOAL_CARDS,
      streakDays: 2,
      isGoalComplete: false,
      studiedToday: true,
    });
  });

  it("isolates unseen cards, advances without skipping on mastered/review triage, completes with unseen-cleared, and restores cleanly on Undo", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "stale-id"],
        reviewIds: ["stale-review"],
        bookmarkedIds: ["card-db"],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(threeCards));

    // Only card-web is seen; bookmarked-only card-db and card-cap remain unseen (stale IDs ignored).
    expect(result.current.unseenCount).toBe(2);

    act(() => {
      result.current.handleStatusFilter("unseen");
    });
    expect(result.current.statusFilter).toBe("unseen");
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "card-db",
      "card-cap",
    ]);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Bookmarking an unseen card keeps it in the unseen queue.
    act(() => {
      result.current.handleBookmark();
    });
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "card-db",
      "card-cap",
    ]);

    // Marking card-db as "review" removes it immediately and surfaces card-cap at index 0 without skipping.
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.unseenCount).toBe(1);
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.revealed).toBe(false);
    expect(result.current.activeCard?.id).toBe("card-cap");

    // Marking the final unseen card ("card-cap") as "mastered" completes with "unseen-cleared".
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.unseenCount).toBe(0);
    expect(result.current.filteredCards).toHaveLength(0);
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "unseen-cleared",
    });

    // 1-step Undo dismisses "unseen-cleared" and restores card-cap revealed inside the unseen filter.
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.statusFilter).toBe("unseen");
    expect(result.current.unseenCount).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.revealed).toBe(true);

    // Toggling "unseen" again clears the queue filter back to "all".
    act(() => {
      result.current.handleStatusFilter("unseen");
    });
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.filteredCards).toHaveLength(3);
  });

  it("preserves non-zero index progression on mid-queue unseen triage/Undo and handles Quick Search jumps from unseen", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const { result } = renderHook(() => useConceptDeck(threeCards));

    act(() => {
      result.current.handleStatusFilter("unseen");
    });
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);

    // Step to middle card (index 1: card-db) and mark it mastered; index stays 1 (card-cap) without skipping.
    act(() => {
      result.current.handleStep(1);
    });
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-db");

    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.unseenCount).toBe(2);
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.revealed).toBe(false);

    // 1-step Undo restores card-db revealed at index 1 inside the unseen queue.
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.statusFilter).toBe("unseen");
    expect(result.current.unseenCount).toBe(3);
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-db");
    expect(result.current.revealed).toBe(true);

    // Mark card-web mastered via index 0, then test Quick Search jump to unseen vs seen card.
    act(() => {
      result.current.handleJumpToCard("card-web");
    });
    expect(result.current.statusFilter).toBe("unseen");
    expect(result.current.activeCard?.id).toBe("card-web");

    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.statusFilter).toBe("unseen");

    // Jumping to an unseen card keeps statusFilter === "unseen".
    act(() => {
      result.current.handleJumpToCard("card-cap");
    });
    expect(result.current.statusFilter).toBe("unseen");
    expect(result.current.activeCard?.id).toBe("card-cap");

    // Jumping to an already-seen card resets statusFilter back to "all".
    act(() => {
      result.current.handleJumpToCard("card-web");
    });
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.activeCard?.id).toBe("card-web");
  });

  it("resets card progress to EMPTY_PROGRESS, clears undo/session/filters, plays tick, and preserves streak/sound/theme via handleResetProgress", () => {
    const todayStr = getLocalDateString();
    const initialStreak = JSON.stringify({
      lastActiveDate: todayStr,
      todayCount: 3,
      streakDays: 4,
    });
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-cap"],
      }),
    );
    window.localStorage.setItem(STREAK_STORAGE_KEY, initialStreak);
    window.localStorage.setItem(SOUND_STORAGE_KEY, "enabled");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    const playSoundSpy = vi.spyOn(sfxModule, "playSound");
    try {
      const threeCards = [...TEST_CARDS, CAP_CARD];
      const { result } = renderHook(() => useConceptDeck(threeCards));

      expect(result.current.hasProgress).toBe(true);
      expect(result.current.masteredCount).toBe(1);
      expect(result.current.reviewCount).toBe(1);
      expect(result.current.bookmarkedCount).toBe(1);

      // Narrow filters, dirty dragX, reveal, and triage so undoSnapshot, sessionOrderIds, and sessionCompleteReason are populated.
      act(() => {
        result.current.handleTopicChange("data-storage");
      });
      act(() => {
        result.current.handleReveal();
        result.current.dragX.set(90);
      });
      act(() => {
        result.current.handleMark("mastered");
      });

      expect(result.current.undoSnapshot).not.toBeNull();
      expect(result.current.isSessionComplete).toBe(true);
      const streakBeforeReset = window.localStorage.getItem(STREAK_STORAGE_KEY);
      expect(result.current.dailyStreak.todayCount).toBe(4);
      expect(result.current.dailyStreak.streakDays).toBe(4);

      playSoundSpy.mockClear();

      act(() => {
        result.current.handleResetProgress();
      });

      expect(result.current.progress).toEqual(EMPTY_PROGRESS);
      expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(
        JSON.stringify(EMPTY_PROGRESS),
      );
      expect(result.current.hasProgress).toBe(false);
      expect(result.current.masteredCount).toBe(0);
      expect(result.current.reviewCount).toBe(0);
      expect(result.current.bookmarkedCount).toBe(0);
      expect(result.current.unseenCount).toBe(3);
      expect(result.current.undoSnapshot).toBeNull();
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.sessionSummary).toBeNull();
      expect(result.current.selectedTopic).toBe("all");
      expect(result.current.selectedDifficulty).toBe("all");
      expect(result.current.statusFilter).toBe("all");
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.revealed).toBe(false);
      expect(result.current.dragX.get()).toBe(0);
      expect(result.current.activeCard?.id).toBe("card-web");
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      // Streak, sound, and theme preferences remain intact.
      expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(
        streakBeforeReset,
      );
      expect(result.current.dailyStreak.todayCount).toBe(4);
      expect(result.current.dailyStreak.streakDays).toBe(4);
      expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

      // Calling handleUndo after reset cannot resurrect pre-reset progress.
      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.progress).toEqual(EMPTY_PROGRESS);
    } finally {
      playSoundSpy.mockRestore();
    }
  });

  it("shuffles active filtered cards via handleShufflePass, resets card/session view, preserves mid-pass order, and no-ops on <=1 cards", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    try {
      const { result } = renderHook(() => useConceptDeck(threeCards));

      // Initial render must remain deterministic and never call Math.random
      expect(randomSpy).not.toHaveBeenCalled();
      expect(result.current.canShuffle).toBe(true);
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-web",
        "card-db",
        "card-cap",
      ]);

      // Move off index 0, reveal, dirty dragX, then shuffle -> rotates [card-web, card-db, card-cap] to [card-db, card-cap, card-web]
      act(() => {
        result.current.handleStep(1);
        result.current.handleReveal();
        result.current.dragX.set(70);
      });
      playSoundSpy.mockClear();

      act(() => {
        result.current.handleShufflePass();
      });

      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.activeCard?.id).toBe("card-db");
      expect(result.current.revealed).toBe(false);
      expect(result.current.dragX.get()).toBe(0);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");
      // Input cards array is never mutated
      expect(threeCards.map((c) => c.id)).toEqual([
        "card-web",
        "card-db",
        "card-cap",
      ]);

      // Mid-pass triage keeps the shuffled order stable and Undo restores it cleanly
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);
      expect(result.current.activeCard?.id).toBe("card-cap");

      // Complete the remaining 2 cards -> Session Complete, then Shuffle starts a fresh shuffled pass
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleMark("review");
      });
      expect(result.current.isSessionComplete).toBe(true);

      playSoundSpy.mockClear();
      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.sessionSummary).toBeNull();
      expect(result.current.safeIndex).toBe(0);
      // Priority tiers are preserved on shuffle: review (card-web) stays first while mastered (card-db, card-cap) shuffles
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-web",
        "card-cap",
        "card-db",
      ]);
      expect(playSoundSpy).toHaveBeenCalledWith("tick");

      // handleStudyAgain unlocks sessionOrderIds back to static priority order (review -> unseen -> mastered)
      act(() => {
        result.current.handleStudyAgain();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-web",
        "card-db",
        "card-cap",
      ]);

      // Single-card filtered deck disables shuffle and treats handleShufflePass as a safe no-op
      act(() => {
        result.current.handleTopicChange("backend-apis");
      });
      expect(result.current.filteredCards).toHaveLength(1);
      expect(result.current.canShuffle).toBe(false);

      act(() => {
        result.current.handleReveal();
        result.current.dragX.set(-45);
      });
      playSoundSpy.mockClear();

      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.revealed).toBe(true);
      expect(result.current.dragX.get()).toBe(-45);
      expect(playSoundSpy).not.toHaveBeenCalled();

      // Empty filtered deck (0 cards) also disables shuffle and no-ops without playing sound
      act(() => {
        result.current.handleDifficultyChange("advanced");
      });
      expect(result.current.filteredCards).toHaveLength(0);
      expect(result.current.canShuffle).toBe(false);
      act(() => {
        result.current.handleShufflePass();
      });
      expect(playSoundSpy).not.toHaveBeenCalled();
    } finally {
      randomSpy.mockRestore();
      playSoundSpy.mockRestore();
    }
  });

  it("preserves and restores sessionOrderIds on Undo both when triaging after a shuffle and when shuffling after a triage, plus in-place search jumps", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);

    try {
      const { result } = renderHook(() => useConceptDeck(threeCards));

      // 1. Triage AFTER a shuffle -> Undo keeps the shuffled sessionOrderIds intact without bumping revealFocusSignal
      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);

      // In-place Quick Search jump resolves against the active shuffled order
      act(() => {
        result.current.handleJumpToCard("card-web");
      });
      expect(result.current.safeIndex).toBe(2);
      expect(result.current.activeCard?.id).toBe("card-web");

      act(() => {
        result.current.handleJumpToCard("card-db");
      });
      expect(result.current.safeIndex).toBe(0);

      act(() => {
        result.current.handleReveal();
      });
      const focusSignalAfterReveal = result.current.revealFocusSignal;
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.activeCard?.id).toBe("card-cap");

      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.activeCard?.id).toBe("card-db");
      expect(result.current.revealed).toBe(true);
      expect(result.current.revealFocusSignal).toBe(focusSignalAfterReveal);
      expect(result.current.progress.masteredIds).toEqual([]);

      // 2. Shuffle AFTER a triage -> Undo restores the pre-triage sessionOrderIds, index, and prior sessionTriage
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleReveal();
      });
      act(() => {
        result.current.handleMark("review");
      });
      expect(result.current.safeIndex).toBe(2);
      expect(result.current.activeCard?.id).toBe("card-web");

      // Mid-pass shuffle re-buckets by live priority (card-cap review -> card-web unseen -> card-db mastered)
      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-cap",
        "card-web",
        "card-db",
      ]);
      expect(result.current.safeIndex).toBe(0);

      // Undoing the pre-shuffle triage restores the previous shuffled pass at index 1 (card-cap) with card-db still counted in sessionTriage
      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);
      expect(result.current.safeIndex).toBe(1);
      expect(result.current.activeCard?.id).toBe("card-cap");
      expect(result.current.revealed).toBe(true);
      expect(result.current.progress.masteredIds).toEqual(["card-db"]);
      expect(result.current.progress.reviewIds).toEqual([]);
    } finally {
      randomSpy.mockRestore();
    }
  });

  it("isolates mastered cards, handles mid-queue review removal without skipping, completes mastered-cleared, and restores on Undo", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "card-db"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(threeCards));
    expect(result.current.masteredCount).toBe(2);

    act(() => {
      result.current.handleStatusFilter("mastered");
    });
    expect(result.current.statusFilter).toBe("mastered");
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
    ]);
    expect(result.current.activeCard?.id).toBe("card-web");

    // Marking card 0 "review" removes it from the mastered queue and keeps index 0 on card-db without skipping
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-db"]);
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-db");
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.masteredCount).toBe(1);
    expect(result.current.reviewCount).toBe(1);

    // 1-step Undo restores card-web into masteredIds at index 0 inside the mastered filter
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.statusFilter).toBe("mastered");
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
    ]);
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.revealed).toBe(true);

    // Demoting both mastered cards to review clears the mastered queue with reason "mastered-cleared"
    act(() => {
      result.current.handleMark("review");
    });
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.filteredCards).toEqual([]);
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 0,
      reviewCount: 2,
      totalTriaged: 2,
      reason: "mastered-cleared",
    });

    // Undo from mastered-cleared restores the last demoted card and exits summary
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-db"]);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Toggling "mastered" again resets statusFilter back to "all"
    act(() => {
      result.current.handleStatusFilter("mastered");
    });
    expect(result.current.statusFilter).toBe("all");
  });

  it("keeps mastered cards on retention confirmation (deck-pass) and clamps tail-index review demotion with Undo", () => {
    const threeCards = [...TEST_CARDS, CAP_CARD];
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web", "card-db"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );

    const { result } = renderHook(() => useConceptDeck(threeCards));
    act(() => {
      result.current.handleStatusFilter("mastered");
    });

    // Confirming "mastered" on card 0 keeps both cards in queue and advances to index 1
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
    ]);
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-db");
    expect(result.current.isSessionComplete).toBe(false);

    // Demoting tail index 1 ("card-db") clamps safeIndex back to 0 ("card-web") without finishing early
    act(() => {
      result.current.handleReveal();
    });
    act(() => {
      result.current.handleMark("review");
    });
    expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-web"]);
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard?.id).toBe("card-web");
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "deck-pass",
    });

    // Undo restores tail card-db at safeIndex 1 inside the Mastered queue
    act(() => {
      result.current.handleUndo();
    });
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
    ]);
    expect(result.current.safeIndex).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-db");

    // Confirming retention on card-db too completes the full mastered deck-pass
    act(() => {
      result.current.handleMark("mastered");
    });
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 2,
      reviewCount: 0,
      totalTriaged: 2,
      reason: "deck-pass",
    });
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
    ]);
  });

  it("exports live progress and streak JSON and restores backups atomically with state reset and tick SFX", () => {
    const today = getLocalDateString();
    const playSpy = vi.spyOn(sfxModule, "playSound").mockImplementation(() => {});
    try {
      const threeCards = [...TEST_CARDS, CAP_CARD];
      const { result } = renderHook(() => useConceptDeck(threeCards));

      // Build dirty in-session state: shuffle, triage, non-zero index, revealed, dragX, undoSnapshot
      act(() => {
        result.current.handleShufflePass();
      });
      act(() => {
        result.current.handleReveal();
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleReveal();
        result.current.dragX.set(75);
      });
      expect(result.current.undoSnapshot).not.toBeNull();
      expect(result.current.revealed).toBe(true);
      expect(result.current.dragX.get()).toBe(75);

      playSpy.mockClear();
      let exported = "";
      act(() => {
        exported = result.current.handleExportBackup();
      });
      expect(playSpy).toHaveBeenCalledWith("tick");
      const parsedExport = parseProgressBackup(exported);
      expect(parsedExport.ok).toBe(true);
      if (parsedExport.ok) {
        expect(parsedExport.data.progress.masteredIds).toHaveLength(1);
        expect(parsedExport.data.streak.todayCount).toBe(1);
        expect(parsedExport.data.streak.streakDays).toBe(1);
      }

      // Rejecting malformed/invalid JSON leaves stores, state, and SFX untouched
      playSpy.mockClear();
      let invalidResult: ReturnType<typeof result.current.handleImportBackup> | null = null;
      act(() => {
        invalidResult = result.current.handleImportBackup("{bad");
      });
      expect(invalidResult).toEqual({
        ok: false,
        error: "Backup file is not valid JSON.",
      });
      expect(playSpy).not.toHaveBeenCalled();
      expect(result.current.undoSnapshot).not.toBeNull();
      expect(result.current.revealed).toBe(true);
      expect(result.current.dragX.get()).toBe(75);

      // Importing valid backup restores both stores, clears undo/session/card view, and plays tick
      const backupPayload = serializeProgressBackup(
        {
          masteredIds: ["card-web", "card-db"],
          reviewIds: ["card-db"],
          bookmarkedIds: ["card-cap"],
        },
        {
          lastActiveDate: today,
          todayCount: 4,
          streakDays: 6,
        },
        "2026-04-15T12:00:00.000Z",
      );

      let importResult: ReturnType<typeof result.current.handleImportBackup> | null = null;
      act(() => {
        importResult = result.current.handleImportBackup(backupPayload);
      });
      expect(importResult).toMatchObject({ ok: true });
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(result.current.progress).toEqual({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-cap"],
      });
      expect(result.current.dailyStreak.todayCount).toBe(4);
      expect(result.current.dailyStreak.streakDays).toBe(6);
      expect(result.current.undoSnapshot).toBeNull();
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.sessionSummary).toBeNull();
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.revealed).toBe(false);
      expect(result.current.dragX.get()).toBe(0);
      // Session order was unlocked so review card-db leads priority order
      expect(result.current.activeCard?.id).toBe("card-db");

      // handleResetProgress still preserves restored streak and sound/theme settings
      window.localStorage.setItem(SOUND_STORAGE_KEY, "off");
      window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
      act(() => {
        result.current.handleResetProgress();
      });
      expect(result.current.progress).toEqual(EMPTY_PROGRESS);
      expect(result.current.dailyStreak.streakDays).toBe(6);
      expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("off");
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    } finally {
      playSpy.mockRestore();
    }
  });

  it("filters unknown card IDs on import, updates backupImportNotice with filtered counts, unlocks sessionOrderIds, and clears notice on dismiss/reset/error", () => {
    const today = getLocalDateString();
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
    const playSpy = vi.spyOn(sfxModule, "playSound").mockImplementation(() => {});

    try {
      const threeCards = [...TEST_CARDS, CAP_CARD];
      const { result } = renderHook(() => useConceptDeck(threeCards));
      expect(result.current.backupImportNotice).toBeNull();

      // Deterministically lock shuffled sessionOrderIds to [card-db, card-cap, card-web] and record 1 triage
      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-db",
        "card-cap",
        "card-web",
      ]);

      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.undoSnapshot).not.toBeNull();

      // Import backup containing unknown card IDs + duplicate + overlap (card-cap in both masteredIds and reviewIds -> review wins)
      const payloadWithUnknowns = serializeProgressBackup(
        {
          masteredIds: ["unknown-mastered-1", "card-db", "card-db", "card-cap"],
          reviewIds: ["unknown-review-99", "card-cap", "card-cap"],
          bookmarkedIds: ["unknown-bookmark-7", "card-web", "card-web"],
        },
        {
          lastActiveDate: today,
          todayCount: 2,
          streakDays: 3,
        },
        "2026-04-15T12:00:00.000Z",
      );

      let importResult: ReturnType<typeof result.current.handleImportBackup> | null =
        null;
      act(() => {
        importResult = result.current.handleImportBackup(payloadWithUnknowns);
      });

      // Unknown IDs are stripped before persisting and returning, while reviewIds wins overlap on card-cap
      const expectedFilteredProgress = {
        masteredIds: ["card-db"],
        reviewIds: ["card-cap"],
        bookmarkedIds: ["card-web"],
      };
      expect(importResult).toMatchObject({
        ok: true,
        data: { progress: expectedFilteredProgress },
      });
      expect(result.current.progress).toEqual(expectedFilteredProgress);
      expect(
        JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}"),
      ).toEqual(expectedFilteredProgress);

      // Persistent deck-level confirmation reflects filtered active counts, not raw backup counts
      expect(result.current.backupImportNotice).toBe(
        "Backup imported (1 mastered, 1 review, 3d streak).",
      );

      // Active deck counts match filtered persisted progress
      expect(result.current.masteredCount).toBe(1);
      expect(result.current.reviewCount).toBe(1);
      expect(result.current.bookmarkedCount).toBe(1);
      expect(result.current.unseenCount).toBe(1);

      // Unlocked sessionOrderIds re-sorts active cards by priority: review (card-cap) -> unseen (card-web) -> mastered (card-db)
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-cap",
        "card-web",
        "card-db",
      ]);
      expect(result.current.activeCard?.id).toBe("card-cap");

      // Undo immediately after import is a strict no-op (cannot revert imported progress or streak)
      playSpy.mockClear();
      act(() => {
        result.current.handleUndo();
      });
      expect(playSpy).not.toHaveBeenCalled();
      expect(result.current.dailyStreak.streakDays).toBe(3);
      expect(result.current.progress.reviewIds).toEqual(["card-cap"]);

      // Dismiss clears the banner notice explicitly
      act(() => {
        result.current.dismissBackupNotice();
      });
      expect(result.current.backupImportNotice).toBeNull();

      // Re-importing a payload containing ONLY unknown card IDs yields 0 mastered/review while preserving streak
      const allUnknownPayload = serializeProgressBackup(
        {
          masteredIds: ["legacy-1"],
          reviewIds: ["legacy-2"],
          bookmarkedIds: ["legacy-3"],
        },
        {
          lastActiveDate: today,
          todayCount: 1,
          streakDays: 4,
        },
        "2026-04-15T12:00:00.000Z",
      );
      act(() => {
        result.current.handleImportBackup(allUnknownPayload);
      });
      expect(result.current.progress).toEqual(EMPTY_PROGRESS);
      expect(result.current.backupImportNotice).toBe(
        "Backup imported (0 mastered, 0 review, 4d streak).",
      );

      // Failed import clears any stale deck-level import confirmation notice
      act(() => {
        result.current.handleImportBackup("{invalid-json");
      });
      expect(result.current.backupImportNotice).toBeNull();

      // Re-import then export clears the persistent import notice before resetting progress
      act(() => {
        result.current.handleImportBackup(payloadWithUnknowns);
      });
      expect(result.current.backupImportNotice).toBe(
        "Backup imported (1 mastered, 1 review, 3d streak).",
      );
      act(() => {
        result.current.handleExportBackup();
      });
      expect(result.current.backupImportNotice).toBeNull();

      // Re-import then reset progress clears the notice too
      act(() => {
        result.current.handleImportBackup(payloadWithUnknowns);
      });
      expect(result.current.backupImportNotice).toBe(
        "Backup imported (1 mastered, 1 review, 3d streak).",
      );

      // Triaging 2 of 3 cards after import proves pre-import sessionTriage was reset (pass needs all 3 active cards)
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(false);

      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(true);
      expect(result.current.sessionSummary?.totalTriaged).toBe(3);

      act(() => {
        result.current.handleResetProgress();
      });
      expect(result.current.backupImportNotice).toBeNull();
    } finally {
      randomSpy.mockRestore();
      playSpy.mockRestore();
    }
  });

  it("manages personal notes lifecycle, editor reveal gating, focusSignal increments, tick SFX, and preservation across triage/undo/reset", () => {
    const playSpy = vi.spyOn(sfxModule, "playSound").mockImplementation(() => {});

    try {
      const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

      // Editor cannot open while card is unrevealed
      act(() => {
        result.current.handleOpenNoteEditor();
      });
      expect(result.current.isNoteEditorOpen).toBe(false);
      expect(result.current.noteEditorFocusSignal).toBe(0);

      // Reveal card-web and open editor twice -> noteEditorFocusSignal increments monotonically
      act(() => {
        result.current.handleReveal();
      });
      act(() => {
        result.current.handleOpenNoteEditor();
      });
      expect(result.current.isNoteEditorOpen).toBe(true);
      expect(result.current.noteEditorFocusSignal).toBe(1);

      act(() => {
        result.current.handleOpenNoteEditor();
      });
      expect(result.current.noteEditorFocusSignal).toBe(2);

      // Closing editor clears isNoteEditorOpen without writing
      act(() => {
        result.current.handleCloseNoteEditor();
      });
      expect(result.current.isNoteEditorOpen).toBe(false);
      expect(result.current.activeCardNote).toBe("");

      // Saving trims, clamps to 500 chars, closes editor, and plays tick SFX
      playSpy.mockClear();
      act(() => {
        result.current.handleSaveNote(`  ${"n".repeat(520)}  `);
      });
      expect(result.current.activeCardNote).toHaveLength(500);
      expect(result.current.notes["card-web"]).toHaveLength(500);
      expect(result.current.isNoteEditorOpen).toBe(false);
      expect(playSpy).toHaveBeenCalledWith("tick");

      // Stepping to card-db clears activeCardNote while keeping card-web's note persisted
      act(() => {
        result.current.handleStep(1);
      });
      expect(result.current.activeCard?.id).toBe("card-db");
      expect(result.current.activeCardNote).toBe("");

      // Returning to card-web, triaging, undoing, and resetting progress all preserve notes
      act(() => {
        result.current.handleStep(-1);
        result.current.handleReveal();
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.notes["card-web"]).toHaveLength(500);

      act(() => {
        result.current.handleResetProgress();
      });
      expect(result.current.notes["card-web"]).toHaveLength(500);

      // Saving whitespace-only deletes the note and plays tick SFX
      playSpy.mockClear();
      act(() => {
        result.current.handleSaveNote("   \n ");
      });
      expect(result.current.activeCardNote).toBe("");
      expect(result.current.notes).toEqual({});
      expect(playSpy).toHaveBeenCalledWith("tick");

      // Saving and deleting via handleDeleteNote also clears and plays tick SFX
      act(() => {
        result.current.handleSaveNote("Temporary note");
      });
      playSpy.mockClear();
      act(() => {
        result.current.handleDeleteNote();
      });
      expect(result.current.activeCardNote).toBe("");
      expect(playSpy).toHaveBeenCalledWith("tick");
    } finally {
      playSpy.mockRestore();
    }
  });

  it("retries missed cards from a completed sprint/topic pass with Undo, Shuffle, Reset filters, unseen-pass replay, and full-review-queue suppression", () => {
    const playSpy = vi
      .spyOn(sfxModule, "playSound")
      .mockImplementation(() => {});

    try {
      const sixCards = [
        ...TEST_CARDS,
        CAP_CARD,
        {
          ...TEST_CARDS[0],
          id: "card-web-2",
          title: "HTTP Caching",
        },
        {
          ...TEST_CARDS[1],
          id: "card-db-2",
          title: "B-Tree Indexes",
        },
        {
          ...CAP_CARD,
          id: "card-cap-2",
          title: "Raft Consensus",
        },
      ];

      // Pre-seed card-cap-2 in reviewIds (outside the 5-card sprint once we filter to backend-apis or sprint)
      window.localStorage.setItem(
        PROGRESS_STORAGE_KEY,
        JSON.stringify({
          masteredIds: [],
          reviewIds: ["card-cap-2"],
          bookmarkedIds: [],
        }),
      );

      const { result } = renderHook(() => useConceptDeck(sixCards));

      // Study backend-apis topic (card-web, card-web-2): mark card-web review, card-web-2 mastered
      act(() => {
        result.current.handleTopicChange("backend-apis");
      });
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        "card-web",
        "card-web-2",
      ]);

      act(() => {
        result.current.handleMark("review");
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(true);
      // Global review queue has 2 cards (card-cap-2 + card-web), but missedCardIds has only card-web!
      expect(result.current.reviewCount).toBe(2);
      expect(result.current.actionableMissedCardIds).toEqual(["card-web"]);

      // Click Retry missed -> fresh pass scoped ONLY to card-web, index 0, revealed false, plays tick SFX
      playSpy.mockClear();
      act(() => {
        result.current.handleRetryMissed();
      });
      expect(playSpy).toHaveBeenCalledWith("tick");
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.isRetryPass).toBe(true);
      expect(result.current.hasActiveFilters).toBe(true);
      expect(result.current.safeIndex).toBe(0);
      expect(result.current.revealed).toBe(false);
      expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-web"]);

      // Immediate 1-step Undo BEFORE triaging inside the retry pass exits retryCardIds back to null
      // and restores the prior backend-apis topic pass at card-web-2.
      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.isRetryPass).toBe(false);
      expect(result.current.retryCardIds).toBeNull();
      expect(result.current.selectedTopic).toBe("backend-apis");
      expect(result.current.isSessionComplete).toBe(false);
      expect(result.current.activeCard?.id).toBe("card-web-2");

      // Re-complete backend-apis pass and enter Retry missed again
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(true);
      act(() => {
        result.current.handleRetryMissed();
      });
      expect(result.current.isRetryPass).toBe(true);

      // Triage card-web -> switch filters -> Undo restores the retry pass cleanly
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(true);
      expect(result.current.actionableMissedCardIds).toEqual([]);

      // Calling handleRetryMissed when actionableMissedCardIds is empty is a safe no-op (no tick SFX)
      playSpy.mockClear();
      act(() => {
        result.current.handleRetryMissed();
      });
      expect(playSpy).not.toHaveBeenCalled();
      expect(result.current.isSessionComplete).toBe(true);

      act(() => {
        result.current.handleResetFilters();
      });
      expect(result.current.isRetryPass).toBe(false);
      expect(result.current.filteredCards).toHaveLength(6);

      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.isRetryPass).toBe(true);
      expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-web"]);
      expect(result.current.progress.masteredIds).not.toContain("card-web");

      // Unseen-queue pass with 2 missed cards -> Retry missed finds both even though they left unseen, and supports Shuffle pass
      act(() => {
        result.current.handleResetFilters();
      });
      act(() => {
        result.current.handleStatusFilter("unseen");
        result.current.handlePassSizeChange(5);
      });
      const unseenCount = result.current.filteredCards.length;
      expect(unseenCount).toBeGreaterThanOrEqual(2);
      // Mark first two unseen cards as review, rest mastered
      act(() => {
        result.current.handleMark("review");
      });
      act(() => {
        result.current.handleMark("review");
      });
      for (let i = 2; i < unseenCount; i++) {
        act(() => {
          result.current.handleMark("mastered");
        });
      }
      expect(result.current.isSessionComplete).toBe(true);
      expect(result.current.actionableMissedCardIds).toHaveLength(2);
      const expectedMissed = [...result.current.actionableMissedCardIds];

      act(() => {
        result.current.handleRetryMissed();
      });
      expect(result.current.passSize).toBe("all");
      expect(result.current.filteredCards).toHaveLength(2);
      expect(result.current.filteredCards.map((c) => c.id).sort()).toEqual(
        [...expectedMissed].sort(),
      );
      expect(result.current.canShuffle).toBe(true);
      act(() => {
        result.current.handleShufflePass();
      });
      expect(result.current.filteredCards.map((c) => c.id).sort()).toEqual(
        [...expectedMissed].sort(),
      );

      // In-retry Quick Search jump preserves isRetryPass; chained retry pass drills down from 2 -> 1 missed
      const secondRetryId = result.current.filteredCards[1]!.id;
      act(() => {
        result.current.handleJumpToCard(secondRetryId);
      });
      expect(result.current.isRetryPass).toBe(true);
      expect(result.current.activeCard?.id).toBe(secondRetryId);

      // Triage the 2-card retry pass (1 review, 1 mastered) -> actionableMissedCardIds narrows to 1
      act(() => {
        result.current.handleStep(-1);
      });
      const keptMissedId = result.current.activeCard!.id;
      act(() => {
        result.current.handleMark("review");
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      expect(result.current.isSessionComplete).toBe(true);
      expect(result.current.actionableMissedCardIds).toEqual([keptMissedId]);

      // Start chained Retry missed (1), then verify out-of-retry Quick Search jump & backup restore exit isRetryPass
      act(() => {
        result.current.handleRetryMissed();
      });
      expect(result.current.isRetryPass).toBe(true);
      expect(result.current.filteredCards.map((c) => c.id)).toEqual([
        keptMissedId,
      ]);

      const outOfRetryId =
        sixCards.find((c) => c.id !== keptMissedId)?.id ?? "card-cap-2";
      act(() => {
        result.current.handleJumpToCard(outOfRetryId);
      });
      expect(result.current.isRetryPass).toBe(false);
      expect(result.current.activeCard?.id).toBe(outOfRetryId);

      // Re-enter a 1-card retry pass via topic completion and confirm backup import clears isRetryPass
      act(() => {
        result.current.handleTopicChange("data-storage");
      });
      act(() => {
        result.current.handleMark("review");
      });
      act(() => {
        result.current.handleMark("mastered");
      });
      act(() => {
        result.current.handleRetryMissed();
      });
      expect(result.current.isRetryPass).toBe(true);

      const exportedBackup = result.current.handleExportBackup();
      act(() => {
        result.current.handleImportBackup(exportedBackup);
      });
      expect(result.current.isRetryPass).toBe(false);
      expect(result.current.filteredCards).toHaveLength(6);

      // Full unfiltered review queue pass with passSize === "all": suppresses duplicate Retry missed CTA
      act(() => {
        result.current.handleStudyReviewQueue();
      });
      const totalReview = result.current.filteredCards.length;
      for (let i = 0; i < totalReview; i++) {
        act(() => {
          result.current.handleMark("review");
        });
      }
      expect(result.current.isSessionComplete).toBe(true);
      expect(result.current.missedCardIds).toHaveLength(totalReview);
      expect(result.current.actionableMissedCardIds).toEqual([]);
    } finally {
      playSpy.mockRestore();
    }
  });

  it("supports Noted queue filter, active-card notedCount without inflating hasProgress, Shuffle, SessionSummary, Quick Search jumps, Undo clamping, and delete/blank-save index clamping & sprint locking", () => {
    const sevenCards = Array.from({ length: 7 }, (_, index) => ({
      ...TEST_CARDS[index % TEST_CARDS.length],
      id: `n-${index + 1}`,
      title: `Noted Card ${index + 1}`,
    }));
    const rawNotes = JSON.stringify({
      "n-1": "Note 1",
      "n-2": "Note 2",
      "n-3": "Note 3",
      "n-4": "Note 4",
      "n-5": "Note 5",
      "n-6": "Note 6",
      "stale-card": "Stale note ignored in count",
    });
    window.localStorage.setItem(NOTES_STORAGE_KEY, rawNotes);

    const { result } = renderHook(() => useConceptDeck(sevenCards));

    // Intersects active cards only (6 of 7), does not mutate storage, and keeps hasProgress false with zero progress.
    expect(result.current.notedCount).toBe(6);
    expect(result.current.hasProgress).toBe(false);
    expect(window.localStorage.getItem(NOTES_STORAGE_KEY)).toBe(rawNotes);

    // Filter to Noted -> 6 noted cards (n-7 excluded); toggle off returns to all 7; re-enable Noted.
    act(() => result.current.handleStatusFilter("noted"));
    expect(result.current.statusFilter).toBe("noted");
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "n-1",
      "n-2",
      "n-3",
      "n-4",
      "n-5",
      "n-6",
    ]);
    act(() => result.current.handleStatusFilter("noted"));
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.filteredCards).toHaveLength(7);

    // Enter Noted + 5-card sprint -> deleting a note locks sprintCardIds so n-6 does NOT refill the sprint!
    act(() => {
      result.current.handleStatusFilter("noted");
      result.current.handlePassSizeChange(5);
    });
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "n-1",
      "n-2",
      "n-3",
      "n-4",
      "n-5",
    ]);

    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(70);
    });
    act(() => {
      result.current.handleOpenNoteEditor();
    });
    expect(result.current.revealed).toBe(true);
    expect(result.current.isNoteEditorOpen).toBe(true);

    // Editing to a non-empty note keeps card revealed and in-sprint without locking or shrinking.
    act(() => result.current.handleSaveNote("Updated Note 1"));
    expect(result.current.revealed).toBe(true);
    expect(result.current.activeCardNote).toBe("Updated Note 1");
    expect(result.current.filteredCards).toHaveLength(5);

    // Deleting active card's note via handleDeleteNote locks sprint slice, shrinks to 4 cards, clamps index, resets view.
    act(() => result.current.handleDeleteNote());
    expect(result.current.notedCount).toBe(5);
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "n-2",
      "n-3",
      "n-4",
      "n-5",
    ]);
    expect(result.current.sprintCardIds).toEqual([
      "n-1",
      "n-2",
      "n-3",
      "n-4",
      "n-5",
    ]);
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.activeCard?.id).toBe("n-2");
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.isNoteEditorOpen).toBe(false);

    // Move to tail card (n-5, index 3), reveal, dirty dragX, and save blank whitespace -> deletes note, clamps 3 -> 2.
    act(() => result.current.handleStep(-1));
    expect(result.current.safeIndex).toBe(3);
    expect(result.current.activeCard?.id).toBe("n-5");
    act(() => {
      result.current.handleReveal();
      result.current.dragX.set(-55);
    });
    act(() => result.current.handleSaveNote("   "));
    expect(result.current.notedCount).toBe(4);
    expect(result.current.filteredCards.map((card) => card.id)).toEqual([
      "n-2",
      "n-3",
      "n-4",
    ]);
    expect(result.current.safeIndex).toBe(2);
    expect(result.current.activeCard?.id).toBe("n-4");
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);

    // Shuffle pass works inside Noted and preserves the locked sprint slice.
    act(() => result.current.handleShufflePass());
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.filteredCards).toHaveLength(3);
    expect(result.current.filteredCards.map((c) => c.id).sort()).toEqual([
      "n-2",
      "n-3",
      "n-4",
    ]);

    // Triage does NOT shrink the Noted queue; triaging all 3 cards completes with "deck-pass".
    act(() => result.current.handleMark("mastered"));
    expect(result.current.filteredCards).toHaveLength(3);
    act(() => result.current.handleMark("review"));
    act(() => result.current.handleMark("mastered"));
    expect(result.current.isSessionComplete).toBe(true);
    expect(result.current.sessionSummary).toEqual({
      masteredCount: 2,
      reviewCount: 1,
      totalTriaged: 3,
      reason: "deck-pass",
    });

    // Undo from completed Noted sprint restores index 2 and keeps live notes intact.
    act(() => result.current.handleUndo());
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.statusFilter).toBe("noted");
    expect(result.current.safeIndex).toBe(2);
    expect(result.current.notedCount).toBe(4);

    // Quick Search jump to another noted card in the current sprint keeps Noted filter; jumping to unnoted n-7 resets filters.
    const inSprintId = result.current.filteredCards[0].id;
    act(() => result.current.handleJumpToCard(inSprintId));
    expect(result.current.statusFilter).toBe("noted");
    expect(result.current.activeCard?.id).toBe(inSprintId);

    act(() => result.current.handleJumpToCard("n-7"));
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.passSize).toBe("all");
    expect(result.current.activeCard?.id).toBe("n-7");

    // Re-enter Noted, delete remaining notes until empty -> clamps to 0 with activeCard undefined and revealed false.
    act(() => result.current.handleStatusFilter("noted"));
    expect(result.current.filteredCards).toHaveLength(4);
    for (let i = 0; i < 4; i += 1) {
      act(() => result.current.handleReveal());
      act(() => result.current.handleDeleteNote());
    }
    expect(result.current.notedCount).toBe(0);
    expect(result.current.filteredCards).toHaveLength(0);
    expect(result.current.activeCard).toBeUndefined();
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.revealed).toBe(false);
  });

  it("toggles and persists Blind recall via localStorage without being cleared by filter or progress resets", () => {
    const playSpy = vi.spyOn(sfxModule, "playSound");
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    expect(result.current.blindRecall).toBe(false);

    act(() => result.current.handleToggleBlindRecall());
    expect(result.current.blindRecall).toBe(true);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "enabled",
    );
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Blind recall is a study-mode preference, so filter and progress resets preserve it.
    act(() => result.current.handleTopicChange("backend-apis"));
    act(() => result.current.handleResetFilters());
    expect(result.current.blindRecall).toBe(true);

    act(() => result.current.handleBookmark());
    act(() => result.current.handleResetProgress());
    expect(result.current.blindRecall).toBe(true);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "enabled",
    );

    // Backup imports restore progress/streak without overriding the local Blind recall study preference.
    const backupJson = serializeProgressBackup(
      {
        masteredIds: [TEST_CARDS[0].id],
        reviewIds: [],
        bookmarkedIds: [],
      },
      {
        lastActiveDate: getLocalDateString(),
        todayCount: 1,
        streakDays: 1,
      },
    );
    act(() => {
      const parsed = result.current.handleImportBackup(backupJson);
      expect(parsed.ok).toBe(true);
    });
    expect(result.current.blindRecall).toBe(true);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "enabled",
    );

    act(() => result.current.handleToggleBlindRecall());
    expect(result.current.blindRecall).toBe(false);
    expect(window.localStorage.getItem(BLIND_RECALL_STORAGE_KEY)).toBe(
      "disabled",
    );

    playSpy.mockRestore();
  });

  it("resolves valid ?card=<id> deep-links silently against priority order and yields cleanly to later navigation", () => {
    const cards = [...TEST_CARDS, CAP_CARD];
    const playSpy = vi.spyOn(sfxModule, "playSound");

    // Pre-populate mastered progress for card-web so priority order is [card-db, card-cap, card-web].
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: [TEST_CARDS[0].id],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.history.replaceState({}, "", `/?card=${TEST_CARDS[0].id}`);

    const { result, unmount } = renderHook(() => useConceptDeck(cards));

    // Opens silently on the deep-linked mastered card at its priority-ordered index (2) without audio or focus theft.
    expect(result.current.activeCard?.id).toBe(TEST_CARDS[0].id);
    expect(result.current.safeIndex).toBe(2);
    expect(result.current.revealed).toBe(false);
    expect(result.current.revealFocusSignal).toBe(0);
    expect(playSpy).not.toHaveBeenCalled();

    // Stepping backward moves off the deep-linked card and is never overwritten by the URL query param.
    act(() => result.current.handleStep(-1));
    expect(result.current.activeCard?.id).toBe(CAP_CARD.id);
    expect(result.current.safeIndex).toBe(1);

    // Filtering and resetting returns to priority index 0 (unseen card-db) rather than snapping back to ?card=card-web.
    act(() => result.current.handleTopicChange("distributed-systems"));
    expect(result.current.activeCard?.id).toBe(CAP_CARD.id);
    act(() => result.current.handleResetFilters());
    expect(result.current.activeCard?.id).toBe(TEST_CARDS[1].id);
    expect(result.current.safeIndex).toBe(0);

    unmount();

    // Direct triage + Undo and QuickSearch jump from a URL-encoded deep-linked card never snap back to ?card=<id>.
    const encodedCards = [
      ...cards,
      { ...CAP_CARD, id: "cap/theorem?v=1", title: "Encoded CAP" },
    ];
    window.history.replaceState({}, "", "/?card=cap%2Ftheorem%3Fv%3D1");
    const { result: directResult, unmount: unmountDirect } = renderHook(() =>
      useConceptDeck(encodedCards),
    );
    expect(directResult.current.activeCard?.id).toBe("cap/theorem?v=1");
    act(() => directResult.current.handleReveal());
    act(() => directResult.current.handleMark("mastered"));
    // Priority order is [card-db, card-cap, cap/theorem?v=1, card-web], so +1 advances from index 2 to card-web.
    expect(directResult.current.activeCard?.id).toBe(TEST_CARDS[0].id);
    act(() => directResult.current.handleUndo());
    expect(directResult.current.activeCard?.id).toBe("cap/theorem?v=1");
    act(() => directResult.current.handleJumpToCard(CAP_CARD.id));
    expect(directResult.current.activeCard?.id).toBe(CAP_CARD.id);
    unmountDirect();

    // Unknown or blank ?card params fall back cleanly to default priority index 0.
    window.history.replaceState({}, "", "/?card=unknown-concept");
    const { result: unknownResult, unmount: unmountUnknown } = renderHook(() =>
      useConceptDeck(cards),
    );
    expect(unknownResult.current.activeCard?.id).toBe(TEST_CARDS[1].id);
    expect(unknownResult.current.safeIndex).toBe(0);
    unmountUnknown();

    window.history.replaceState({}, "", "/?card=");
    const { result: blankResult, unmount: unmountBlank } = renderHook(() =>
      useConceptDeck(cards),
    );
    expect(blankResult.current.activeCard?.id).toBe(TEST_CARDS[1].id);
    expect(blankResult.current.safeIndex).toBe(0);
    unmountBlank();

    playSpy.mockRestore();
  });

  it("persists configurable daily goal targets and updates dailyStreak live without mutating streak history or clearing on resets/backups", () => {
    const playSpy = vi.spyOn(sfxModule, "playSound");
    const today = getLocalDateString();
    const initialStreak = {
      lastActiveDate: today,
      todayCount: 3,
      streakDays: 4,
    };
    const serializedStreak = JSON.stringify(initialStreak);
    window.localStorage.setItem(STREAK_STORAGE_KEY, serializedStreak);

    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    expect(result.current.dailyGoal).toBe(5);
    expect(result.current.dailyStreak).toEqual({
      todayCount: 3,
      goalCards: 5,
      streakDays: 4,
      isGoalComplete: false,
      studiedToday: true,
    });
    expect(result.current.hasActiveFilters).toBe(false);
    expect(result.current.hasProgress).toBe(false);

    // Lowering the daily goal to 3 completes today's goal immediately with "tick" SFX and without touching flick.streak.v1.
    act(() => result.current.handleDailyGoalChange(3));
    expect(result.current.dailyGoal).toBe(3);
    expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("3");
    expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(
      serializedStreak,
    );
    expect(result.current.dailyStreak).toEqual({
      todayCount: 3,
      goalCards: 3,
      streakDays: 4,
      isGoalComplete: true,
      studiedToday: true,
    });
    expect(result.current.hasActiveFilters).toBe(false);
    expect(result.current.hasProgress).toBe(false);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledWith("tick");

    // Clicking the already active target is a no-op with no extra SFX.
    act(() => result.current.handleDailyGoalChange(3));
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Raising the target to 10 flips isGoalComplete back to false while preserving streak history.
    act(() => result.current.handleDailyGoalChange(10));
    expect(result.current.dailyGoal).toBe(10);
    expect(result.current.dailyStreak).toEqual({
      todayCount: 3,
      goalCards: 10,
      streakDays: 4,
      isGoalComplete: false,
      studiedToday: true,
    });
    expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBe(
      serializedStreak,
    );
    expect(playSpy).toHaveBeenCalledTimes(2);

    // Filter reset, progress reset, and backup import all preserve flick.daily-goal.v1.
    act(() => result.current.handleTopicChange("backend-apis"));
    act(() => result.current.handleResetFilters());
    expect(result.current.dailyGoal).toBe(10);

    act(() => result.current.handleBookmark());
    act(() => result.current.handleResetProgress());
    expect(result.current.dailyGoal).toBe(10);
    expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("10");

    const backupJson = serializeProgressBackup(
      {
        masteredIds: [TEST_CARDS[0].id],
        reviewIds: [],
        bookmarkedIds: [],
      },
      {
        lastActiveDate: today,
        todayCount: 10,
        streakDays: 5,
      },
    );
    act(() => {
      const parsed = result.current.handleImportBackup(backupJson);
      expect(parsed.ok).toBe(true);
    });
    expect(result.current.dailyGoal).toBe(10);
    expect(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY)).toBe("10");
    expect(result.current.dailyStreak).toEqual({
      todayCount: 10,
      goalCards: 10,
      streakDays: 5,
      isGoalComplete: true,
      studiedToday: true,
    });

    playSpy.mockRestore();
  });

  it("recomputes custom daily goal completion accurately across triage and 1-step Undo", () => {
    const today = getLocalDateString();
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "3");
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: today,
        todayCount: 2,
        streakDays: 2,
      }),
    );

    const { result } = renderHook(() =>
      useConceptDeck([...TEST_CARDS, CAP_CARD]),
    );

    expect(result.current.dailyGoal).toBe(3);
    expect(result.current.dailyStreak).toEqual({
      todayCount: 2,
      goalCards: 3,
      streakDays: 2,
      isGoalComplete: false,
      studiedToday: true,
    });

    // Triaging one card completes the 3-card goal (2 -> 3).
    act(() => result.current.handleReveal());
    act(() => result.current.handleMark("mastered"));
    expect(result.current.dailyStreak).toEqual({
      todayCount: 3,
      goalCards: 3,
      streakDays: 2,
      isGoalComplete: true,
      studiedToday: true,
    });

    // 1-step Undo restores todayCount (3 -> 2) while keeping the custom 3-card goal intact.
    act(() => result.current.handleUndo());
    expect(result.current.dailyGoal).toBe(3);
    expect(result.current.dailyStreak).toEqual({
      todayCount: 2,
      goalCards: 3,
      streakDays: 2,
      isGoalComplete: false,
      studiedToday: true,
    });
  });

  it("promotes due mastered cards ahead of unseen, advances intervals on Got it, clears on Review again, restores on Undo, and clears SRS on Reset progress while preserving preferences", () => {
    const today = getLocalDateString();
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
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "10");
    window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    const { result } = renderHook(() =>
      useConceptDeck([...TEST_CARDS, CAP_CARD]),
    );

    // Due mastered card ("card-cap") is promoted ahead of unseen cards ("card-web", "card-db").
    expect(result.current.dueCount).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.isDue).toBe(true);
    expect(result.current.nextMasteryIntervalDays).toBe(3);

    // handleStudyDueQueue resets topic/difficulty narrowing and lands directly on the due queue.
    act(() => result.current.handleTopicChange("backend-apis"));
    act(() => result.current.handleDifficultyChange("beginner"));
    act(() => result.current.handleStudyDueQueue());
    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.statusFilter).toBe("due");
    expect(result.current.filteredCards.map((c) => c.id)).toEqual(["card-cap"]);
    act(() => result.current.handleReveal());
    act(() => result.current.handleMark("mastered"));

    expect(result.current.sessionSummary?.reason).toBe("due-cleared");
    expect(result.current.dueCount).toBe(0);
    expect(result.current.srs["card-cap"]?.step).toBe(1);
    expect(result.current.srs["card-cap"]?.lastReviewedDate).toBe(today);

    // 1-step Undo restores previousSrs, dueCount, and active card inside Due queue.
    act(() => result.current.handleUndo());
    expect(result.current.isSessionComplete).toBe(false);
    expect(result.current.statusFilter).toBe("due");
    expect(result.current.dueCount).toBe(1);
    expect(result.current.srs["card-cap"]?.step).toBe(0);
    expect(result.current.srs["card-cap"]?.nextReviewDate).toBe("2020-01-01");

    // Marking Review again removes the SRS entry and moves the card into Needs review.
    act(() => result.current.handleMark("review"));
    expect(result.current.srs["card-cap"]).toBeUndefined();
    expect(result.current.dueCount).toBe(0);
    expect(result.current.reviewCount).toBe(1);

    // Reset filters preserves SRS; Reset progress clears flick.srs.v1 while preserving preferences.
    act(() => result.current.handleResetFilters());
    act(() => result.current.handleReveal());
    act(() => result.current.handleMark("mastered"));
    expect(result.current.srs["card-cap"]?.step).toBe(0);
    act(() => result.current.handleResetFilters());
    expect(result.current.srs["card-cap"]?.step).toBe(0);

    act(() => result.current.handleResetProgress());
    expect(result.current.srs).toEqual({});
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(result.current.blindRecall).toBe(true);
    expect(result.current.dailyGoal).toBe(10);
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("clears stale flick.srs.v1 schedules on valid backup import while preserving SRS on failed imports", () => {
    const today = getLocalDateString();
    const initialSrs = {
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
    };
    const serializedSrs = JSON.stringify(initialSrs);
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-cap", "card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(SRS_STORAGE_KEY, serializedSrs);
    window.localStorage.setItem(BLIND_RECALL_STORAGE_KEY, "enabled");
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, "10");
    window.localStorage.setItem(
      NOTES_STORAGE_KEY,
      JSON.stringify({ "card-cap": "Keep this note" }),
    );
    window.localStorage.setItem(SOUND_STORAGE_KEY, "muted");
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    const { result } = renderHook(() =>
      useConceptDeck([...TEST_CARDS, CAP_CARD]),
    );

    // Pre-import state has overdue card-cap promoted first with step 2 -> 14d next interval.
    expect(result.current.dueCount).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.isDue).toBe(true);
    expect(result.current.nextMasteryIntervalDays).toBe(14);
    expect(result.current.srs).toEqual(initialSrs);

    // Malformed JSON, unsupported version, and schema-invalid backups preserve flick.srs.v1.
    const invalidPayloads = [
      "{bad-json",
      JSON.stringify({
        version: 99,
        exportedAt: "2026-04-15T12:00:00.000Z",
        progress: { masteredIds: [], reviewIds: [], bookmarkedIds: [] },
        streak: { lastActiveDate: null, todayCount: 0, streakDays: 0 },
      }),
      JSON.stringify({
        version: 1,
        exportedAt: "not-a-timestamp",
        progress: { masteredIds: "bad" },
        streak: {},
      }),
    ];
    for (const payload of invalidPayloads) {
      act(() => {
        const res = result.current.handleImportBackup(payload);
        expect(res.ok).toBe(false);
      });
      expect(result.current.srs).toEqual(initialSrs);
      expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe(serializedSrs);
      expect(result.current.dueCount).toBe(1);
      expect(result.current.isDue).toBe(true);
      expect(result.current.nextMasteryIntervalDays).toBe(14);
    }

    // Valid backup import clears stale SRS schedules atomically alongside progress and streak.
    const validBackup = serializeProgressBackup(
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
    act(() => {
      const res = result.current.handleImportBackup(validBackup);
      expect(res.ok).toBe(true);
    });

    expect(result.current.srs).toEqual(EMPTY_SRS);
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(result.current.dueCount).toBe(0);
    expect(result.current.isDue).toBe(false);
    // Priority order reflects restored review -> unseen -> mastered without stale due promotion.
    expect(result.current.filteredCards.map((c) => c.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);
    expect(result.current.activeCard?.id).toBe("card-web");

    // Restored mastered card-cap starts cleanly at 1d instead of inheriting pre-import step 2 (14d).
    act(() => result.current.handleJumpToCard("card-cap"));
    expect(result.current.activeCard?.id).toBe("card-cap");
    expect(result.current.isDue).toBe(false);
    expect(result.current.nextMasteryIntervalDays).toBe(1);

    // Unrelated study preferences and notes remain intact.
    expect(result.current.blindRecall).toBe(true);
    expect(result.current.dailyGoal).toBe(10);
    expect(result.current.notes).toEqual({ "card-cap": "Keep this note" });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
  });

  it("defaults useDeckBackup resetSrs to clearing flick.srs.v1 when omitted", () => {
    const today = getLocalDateString();
    const seededSrs = {
      "card-web": {
        step: 1,
        nextReviewDate: "2020-01-01",
        lastReviewedDate: "2019-12-29",
      },
    };
    window.localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(seededSrs));

    const restoreStreak = vi.fn();
    const onRestored = vi.fn();
    const { result } = renderHook(() =>
      useDeckBackup({
        cards: TEST_CARDS,
        restoreStreak,
        onRestored,
      }),
    );

    const backupJson = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: today, todayCount: 1, streakDays: 1 },
      "2026-04-15T12:00:00.000Z",
    );
    act(() => {
      const res = result.current.handleImportBackup(backupJson);
      expect(res.ok).toBe(true);
    });

    expect(getSrsSnapshot()).toEqual(EMPTY_SRS);
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(restoreStreak).toHaveBeenCalledTimes(1);
    expect(onRestored).toHaveBeenCalledTimes(1);
  });

  it("clears undoSnapshot and Due queue view on valid backup import so Undo cannot resurrect pre-import SRS", () => {
    const today = getLocalDateString();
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
          step: 1,
          nextReviewDate: "2020-01-01",
          lastReviewedDate: "2019-12-29",
        },
      }),
    );

    const { result } = renderHook(() =>
      useConceptDeck([...TEST_CARDS, CAP_CARD]),
    );

    // Activate Due queue and triage a card so undoSnapshot holds pre-import SRS.
    act(() => result.current.handleStatusFilter("due"));
    expect(result.current.statusFilter).toBe("due");
    expect(result.current.dueCount).toBe(1);
    expect(result.current.activeCard?.id).toBe("card-cap");

    act(() => result.current.handleReveal());
    act(() => result.current.handleMark("mastered"));
    expect(result.current.undoSnapshot).not.toBeNull();
    expect(result.current.srs["card-cap"]?.step).toBe(2);

    const validBackup = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: today, todayCount: 1, streakDays: 1 },
      "2026-04-15T12:00:00.000Z",
    );
    act(() => {
      const res = result.current.handleImportBackup(validBackup);
      expect(res.ok).toBe(true);
    });

    expect(result.current.undoSnapshot).toBeNull();
    expect(result.current.srs).toEqual(EMPTY_SRS);
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(result.current.dueCount).toBe(0);
    expect(result.current.filteredCards).toEqual([]);

    // Undo after backup import is a no-op and does not resurrect stale SRS or progress.
    act(() => result.current.handleUndo());
    expect(result.current.srs).toEqual(EMPTY_SRS);
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(result.current.progress).toEqual({
      masteredIds: ["card-web"],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });
});
