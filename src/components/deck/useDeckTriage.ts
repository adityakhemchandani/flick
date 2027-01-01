"use client";

import { useCallback, useState } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import { EMPTY_NOTES, type NotesMap } from "@/lib/notes/storage";
import {
  markCardStatus,
  saveProgress,
  toggleBookmark,
  type ProgressState,
} from "@/lib/progress/storage";
import { playSound } from "@/lib/sound";
import { EMPTY_SRS, type SrsMap } from "@/lib/srs/schedule";
import type { StreakState } from "@/lib/streak/storage";
import type {
  PassSize,
  SessionCompleteReason,
  SessionTriageMap,
  StatusFilter,
  UndoSnapshot,
} from "./constants";
import { resolveRestoredUndo } from "./filterDeckCards";
import { resolveSessionTriageTransition } from "./sessionSummary";
import type { DeckFilterPatch } from "./useDeckFilters";

/**
 * Inputs for coordinating card triage, bookmarking, and 1-step undo transitions.
 */
export interface UseDeckTriageOptions {
  cards: readonly Card[];
  progress: ProgressState;
  notes?: NotesMap;
  srs?: SrsMap;
  activeCard: Card | undefined;
  filteredCards: readonly Card[];
  availableCardCount: number;
  safeIndex: number;
  revealed: boolean;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  passSize: PassSize;
  sprintCardIds: readonly string[] | null;
  retryCardIds?: readonly string[] | null;
  sessionOrderIds: readonly string[] | null;
  sessionTriage: SessionTriageMap;
  recordTriage: () => StreakState;
  restoreStreak: (previous: StreakState) => void;
  recordSrsTriage?: (
    cardId: string,
    status: "mastered" | "review",
    isAlreadyMastered: boolean,
  ) => SrsMap;
  restoreSrs?: (previous: SrsMap) => void;
  lockSessionOrder: () => void;
  lockSprintSlice: () => void;
  setSessionOrderIds: (ids: readonly string[] | null) => void;
  setSessionTriage: (triage: SessionTriageMap) => void;
  setSessionCompleteReason: (reason: SessionCompleteReason | null) => void;
  restoreSession: (triage: SessionTriageMap) => void;
  applyFilters: (patch: DeckFilterPatch) => void;
  resetCardView: (index?: number) => void;
  restoreCardView: (index: number, nextRevealed: boolean) => void;
  handleStep: (delta: number) => void;
}

/**
 * Encapsulates card triage (`mastered` / `review`), bookmark toggles, and 1-step undo
 * snapshot capture/restoration across queue-isolating filters and focused study sprints.
 */
export function useDeckTriage({
  cards,
  progress,
  notes = EMPTY_NOTES,
  srs = EMPTY_SRS,
  activeCard,
  filteredCards,
  availableCardCount,
  safeIndex,
  revealed,
  selectedTopic,
  selectedDifficulty,
  statusFilter,
  passSize,
  sprintCardIds,
  retryCardIds = null,
  sessionOrderIds,
  sessionTriage,
  recordTriage,
  restoreStreak,
  recordSrsTriage,
  restoreSrs,
  lockSessionOrder,
  lockSprintSlice,
  setSessionOrderIds,
  setSessionTriage,
  setSessionCompleteReason,
  restoreSession,
  applyFilters,
  resetCardView,
  restoreCardView,
  handleStep,
}: UseDeckTriageOptions) {
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);

  const clearUndoSnapshot = useCallback(() => {
    setUndoSnapshot(null);
  }, []);

  const handleMark = useCallback(
    (status: "mastered" | "review") => {
      if (!activeCard) return;
      playSound(status === "mastered" ? "master" : "review");
      const previousStreak = recordTriage();
      // Review takes precedence over mastered on overlapping storage payloads when resolving the next SRS step.
      const isAlreadyMastered =
        progress.masteredIds.includes(activeCard.id) &&
        !progress.reviewIds.includes(activeCard.id);
      const previousSrs = recordSrsTriage?.(
        activeCard.id,
        status,
        isAlreadyMastered,
      );
      // Snapshot triage sets, SRS schedule, streak state, session order, sprint slice, and filter context
      // (excluding bookmarkedIds) so Undo restores triage without erasing later bookmarks.
      setUndoSnapshot({
        masteredIds: progress.masteredIds,
        reviewIds: progress.reviewIds,
        previousSrs,
        previousStreak,
        sessionTriage,
        sessionOrderIds,
        passSize,
        sprintCardIds,
        index: safeIndex,
        revealed,
        selectedTopic,
        selectedDifficulty,
        statusFilter,
        retryCardIds,
      });
      lockSessionOrder();

      const transition = resolveSessionTriageTransition(
        filteredCards,
        activeCard.id,
        safeIndex,
        statusFilter,
        status,
        sessionTriage,
        availableCardCount > filteredCards.length,
      );
      setSessionTriage(transition.nextSessionTriage);
      saveProgress(markCardStatus(progress, activeCard.id, status));

      if (transition.completeReason) {
        setSessionCompleteReason(transition.completeReason);
        resetCardView(
          transition.removedFromQueue ? transition.nextIndexAfterRemoval : 0,
        );
        return;
      }
      if (transition.removedFromQueue) {
        // Triaging a card out of the active queue (due, mastering in review, reviewing in mastered,
        // or any triage in unseen) removes it immediately; clamp index in place so the next card is not skipped.
        resetCardView(transition.nextIndexAfterRemoval);
        return;
      }
      handleStep(1);
    },
    [
      activeCard,
      availableCardCount,
      filteredCards,
      handleStep,
      lockSessionOrder,
      passSize,
      progress,
      recordSrsTriage,
      recordTriage,
      resetCardView,
      retryCardIds,
      revealed,
      safeIndex,
      selectedDifficulty,
      selectedTopic,
      sessionOrderIds,
      sessionTriage,
      setSessionCompleteReason,
      setSessionTriage,
      sprintCardIds,
      statusFilter,
    ],
  );

  const handleBookmark = useCallback(() => {
    if (!activeCard) return;
    playSound("tick");
    const removedFromBookmarkedQueue =
      statusFilter === "bookmarked" &&
      progress.bookmarkedIds.includes(activeCard.id);
    if (removedFromBookmarkedQueue) {
      lockSprintSlice();
    }

    saveProgress(toggleBookmark(progress, activeCard.id));

    // When unbookmarking shrinks the bookmarked view, clamp the index and reset card state
    // so the revealed explanation does not bleed onto the next card.
    if (removedFromBookmarkedQueue) {
      const nextLength = filteredCards.length - 1;
      resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
    }
  }, [
    activeCard,
    filteredCards.length,
    lockSprintSlice,
    progress,
    resetCardView,
    safeIndex,
    statusFilter,
  ]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) return;
    playSound("tick");
    // Merge snapshot triage sets and SRS with live bookmarkedIds and notes to clamp index for shrunk filters.
    const { restoredProgress, clampedIndex } = resolveRestoredUndo(
      cards,
      undoSnapshot,
      progress.bookmarkedIds,
      notes,
      srs,
    );

    saveProgress(restoredProgress);
    if (undoSnapshot.previousSrs !== undefined) {
      restoreSrs?.(undoSnapshot.previousSrs);
    }
    restoreStreak(undoSnapshot.previousStreak);
    applyFilters({
      selectedTopic: undoSnapshot.selectedTopic,
      selectedDifficulty: undoSnapshot.selectedDifficulty,
      statusFilter: undoSnapshot.statusFilter,
      passSize: undoSnapshot.passSize,
      sprintCardIds: undoSnapshot.sprintCardIds,
      retryCardIds: undoSnapshot.retryCardIds ?? null,
    });
    restoreCardView(clampedIndex, undoSnapshot.revealed);
    restoreSession(undoSnapshot.sessionTriage);
    setSessionOrderIds(undoSnapshot.sessionOrderIds);
    setUndoSnapshot(null);
  }, [
    applyFilters,
    cards,
    notes,
    progress.bookmarkedIds,
    restoreCardView,
    restoreSession,
    restoreSrs,
    restoreStreak,
    setSessionOrderIds,
    srs,
    undoSnapshot,
  ]);

  return {
    undoSnapshot,
    clearUndoSnapshot,
    handleMark,
    handleBookmark,
    handleUndo,
  };
}
