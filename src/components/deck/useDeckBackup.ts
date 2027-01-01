"use client";

import { useCallback, useMemo, useState } from "react";
import type { Card } from "@/lib/cards/schema";
import {
  formatBackupImportMessage,
  parseProgressBackup,
  serializeProgressBackup,
  type ProgressBackupParseResult,
} from "@/lib/progress/backup";
import { getProgressSnapshot, saveProgress } from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import { EMPTY_SRS, saveSrs } from "@/lib/srs/schedule";
import { getStreakSnapshot, type StreakState } from "@/lib/streak/storage";

const defaultResetSrs = (): void => {
  saveSrs(EMPTY_SRS);
};

/**
 * Options for coordinating local progress and streak backup export/import inside the deck.
 */
export interface UseDeckBackupOptions {
  /** Active concept cards used to filter out stale/unknown card IDs during backup restore. */
  cards: readonly Card[];
  restoreStreak: (previous: StreakState) => void;
  /** Clears persisted SRS schedules (`flick.srs.v1`) on valid backup restore; defaults to saving `EMPTY_SRS`. */
  resetSrs?: () => void;
  onRestored: () => void;
}

/**
 * Encapsulates JSON progress/streak backup export, active-card-filtered Zod-validated import
 * (clearing stale spaced-repetition schedules on valid restore), and persistent deck-level
 * import confirmation state that survives `restartPass()`.
 */
export function useDeckBackup({
  cards,
  restoreStreak,
  resetSrs = defaultResetSrs,
  onRestored,
}: UseDeckBackupOptions) {
  const [backupImportNotice, setBackupImportNotice] = useState<string | null>(
    null,
  );

  // Build an active card allowlist so restored backups never persist unknown/stale IDs.
  const activeCardIds = useMemo(
    () => new Set(cards.map((card) => card.id)),
    [cards],
  );

  const dismissBackupNotice = useCallback(() => {
    setBackupImportNotice(null);
  }, []);

  const handleExportBackup = useCallback((): string => {
    // Clear any prior import confirmation banner when starting a new export action.
    setBackupImportNotice(null);
    // Read live store snapshots so exports right after a triage never capture stale state.
    const serialized = serializeProgressBackup(
      getProgressSnapshot(),
      getStreakSnapshot(),
    );
    playSound("tick");
    return serialized;
  }, []);

  const handleImportBackup = useCallback(
    (rawJson: string): ProgressBackupParseResult => {
      const result = parseProgressBackup(rawJson, activeCardIds);
      if (!result.ok) {
        // Clear stale import confirmation if a follow-up restore fails validation.
        setBackupImportNotice(null);
        return result;
      }
      // Restore progress and streak with active-card-filtered IDs, clear stale SRS schedules so
      // restored cards never inherit pre-import due dates or Leitner steps, and reset session state.
      saveProgress(result.data.progress);
      restoreStreak(result.data.streak);
      resetSrs();
      onRestored();
      // Keep confirmation at deck level so imports from SessionSummaryCard remain visible after restartPass().
      setBackupImportNotice(formatBackupImportMessage(result.data));
      playSound("tick");
      return result;
    },
    [activeCardIds, onRestored, resetSrs, restoreStreak],
  );

  return {
    backupImportNotice,
    dismissBackupNotice,
    handleExportBackup,
    handleImportBackup,
  };
}
