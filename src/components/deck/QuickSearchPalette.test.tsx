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
    expect(input).toHaveAttribute("aria-expanded", "true");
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

  it("supports pointer hover/click selection, resets highlight index on query change, and closes via Close button", () => {
    const onSelectCard = vi.fn();
    const onClose = vi.fn();

    render(
      <QuickSearchPalette
        cards={THREE_CARDS}
        progress={{
          masteredIds: ["card-web"],
          reviewIds: ["card-db"],
          bookmarkedIds: ["card-cap"],
        }}
        onSelectCard={onSelectCard}
        onClose={onClose}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    let options = screen.getAllByRole("option");

    // Pointer hover highlights the hovered option; query change resets highlight back to index 0
    fireEvent.mouseEnter(options[2]);
    expect(options[2]).toHaveAttribute("aria-selected", "true");

    fireEvent.change(input, { target: { value: "Idempotent" } });
    options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveAttribute("aria-selected", "true");

    // Clicking an option selects its card ID
    fireEvent.click(options[0]);
    expect(onSelectCard).toHaveBeenCalledWith("card-web");

    // Close button invokes onClose
    fireEvent.click(screen.getByRole("button", { name: "Close search" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("sets aria-expanded=false and clears aria-controls and aria-activedescendant when results are empty, then restores them", () => {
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
    const initialListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", initialListbox.id);
    expect(input).toHaveAttribute("aria-activedescendant");

    // Non-matching query unmounts the listbox and collapses combobox ARIA state
    fireEvent.change(input, { target: { value: "nonexistent-concept" } });
    expect(
      screen.queryByRole("listbox", { name: "Matching concepts" }),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");

    // Keyboard navigation/selection on empty results must be a safe no-op
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onSelectCard).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");

    // Restoring matching results via Clear search re-mounts the listbox and restores ARIA state
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    const clearedListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    const clearedOptions = screen.getAllByRole("option");
    expect(clearedOptions).toHaveLength(THREE_CARDS.length);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", clearedListbox.id);
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      clearedOptions[0].id,
    );

    // Narrowing to a non-matching query then typing a matching query also restores ARIA state
    fireEvent.change(input, { target: { value: "zzzznotfound" } });
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");

    fireEvent.change(input, { target: { value: "CAP" } });
    const restoredListbox = screen.getByRole("listbox", {
      name: "Matching concepts",
    });
    const restoredOptions = screen.getAllByRole("option");
    expect(restoredOptions).toHaveLength(1);
    expect(input).toHaveAttribute("aria-expanded", "true");
    expect(input).toHaveAttribute("aria-controls", restoredListbox.id);
    expect(input).toHaveAttribute(
      "aria-activedescendant",
      restoredOptions[0].id,
    );
  });

  it("renders collapsed combobox ARIA state when initialized with an empty deck", () => {
    render(
      <QuickSearchPalette
        cards={[]}
        progress={EMPTY_PROGRESS}
        onSelectCard={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByRole("combobox", { name: "Search concepts" });
    expect(
      screen.queryByRole("listbox", { name: "Matching concepts" }),
    ).not.toBeInTheDocument();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-controls");
    expect(input).not.toHaveAttribute("aria-activedescendant");
  });
});
