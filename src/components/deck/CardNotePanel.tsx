"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Pencil, StickyNote, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { MAX_NOTE_LENGTH } from "@/lib/notes/storage";

/**
 * Props for the inline personal study note viewer and editor inside a revealed card.
 */
export interface CardNotePanelProps {
  /** Saved personal note text for the active card (empty string when none is saved). */
  note: string;
  /** Optional controlled editing flag (used by `ConceptDeck` to coordinate the `N` shortcut). */
  isEditing?: boolean;
  /** Monotonic signal incremented when the `N` shortcut requests focus on the note textarea. */
  focusSignal?: number;
  /** Optional controlled open callback paired with `isEditing`. */
  onOpenEditor?: () => void;
  /** Optional controlled close callback paired with `isEditing`. */
  onCloseEditor?: () => void;
  /** Persists the trimmed note text for the active card. */
  onSaveNote: (note: string) => void;
  /** Deletes the existing saved note for the active card. */
  onDeleteNote: () => void;
}

interface CardNoteEditorProps {
  initialNote: string;
  hasExistingNote: boolean;
  focusSignal?: number;
  onSave: (draft: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}

function CardNoteEditor({
  initialNote,
  hasExistingNote,
  focusSignal,
  onSave,
  onCancel,
  onDelete,
}: CardNoteEditorProps) {
  const [draft, setDraft] = useState(initialNote);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();
  const canSave = hasExistingNote || draft.trim().length > 0;

  // Focus the textarea on mount and whenever the `N` shortcut re-signals focus while open.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus({ preventScroll: true });
    const caret = textarea.value.length;
    textarea.setSelectionRange(caret, caret);
  }, [focusSignal]);

  const handleSubmit = () => {
    if (!canSave) return;
    onSave(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      // Prevent Escape from propagating to card or backdrop handlers.
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }

    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      handleSubmit();
    }
  };

  return (
    <div
      className="flex flex-col gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 cursor-auto dark:border-sky-400/25 dark:bg-sky-500/10"
      onPointerDownCapture={(e) => e.stopPropagation()}
      onKeyDown={handleKeyDown}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight text-sky-700 dark:text-sky-300 select-none">
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          Personal note
        </span>
        <span
          id={counterId}
          aria-live="polite"
          className="font-mono text-[11px] tabular-nums text-muted-foreground select-none"
        >
          {draft.length} / {MAX_NOTE_LENGTH}
        </span>
      </div>

      <textarea
        ref={textareaRef}
        aria-label="Personal note"
        aria-describedby={counterId}
        maxLength={MAX_NOTE_LENGTH}
        rows={3}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Jot down a mental hook, codebase analogy, or contrast..."
        className="w-full resize-y rounded-lg border border-border bg-surface px-3 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground select-text cursor-text focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            disabled={!canSave}
            className="select-none"
          >
            Save note
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onCancel}
            className="select-none"
          >
            Cancel
          </Button>
          {hasExistingNote && (
            <Button
              variant="warning"
              size="sm"
              onClick={onDelete}
              className="select-none"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete note
            </Button>
          )}
        </div>
        <span className="hidden text-[11px] text-muted-foreground select-none sm:inline">
          ⌘/Ctrl+Enter to save · Esc to cancel
        </span>
      </div>
    </div>
  );
}

/**
 * Displays a card's saved personal study note (selectable without triggering card drag)
 * and toggles an inline accessible editor supporting Save (`Cmd/Ctrl+Enter`), Cancel (`Esc`),
 * and Delete actions.
 */
export function CardNotePanel({
  note,
  isEditing: controlledEditing,
  focusSignal,
  onOpenEditor,
  onCloseEditor,
  onSaveNote,
  onDeleteNote,
}: CardNotePanelProps) {
  const [localEditing, setLocalEditing] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Gate focus restoration on explicit editor dismissal so mount/hydration never steals focus.
  const pendingTriggerFocusRef = useRef(false);

  const isEditing = controlledEditing ?? localEditing;
  const hasNote = note.trim().length > 0;

  useEffect(() => {
    if (!isEditing && pendingTriggerFocusRef.current) {
      pendingTriggerFocusRef.current = false;
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [isEditing]);

  const handleStartEditing = () => {
    pendingTriggerFocusRef.current = false;
    if (onOpenEditor) {
      onOpenEditor();
    } else {
      setLocalEditing(true);
    }
  };

  const handleDismiss = () => {
    pendingTriggerFocusRef.current = true;
    if (onCloseEditor) {
      onCloseEditor();
    } else {
      setLocalEditing(false);
    }
  };

  const handleSave = (draft: string) => {
    pendingTriggerFocusRef.current = true;
    if (!onCloseEditor) {
      setLocalEditing(false);
    }
    onSaveNote(draft);
  };

  const handleDelete = () => {
    pendingTriggerFocusRef.current = true;
    if (!onCloseEditor) {
      setLocalEditing(false);
    }
    onDeleteNote();
  };

  if (isEditing) {
    return (
      <CardNoteEditor
        initialNote={note}
        hasExistingNote={hasNote}
        focusSignal={focusSignal}
        onSave={handleSave}
        onCancel={handleDismiss}
        onDelete={handleDelete}
      />
    );
  }

  if (!hasNote) {
    return (
      <div
        className="cursor-auto"
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        <Button
          ref={triggerRef}
          variant="secondary"
          size="sm"
          onClick={handleStartEditing}
          className="select-none"
        >
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          Add note
        </Button>
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-2 rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5 cursor-auto dark:border-sky-400/20 dark:bg-sky-500/10"
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-tight text-sky-700 dark:text-sky-300 select-none">
          <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
          Personal note
        </span>
        <Button
          ref={triggerRef}
          variant="ghost"
          size="sm"
          onClick={handleStartEditing}
          className="h-7 px-2 text-xs select-none"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" />
          Edit note
        </Button>
      </div>
      {/* Re-enable text selection and stop pointer capture so learners can highlight notes without dragging the card. */}
      <p className="select-text cursor-text whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/90">
        {note}
      </p>
    </div>
  );
}
