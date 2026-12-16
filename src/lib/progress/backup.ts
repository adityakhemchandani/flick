import { z } from "zod";
import {
  ProgressStateSchema,
  type ProgressState,
} from "@/lib/progress/storage";
import {
  StreakStateSchema,
  getLocalDateString,
  type StreakState,
} from "@/lib/streak/storage";

/**
 * Current schema version written to and accepted from local JSON backup files.
 */
export const BACKUP_SCHEMA_VERSION = 1;

/**
 * Maximum backup payload size (in bytes) accepted before JSON parsing to guard against accidental large files.
 */
export const MAX_BACKUP_BYTES = 1_000_000;

/**
 * Zod boundary schema validating versioned local study progress and streak backup payloads.
 */
export const ProgressBackupSchema = z.object({
  version: z.literal(BACKUP_SCHEMA_VERSION),
  exportedAt: z.iso.datetime({ offset: true }),
  progress: ProgressStateSchema,
  streak: StreakStateSchema,
});

/**
 * Versioned local backup payload combining card progress and daily study streak state.
 */
export type ProgressBackup = z.infer<typeof ProgressBackupSchema>;

/**
 * Discriminated result returned by `parseProgressBackup` so callers can surface
 * structured validation errors without mutating live storage.
 */
export type ProgressBackupParseResult =
  | { ok: true; data: ProgressBackup }
  | { ok: false; error: string };

function dedupeNonEmptyIds(
  ids: readonly string[],
  allowedIds?: ReadonlySet<string>,
): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const id of ids) {
    if (id.trim().length === 0 || seen.has(id)) {
      continue;
    }
    // Drop stale/unknown IDs when an active card allowlist is provided (e.g., on deck backup import).
    if (allowedIds && !allowedIds.has(id)) {
      continue;
    }
    seen.add(id);
    normalized.push(id);
  }

  return normalized;
}

/**
 * Deduplicates persisted card IDs and drops blank entries (and unknown IDs when
 * `allowedCardIds` is provided) while preserving `reviewIds` precedence over
 * `masteredIds` when an ID appears in both lists.
 */
export function normalizeProgressState(
  progress: ProgressState,
  allowedCardIds?: ReadonlySet<string>,
): ProgressState {
  const reviewIds = dedupeNonEmptyIds(progress.reviewIds, allowedCardIds);
  const reviewSet = new Set(reviewIds);
  // Enforce review precedence over mastered on overlap to match priority.ts and markCardStatus().
  const masteredIds = dedupeNonEmptyIds(
    progress.masteredIds,
    allowedCardIds,
  ).filter((id) => !reviewSet.has(id));
  const bookmarkedIds = dedupeNonEmptyIds(
    progress.bookmarkedIds,
    allowedCardIds,
  );

  return {
    masteredIds,
    reviewIds,
    bookmarkedIds,
  };
}

/**
 * Builds a normalized v1 backup payload from current progress and streak snapshots.
 * Call only from explicit user actions (never during SSR render) when relying on the default timestamp.
 */
export function createProgressBackup(
  progress: ProgressState,
  streak: StreakState,
  exportedAt: string = new Date().toISOString(),
): ProgressBackup {
  return {
    version: BACKUP_SCHEMA_VERSION,
    exportedAt,
    progress: normalizeProgressState(progress),
    streak: {
      lastActiveDate: streak.lastActiveDate,
      todayCount: streak.todayCount,
      streakDays: streak.streakDays,
    },
  };
}

/**
 * Serializes current study progress and streak state into a formatted v1 JSON backup string.
 */
export function serializeProgressBackup(
  progress: ProgressState,
  streak: StreakState,
  exportedAt?: string,
): string {
  return JSON.stringify(
    createProgressBackup(progress, streak, exportedAt),
    null,
    2,
  );
}

/**
 * Builds a local-calendar-dated download filename (`flick-backup-YYYY-MM-DD.json`).
 */
export function buildBackupFilename(date: Date = new Date()): string {
  return `flick-backup-${getLocalDateString(date)}.json`;
}

/**
 * Formats a concise confirmation message summarizing restored progress and streak counts.
 */
export function formatBackupImportMessage(backup: ProgressBackup): string {
  const { masteredIds, reviewIds } = backup.progress;
  const { streakDays } = backup.streak;
  return `Backup imported (${masteredIds.length} mastered, ${reviewIds.length} review, ${streakDays}d streak).`;
}

/**
 * Parses and validates raw backup JSON against `ProgressBackupSchema`, returning
 * normalized progress/streak state (filtered against `allowedCardIds` when provided)
 * on success or a structured error message on failure.
 */
export function parseProgressBackup(
  raw: string,
  allowedCardIds?: ReadonlySet<string>,
): ProgressBackupParseResult {
  if (raw.length > MAX_BACKUP_BYTES) {
    return {
      ok: false,
      error: "Backup file is too large (max 1 MB).",
    };
  }

  if (raw.trim().length === 0) {
    return {
      ok: false,
      error: "Backup file is empty.",
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: "Backup file is not valid JSON.",
    };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return {
      ok: false,
      error: "Invalid backup format: expected a JSON object.",
    };
  }

  if (
    "version" in parsed &&
    parsed.version !== undefined &&
    parsed.version !== BACKUP_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      error: `Unsupported backup version. Expected version ${BACKUP_SCHEMA_VERSION}.`,
    };
  }

  const validated = ProgressBackupSchema.safeParse(parsed);
  if (!validated.success) {
    const firstIssue = validated.error.issues[0];
    const pathPrefix =
      firstIssue && firstIssue.path.length > 0
        ? `${firstIssue.path.join(".")}: `
        : "";
    const detail = firstIssue?.message ?? "schema validation failed";
    return {
      ok: false,
      error: `Invalid backup file (${pathPrefix}${detail}).`,
    };
  }

  return {
    ok: true,
    data: {
      ...validated.data,
      progress: normalizeProgressState(validated.data.progress, allowedCardIds),
    },
  };
}
