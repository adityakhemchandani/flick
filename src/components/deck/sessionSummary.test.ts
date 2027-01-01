import { describe, expect, it } from "vitest";
import { CAP_CARD, TEST_CARDS } from "./testFixtures";
import {
  buildSessionSummary,
  extractMissedCardIds,
  hasCompletedDeckPass,
  resolveSessionTriageTransition,
  shouldShowRetryMissed,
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

  it("keeps mastered cards on mastered mark, removes them on review mark, and completes with mastered-cleared", () => {
    // Mastered queue with 2 cards: confirming "mastered" keeps the card in queue without removal
    const confirmedMastered = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "mastered",
      "mastered",
      {},
    );
    expect(confirmedMastered.completeReason).toBeNull();
    expect(confirmedMastered.removedFromQueue).toBe(false);
    expect(confirmedMastered.nextSessionTriage).toEqual({
      "card-web": "mastered",
    });

    // Marking tail card "review" after confirming card 1 completes the remaining pass as "deck-pass"
    const masteredPassComplete = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "mastered",
      "review",
      confirmedMastered.nextSessionTriage,
    );
    expect(masteredPassComplete.completeReason).toBe("deck-pass");
    expect(masteredPassComplete.removedFromQueue).toBe(true);
    expect(masteredPassComplete.nextIndexAfterRemoval).toBe(0);

    // Mastered queue with 2 untriaged cards: marking index 0 "review" removes it and keeps index 0
    const midQueueDemote = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "mastered",
      "review",
      {},
    );
    expect(midQueueDemote.completeReason).toBeNull();
    expect(midQueueDemote.removedFromQueue).toBe(true);
    expect(midQueueDemote.nextIndexAfterRemoval).toBe(0);

    // Marking tail index 1 "review" clamps nextIndexAfterRemoval back to 0
    const tailDemote = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "mastered",
      "review",
      {},
    );
    expect(tailDemote.completeReason).toBeNull();
    expect(tailDemote.removedFromQueue).toBe(true);
    expect(tailDemote.nextIndexAfterRemoval).toBe(0);

    // Clearing the final mastered card completes with "mastered-cleared"
    const clearedMastered = resolveSessionTriageTransition(
      [TEST_CARDS[1]],
      "card-db",
      0,
      "mastered",
      "review",
      midQueueDemote.nextSessionTriage,
    );
    expect(clearedMastered.completeReason).toBe("mastered-cleared");
    expect(clearedMastered.removedFromQueue).toBe(true);
    expect(clearedMastered.nextIndexAfterRemoval).toBe(0);
    expect(
      buildSessionSummary(clearedMastered.nextSessionTriage, "mastered-cleared"),
    ).toEqual({
      masteredCount: 0,
      reviewCount: 2,
      totalTriaged: 2,
      reason: "mastered-cleared",
    });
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

  it("completes queue-isolating sprints with 'deck-pass' when additional cards remain outside the sprint", () => {
    const unseenSprintDone = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "unseen",
      "mastered",
      { "prior-card": "mastered" },
      true,
    );
    expect(unseenSprintDone.completeReason).toBe("deck-pass");
    expect(unseenSprintDone.removedFromQueue).toBe(true);
    expect(unseenSprintDone.nextIndexAfterRemoval).toBe(0);

    const reviewSprintDone = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "review",
      "mastered",
      {},
      true,
    );
    expect(reviewSprintDone.completeReason).toBe("deck-pass");

    const masteredSprintDone = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "mastered",
      "review",
      {},
      true,
    );
    expect(masteredSprintDone.completeReason).toBe("deck-pass");

    const dueSprintDone = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "due",
      "mastered",
      {},
      true,
    );
    expect(dueSprintDone.completeReason).toBe("deck-pass");
    expect(dueSprintDone.removedFromQueue).toBe(true);
  });

  it("removes cards on both mastered and review triage inside statusFilter 'due' and emits 'due-cleared' on the final card", () => {
    const midMaster = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "due",
      "mastered",
      {},
    );
    expect(midMaster.removedFromQueue).toBe(true);
    expect(midMaster.nextIndexAfterRemoval).toBe(0);
    expect(midMaster.completeReason).toBeNull();

    const clearedByReview = resolveSessionTriageTransition(
      [TEST_CARDS[1]],
      "card-db",
      0,
      "due",
      "review",
      midMaster.nextSessionTriage,
    );
    expect(clearedByReview.removedFromQueue).toBe(true);
    expect(clearedByReview.nextIndexAfterRemoval).toBe(0);
    expect(clearedByReview.completeReason).toBe("due-cleared");

    const clearedByMaster = resolveSessionTriageTransition(
      [TEST_CARDS[0]],
      "card-web",
      0,
      "due",
      "mastered",
      {},
    );
    expect(clearedByMaster.completeReason).toBe("due-cleared");
  });

  it("does not shrink the noted queue on triage and completes normally with 'deck-pass'", () => {
    const first = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-web",
      0,
      "noted",
      "mastered",
      {},
    );
    expect(first.removedFromQueue).toBe(false);
    expect(first.completeReason).toBeNull();

    const second = resolveSessionTriageTransition(
      TEST_CARDS,
      "card-db",
      1,
      "noted",
      "review",
      first.nextSessionTriage,
    );
    expect(second.removedFromQueue).toBe(false);
    expect(second.completeReason).toBe("deck-pass");
    expect(buildSessionSummary(second.nextSessionTriage, "deck-pass")).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      totalTriaged: 2,
      reason: "deck-pass",
    });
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

  it("extracts active missed card IDs from sessionTriage while ignoring mastered and stale entries", () => {
    expect(
      extractMissedCardIds(
        {
          "card-web": "mastered",
          "card-db": "review",
          "stale-card": "review",
          "card-cap": "review",
        },
        [...TEST_CARDS, CAP_CARD],
      ),
    ).toEqual(["card-db", "card-cap"]);

    expect(extractMissedCardIds({}, TEST_CARDS)).toEqual([]);
  });

  it("suppresses Retry missed when empty or redundant with full unfiltered Study review queue", () => {
    // 0 missed cards -> hidden
    expect(
      shouldShowRetryMissed({
        missedCardIds: [],
        reviewQueueCount: 2,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "all",
        passSize: "all",
        isRetryPass: false,
      }),
    ).toBe(false);

    // Already studying full unfiltered review queue with passSize === "all" -> redundant with Study review queue
    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-web", "card-db"],
        reviewQueueCount: 2,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "review",
        passSize: "all",
        isRetryPass: false,
      }),
    ).toBe(false);

    // Review queue inside a 5-card sprint -> NOT redundant (only 2 missed out of larger sprint/queue)
    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-web", "card-db"],
        reviewQueueCount: 2,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "review",
        passSize: 5,
        isRetryPass: false,
      }),
    ).toBe(true);

    // Review queue narrowed by topic or difficulty -> NOT redundant
    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-web"],
        reviewQueueCount: 1,
        selectedTopic: "backend-apis",
        selectedDifficulty: "all",
        statusFilter: "review",
        passSize: "all",
        isRetryPass: false,
      }),
    ).toBe(true);

    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-cap"],
        reviewQueueCount: 1,
        selectedTopic: "all",
        selectedDifficulty: "advanced",
        statusFilter: "review",
        passSize: "all",
        isRetryPass: false,
      }),
    ).toBe(true);

    // Standard pass, unseen pass, or active retry pass with missed cards -> shown
    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-web"],
        reviewQueueCount: 1,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "all",
        passSize: "all",
        isRetryPass: false,
      }),
    ).toBe(true);

    expect(
      shouldShowRetryMissed({
        missedCardIds: ["card-web"],
        reviewQueueCount: 1,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "all",
        passSize: "all",
        isRetryPass: true,
      }),
    ).toBe(true);
  });
});
