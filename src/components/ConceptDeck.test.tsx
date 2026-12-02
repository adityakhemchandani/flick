import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import type { Card } from "@/lib/cards/schema";
import * as sfxModule from "@/lib/sound/sfx";
import {
  SOUND_STORAGE_KEY,
  resetAudioContext,
  resetSoundPreferenceCache,
} from "@/lib/sound";

const TEST_CARDS: Card[] = [
  {
    id: "card-web",
    title: "Idempotent HTTP Methods",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt: "Why is PUT idempotent?",
    explanation: "Repeating PUT yields the same server state.",
    example: {
      kind: "code",
      label: "PUT request",
      language: "http",
      body: "PUT /users/42/email { \"email\": \"ada@example.com\" }",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent",
    sourceTitle: "MDN Web Docs — Idempotent",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "card-db",
    title: "PostgreSQL MVCC",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt: "How does MVCC avoid read locks?",
    explanation: "Transactions read consistent snapshots.",
    example: {
      kind: "scenario",
      label: "Concurrent report",
      body: "A reader sees the 12:00 snapshot while writers update rows at 12:03.",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/mvcc-intro.html",
    sourceTitle: "PostgreSQL Documentation — Introduction to MVCC",
    license: "PostgreSQL",
  },
];

function getCardArticle(title: string): HTMLElement {
  const heading = screen.getByRole("heading", { name: title });
  const article = heading.closest("article");
  if (!article) {
    throw new Error(`Expected card article for "${title}"`);
  }
  return article;
}

describe("ConceptDeck", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundPreferenceCache();
    resetAudioContext();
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

  it("does not skip the next card when mastering a card in the Needs review queue", () => {
    const threeCards: Card[] = [
      ...TEST_CARDS,
      {
        id: "card-cap",
        title: "CAP Theorem",
        topic: "distributed-systems",
        difficulty: "advanced",
        prompt: "What does CAP force during a partition?",
        explanation: "Choose between consistency and availability.",
        example: {
          kind: "scenario",
          label: "Partition",
          body: "CP refuses writes on the isolated side; AP accepts both.",
        },
        sourceUrl: "https://en.wikipedia.org/wiki/CAP_theorem",
        sourceTitle: "Wikipedia — CAP theorem",
        license: "CC-BY-SA-4.0",
      },
    ];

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

  it("resets revealed state and clamps index when unbookmarking in the Bookmarked filter", () => {
    const threeCards: Card[] = [
      ...TEST_CARDS,
      {
        id: "card-cap",
        title: "CAP Theorem",
        topic: "distributed-systems",
        difficulty: "advanced",
        prompt: "What does CAP force during a partition?",
        explanation: "Choose between consistency and availability.",
        example: {
          kind: "scenario",
          label: "Partition",
          body: "CP refuses writes on the isolated side; AP accepts both.",
        },
        sourceUrl: "https://en.wikipedia.org/wiki/CAP_theorem",
        sourceTitle: "Wikipedia — CAP theorem",
        license: "CC-BY-SA-4.0",
      },
    ];

    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: [],
        bookmarkedIds: ["card-web", "card-db", "card-cap"],
      }),
    );

    render(<ConceptDeck cards={threeCards} />);

    fireEvent.click(screen.getAllByRole("button", { name: /Bookmarked/i })[0]);
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(screen.getByText("1 / 3")).toBeInTheDocument();

    // Navigate to the last bookmarked card (3 / 3), reveal it, then unbookmark via button.
    // Must clamp to card 2 ("PostgreSQL MVCC", 2 / 2) instead of wrapping to card 1, and start unrevealed.
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const capCard = getCardArticle("CAP Theorem");
    expect(within(capCard).getByText("3 / 3")).toBeInTheDocument();

    fireEvent.click(
      within(capCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(capCard).getByText(
        "Choose between consistency and availability.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(
      within(capCard).getByRole("button", { name: "Remove bookmark" }),
    );
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).queryByText("Transactions read consistent snapshots."),
    ).not.toBeInTheDocument();
    expect(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();

    // Go to card 1 ("Idempotent HTTP Methods"), reveal it, then unbookmark via 'B' shortcut.
    // Must advance cleanly to card 2 ("PostgreSQL MVCC", 1 / 1) unrevealed.
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    const webCard = getCardArticle("Idempotent HTTP Methods");
    expect(within(webCard).getByText("1 / 2")).toBeInTheDocument();

    fireEvent.click(
      within(webCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(webCard).getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "b" });
    const remainingCard = getCardArticle("PostgreSQL MVCC");
    expect(within(remainingCard).getByText("1 / 1")).toBeInTheDocument();
    expect(
      within(remainingCard).queryByText(
        "Transactions read consistent snapshots.",
      ),
    ).not.toBeInTheDocument();
    expect(
      within(remainingCard).getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();

    // Unbookmark the final card -> renders empty state cleanly.
    fireEvent.click(
      within(remainingCard).getByRole("button", { name: "Remove bookmark" }),
    );
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();
  });

  it("preserves currentIndex and revealed state when toggling bookmark outside Bookmarked filter", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Bookmark card" }),
    );
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Remove bookmark" }),
    );
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(mvccCard).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();
  });

  it("restores prior filter context, card view, and progress when undoing after switching filters", () => {
    const cards: Card[] = [
      ...TEST_CARDS,
      {
        id: "card-db-indexes",
        title: "B-Tree Indexes",
        topic: "data-storage",
        difficulty: "intermediate",
        prompt: "Why do B-Tree indexes support range scans?",
        explanation: "Keys stay sorted in leaf pages linked sequentially.",
        example: {
          kind: "code",
          label: "Range query",
          language: "sql",
          body: "SELECT * FROM orders WHERE created_at >= '2026-01-01';",
        },
        sourceUrl: "https://www.postgresql.org/docs/current/btree.html",
        sourceTitle: "PostgreSQL Documentation — B-Tree Indexes",
        license: "PostgreSQL",
      },
      {
        id: "card-web-cors",
        title: "CORS Preflight",
        topic: "backend-apis",
        difficulty: "beginner",
        prompt: "When does a browser send an OPTIONS preflight?",
        explanation: "Before non-simple cross-origin requests.",
        example: {
          kind: "code",
          label: "Preflight header",
          language: "http",
          body: "OPTIONS /api/items HTTP/1.1",
        },
        sourceUrl: "https://developer.mozilla.org/en-US/docs/Glossary/Preflight_request",
        sourceTitle: "MDN Web Docs — Preflight request",
        license: "CC-BY-SA-2.5",
      },
    ];

    window.localStorage.setItem(
      "flick.progress.v1",
      JSON.stringify({
        masteredIds: [],
        reviewIds: ["card-db", "card-db-indexes"],
        bookmarkedIds: ["card-web", "card-web-cors"],
      }),
    );

    render(<ConceptDeck cards={cards} />);

    const filters = screen.getByRole("complementary", {
      name: "Topics and filters",
    });

    // Apply Topic + Difficulty + Queue filters -> 2 matching cards
    fireEvent.click(
      within(filters).getByRole("button", { name: /Data & Storage/i }),
    );
    fireEvent.click(
      within(filters).getByRole("button", { name: "Intermediate" }),
    );
    fireEvent.click(
      within(filters).getByRole("button", { name: /Needs review/i }),
    );

    // Step to card 2 / 2 ("B-Tree Indexes"), reveal, and mark mastered
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const btreeCard = getCardArticle("B-Tree Indexes");
    expect(within(btreeCard).getByText("2 / 2")).toBeInTheDocument();
    fireEvent.click(
      within(btreeCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.click(within(btreeCard).getByRole("button", { name: "Got it" }));

    // Verify card was mastered and removed from review queue
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: ["card-db-indexes"],
      reviewIds: ["card-db"],
      bookmarkedIds: ["card-web", "card-web-cors"],
    });

    // Switch Topic, Difficulty, and Queue to an unrelated populated filter
    fireEvent.click(
      within(filters).getByRole("button", { name: /Backend & APIs/i }),
    );
    fireEvent.click(within(filters).getByRole("button", { name: "Beginner" }));
    fireEvent.click(
      within(filters).getByRole("button", { name: /Bookmarked/i }),
    );

    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

    // Trigger Undo via button -> must restore original filter context, card 2 / 2, revealed state, and progress
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    const restoredCard = getCardArticle("B-Tree Indexes");
    expect(within(restoredCard).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredCard).getByText(
        "Keys stay sorted in leaf pages linked sequentially.",
      ),
    ).toBeInTheDocument();
    expect(within(restoredCard).getByText("Needs review")).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /Data & Storage/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: "Intermediate" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: /Needs review/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: /Backend & APIs/i }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(filters).getByRole("button", { name: /Bookmarked/i }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: ["card-db", "card-db-indexes"],
      bookmarkedIds: ["card-web", "card-web-cors"],
    });
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();

    // Also verify Undo via 'Z' shortcut works when switched into an empty filtered deck
    fireEvent.click(
      within(restoredCard).getByRole("button", { name: "Got it" }),
    );
    fireEvent.click(within(filters).getByRole("button", { name: "Advanced" }));
    expect(
      screen.getByText("No cards match the current filter."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "z" });

    const restoredAfterKey = getCardArticle("B-Tree Indexes");
    expect(within(restoredAfterKey).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredAfterKey).getByText(
        "Keys stay sorted in leaf pages linked sequentially.",
      ),
    ).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: "Intermediate" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: "Advanced" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: ["card-db", "card-db-indexes"],
      bookmarkedIds: ["card-web", "card-web-cors"],
    });
  });

  it("restores default 'all' filters and prior index when undoing a Review mark after switching filters", () => {
    render(<ConceptDeck cards={TEST_CARDS} />);

    const filters = screen.getByRole("complementary", {
      name: "Topics and filters",
    });

    // Step to card 2 / 2 ("PostgreSQL MVCC"), reveal, and mark for review via '1'
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    expect(within(mvccCard).getByText("2 / 2")).toBeInTheDocument();
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    fireEvent.keyDown(window, { key: "1" });

    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: ["card-db"],
      bookmarkedIds: [],
    });

    // Switch topic & difficulty filters away from default "all"
    fireEvent.click(
      within(filters).getByRole("button", { name: /Backend & APIs/i }),
    );
    fireEvent.click(within(filters).getByRole("button", { name: "Beginner" }));
    expect(getCardArticle("Idempotent HTTP Methods")).toBeInTheDocument();

    // Undo must restore "All topics", "All" difficulty, card 2 / 2 revealed, and clear reviewIds
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));

    const restoredMvcc = getCardArticle("PostgreSQL MVCC");
    expect(within(restoredMvcc).getByText("2 / 2")).toBeInTheDocument();
    expect(
      within(restoredMvcc).getByText("Transactions read consistent snapshots."),
    ).toBeInTheDocument();
    expect(
      within(filters).getByRole("button", { name: /All topics/i }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(filters).getByRole("button", { name: "All" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      JSON.parse(window.localStorage.getItem("flick.progress.v1") ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: [],
      bookmarkedIds: [],
    });
  });

  it("renders SoundToggle beside ThemeToggle in header, documents M in legend, and persists mute state", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={TEST_CARDS} />);

    const header = screen.getByRole("banner");
    const soundBtn = within(header).getByRole("button", {
      name: "Mute sound effects",
    });
    const themeBtn = within(header).getByRole("button", {
      name: /Switch to (dark|light) mode/i,
    });
    expect(soundBtn).toBeInTheDocument();
    expect(themeBtn).toBeInTheDocument();
    expect(soundBtn).toHaveAttribute("aria-pressed", "false");

    // Verify 'Mute sound' -> 'M' entry in Shortcuts legend
    const shortcutsAside = screen.getByRole("complementary", {
      name: "Shortcuts and gestures",
    });
    const muteLegendItem = within(shortcutsAside)
      .getByText("Mute sound")
      .closest("li");
    expect(muteLegendItem).not.toBeNull();
    if (muteLegendItem) {
      expect(within(muteLegendItem).getByText("M")).toBeInTheDocument();
    }

    // Clicking SoundToggle mutes sound and persists to localStorage without playing tick
    fireEvent.click(soundBtn);
    const unmuteBtn = within(header).getByRole("button", {
      name: "Unmute sound effects",
    });
    expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(playSoundSpy).not.toHaveBeenCalled();

    // Clicking again unmutes sound, persists 'enabled', and plays 'tick'
    fireEvent.click(unmuteBtn);
    expect(
      within(header).getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });

  it("toggles mute with M shortcut and ignores M inside inputs or with modifier keys", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={TEST_CARDS} />);
    const header = screen.getByRole("banner");

    // Press 'm' -> mutes
    fireEvent.keyDown(window, { key: "m" });
    expect(
      within(header).getByRole("button", { name: "Unmute sound effects" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(playSoundSpy).not.toHaveBeenCalled();

    // Modifier keys with M must be ignored
    fireEvent.keyDown(window, { key: "m", ctrlKey: true });
    fireEvent.keyDown(window, { key: "m", metaKey: true });
    fireEvent.keyDown(window, { key: "m", altKey: true });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");

    // Input/textarea targets must ignore M
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "M" });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    document.body.removeChild(input);

    // Uppercase 'M' outside inputs -> unmutes and plays 'tick'
    fireEvent.keyDown(window, { key: "M" });
    expect(
      within(header).getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });

  it("plays tactile sound effects on reveal, master, review, bookmark, and undo", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={TEST_CARDS} />);

    // 1. Reveal via Space -> 'flip'
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(playSoundSpy).toHaveBeenLastCalledWith("flip");

    // 2. Master via Got it button -> 'master'
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(playSoundSpy).toHaveBeenLastCalledWith("master");

    // 3. Reveal card 2 via button -> 'flip', then Review via '1' -> 'review'
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(playSoundSpy).toHaveBeenLastCalledWith("flip");

    fireEvent.keyDown(window, { key: "1" });
    expect(playSoundSpy).toHaveBeenLastCalledWith("review");

    // 4. Bookmark active card via button -> 'tick'
    const webCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(
      within(webCard).getByRole("button", { name: "Bookmark card" }),
    );
    expect(playSoundSpy).toHaveBeenLastCalledWith("tick");

    // 5. Undo via button -> 'tick'
    playSoundSpy.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });
});
