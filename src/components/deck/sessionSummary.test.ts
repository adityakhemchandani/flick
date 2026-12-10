import { describe, expect, it } from "vitest";
import { TEST_CARDS } from "./testFixtures";
import {
  buildSessionSummary,
  hasCompletedDeckPass,
  resolveSessionTriageTransition,
} from "./sessionSummary";

describe("sessionSummary helpers", () => {
  it("detects when every card in the deck has been triaged", () => {
    expect(hasCompletedDeckPass([], {})).toBe(false);
    expect(hasCompletedDeckPass(TEST_CARDS, { "card-web": "mastered" })).toBe(
      false,
    );
    expect(
      hasCompletedDeckPass(TEST_CARDS, {
        "card-web": "mastered",
        "card-db": "review",
      }),
    ).toBe(true);
  });

  it("computes deck-pass and review-cleared transitions accurately", () => {
    const firstPass = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "all",
      "mastered",
      {},
    );
    expect(firstPass.completeReason).toBeNull();
    expect(firstPass.nextSessionTriage).toEqual({ "card-web": "mastered" });

    const completedPass = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "all",
      "review",
      firstPass.nextSessionTriage,
    );
    expect(completedPass.completeReason).toBe("deck-pass");
    expect(completedPass.nextSessionTriage).toEqual({
      "card-web": "mastered",
      "card-db": "review",
    });

    const clearedReview = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "review",
      "mastered",
      {},
    );
    expect(clearedReview.completeReason).toBe("review-cleared");
    expect(clearedReview.removedFromQueue).toBe(true);
    expect(clearedReview.nextIndexAfterRemoval).toBe(0);

    // Review queue with 2 cards: card 1 marked review, then card 2 mastered -> pass complete
    const reviewPassComplete = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "review",
      "mastered",
      { "card-web": "review" },
    );
    expect(reviewPassComplete.completeReason).toBe("deck-pass");
    expect(reviewPassComplete.removedFromQueue).toBe(true);
    expect(reviewPassComplete.nextIndexAfterRemoval).toBe(0);

    // Review queue with 2 untriaged cards: mastering tail index clamps nextIndexAfterRemoval without completing
    const partialReviewMaster = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "review",
      "mastered",
      {},
    );
    expect(partialReviewMaster.completeReason).toBeNull();
    expect(partialReviewMaster.removedFromQueue).toBe(true);
    expect(partialReviewMaster.nextIndexAfterRemoval).toBe(0);
  });

  it("removes triaged cards from the unseen queue on both mastered and review marks and completes with unseen-cleared", () => {
    // Unseen queue with 2 cards: triaging index 0 as review keeps index 0 so card 2 is not skipped
    const unseenReviewFirst = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "unseen",
      "review",
      {},
    );
    expect(unseenReviewFirst.completeReason).toBeNull();
    expect(unseenReviewFirst.removedFromQueue).toBe(true);
    expect(unseenReviewFirst.nextIndexAfterRemoval).toBe(0);
    expect(unseenReviewFirst.nextSessionTriage).toEqual({
      "card-web": "review",
    });

    // Unseen queue with 2 cards: triaging tail index 1 as mastered clamps index back to 0
    const unseenMasterTail = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "unseen",
      "mastered",
      {},
    );
    expect(unseenMasterTail.completeReason).toBeNull();
    expect(unseenMasterTail.removedFromQueue).toBe(true);
    expect(unseenMasterTail.nextIndexAfterRemoval).toBe(0);

    // Clearing the final unseen card via either mastered or review completes with "unseen-cleared"
    const clearedUnseenMaster = resolveSessionTriageTransition(
      [TEST_CARDS[1]],
      "card-db",
      0,
      "unseen",
      "mastered",
      unseenReviewFirst.nextSessionTriage,
    );
    expect(clearedUnseenMaster.completeReason).toBe("unseen-cleared");
    expect(clearedUnseenMaster.removedFromQueue).toBe(true);
    expect(clearedUnseenMaster.nextIndexAfterRemoval).toBe(0);
    expect(
      buildSessionSummary(
        clearedUnseenMaster.nextSessionTriage,
        "unseen-cleared",
      ),
    ).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "unseen-cleared",
    });

    const clearedUnseenReview = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "unseen",
      "review",
      {},
    );
    expect(clearedUnseenReview.completeReason).toBe("unseen-cleared");
    expect(clearedUnseenReview.removedFromQueue).toBe(true);
    expect(clearedUnseenReview.nextIndexAfterRemoval).toBe(0);
  });

  it("overwrites outcome when re-triaging the same card without double-counting", () => {
    const first = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "all",
      "review",
      {},
    );
    const retriaged = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "all",
      "mastered",
      first.nextSessionTriage,
    );
    expect(retriaged.completeReason).toBeNull();
    expect(buildSessionSummary(retriaged.nextSessionTriage, "deck-pass")).toEqual(
      {
        masteredCount: 1,
        reviewCount: 0,
        totalTriaged: 1,
        reason: "deck-pass",
      },
    );
  });

  it("aggregates mastered, review, and total triaged counts", () => {
    expect(
      buildSessionSummary(
        { "card-web": "mastered", "card-db": "review", "card-cap": "mastered" },
        "deck-pass",
      ),
    ).toEqual({
      masteredCount: 2,
      reviewCount: 1,
      totalTriaged: 3,
      reason: "deck-pass",
    });
  });
});
