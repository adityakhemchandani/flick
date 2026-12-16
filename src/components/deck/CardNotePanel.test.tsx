import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CardNotePanel } from "@/components/deck/CardNotePanel";
import { MAX_NOTE_LENGTH } from "@/lib/notes/storage";

describe("CardNotePanel", () => {
  it("opens the editor from Add note, enforces non-empty save, tracks live count, and saves via click or Cmd/Ctrl+Enter", () => {
    const onSaveNote = vi.fn();
    const onDeleteNote = vi.fn();

    render(
      <CardNotePanel
        note=""
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );

    const addButton = screen.getByRole("button", { name: "Add note" });
    expect(addButton.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(addButton);

    const textarea = screen.getByRole("textbox", { name: "Personal note" });
    expect(document.activeElement).toBe(textarea);
    expect(textarea).toHaveAttribute("maxLength", String(MAX_NOTE_LENGTH));
    expect(screen.getByText(`0 / ${MAX_NOTE_LENGTH}`)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Delete note" }),
    ).not.toBeInTheDocument();

    const saveButton = screen.getByRole("button", { name: "Save note" });
    expect(saveButton).toBeDisabled();

    // Whitespace-only input keeps Save note disabled for new notes
    fireEvent.change(textarea, { target: { value: "   " } });
    expect(saveButton).toBeDisabled();
    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });
    expect(onSaveNote).not.toHaveBeenCalled();

    // Typing valid text updates live count and enables Save note
    fireEvent.change(textarea, { target: { value: "Compare with POST" } });
    expect(screen.getByText(`17 / ${MAX_NOTE_LENGTH}`)).toBeInTheDocument();
    expect(saveButton).toBeEnabled();

    fireEvent.keyDown(textarea, { key: "Enter", ctrlKey: true });
    expect(onSaveNote).toHaveBeenCalledWith("Compare with POST");
    expect(
      screen.queryByRole("textbox", { name: "Personal note" }),
    ).not.toBeInTheDocument();
    // Focus restores to the trigger button after closing
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Add note" }),
    );
  });

  it("displays saved note as selectable text, supports Edit/Delete, and cancels on Escape without propagating", () => {
    const onSaveNote = vi.fn();
    const onDeleteNote = vi.fn();
    const parentKeyDown = vi.fn();
    const parentPointerDown = vi.fn();

    render(
      <div onKeyDown={parentKeyDown} onPointerDown={parentPointerDown}>
        <CardNotePanel
          note="Use PUT for full replacement."
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
        />
      </div>,
    );

    const savedParagraph = screen.getByText("Use PUT for full replacement.");
    expect(savedParagraph).toHaveClass("select-text", "cursor-text");

    // Pointer down inside the saved note stops propagation so card swipe drag is never triggered (LESSONS.md #18)
    fireEvent.pointerDown(savedParagraph);
    expect(parentPointerDown).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const textarea = screen.getByRole("textbox", { name: "Personal note" });
    expect(textarea).toHaveValue("Use PUT for full replacement.");
    expect(textarea).toHaveClass("select-text", "cursor-text");

    // Pointer down inside textarea also stops propagation
    fireEvent.pointerDown(textarea);
    expect(parentPointerDown).not.toHaveBeenCalled();

    // Pressing Escape cancels editing without propagating to parent card/backdrop handlers
    fireEvent.change(textarea, { target: { value: "Unsaved edit" } });
    fireEvent.keyDown(textarea, { key: "Escape" });
    expect(parentKeyDown).not.toHaveBeenCalled();
    expect(onSaveNote).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("textbox", { name: "Personal note" }),
    ).not.toBeInTheDocument();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Edit note" }),
    );

    // Re-open and click Delete note
    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const deleteBtn = screen.getByRole("button", { name: "Delete note" });
    expect(deleteBtn.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    fireEvent.click(deleteBtn);
    expect(onDeleteNote).toHaveBeenCalledTimes(1);
  });

  it("supports controlled editing state and re-focuses textarea when focusSignal increments", () => {
    const onOpenEditor = vi.fn();
    const onCloseEditor = vi.fn();
    const onSaveNote = vi.fn();
    const onDeleteNote = vi.fn();

    const { rerender } = render(
      <CardNotePanel
        note="Existing note"
        isEditing={false}
        focusSignal={0}
        onOpenEditor={onOpenEditor}
        onCloseEditor={onCloseEditor}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    expect(onOpenEditor).toHaveBeenCalledTimes(1);

    rerender(
      <CardNotePanel
        note="Existing note"
        isEditing={true}
        focusSignal={1}
        onOpenEditor={onOpenEditor}
        onCloseEditor={onCloseEditor}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );

    const textarea = screen.getByRole("textbox", { name: "Personal note" });
    expect(document.activeElement).toBe(textarea);

    // Move focus to Cancel button, then bump focusSignal (simulating `N` shortcut) -> focus returns to textarea
    const cancelBtn = screen.getByRole("button", { name: "Cancel" });
    cancelBtn.focus();
    expect(document.activeElement).toBe(cancelBtn);

    rerender(
      <CardNotePanel
        note="Existing note"
        isEditing={true}
        focusSignal={2}
        onOpenEditor={onOpenEditor}
        onCloseEditor={onCloseEditor}
        onSaveNote={onSaveNote}
        onDeleteNote={onDeleteNote}
      />,
    );
    expect(document.activeElement).toBe(textarea);

    fireEvent.click(cancelBtn);
    expect(onCloseEditor).toHaveBeenCalledTimes(1);
  });

  it("allows saving whitespace-only drafts on existing notes to clear them, displays 500/500 count, and stops Add note pointerDown propagation", () => {
    const onSaveNote = vi.fn();
    const onDeleteNote = vi.fn();
    const parentPointerDown = vi.fn();

    const { rerender } = render(
      <div onPointerDown={parentPointerDown}>
        <CardNotePanel
          note=""
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
        />
      </div>,
    );

    fireEvent.pointerDown(screen.getByRole("button", { name: "Add note" }));
    expect(parentPointerDown).not.toHaveBeenCalled();

    rerender(
      <div onPointerDown={parentPointerDown}>
        <CardNotePanel
          note="Initial hook"
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));
    const textarea = screen.getByRole("textbox", { name: "Personal note" });

    // 500-character value displays exact limit counter
    fireEvent.change(textarea, {
      target: { value: "a".repeat(MAX_NOTE_LENGTH) },
    });
    expect(
      screen.getByText(`${MAX_NOTE_LENGTH} / ${MAX_NOTE_LENGTH}`),
    ).toBeInTheDocument();

    // Clearing to whitespace on an existing note keeps Save note enabled so saveCardNote can trim & delete
    fireEvent.change(textarea, { target: { value: "   " } });
    const saveButton = screen.getByRole("button", { name: "Save note" });
    expect(saveButton).toBeEnabled();
    fireEvent.click(saveButton);
    expect(onSaveNote).toHaveBeenCalledWith("   ");
  });
});
