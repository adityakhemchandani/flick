import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DeckShortcutsDialog } from "@/components/deck/DeckShortcutsDialog";
import {
  DECK_SHORTCUTS,
  DECK_SWIPE_GESTURES,
  SWIPE_GESTURE_HINT,
} from "@/components/deck/shortcuts";

describe("DeckShortcutsDialog", () => {
  it("exposes dialog ARIA semantics, renders all shared shortcuts and swipe gestures, focuses Close on mount, and restores focus on unmount", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Shortcuts";
    document.body.appendChild(trigger);
    trigger.focus();

    const onClose = vi.fn();
    const { unmount } = render(<DeckShortcutsDialog onClose={onClose} />);

    const dialog = screen.getByRole("dialog", {
      name: "Shortcuts & gestures",
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    const labelledBy = dialog.getAttribute("aria-labelledby");
    expect(labelledBy).toBeTruthy();
    const heading = document.getElementById(labelledBy!);
    expect(heading).toHaveTextContent("Shortcuts & gestures");

    const closeButton = within(dialog).getByRole("button", {
      name: "Close shortcuts dialog",
    });
    expect(document.activeElement).toBe(closeButton);

    const shortcutsList = within(dialog).getByRole("list");
    for (const shortcut of DECK_SHORTCUTS) {
      expect(within(shortcutsList).getByText(shortcut.label)).toBeInTheDocument();
      for (const key of shortcut.keys) {
        expect(
          within(shortcutsList).getAllByText(key).length,
        ).toBeGreaterThanOrEqual(1);
      }
    }

    for (const gesture of DECK_SWIPE_GESTURES) {
      expect(
        within(dialog).getAllByText(gesture.label).length,
      ).toBeGreaterThanOrEqual(1);
    }
    expect(within(dialog).getByText(SWIPE_GESTURE_HINT)).toBeInTheDocument();

    // All decorative icons inside the dialog are hidden from assistive technologies.
    const svgs = dialog.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("traps Tab and Shift+Tab focus within the dialog", () => {
    render(<DeckShortcutsDialog onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", {
      name: "Shortcuts & gestures",
    });
    const closeButton = within(dialog).getByRole("button", {
      name: "Close shortcuts dialog",
    });
    const doneButton = within(dialog).getByRole("button", { name: "Done" });

    // Shift+Tab from first focusable (Close) wraps to last focusable (Done)
    closeButton.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(doneButton);

    // Tab from last focusable (Done) wraps back to first focusable (Close)
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    // Tab when focus has left the dialog pulls focus back inside to first focusable
    closeButton.blur();
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(closeButton);

    // Shift+Tab when focus has left the dialog pulls focus back inside to last focusable
    doneButton.blur();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(doneButton);

    // Non-Tab keys do not hijack focus inside the dialog
    closeButton.focus();
    fireEvent.keyDown(dialog, { key: "ArrowDown" });
    expect(document.activeElement).toBe(closeButton);
  });

  it("renders deterministically via SSR renderToString and unmounts safely if previous trigger disconnects", () => {
    const html = renderToString(<DeckShortcutsDialog onClose={vi.fn()} />);
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("Shortcuts &amp; gestures");
    expect(html).toContain(SWIPE_GESTURE_HINT);

    const disconnectedTrigger = document.createElement("button");
    document.body.appendChild(disconnectedTrigger);
    disconnectedTrigger.focus();

    const { unmount } = render(<DeckShortcutsDialog onClose={vi.fn()} />);
    disconnectedTrigger.remove();

    expect(() => unmount()).not.toThrow();
  });

  it("dismisses on Escape, Close button, Done button, and direct backdrop click while ignoring clicks or drags starting inside", () => {
    const onClose = vi.fn();
    render(<DeckShortcutsDialog onClose={onClose} />);

    const dialog = screen.getByRole("dialog", {
      name: "Shortcuts & gestures",
    });
    const backdrop = dialog.parentElement;
    expect(backdrop).not.toBeNull();

    // Clicking inside the dialog does not dismiss it
    fireEvent.mouseDown(dialog);
    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    // Dragging from inside the dialog and releasing on the backdrop does not dismiss it
    fireEvent.mouseDown(dialog);
    fireEvent.click(backdrop!);
    expect(onClose).not.toHaveBeenCalled();

    // Clicking directly on the backdrop dismisses it
    fireEvent.click(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Pressing Escape dismisses it
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);

    // Close icon button dismisses it
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Close shortcuts dialog" }),
    );
    expect(onClose).toHaveBeenCalledTimes(3);

    // Footer Done button dismisses it
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
