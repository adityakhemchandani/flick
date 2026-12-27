"use client";

import { useCallback, useState } from "react";
import {
  clearCardNote,
  saveCardNote,
  type NotesMap,
} from "@/lib/notes/storage";
import { playSound } from "@/lib/sound";
import type { StatusFilter } from "./constants";
import { hasCardNote } from "./deckCounts";

/**
 * Inputs for managing the active card's inline personal note editor and Noted-queue shrink handling.
 */
export interface UseCardNotesOptions {
  notes: NotesMap;
  activeCardId: string | undefined;
  revealed: boolean;
  statusFilter: StatusFilter;
  filteredCardCount: number;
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
 * Manages inline note editor visibility and save/delete actions for the currently revealed card,
 * clamping the active index and resetting reveal/drag state when deleting or blanking a note
 * removes the active card from the `noted` queue filter.
 */
export function useCardNotes({
  notes,
  activeCardId,
  revealed,
  statusFilter,
  filteredCardCount,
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

  const removeNoteFromActiveCard = useCallback(() => {
    if (!activeCardId) return;
    const removedFromNotedQueue =
      statusFilter === "noted" && hasCardNote(notes, activeCardId);
    if (removedFromNotedQueue) {
      // Pin any active sprint before shrinking the Noted queue so removed cards never refill past N.
      lockSprintSlice();
    }
    clearCardNote(activeCardId);
    setEditingCardId(null);
    playSound("tick");

    if (removedFromNotedQueue) {
      // Deleting or blanking a note inside the Noted queue removes the active card immediately;
      // clamp the index in place and reset reveal/drag state so the next card never inherits stale reveal.
      const nextLength = filteredCardCount - 1;
      resetCardView(nextLength <= 0 ? 0 : Math.min(safeIndex, nextLength - 1));
    }
  }, [
    activeCardId,
    filteredCardCount,
    lockSprintSlice,
    notes,
    resetCardView,
    safeIndex,
    statusFilter,
  ]);

  const handleSaveNote = useCallback(
    (rawNote: string) => {
      if (!activeCardId) return;
      // Saving whitespace/blank text removes any existing note, so route through Noted-queue shrink handling.
      if (rawNote.trim().length === 0) {
        removeNoteFromActiveCard();
        return;
      }
      saveCardNote(activeCardId, rawNote);
      setEditingCardId(null);
      playSound("tick");
    },
    [activeCardId, removeNoteFromActiveCard],
  );

  const handleDeleteNote = useCallback(() => {
    removeNoteFromActiveCard();
  }, [removeNoteFromActiveCard]);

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
