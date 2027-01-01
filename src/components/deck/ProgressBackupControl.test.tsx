import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import { BackupStatusBanner } from "@/components/deck/BackupStatusBanner";
import { DeckFiltersSidebar } from "@/components/deck/DeckFiltersSidebar";
import { DeckMobileFilters } from "@/components/deck/DeckMobileFilters";
import { ProgressBackupControl } from "@/components/deck/ProgressBackupControl";
import { SessionSummaryCard } from "@/components/deck/SessionSummaryCard";
import { CAP_CARD, TEST_CARDS, getCardArticle } from "@/components/deck/testFixtures";
import {
  MAX_BACKUP_BYTES,
  parseProgressBackup,
  serializeProgressBackup,
} from "@/lib/progress/backup";
import {
  PROGRESS_STORAGE_KEY,
  resetProgressCache,
} from "@/lib/progress/storage";
import { resetSoundPreferenceCache } from "@/lib/sound/storage";
import { SRS_STORAGE_KEY, resetSrsCache } from "@/lib/srs/schedule";
import {
  STREAK_STORAGE_KEY,
  getLocalDateString,
  resetDailyGoalCache,
  resetStreakCache,
} from "@/lib/streak/storage";
import { resetThemeCache } from "@/lib/theme/storage";

function createJsonFile(content: string, name = "flick-backup.json"): File {
  return new File([content], name, { type: "application/json" });
}

describe("ProgressBackupControl and ConceptDeck backup integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
    resetSrsCache();
    resetStreakCache();
    resetDailyGoalCache();
    resetSoundPreferenceCache();
    resetThemeCache();
  });

  it("exports a JSON file download with status feedback and revokes the object URL", () => {
    const payload = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: "2026-04-15", todayCount: 1, streakDays: 2 },
      "2026-04-15T12:00:00.000Z",
    );
    const onExportBackup = vi.fn(() => payload);
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

    const createObjectURL = vi.fn(() => "blob:flick-test-url");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <ProgressBackupControl
          onExportBackup={onExportBackup}
          onImportBackup={onImportBackup}
          layout="sidebar"
        />,
      );

      const exportBtn = screen.getByRole("button", { name: "Export backup" });
      const importBtn = screen.getByRole("button", { name: "Import backup" });
      expect(exportBtn.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect(importBtn.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect(exportBtn.parentElement).toHaveClass("flex-wrap");

      fireEvent.click(exportBtn);

      expect(onExportBackup).toHaveBeenCalledTimes(1);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:flick-test-url");
      expect(screen.getByRole("status")).toHaveTextContent("Backup exported.");
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, "createObjectURL", {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        value: originalRevoke,
        configurable: true,
        writable: true,
      });
    }
  });

  it("shows an accessible alert on invalid JSON, schema errors, and oversized files", async () => {
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

    render(
      <ProgressBackupControl
        onExportBackup={() => "{}"}
        onImportBackup={onImportBackup}
        layout="summary"
      />,
    );

    const fileInput = screen.getByLabelText("Import backup JSON file");
    expect(fileInput).toHaveAttribute("accept", "application/json,.json");

    // Malformed JSON
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile("{bad")] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not valid JSON/i,
    );

    // Oversized file (> 1 MB) fails before invoking onImportBackup
    const bigFile = createJsonFile("a".repeat(MAX_BACKUP_BYTES + 1));
    fireEvent.change(fileInput, { target: { files: [bigFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /too large/i,
    );
    expect(onImportBackup).toHaveBeenCalledTimes(1);

    // Valid import replaces alert with role="status" summary
    const validJson = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: ["card-db"], bookmarkedIds: [] },
      { lastActiveDate: "2026-04-15", todayCount: 2, streakDays: 3 },
      "2026-04-15T12:00:00.000Z",
    );
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile(validJson)] },
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Backup imported \(1 mastered, 1 review, 3d streak\)\./i,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("wires ProgressBackupControl in DeckFiltersSidebar, DeckMobileFilters, and SessionSummaryCard", () => {
    const noop = vi.fn();
    const onExportBackup = vi.fn(() => "{}");
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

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
          onResetProgress={noop}
          onExportBackup={onExportBackup}
          onImportBackup={onImportBackup}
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
          onExportBackup={onExportBackup}
          onImportBackup={onImportBackup}
          suppressImportSuccessFeedback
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
          hasProgress={false}
          canStudyAgain={true}
          onStudyReviewQueue={noop}
          onStudyWeakestTopic={noop}
          onStudyAgain={noop}
          onResetFilters={noop}
          onExportBackup={onExportBackup}
          onImportBackup={onImportBackup}
        />
      </>,
    );

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const summary = screen.getByRole("article", { name: "Session complete" });

    expect(
      within(desktop).getByRole("button", { name: "Export backup" }),
    ).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: "Import backup" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("group", { name: "Backup" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Export backup" }),
    ).toBeInTheDocument();
    expect(
      within(mobile).getByRole("button", { name: "Import backup" }),
    ).toBeInTheDocument();
    expect(
      within(summary).getByRole("button", { name: "Export backup" }),
    ).toBeInTheDocument();
    expect(
      within(summary).getByRole("button", { name: "Import backup" }),
    ).toBeInTheDocument();

    // Standalone DeckMobileFilters omits backup controls when callbacks are not provided
    rerender(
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
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Export backup" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Import backup" }),
    ).not.toBeInTheDocument();
  });

  it("renders compact 375px-safe mobile layout in ProgressBackupControl and expands full-width for inline feedback", async () => {
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

    render(
      <ProgressBackupControl
        onExportBackup={() => "{}"}
        onImportBackup={onImportBackup}
        layout="mobile"
        suppressImportSuccessFeedback
      />,
    );

    expect(
      screen.queryByRole("heading", { name: "Backup" }),
    ).not.toBeInTheDocument();

    const group = screen.getByRole("group", { name: "Backup" });
    const wrapper = group.parentElement;
    expect(group).toHaveClass("flex-wrap", "gap-1.5");
    expect(wrapper).toHaveClass("max-w-full");
    expect(wrapper).not.toHaveClass("w-full");

    const exportBtn = within(group).getByRole("button", {
      name: "Export backup",
    });
    const importBtn = within(group).getByRole("button", {
      name: "Import backup",
    });
    expect(exportBtn).toHaveClass("max-w-full");
    expect(exportBtn).not.toHaveClass("flex-1");
    expect(importBtn).toHaveClass("max-w-full");
    expect(importBtn).not.toHaveClass("flex-1");
    expect(exportBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(importBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );

    // Invalid file expands the mobile container to w-full so the inline alert wraps cleanly at 375px
    const fileInput = screen.getByLabelText("Import backup JSON file");
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile("{invalid-mobile")] },
    });

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/not valid JSON/i);
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("w-full", "break-words");
    expect(wrapper).toHaveClass("w-full", "max-w-full");

    // Valid import clears the inline alert (restoring compact width) and avoids duplicate inline status
    const validPayload = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: "2026-04-15", todayCount: 1, streakDays: 2 },
      "2026-04-15T12:00:00.000Z",
    );
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile(validPayload)] },
    });

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(wrapper).not.toHaveClass("w-full");
  });

  it("assigns unique per-instance heading IDs across simultaneous sidebar/mobile/summary mounts and clears mobile alerts on export", async () => {
    const noopExport = () => "{}";
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

    const { container, unmount } = render(
      <>
        <ProgressBackupControl
          onExportBackup={noopExport}
          onImportBackup={onImportBackup}
          layout="sidebar"
        />
        <ProgressBackupControl
          onExportBackup={noopExport}
          onImportBackup={onImportBackup}
          layout="sidebar"
        />
        <ProgressBackupControl
          onExportBackup={noopExport}
          onImportBackup={onImportBackup}
          layout="mobile"
          suppressImportSuccessFeedback
        />
        <ProgressBackupControl
          onExportBackup={noopExport}
          onImportBackup={onImportBackup}
          layout="summary"
        />
      </>,
    );

    const groups = screen.getAllByRole("group", { name: "Backup" });
    expect(groups).toHaveLength(4);

    // Every sidebar instance gets a distinct useId() target so DOM IDs never collide
    const sidebarHeadingIds = groups
      .slice(0, 2)
      .map((group) => group.getAttribute("aria-labelledby"));
    expect(sidebarHeadingIds[0]).toBeTruthy();
    expect(sidebarHeadingIds[1]).toBeTruthy();
    expect(sidebarHeadingIds[0]).not.toBe(sidebarHeadingIds[1]);

    // Mobile and summary layouts use aria-label directly rather than heading aria-labelledby
    expect(groups[2]).not.toHaveAttribute("aria-labelledby");
    expect(groups[3]).not.toHaveAttribute("aria-labelledby");

    const allIds = Array.from(container.querySelectorAll("[id]")).map(
      (el) => el.id,
    );
    expect(new Set(allIds).size).toBe(allIds.length);
    unmount();

    // Invalid schema alert in mobile layout clears when user subsequently exports
    const createObjectURL = vi.fn(() => "blob:flick-mobile-clear");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      render(
        <ProgressBackupControl
          onExportBackup={noopExport}
          onImportBackup={onImportBackup}
          layout="mobile"
          suppressImportSuccessFeedback
        />,
      );

      const fileInput = screen.getByLabelText("Import backup JSON file");
      fireEvent.change(fileInput, {
        target: { files: [createJsonFile(JSON.stringify({ version: 99 }))] },
      });

      await waitFor(() => {
        expect(screen.getByRole("alert")).toHaveTextContent(
          /unsupported|invalid/i,
        );
      });

      fireEvent.click(screen.getByRole("button", { name: "Export backup" }));
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Backup exported.");
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, "createObjectURL", {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        value: originalRevoke,
        configurable: true,
        writable: true,
      });
    }
  });

  it("renders BackupStatusBanner cleanly with role='status', aria-hidden icons, and dismiss action", () => {
    const onDismiss = vi.fn();
    const { rerender } = render(
      <BackupStatusBanner message={null} onDismiss={onDismiss} />,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    rerender(
      <BackupStatusBanner
        message="Backup imported (1 mastered, 1 review, 5d streak)."
        onDismiss={onDismiss}
      />,
    );

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(
      "Backup imported (1 mastered, 1 review, 5d streak).",
    );
    for (const svg of status.querySelectorAll("svg")) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }

    fireEvent.click(
      within(status).getByRole("button", { name: "Dismiss backup confirmation" }),
    );
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("clears inline alerts without rendering a duplicate inline status when suppressImportSuccessFeedback is enabled", async () => {
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));

    render(
      <ProgressBackupControl
        onExportBackup={() => "{}"}
        onImportBackup={onImportBackup}
        suppressImportSuccessFeedback
      />,
    );

    const fileInput = screen.getByLabelText("Import backup JSON file");
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile("{bad")] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /not valid JSON/i,
    );

    const validJson = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: "2026-04-15", todayCount: 1, streakDays: 2 },
      "2026-04-15T12:00:00.000Z",
    );
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile(validJson)] },
    });

    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("imports valid backup in ConceptDeck, filters unknown IDs, surfaces a single deck-level status banner, and leaves storage untouched on invalid files", async () => {
    const today = getLocalDateString();
    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const main = screen.getByRole("main");
    const fileInput = within(desktop).getByLabelText("Import backup JSON file");

    // Invalid JSON leaves localStorage untouched and shows inline alert
    fireEvent.change(fileInput, {
      target: { files: [createJsonFile("not valid json")] },
    });
    expect(await within(desktop).findByRole("alert")).toHaveTextContent(
      /not valid JSON/i,
    );
    expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBeNull();

    // Valid backup with overlap and unknown IDs restores filtered normalized progress and streak
    const validPayload = serializeProgressBackup(
      {
        masteredIds: ["card-web", "card-db", "stale-unknown-mastered"],
        reviewIds: ["card-db", "stale-unknown-review"],
        bookmarkedIds: ["card-cap", "stale-unknown-bookmark"],
      },
      {
        lastActiveDate: today,
        todayCount: 4,
        streakDays: 5,
      },
      "2026-04-15T12:00:00.000Z",
    );

    fireEvent.change(fileInput, {
      target: { files: [createJsonFile(validPayload)] },
    });

    await waitFor(() => {
      expect(within(main).getByRole("status")).toHaveTextContent(
        /Backup imported \(1 mastered, 1 review, 5d streak\)\./i,
      );
    });
    // Single status banner in main (no duplicate inline status in sidebar, and prior alert cleared)
    expect(within(desktop).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(desktop).queryByRole("status")).not.toBeInTheDocument();

    expect(
      JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}"),
    ).toEqual({
      masteredIds: ["card-web"],
      reviewIds: ["card-db"],
      bookmarkedIds: ["card-cap"],
    });
    expect(
      JSON.parse(window.localStorage.getItem(STREAK_STORAGE_KEY) ?? "{}"),
    ).toEqual({
      lastActiveDate: today,
      todayCount: 4,
      streakDays: 5,
    });
    expect(screen.getAllByText(/5-day streak/i).length).toBeGreaterThan(0);
    // Review priority surfaces card-db first after import
    expect(
      screen.getByRole("heading", { name: "PostgreSQL MVCC" }),
    ).toBeInTheDocument();

    // Dismissing the deck-level confirmation removes the status banner
    fireEvent.click(
      within(main).getByRole("button", { name: "Dismiss backup confirmation" }),
    );
    expect(within(main).queryByRole("status")).not.toBeInTheDocument();
  });

  it("supports mid-deck backup export and import from DeckMobileFilters with BackupStatusBanner as the sole import status surface", async () => {
    const today = getLocalDateString();
    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const mobile = screen.getByRole("region", { name: "Deck filters" });
    const deckSection = screen.getByRole("region", { name: "Concept deck" });

    // Mobile Export & Import are available mid-deck before any cards are triaged
    const mobileExportBtn = within(mobile).getByRole("button", {
      name: "Export backup",
    });
    const mobileFileInput = within(mobile).getByLabelText(
      "Import backup JSON file",
    );

    // Invalid JSON in DeckMobileFilters stays local as role="alert" and does not touch storage
    fireEvent.change(mobileFileInput, {
      target: { files: [createJsonFile("{bad-mobile-json")] },
    });
    await waitFor(() => {
      expect(within(mobile).getByRole("alert")).toHaveTextContent(
        /not valid JSON/i,
      );
    });
    expect(within(desktop).queryByRole("alert")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(STREAK_STORAGE_KEY)).toBeNull();

    // Valid backup imported from DeckMobileFilters clears inline alert and shows a single BackupStatusBanner
    const validPayload = serializeProgressBackup(
      {
        masteredIds: ["card-web", "stale-mobile-mastered"],
        reviewIds: ["card-cap", "stale-mobile-review"],
        bookmarkedIds: ["card-db"],
      },
      {
        lastActiveDate: today,
        todayCount: 3,
        streakDays: 4,
      },
      "2026-04-15T12:00:00.000Z",
    );

    fireEvent.change(mobileFileInput, {
      target: { files: [createJsonFile(validPayload)] },
    });

    await waitFor(() => {
      expect(within(deckSection).getByRole("status")).toHaveTextContent(
        /Backup imported \(1 mastered, 1 review, 4d streak\)\./i,
      );
    });
    expect(within(mobile).queryByRole("alert")).not.toBeInTheDocument();
    expect(within(mobile).queryByRole("status")).not.toBeInTheDocument();
    expect(within(desktop).queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(
      screen.getByRole("heading", { name: "CAP Theorem" }),
    ).toBeInTheDocument();

    // Subsequent mobile export clears BackupStatusBanner and shows local "Backup exported." status
    const createObjectURL = vi.fn(() => "blob:flick-mobile-export");
    const revokeObjectURL = vi.fn();
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});

    try {
      fireEvent.click(mobileExportBtn);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURL).toHaveBeenCalledWith("blob:flick-mobile-export");
      expect(within(deckSection).queryByRole("status")).not.toBeInTheDocument();
      expect(within(mobile).getByRole("status")).toHaveTextContent(
        "Backup exported.",
      );
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(URL, "createObjectURL", {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        value: originalRevoke,
        configurable: true,
        writable: true,
      });
    }
  });

  it("exits SessionSummaryCard cleanly, filters unknown IDs, and preserves the deck-level import status banner after restartPass()", async () => {
    const today = getLocalDateString();
    render(<ConceptDeck cards={TEST_CARDS} />);

    // Complete the 2-card pass to mount SessionSummaryCard
    const firstCard = getCardArticle("Idempotent HTTP Methods");
    fireEvent.click(within(firstCard).getByRole("button", { name: /Reveal explanation/i }));
    fireEvent.click(within(firstCard).getByRole("button", { name: /Got it/i }));

    const secondCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(within(secondCard).getByRole("button", { name: /Reveal explanation/i }));
    fireEvent.click(within(secondCard).getByRole("button", { name: /Got it/i }));

    const summary = screen.getByRole("article", { name: "Session complete" });
    const summaryFileInput = within(summary).getByLabelText(
      "Import backup JSON file",
    );

    // Invalid JSON from SessionSummaryCard keeps summary mounted, shows inline alert, and leaves storage untouched
    fireEvent.change(summaryFileInput, {
      target: { files: [createJsonFile("{bad-summary-json")] },
    });
    expect(await within(summary).findByRole("alert")).toHaveTextContent(
      /not valid JSON/i,
    );
    expect(
      screen.getByRole("article", { name: "Session complete" }),
    ).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}"),
    ).toEqual({
      masteredIds: ["card-web", "card-db"],
      reviewIds: [],
      bookmarkedIds: [],
    });
    const srsBeforeImport = JSON.parse(
      window.localStorage.getItem(SRS_STORAGE_KEY) ?? "{}",
    );
    expect(srsBeforeImport["card-web"]?.step).toBe(0);
    expect(srsBeforeImport["card-db"]?.step).toBe(0);

    const payload = serializeProgressBackup(
      {
        masteredIds: ["unknown-legacy-mastered"],
        reviewIds: ["card-db", "unknown-legacy-review"],
        bookmarkedIds: ["unknown-legacy-bookmark"],
      },
      {
        lastActiveDate: today,
        todayCount: 5,
        streakDays: 7,
      },
      "2026-04-15T12:00:00.000Z",
    );

    fireEvent.change(summaryFileInput, {
      target: { files: [createJsonFile(payload)] },
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("article", { name: "Session complete" }),
      ).not.toBeInTheDocument();
    });
    // Confirmation survives SessionSummaryCard unmounting and reflects active-card-filtered counts
    const main = screen.getByRole("main");
    expect(within(main).getByRole("status")).toHaveTextContent(
      /Backup imported \(0 mastered, 1 review, 7d streak\)\./i,
    );
    expect(
      JSON.parse(window.localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "{}"),
    ).toEqual({
      masteredIds: [],
      reviewIds: ["card-db"],
      bookmarkedIds: [],
    });
    expect(window.localStorage.getItem(SRS_STORAGE_KEY)).toBe("{}");
    expect(
      screen.getByRole("heading", { name: "PostgreSQL MVCC" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/7-day streak/i).length).toBeGreaterThan(0);

    fireEvent.click(
      within(main).getByRole("button", { name: "Dismiss backup confirmation" }),
    );
    expect(within(main).queryByRole("status")).not.toBeInTheDocument();
  });

  it("hydrates ConceptDeck backup controls deterministically from SSR without mismatch warnings", async () => {
    const today = getLocalDateString();
    window.localStorage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        masteredIds: ["card-web"],
        reviewIds: [],
        bookmarkedIds: [],
      }),
    );
    window.localStorage.setItem(
      STREAK_STORAGE_KEY,
      JSON.stringify({
        lastActiveDate: today,
        todayCount: 2,
        streakDays: 3,
      }),
    );

    const ssrHtml = renderToString(<ConceptDeck cards={TEST_CARDS} />);
    expect(ssrHtml.match(/aria-label="Export backup"/g)).toHaveLength(2);
    expect(ssrHtml.match(/aria-label="Import backup"/g)).toHaveLength(2);
    expect(ssrHtml.match(/aria-label="Import backup JSON file"/g)).toHaveLength(
      2,
    );

    const container = document.createElement("div");
    container.innerHTML = ssrHtml;
    document.body.appendChild(container);

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      await act(async () => {
        root = hydrateRoot(container, <ConceptDeck cards={TEST_CARDS} />);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      if (root) {
        await act(async () => {
          root?.unmount();
        });
      }
      errorSpy.mockRestore();
      container.remove();
    }
  });

  it("triggers hidden file input from Import button, handles export/read failures, supports FileReader fallback, and hydrates SessionSummaryCard cleanly", async () => {
    const onImportBackup = vi.fn((raw: string) => parseProgressBackup(raw));
    const throwingExport = vi.fn(() => {
      throw new Error("boom");
    });

    const { unmount } = render(
      <ProgressBackupControl
        onExportBackup={throwingExport}
        onImportBackup={onImportBackup}
        layout="summary"
      />,
    );

    const exportBtn = screen.getByRole("button", { name: "Export backup" });
    const importBtn = screen.getByRole("button", { name: "Import backup" });
    const fileInput = screen.getByLabelText(
      "Import backup JSON file",
    ) as HTMLInputElement;

    // 375px layout safety classes on summary buttons
    expect(exportBtn).toHaveClass("max-w-full");
    expect(importBtn).toHaveClass("max-w-full");
    expect(exportBtn.parentElement).toHaveClass("flex-wrap");

    // Visible Import button triggers click on the hidden file input
    const inputClickSpy = vi
      .spyOn(fileInput, "click")
      .mockImplementation(() => {});
    fireEvent.click(importBtn);
    expect(inputClickSpy).toHaveBeenCalledTimes(1);
    inputClickSpy.mockRestore();

    // Throwing export surfaces accessible alert feedback with break-words wrapping
    fireEvent.click(exportBtn);
    const exportAlert = screen.getByRole("alert");
    expect(exportAlert).toHaveTextContent("Could not export backup file.");
    expect(exportAlert).toHaveClass("break-words");

    // Empty file picker cancellation is a safe no-op
    fireEvent.change(fileInput, { target: { files: [] } });
    expect(onImportBackup).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Could not export backup file.",
    );

    // Rejecting file.text() surfaces file-read alert without invoking onImportBackup
    const unreadableFile = createJsonFile("{}");
    Object.defineProperty(unreadableFile, "text", {
      value: () => Promise.reject(new Error("disk read error")),
    });
    fireEvent.change(fileInput, { target: { files: [unreadableFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not read the selected backup file.",
    );
    expect(onImportBackup).not.toHaveBeenCalled();

    // FileReader fallback path when File.prototype.text is unavailable
    const validPayload = serializeProgressBackup(
      { masteredIds: ["card-web"], reviewIds: [], bookmarkedIds: [] },
      { lastActiveDate: "2026-04-15", todayCount: 1, streakDays: 2 },
      "2026-04-15T12:00:00.000Z",
    );
    const fallbackFile = createJsonFile(validPayload);
    Object.defineProperty(fallbackFile, "text", { value: undefined });
    fireEvent.change(fileInput, { target: { files: [fallbackFile] } });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Backup imported \(1 mastered, 0 review, 2d streak\)\./i,
    );
    expect(fileInput.value).toBe("");
    unmount();

    // Unavailable URL.createObjectURL surfaces browser-unavailable alert
    const originalCreate = URL.createObjectURL;
    Object.defineProperty(URL, "createObjectURL", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    try {
      const { unmount: unmountUnavailable } = render(
        <ProgressBackupControl
          onExportBackup={() => validPayload}
          onImportBackup={onImportBackup}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Export backup" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Export is unavailable in this browser.",
      );
      unmountUnavailable();
    } finally {
      Object.defineProperty(URL, "createObjectURL", {
        value: originalCreate,
        configurable: true,
        writable: true,
      });
    }

    // SessionSummaryCard with backup controls hydrates cleanly from SSR
    const noop = () => {};
    const summaryEl = (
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
        hasProgress={true}
        canStudyAgain={true}
        onStudyReviewQueue={noop}
        onStudyWeakestTopic={noop}
        onStudyAgain={noop}
        onResetFilters={noop}
        onResetProgress={noop}
        onExportBackup={() => "{}"}
        onImportBackup={parseProgressBackup}
      />
    );
    const summaryHtml = renderToString(summaryEl);
    expect(summaryHtml).toContain("Export backup");
    expect(summaryHtml).toContain("Import backup");

    const container = document.createElement("div");
    container.innerHTML = summaryHtml;
    document.body.appendChild(container);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | null = null;
    try {
      await act(async () => {
        root = hydrateRoot(container, summaryEl);
      });
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      if (root) {
        await act(async () => {
          root?.unmount();
        });
      }
      errorSpy.mockRestore();
      container.remove();
    }
  });
});
