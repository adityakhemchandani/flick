import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import { useConceptDeck } from "@/components/deck/useConceptDeck";
import { resetProgressCache } from "@/lib/progress/storage";

describe("useConceptDeck", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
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

  it("resets all filters, index, revealed state, and dragX via handleResetFilters", () => {
    const { result } = renderHook(() => useConceptDeck(TEST_CARDS));

    // Advance, reveal, dirty dragX, and apply topic + difficulty + status filters
    act(() => {
      result.current.handleStep(1);
      result.current.handleReveal();
      result.current.dragX.set(75);
      result.current.handleTopicChange("data-storage");
      result.current.handleDifficultyChange("advanced");
      result.current.handleStatusFilter("bookmarked");
    });
    expect(result.current.filteredCards).toHaveLength(0);
    expect(result.current.activeCard).toBeUndefined();

    // Dirty dragX again while in empty state to ensure handleResetFilters clears it
    act(() => {
      result.current.dragX.set(-90);
      result.current.handleResetFilters();
    });

    expect(result.current.selectedTopic).toBe("all");
    expect(result.current.selectedDifficulty).toBe("all");
    expect(result.current.statusFilter).toBe("all");
    expect(result.current.safeIndex).toBe(0);
    expect(result.current.revealed).toBe(false);
    expect(result.current.dragX.get()).toBe(0);
    expect(result.current.filteredCards).toHaveLength(TEST_CARDS.length);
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

      act(() => {
        result.current.handleUndo();
      });
      expect(result.current.progress.masteredIds).toEqual([]);
      expect(result.current.progress.bookmarkedIds).toEqual(["card-web"]);
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, "localStorage", originalDescriptor);
      }
      warnSpy.mockRestore();
    }
  });
});
