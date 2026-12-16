"use client";

import { useCallback } from "react";
import {
  parseProgressBackup,
  serializeProgressBackup,
  type ProgressBackupParseResult,
} from "@/lib/progress/backup";
import { getProgressSnapshot, saveProgress } from "@/lib/progress/storage";
import { getStreakSnapshot, type StreakState } from "@/lib/streak/storage";
import { playSound } from "@/lib/sound";

/**
 * Options for coordinating local progress and streak backup export/import inside the deck.
 */
export interface UseDeckBackupOptions {
  restoreStreak: (previous: StreakState) => void;
  onRestored: () => void;
}

/**
 * Encapsulates JSON progress/streak backup export and Zod-validated import callbacks.
 */
export function useDeckBackup({
  restoreStreak,
  onRestored,
}: UseDeckBackupOptions) {
  const handleExportBackup = useCallback((): string => {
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
      const result = parseProgressBackup(rawJson);
      if (!result.ok) return result;
      // Restore both stores and reset stale undo/session/card state cleanly without touching filters.
      saveProgress(result.data.progress);
      restoreStreak(result.data.streak);
      onRestored();
      playSound("tick");
      return result;
    },
    [onRestored, restoreStreak],
  );

  return {
    handleExportBackup,
    handleImportBackup,
  };
}
