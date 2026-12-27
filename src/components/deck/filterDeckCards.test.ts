import { describe, expect, it } from "vitest";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import type { NotesMap } from "@/lib/notes/storage";
import type { ProgressState } from "@/lib/progress/storage";
import {
  computeProgressCounts,
  filterDeckCards,
  findWeakestTopic,
  hasCardNote,
  resolveDeckJump,
  resolveRestoredUndo,
} from "./filterDeckCards";

const ALL_CARDS = [...TEST_CARDS, CAP_CARD];

const EMPTY_PROGRESS: ProgressState = {
  masteredIds: [],
  reviewIds: [],
  bookmarkedIds: [],
};

describe("filterDeckCards", () => {
  it("returns all cards when topic, difficulty, and status filters are 'all'", () => {
    const result = filterDeckCards(ALL_CARDS, {
      selectedTopic: "all",
      selectedDifficulty: "all",
      statusFilter: "all",
      progress: EMPTY_PROGRESS,
    });

    expect(result.map((card) => card.id)).toEqual([
      "card-web",
      "card-db",
      "card-cap",
    ]);
  });

  it("filters by topic and difficulty independently and in combination", () => {
    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "data-storage",
        selectedDifficulty: "all",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }).map((card) => card.id),
    ).toEqual(["card-db"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "advanced",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "backend-apis",
        selectedDifficulty: "advanced",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }),
    ).toEqual([]);
  });

  it("filters by review and bookmarked queues combined with topic/difficulty", () => {
    const progress: ProgressState = {
      masteredIds: ["card-web"],
      reviewIds: ["card-db", "card-cap"],
      bookmarkedIds: ["card-web", "card-cap"],
    };

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "review",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-db", "card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "distributed-systems",
        selectedDifficulty: "advanced",
        statusFilter: "bookmarked",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);
  });

  it("filters by unseen queue (neither mastered nor review), including bookmarked-only cards, combined with topic/difficulty", () => {
    const progress: ProgressState = {
      masteredIds: ["card-web"],
      reviewIds: [],
      bookmarkedIds: ["card-db"],
    };

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "unseen",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-db", "card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "distributed-systems",
        selectedDifficulty: "advanced",
        statusFilter: "unseen",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "unseen",
        progress: {
          masteredIds: ["card-web", "card-db"],
          reviewIds: ["card-cap"],
          bookmarkedIds: ["card-db"],
        },
      }),
    ).toEqual([]);
  });

  it("filters by mastered queue combined with topic and difficulty", () => {
    const progress: ProgressState = {
      masteredIds: ["card-web", "card-cap"],
      reviewIds: ["card-db"],
      bookmarkedIds: ["card-db"],
    };

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "mastered",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-web", "card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "distributed-systems",
        selectedDifficulty: "advanced",
        statusFilter: "mastered",
        progress,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "data-storage",
        selectedDifficulty: "all",
        statusFilter: "mastered",
        progress,
      }),
    ).toEqual([]);
  });

  it("filters by noted queue combined with topic/difficulty and ignores blank, stale, or inherited prototype keys", () => {
    const notes: NotesMap = {
      "card-web": "Retry-safe PUT semantics",
      "card-db": "   \n\t  ",
      "card-cap": "Partition forces C vs A choice",
      "stale-card": "Orphan note",
    };

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "noted",
        progress: EMPTY_PROGRESS,
        notes,
      }).map((card) => card.id),
    ).toEqual(["card-web", "card-cap"]);

    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "distributed-systems",
        selectedDifficulty: "advanced",
        statusFilter: "noted",
        progress: EMPTY_PROGRESS,
        notes,
      }).map((card) => card.id),
    ).toEqual(["card-cap"]);

    // Defaults to EMPTY_NOTES when notes is omitted
    expect(
      filterDeckCards(ALL_CARDS, {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "noted",
        progress: EMPTY_PROGRESS,
      }),
    ).toEqual([]);

    // Guards against inherited Object.prototype keys such as "toString" or "constructor"
    const protoCard = { ...TEST_CARDS[0], id: "toString" };
    const ctorCard = { ...TEST_CARDS[1], id: "constructor" };
    expect(hasCardNote({}, "toString")).toBe(false);
    expect(hasCardNote({}, "constructor")).toBe(false);
    expect(
      filterDeckCards([protoCard, ctorCard], {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "noted",
        progress: EMPTY_PROGRESS,
        notes: {},
      }),
    ).toEqual([]);
  });

  it("returns an empty array when given no cards", () => {
    expect(
      filterDeckCards([], {
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "all",
        progress: EMPTY_PROGRESS,
      }),
    ).toEqual([]);
  });
});

describe("computeProgressCounts", () => {
  it("intersects persisted progress IDs with active cards and ignores stale, duplicate, or overlapping entries", () => {
    const progress: ProgressState = {
      masteredIds: ["card-web", "card-web", "stale-1", "stale-2"],
      reviewIds: ["stale-review", "card-db"],
      bookmarkedIds: ["stale-a", "card-web", "card-db", "card-web"],
    };

    expect(computeProgressCounts(TEST_CARDS, progress)).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      bookmarkedCount: 2,
      unseenCount: 0,
      notedCount: 0,
    });

    // Bookmarked-only cards remain unseen; overlapping mastered + review IDs are only subtracted once.
    expect(
      computeProgressCounts(ALL_CARDS, {
        masteredIds: ["card-web", "stale-mastered"],
        reviewIds: ["card-web", "stale-review"],
        bookmarkedIds: ["card-db", "card-cap"],
      }),
    ).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      bookmarkedCount: 2,
      unseenCount: 2,
      notedCount: 0,
    });

    // Counts only non-blank own-property notes intersecting active cards (ignoring stale/blank/prototype entries).
    expect(
      computeProgressCounts(ALL_CARDS, progress, {
        "card-web": "HTTP idempotency hook",
        "card-db": "   ",
        "card-cap": "CAP note",
        "stale-note-id": "Should be ignored",
      }),
    ).toEqual({
      masteredCount: 1,
      reviewCount: 1,
      bookmarkedCount: 2,
      unseenCount: 1,
      notedCount: 2,
    });

    expect(computeProgressCounts([], progress, { "card-web": "Note" })).toEqual({
      masteredCount: 0,
      reviewCount: 0,
      bookmarkedCount: 0,
      unseenCount: 0,
      notedCount: 0,
    });
  });
});

describe("resolveDeckJump", () => {
  const progress: ProgressState = {
    masteredIds: ["card-web"],
    reviewIds: ["card-cap"],
    bookmarkedIds: [],
  };

  it("preserves locked mid-pass filteredCards indices during an active session", () => {
    // Locked mid-pass order still keeps card-web first despite progress marking it mastered
    const lockedFiltered = [ALL_CARDS[0], ALL_CARDS[1]];
    expect(
      resolveDeckJump(
        ALL_CARDS,
        lockedFiltered,
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "all",
          progress,
        },
        false,
        "card-web",
      ),
    ).toEqual({ index: 0, resetFilters: false });
  });

  it("resolves against fresh priority order when resetting filters or jumping out of a completed session", () => {
    const narrowedFiltered = [ALL_CARDS[0]];
    // Fresh priority order is: card-cap (review, 0) -> card-db (unseen, 1) -> card-web (mastered, 2)
    expect(
      resolveDeckJump(
        ALL_CARDS,
        narrowedFiltered,
        {
          selectedTopic: "backend-apis",
          selectedDifficulty: "all",
          statusFilter: "all",
          progress,
        },
        false,
        "card-db",
      ),
    ).toEqual({ index: 1, resetFilters: true });

    // Completed unfiltered session re-computes index against fresh priority order without resetting filters
    expect(
      resolveDeckJump(
        ALL_CARDS,
        ALL_CARDS,
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "all",
          progress,
        },
        true,
        "card-web",
      ),
    ).toEqual({ index: 2, resetFilters: false });

    expect(
      resolveDeckJump(
        ALL_CARDS,
        ALL_CARDS,
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "all",
          progress,
        },
        false,
        "missing-card",
      ),
    ).toBeNull();
  });

  it("preserves unseen filter when jumping to an unseen card and resets filters for seen cards or cleared unseen sessions", () => {
    const unseenFiltered = [ALL_CARDS[1]];

    expect(
      resolveDeckJump(
        ALL_CARDS,
        unseenFiltered,
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "unseen",
          progress,
        },
        false,
        "card-db",
      ),
    ).toEqual({ index: 0, resetFilters: false });

    // Jumping to an already-mastered card while in Unseen resets filters to fresh priority order
    expect(
      resolveDeckJump(
        ALL_CARDS,
        unseenFiltered,
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "unseen",
          progress,
        },
        false,
        "card-web",
      ),
    ).toEqual({ index: 2, resetFilters: true });

    // Jumping from an "unseen-cleared" summary (0 unseen cards left) resets filters cleanly
    const allSeenProgress: ProgressState = {
      masteredIds: ["card-web", "card-db"],
      reviewIds: ["card-cap"],
      bookmarkedIds: [],
    };
    expect(
      resolveDeckJump(
        ALL_CARDS,
        [],
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "unseen",
          progress: allSeenProgress,
        },
        true,
        "card-cap",
      ),
    ).toEqual({ index: 0, resetFilters: true });
  });
});

describe("findWeakestTopic", () => {
  const multiCardDeck = [
    ...ALL_CARDS,
    { ...TEST_CARDS[0], id: "card-web-2", title: "HTTP Caching" },
    { ...TEST_CARDS[1], id: "card-db-2", title: "B-Tree Indexes" },
    { ...CAP_CARD, id: "card-cap-2", title: "Raft Consensus" },
    { ...CAP_CARD, id: "card-cap-3", title: "Vector Clocks" },
  ];

  it("returns null for an empty deck or when every topic is 100% mastered", () => {
    expect(findWeakestTopic([], EMPTY_PROGRESS)).toBeNull();

    expect(
      findWeakestTopic(ALL_CARDS, {
        masteredIds: ALL_CARDS.map((card) => card.id),
        reviewIds: [],
        bookmarkedIds: [],
      }),
    ).toBeNull();
  });

  it("picks the topic with the strictly lowest mastered / total ratio rather than raw mastered or unmastered counts", () => {
    // distributed-systems has MORE mastered cards (2 > 1) than backend-apis/data-storage,
    // yet a strictly lower ratio: 2/5 (40%) vs 1/2 (50%).
    const fiveCapDeck = [
      ...multiCardDeck,
      { ...CAP_CARD, id: "card-cap-4", title: "Paxos" },
      { ...CAP_CARD, id: "card-cap-5", title: "Gossip Protocol" },
    ];
    expect(
      findWeakestTopic(fiveCapDeck, {
        masteredIds: ["card-web", "card-db", "card-cap", "card-cap-2"],
        reviewIds: ["card-web-2"],
        bookmarkedIds: [],
      }),
    ).toBe("distributed-systems");

    // Conversely, a 0/1 (0%) topic with FEWER unmastered cards (1) beats a 1/3 (33.3%) topic with 2 unmastered cards.
    const singleBackendDeck = [
      TEST_CARDS[0],
      CAP_CARD,
      { ...CAP_CARD, id: "card-cap-2", title: "Raft Consensus" },
      { ...CAP_CARD, id: "card-cap-3", title: "Vector Clocks" },
    ];
    expect(
      findWeakestTopic(singleBackendDeck, {
        masteredIds: ["card-cap"],
        reviewIds: ["card-cap-2", "card-cap-3"],
        bookmarkedIds: [],
      }),
    ).toBe("backend-apis");
  });

  it("breaks equal-ratio ties (including across unequal topic sizes) by highest active reviewIds count and ignores stale or duplicate IDs", () => {
    // backend-apis: 1/2 (50%, 0 active review), data-storage: 1/2 (50%, 1 active review), distributed-systems: 3/3 (100%, skipped)
    // Stale/duplicate review IDs must not inflate counts.
    const progress: ProgressState = {
      masteredIds: [
        "card-web",
        "card-web",
        "card-db",
        "card-cap",
        "card-cap-2",
        "card-cap-3",
        "stale-mastered",
      ],
      reviewIds: [
        "stale-review-1",
        "stale-review-2",
        "card-db-2",
        "card-db-2",
      ],
      bookmarkedIds: [],
    };

    expect(findWeakestTopic(multiCardDeck, progress)).toBe("data-storage");

    // Unequal topic sizes with identical ratio: backend-apis 1/2 (50%, 1 review) vs distributed-systems 2/4 (50%, 2 reviews)
    const unequalTieDeck = [
      ...multiCardDeck,
      { ...CAP_CARD, id: "card-cap-4", title: "Paxos" },
    ];
    expect(
      findWeakestTopic(unequalTieDeck, {
        masteredIds: ["card-web", "card-db", "card-db-2", "card-cap", "card-cap-2"],
        reviewIds: ["card-web-2", "card-cap-3", "card-cap-4"],
        bookmarkedIds: [],
      }),
    ).toBe("distributed-systems");
  });

  it("breaks equal-ratio and equal-review ties by stable deck topic order", () => {
    // All topics at 0% mastery with 0 reviewIds -> first topic in deck order wins
    expect(findWeakestTopic(ALL_CARDS, EMPTY_PROGRESS)).toBe("backend-apis");

    // Reversing deck order changes stable tie-breaker to first-seen topic
    expect(
      findWeakestTopic([...ALL_CARDS].reverse(), EMPTY_PROGRESS),
    ).toBe("distributed-systems");

    // Equal non-zero ratio (1/2 vs 1/2) and equal review count (1 vs 1) -> earlier topic wins
    const tiedProgress: ProgressState = {
      masteredIds: ["card-web", "card-db", "card-cap", "card-cap-2", "card-cap-3"],
      reviewIds: ["card-web-2", "card-db-2"],
      bookmarkedIds: [],
    };
    expect(findWeakestTopic(multiCardDeck, tiedProgress)).toBe("backend-apis");
  });
});

describe("sprint-aware resolveDeckJump & resolveRestoredUndo", () => {
  const sevenCards = Array.from({ length: 7 }, (_, index) => ({
    ...TEST_CARDS[index % TEST_CARDS.length],
    id: `s-${index + 1}`,
    title: `Sprint Card ${index + 1}`,
  }));

  it("resolveDeckJump respects passSize on completed sessions (in-sprint stays scoped, out-of-sprint resets filters)", () => {
    const criteria = {
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "all" as const,
      progress: {
        masteredIds: ["s-1", "s-2"],
        reviewIds: ["s-6"],
        bookmarkedIds: [],
      },
    };
    // Fresh priority order: [s-6 (review), s-3, s-4, s-5, s-7 (unseen), s-1, s-2 (mastered)]
    // Fresh 5-card sprint: [s-6, s-3, s-4, s-5, s-7]
    expect(
      resolveDeckJump(sevenCards, [], criteria, true, "s-7", 5),
    ).toEqual({ index: 4, resetFilters: false });

    // s-1 is mastered -> index 5 in full priority order -> outside the 5-card sprint -> resetFilters: true
    expect(
      resolveDeckJump(sevenCards, [], criteria, true, "s-1", 5),
    ).toEqual({ index: 5, resetFilters: true });
  });

  it("resolveRestoredUndo clamps index against the snapshotted sprint slice length", () => {
    const result = resolveRestoredUndo(
      sevenCards,
      {
        masteredIds: [],
        reviewIds: [],
        previousStreak: { lastActiveDate: null, streakDays: 0, todayCount: 0 },
        sessionTriage: {},
        sessionOrderIds: null,
        passSize: 5,
        sprintCardIds: ["s-1", "s-2", "s-3", "s-4", "s-5"],
        index: 4,
        revealed: true,
        selectedTopic: "all",
        selectedDifficulty: "all",
        statusFilter: "bookmarked",
      },
      ["s-1", "s-2", "s-6", "s-7"],
    );
    // Only s-1 and s-2 are both bookmarked AND inside the snapshotted sprint slice -> clamp index 4 -> 1
    expect(result.clampedIndex).toBe(1);
    expect(result.restoredProgress.bookmarkedIds).toEqual(["s-1", "s-2", "s-6", "s-7"]);
  });

  it("resolveDeckJump and resolveRestoredUndo honor live notes when statusFilter is 'noted'", () => {
    const notes: NotesMap = {
      "card-cap": "CAP theorem hook",
      "card-web": "Idempotent PUT note",
    };
    const progress: ProgressState = {
      masteredIds: ["card-web"],
      reviewIds: ["card-cap"],
      bookmarkedIds: [],
    };
    // Completed noted session: fresh priority order of noted cards is [card-cap (0), card-web (1)]
    expect(
      resolveDeckJump(
        ALL_CARDS,
        [],
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "noted",
          progress,
          notes,
        },
        true,
        "card-web",
      ),
    ).toEqual({ index: 1, resetFilters: false });

    // Jumping to unnoted card-db resets filters to full priority order [card-cap (0), card-db (1), card-web (2)]
    expect(
      resolveDeckJump(
        ALL_CARDS,
        [CAP_CARD, TEST_CARDS[0]],
        {
          selectedTopic: "all",
          selectedDifficulty: "all",
          statusFilter: "noted",
          progress,
          notes,
        },
        false,
        "card-db",
      ),
    ).toEqual({ index: 1, resetFilters: true });

    // Undo preserves index 1 when both notes still exist, and clamps to 0 if one note was deleted
    const undoBase = {
      masteredIds: [],
      reviewIds: [],
      previousStreak: { lastActiveDate: null, streakDays: 0, todayCount: 0 },
      sessionTriage: {},
      sessionOrderIds: null,
      passSize: "all" as const,
      sprintCardIds: null,
      index: 1,
      revealed: true,
      selectedTopic: "all" as const,
      selectedDifficulty: "all" as const,
      statusFilter: "noted" as const,
    };
    expect(resolveRestoredUndo(ALL_CARDS, undoBase, [], notes).clampedIndex).toBe(
      1,
    );
    expect(
      resolveRestoredUndo(ALL_CARDS, undoBase, [], { "card-cap": "Still noted" })
        .clampedIndex,
    ).toBe(0);
  });
});
