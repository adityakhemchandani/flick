import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { QuickSearchPalette } from "@/components/deck/QuickSearchPalette";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";

const THREE_CARDS = [...TEST_CARDS, CAP_CARD];
const EMPTY_PROGRESS = {
  masteredIds: [],
  reviewIds: [],
  bookmarkedIds: [],
};

describe("QuickSearchPalette", () => {
  it("exposes dialog, combobox, and listbox ARIA semantics, focuses input, and restores focus on unmount", () => {
    const trigger = document.createElement("button");
    trigger.textContent = "Trigger";
    document.body.appendChild(trigger);
    trigger.focus();

    const onSelectCard = vi.fn();
    const onClose = vi.fn();
    const { unmount } = render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        activeCardId="card-web"
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    expect(document.activeElement).toBe(input);

    const listbox = screen.getByRole("listbox", { name: "Matching concepts" });
    expect(input).toHaveAttribute("aria-controls", listbox.id);

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
    expect(screen.getByText("Current")).toBeInTheDocument();

    unmount();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("navigates with ArrowDown/ArrowUp, selects on Enter, filters live, and supports Clear & Escape", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });

    // ArrowDown moves highlight to index 1 ("PostgreSQL MVCC"), ArrowUp wraps back
    fireEvent.keyDown(input, { key: "ArrowDown" });
    let options = screen.getAllByRole("option");
    expect(options[1]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledWith("card-db");

    // ArrowUp from index 1 -> 0, then ArrowUp wraps to last item (index 2)
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    options = screen.getAllByRole("option");
    expect(options[2]).toHaveAttribute("aria-selected", "true");

    // Filter to non-matching query -> empty status message, then clear restores all options
    fireEvent.change(input, { target: { value: "nonexistent-concept" } });
    expect(screen.getByRole("status")).toHaveTextContent(
      /No concepts match.*nonexistent-concept/,
    );
    expect(screen.queryAllByRole("option")).toHaveLength(0);

    // Pressing Enter on Clear button must not call onSelectCard
    const clearButton = screen.getByRole("button", { name: "Clear search" });
    fireEvent.keyDown(clearButton, { key: "Enter" });
    expect(onSelectCard).toHaveBeenCalledTimes(1);

    fireEvent.click(clearButton);
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(document.activeElement).toBe(input);

    // Escape closes the dialog
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("traps Tab focus inside the dialog and closes on backdrop mousedown", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={EMPTY_PROGRESS}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog", {
      name: "Quick search concepts",
    });
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    const closeButton = screen.getByRole("button", { name: "Close search" });

    // Shift+Tab from first focusable (input) wraps to last focusable (Close button)
    input.focus();
    fireEvent.keyDown(dialog, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(closeButton);

    // Tab from last focusable (Close button) wraps back to input
    fireEvent.keyDown(dialog, { key: "Tab" });
    expect(document.activeElement).toBe(input);

    // Clicking backdrop closes; clicking inside dialog does not
    fireEvent.mouseDown(dialog);
    expect(onClose).not.toHaveBeenCalled();

    const backdrop = dialog.parentElement;
    expect(backdrop).not.toBeNull();
    fireEvent.mouseDown(backdrop!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
