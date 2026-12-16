import { describe, expect, it } from "vitest";
import {
  BACKUP_SCHEMA_VERSION,
  MAX_BACKUP_BYTES,
  buildBackupFilename,
  createProgressBackup,
  formatBackupImportMessage,
  normalizeProgressState,
  parseProgressBackup,
  serializeProgressBackup,
} from "@/lib/progress/backup";
import { EMPTY_PROGRESS } from "@/lib/progress/storage";
import { EMPTY_STREAK } from "@/lib/streak/storage";

describe("progress & streak backup helpers", () => {
  it("normalizes and dedupes IDs while giving reviewIds precedence over masteredIds", () => {
    const normalized = normalizeProgressState({
      masteredIds: ["card-a", "card-b", "card-a", "", "   ", "card-c"],
      reviewIds: ["card-b", "card-d", "card-b", ""],
      bookmarkedIds: ["card-c", "card-c", "  ", "card-b"],
    });

    expect(normalized).toEqual({
      masteredIds: ["card-a", "card-c"],
      reviewIds: ["card-b", "card-d"],
      bookmarkedIds: ["card-c", "card-b"],
    });
  });

  it("filters unknown IDs against allowedCardIds while preserving deduping and reviewIds precedence", () => {
    const allowed = new Set(["card-a", "card-b", "card-c"]);
    const filtered = normalizeProgressState(
      {
        masteredIds: ["unknown-1", "card-a", "card-b", "card-a", ""],
        reviewIds: ["unknown-2", "card-b", "card-b"],
        bookmarkedIds: ["unknown-3", "card-c", "card-c"],
      },
      allowed,
    );

    expect(filtered).toEqual({
      masteredIds: ["card-a"],
      reviewIds: ["card-b"],
      bookmarkedIds: ["card-c"],
    });

    // Empty allowlist strips every ID cleanly
    expect(
      normalizeProgressState(
        {
          masteredIds: ["card-a"],
          reviewIds: ["card-b"],
          bookmarkedIds: ["card-c"],
        },
        new Set(),
      ),
    ).toEqual(EMPTY_PROGRESS);
  });

  it("filters unknown IDs during parseProgressBackup when allowedCardIds is passed and formats filtered counts", () => {
    const raw = serializeProgressBackup(
      {
        masteredIds: ["card-web", "stale-mastered", "card-db", "card-web"],
        reviewIds: ["card-db", "stale-review"],
        bookmarkedIds: ["stale-bookmark", "card-web"],
      },
      {
        lastActiveDate: "2026-04-15",
        todayCount: 2,
        streakDays: 4,
      },
      "2026-04-15T12:00:00.000Z",
    );

    const parsed = parseProgressBackup(raw, new Set(["card-web", "card-db"]));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.progress).toEqual({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-web"],
      });
      expect(formatBackupImportMessage(parsed.data)).toBe(
        "Backup imported (1 mastered, 1 review, 4d streak).",
      );
    }
  });

  it("round-trips valid v1 progress and streak backups cleanly", () => {
    const serialized = serializeProgressBackup(
      {
        masteredIds: ["card-1", "card-2"],
        reviewIds: ["card-2", "card-3"],
        bookmarkedIds: ["card-1", "card-1"],
      },
      {
        lastActiveDate: "2026-04-15",
        todayCount: 3,
        streakDays: 4,
      },
      "2026-04-15T18:30:00.000Z",
    );

    const parsed = parseProgressBackup(serialized);
    expect(parsed).toEqual({
      ok: true,
      data: {
        version: BACKUP_SCHEMA_VERSION,
        exportedAt: "2026-04-15T18:30:00.000Z",
        progress: {
          masteredIds: ["card-1"],
          reviewIds: ["card-2", "card-3"],
          bookmarkedIds: ["card-1"],
        },
        streak: {
          lastActiveDate: "2026-04-15",
          todayCount: 3,
          streakDays: 4,
        },
      },
    });
  });

  it("accepts empty progress and empty streak backups and normalizes imported overlaps", () => {
    const emptyBackup = createProgressBackup(
      EMPTY_PROGRESS,
      EMPTY_STREAK,
      "2026-04-15T00:00:00.000Z",
    );
    expect(parseProgressBackup(JSON.stringify(emptyBackup))).toEqual({
      ok: true,
      data: emptyBackup,
    });

    const overlappingRaw = JSON.stringify({
      version: 1,
      exportedAt: "2026-04-15T12:00:00+05:30",
      progress: {
        masteredIds: ["card-web", "card-db", "card-web"],
        reviewIds: ["card-db", "card-db"],
        bookmarkedIds: ["card-web", "", "card-web"],
      },
      streak: {
        lastActiveDate: "2026-04-15",
        todayCount: 2,
        streakDays: 1,
      },
    });

    const parsed = parseProgressBackup(overlappingRaw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.progress).toEqual({
        masteredIds: ["card-web"],
        reviewIds: ["card-db"],
        bookmarkedIds: ["card-web"],
      });
    }
  });

  it("rejects empty, oversized, malformed, non-object, and unsupported-version payloads", () => {
    expect(parseProgressBackup("")).toEqual({
      ok: false,
      error: "Backup file is empty.",
    });
    expect(parseProgressBackup("   \n\t  ")).toEqual({
      ok: false,
      error: "Backup file is empty.",
    });
    expect(parseProgressBackup("x".repeat(MAX_BACKUP_BYTES + 1))).toEqual({
      ok: false,
      error: "Backup file is too large (max 1 MB).",
    });
    expect(parseProgressBackup("{not-json")).toEqual({
      ok: false,
      error: "Backup file is not valid JSON.",
    });
    expect(parseProgressBackup("[]")).toEqual({
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    });
    expect(parseProgressBackup("null")).toEqual({
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    });
    expect(
      parseProgressBackup(
        JSON.stringify({
          version: 2,
          exportedAt: "2026-04-15T12:00:00.000Z",
          progress: EMPTY_PROGRESS,
          streak: EMPTY_STREAK,
        }),
      ),
    ).toEqual({
      ok: false,
      error: "Unsupported backup version. Expected version 1.",
    });
  });

  it("rejects schema-invalid timestamps, progress fields, and inconsistent streak payloads", () => {
    const badTimestamp = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "not-a-timestamp",
        progress: EMPTY_PROGRESS,
        streak: EMPTY_STREAK,
      }),
    );
    expect(badTimestamp.ok).toBe(false);
    if (!badTimestamp.ok) {
      expect(badTimestamp.error).toMatch(/exportedAt/i);
    }

    const badProgress = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-04-15T12:00:00.000Z",
        progress: {
          masteredIds: [123],
          reviewIds: [],
          bookmarkedIds: [],
        },
        streak: EMPTY_STREAK,
      }),
    );
    expect(badProgress.ok).toBe(false);
    if (!badProgress.ok) {
      expect(badProgress.error).toMatch(/progress\.masteredIds/i);
    }

    const badStreakDate = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-04-15T12:00:00.000Z",
        progress: EMPTY_PROGRESS,
        streak: {
          lastActiveDate: "2026-02-30",
          todayCount: 1,
          streakDays: 1,
        },
      }),
    );
    expect(badStreakDate.ok).toBe(false);
    if (!badStreakDate.ok) {
      expect(badStreakDate.error).toMatch(/streak\.lastActiveDate/i);
    }

    const inconsistentStreak = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-04-15T12:00:00.000Z",
        progress: EMPTY_PROGRESS,
        streak: {
          lastActiveDate: null,
          todayCount: 2,
          streakDays: 3,
        },
      }),
    );
    expect(inconsistentStreak.ok).toBe(false);
    if (!inconsistentStreak.ok) {
      expect(inconsistentStreak.error).toMatch(/streak/i);
    }
  });

  it("builds a local-calendar-dated backup filename", () => {
    expect(buildBackupFilename(new Date(2026, 3, 5, 23, 45, 0))).toBe(
      "flick-backup-2026-04-05.json",
    );
  });

  it("round-trips default exportedAt timestamps and preserves unknown card IDs while deduping overlaps", () => {
    const serialized = serializeProgressBackup(
      {
        masteredIds: ["unknown-legacy-1", "card-web", "overlap-unknown"],
        reviewIds: ["overlap-unknown", "future-card-99"],
        bookmarkedIds: ["future-card-99", "future-card-99"],
      },
      EMPTY_STREAK,
    );

    const parsed = parseProgressBackup(serialized);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.version).toBe(BACKUP_SCHEMA_VERSION);
      expect(Number.isNaN(Date.parse(parsed.data.exportedAt))).toBe(false);
      expect(parsed.data.progress).toEqual({
        masteredIds: ["unknown-legacy-1", "card-web"],
        reviewIds: ["overlap-unknown", "future-card-99"],
        bookmarkedIds: ["future-card-99"],
      });
    }
  });

  it("rejects missing version/sections, JSON primitives, and offset-less timestamps", () => {
    expect(parseProgressBackup("42")).toEqual({
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    });
    expect(parseProgressBackup('"string-payload"')).toEqual({
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    });

    const missingVersion = parseProgressBackup(
      JSON.stringify({
        exportedAt: "2026-04-15T12:00:00.000Z",
        progress: EMPTY_PROGRESS,
        streak: EMPTY_STREAK,
      }),
    );
    expect(missingVersion.ok).toBe(false);
    if (!missingVersion.ok) {
      expect(missingVersion.error).toMatch(/version/i);
    }

    const noOffsetTimestamp = parseProgressBackup(
      JSON.stringify({
        version: 1,
        exportedAt: "2026-04-15T12:00:00",
        progress: EMPTY_PROGRESS,
        streak: EMPTY_STREAK,
      }),
    );
    expect(noOffsetTimestamp.ok).toBe(false);
    if (!noOffsetTimestamp.ok) {
      expect(noOffsetTimestamp.error).toMatch(/exportedAt/i);
    }
  });
});
