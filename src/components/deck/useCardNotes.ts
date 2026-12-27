"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  clearCardNote,
  getNotesSnapshot,
  getServerNotesSnapshot,
  MAX_NOTE_LENGTH,
  saveCardNote,
  subscribeNotes,
  type NotesMap,
} from "@/lib/notes/storage";
import { playSound } from "@/lib/sound";
import type { StatusFilter } from "./constants";
import { hasCardNote } from "./deckCounts";

/**
 * Subscribes once to the local-first personal notes store via `useSyncExternalStore`,
 * keeping SSR hydration deterministic (`EMPTY_NOTES`) without `setState` inside `useEffect`.
 */
export function useNotesSnapshot(): NotesMap {
  return useSyncExternalStore(
    subscribeNotes,
    getNotesSnapshot,
    getServerNotesSnapshot,
  );
}

/**
 * Inputs for managing active-card personal study note editing and `Noted` queue shrink handling.
 */
export interface UseCardNotesOptions {
  notes: NotesMap;
  activeCardId: string | undefined;
  revealed: boolean;
  statusFilter: StatusFilter;
  filteredCount: number;
  safeIndex: number;
  lockSprintSlice: () => void;
  resetCardView: (index?: number) => void;
}

/**
 * Return value for `useCardNotes`, exposing active-card note text and editor controls.
 */
export interface UseCardNotesResult {
  activeCardNote: string;
  isNoteEditorOpen: boolean;
  noteEditorFocusSignal: number;
  handleOpenNoteEditor: () => void;
  handleCloseNoteEditor: () => void;
  handleSaveNote: (rawNote: string) => void;
  handleDeleteNote: () => void;
}

/**
 * Manages inline personal note editor visibility and save/delete actions for the currently
 * revealed card, locking sprint slices and clamping the index when removing a note shrinks
 * the `Noted` queue filter.
 */
export function useCardNotes({
  notes,
  activeCardId,
  revealed,
  statusFilter,
  filteredCount,
  safeIndex,
  lockSprintSlice,
  resetCardView,
}: UseCardNotesOptions): UseCardNotesResult {
  // Store the card ID currently being edited so switching cards or unrevealing closes the editor automatically.
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  // Monotonic signal lets pressing `N` re-focus the textarea even if the editor is already open.
  const [noteEditorFocusSignal, setNoteEditorFocusSignal] = useState(0);

  const activeCardNote =
    activeCardId && Object.prototype.hasOwnProperty.call(notes, activeCardId)
      ? notes[activeCardId]
      : "";
  const isNoteEditorOpen = Boolean(
    activeCardId && revealed && editingCardId === activeCardId,
  );

  const handleOpenNoteEditor = useCallback(() => {
    if (!activeCardId || !revealed) return;
    setEditingCardId(activeCardId);
    setNoteEditorFocusSignal((prev) => prev + 1);
  }, [activeCardId, revealed]);

  const handleCloseNoteEditor = useCallback(() => {
    setEditingCardId(null);
  }, []);

  const handleSaveNote = useCallback(
    (rawNote: string) => {
      if (!activeCardId) return;
      const normalizedNote = rawNote.trim().slice(0, MAX_NOTE_LENGTH).trim();
      const removedFromNotedQueue =
        statusFilter === "noted" &&
        normalizedNote.length === 0 &&
        hasCardNote(notes, activeCardId);
      if (removedFromNotedQueue) {
        // Lock the active sprint before mutating notes so deleting via blank save never refills past N.
        lockSprintSlice();
      }

      saveCardNote(activeCardId, rawNote);
      setEditingCardId(null);

      // Clamp index in place and reset reveal/dragX so the next card never inherits stale reveal state.
      if (removedFromNotedQueue) {
        const nextLength = filteredCount - 1;
        resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
      }
      playSound("tick");
    },
    [
      activeCardId,
      filteredCount,
      lockSprintSlice,
      notes,
      resetCardView,
      safeIndex,
      statusFilter,
    ],
  );

  const handleDeleteNote = useCallback(() => {
    if (!activeCardId) return;
    const removedFromNotedQueue =
      statusFilter === "noted" && hasCardNote(notes, activeCardId);
    if (removedFromNotedQueue) {
      // Lock the active sprint before mutating notes so queue removal never refills past N.
      lockSprintSlice();
    }

    clearCardNote(activeCardId);
    setEditingCardId(null);

    // Clamp index in place and reset reveal/dragX when removing the note shrinks the Noted queue.
    if (removedFromNotedQueue) {
      const nextLength = filteredCount - 1;
      resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
    }
    playSound("tick");
  }, [
    activeCardId,
    filteredCount,
    lockSprintSlice,
    notes,
    resetCardView,
    safeIndex,
    statusFilter,
  ]);

  return {
    activeCardNote,
    isNoteEditorOpen,
    noteEditorFocusSignal,
    handleOpenNoteEditor,
    handleCloseNoteEditor,
    handleSaveNote,
    handleDeleteNote,
  };
}
