"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  clearCardNote,
  getNotesSnapshot,
  getServerNotesSnapshot,
  saveCardNote,
  subscribeNotes,
  type NotesMap,
} from "@/lib/notes/storage";
import { playSound } from "@/lib/sound";

/**
 * Return value for `useCardNotes`, exposing persisted notes and active-card editor controls.
 */
export interface UseCardNotesResult {
  notes: NotesMap;
  activeCardNote: string;
  isNoteEditorOpen: boolean;
  noteEditorFocusSignal: number;
  handleOpenNoteEditor: () => void;
  handleCloseNoteEditor: () => void;
  handleSaveNote: (rawNote: string) => void;
  handleDeleteNote: () => void;
}

/**
 * Subscribes to the local-first personal notes store via `useSyncExternalStore`
 * and manages inline note editor visibility and actions for the currently revealed card.
 */
export function useCardNotes(
  activeCardId: string | undefined,
  revealed: boolean,
): UseCardNotesResult {
  // useSyncExternalStore keeps SSR hydration deterministic (EMPTY_NOTES) and avoids
  // React 19 set-state-in-effect warnings when reading persisted localStorage notes.
  const notes = useSyncExternalStore(
    subscribeNotes,
    getNotesSnapshot,
    getServerNotesSnapshot,
  );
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
      saveCardNote(activeCardId, rawNote);
      setEditingCardId(null);
      playSound("tick");
    },
    [activeCardId],
  );

  const handleDeleteNote = useCallback(() => {
    if (!activeCardId) return;
    clearCardNote(activeCardId);
    setEditingCardId(null);
    playSound("tick");
  }, [activeCardId]);

  return {
    notes,
    activeCardNote,
    isNoteEditorOpen,
    noteEditorFocusSignal,
    handleOpenNoteEditor,
    handleCloseNoteEditor,
    handleSaveNote,
    handleDeleteNote,
  };
}
