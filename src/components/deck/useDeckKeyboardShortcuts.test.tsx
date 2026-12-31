import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  useDeckKeyboardShortcuts,
  type DeckKeyboardShortcutOptions,
} from "@/components/deck/useDeckKeyboardShortcuts";
import { SOUND_STORAGE_KEY, resetSoundPreferenceCache } from "@/lib/sound";

function createOptions(
  overrides: Partial<DeckKeyboardShortcutOptions> = {},
): DeckKeyboardShortcutOptions {
  return {
    hasActiveCard: true,
    revealed: false,
    canUndo: false,
    canShuffle: false,
    onReveal: vi.fn(),
    onStep: vi.fn(),
    onMark: vi.fn(),
    onBookmark: vi.fn(),
    onUndo: vi.fn(),
    onShuffle: vi.fn(),
    ...overrides,
  };
}

describe("useDeckKeyboardShortcuts", () => {
  it("dispatches Space, ArrowLeft/Right, B, and ignores 1/2/Z until enabled", () => {
    const options = createOptions();
    renderHook(() => useDeckKeyboardShortcuts(options));

    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(options.onReveal).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(options.onStep).toHaveBeenCalledWith(1);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(options.onStep).toHaveBeenCalledWith(-1);

    // 1 and 2 must not fire before reveal; Z must not fire when canUndo is false
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "z" });
    expect(options.onMark).not.toHaveBeenCalled();
    expect(options.onUndo).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "B" });
    expect(options.onBookmark).toHaveBeenCalledTimes(1);
  });

  it("dispatches 1, 2, and Z when revealed and canUndo are true", () => {
    const options = createOptions({ revealed: true, canUndo: true });
    renderHook(() => useDeckKeyboardShortcuts(options));

    // Space should not re-trigger onReveal once already revealed
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(options.onReveal).not.toHaveBeenCalled();

    fireEvent.keyDown(window, { key: "1" });
    expect(options.onMark).toHaveBeenCalledWith("review");

    fireEvent.keyDown(window, { key: "2" });
    expect(options.onMark).toHaveBeenCalledWith("mastered");

    fireEvent.keyDown(window, { key: "Z" });
    expect(options.onUndo).toHaveBeenCalledTimes(1);

    // M toggles persisted sound preference even inside the standalone hook
    window.localStorage.clear();
    resetSoundPreferenceCache();
    fireEvent.keyDown(window, { key: "m" });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    fireEvent.keyDown(window, { key: "M" });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
  });

  it("ignores form inputs, modifier keys, empty-deck Space/B, and cleans up on unmount", () => {
    const options = createOptions({ hasActiveCard: false });
    const { unmount } = renderHook(() => useDeckKeyboardShortcuts(options));

    // Space and B require an active card
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "b" });
    expect(options.onReveal).not.toHaveBeenCalled();
    expect(options.onBookmark).not.toHaveBeenCalled();

    // Events originating from INPUT or TEXTAREA are ignored
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(options.onStep).not.toHaveBeenCalled();
    input.remove();

    // Modifier chords (Cmd/Ctrl/Alt) are ignored
    fireEvent.keyDown(window, { key: "ArrowRight", metaKey: true });
    fireEvent.keyDown(window, { key: "ArrowLeft", ctrlKey: true });
    expect(options.onStep).not.toHaveBeenCalled();

    // Unmounting removes the global listener
    unmount();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(options.onStep).not.toHaveBeenCalled();
  });

  it("dispatches Cmd+K, Ctrl+K, and /, ignores editable targets, and suppresses deck shortcuts while search is open", () => {
    const onToggleSearch = vi.fn();
    const closedOptions = createOptions({
      isSearchOpen: false,
      onToggleSearch,
    });
    const { rerender } = renderHook(
      (props: DeckKeyboardShortcutOptions) => useDeckKeyboardShortcuts(props),
      { initialProps: closedOptions },
    );

    fireEvent.keyDown(window, { key: "k", metaKey: true });
    fireEvent.keyDown(window, { key: "K", ctrlKey: true });
    fireEvent.keyDown(window, { key: "/" });
    expect(onToggleSearch).toHaveBeenCalledTimes(3);

    // Cmd+Shift+K and Alt+Cmd+K do not trigger quick search
    fireEvent.keyDown(window, { key: "k", metaKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "k", metaKey: true, altKey: true });
    expect(onToggleSearch).toHaveBeenCalledTimes(3);

    // Input, textarea, and contentEditable ignore / and Cmd+K while search is closed
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    fireEvent.keyDown(textarea, { key: "/" });
    fireEvent.keyDown(textarea, { key: "k", metaKey: true });
    expect(onToggleSearch).toHaveBeenCalledTimes(3);
    textarea.remove();

    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", {
      value: true,
      configurable: true,
    });
    document.body.appendChild(editable);
    fireEvent.keyDown(editable, { key: "/" });
    fireEvent.keyDown(editable, { key: "k", ctrlKey: true });
    expect(onToggleSearch).toHaveBeenCalledTimes(3);
    editable.remove();

    // While search is open, deck shortcuts are suppressed, while Cmd+K toggles closed
    const openOptions = createOptions({
      revealed: true,
      canUndo: true,
      isSearchOpen: true,
      onToggleSearch,
    });
    rerender(openOptions);

    fireEvent.keyDown(window, { key: "/" });
    fireEvent.keyDown(window, { code: "Space", key: " " });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "z" });
    expect(openOptions.onReveal).not.toHaveBeenCalled();
    expect(openOptions.onStep).not.toHaveBeenCalled();
    expect(openOptions.onMark).not.toHaveBeenCalled();
    expect(openOptions.onBookmark).not.toHaveBeenCalled();
    expect(openOptions.onUndo).not.toHaveBeenCalled();
    expect(onToggleSearch).toHaveBeenCalledTimes(3);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(onToggleSearch).toHaveBeenCalledTimes(4);
  });

  it("ignores 1 and 2 triage shortcuts when hasActiveCard is false even if revealed is true", () => {
    const options = createOptions({ hasActiveCard: false, revealed: true });
    renderHook(() => useDeckKeyboardShortcuts(options));

    const event1 = new KeyboardEvent("keydown", { key: "1", cancelable: true });
    const event2 = new KeyboardEvent("keydown", { key: "2", cancelable: true });
    window.dispatchEvent(event1);
    window.dispatchEvent(event2);

    expect(options.onMark).not.toHaveBeenCalled();
    expect(event1.defaultPrevented).toBe(false);
    expect(event2.defaultPrevented).toBe(false);
  });

  it("dispatches S/s to onShuffle only when canShuffle is true and ignores modifiers, editable targets, and open search", () => {
    const disabledOptions = createOptions({ canShuffle: false });
    const { rerender } = renderHook(
      (props: DeckKeyboardShortcutOptions) => useDeckKeyboardShortcuts(props),
      { initialProps: disabledOptions },
    );

    const disabledEvent = new KeyboardEvent("keydown", {
      key: "s",
      cancelable: true,
    });
    window.dispatchEvent(disabledEvent);
    expect(disabledOptions.onShuffle).not.toHaveBeenCalled();
    expect(disabledEvent.defaultPrevented).toBe(false);

    const enabledOptions = createOptions({ canShuffle: true });
    rerender(enabledOptions);

    fireEvent.keyDown(window, { key: "s" });
    fireEvent.keyDown(window, { key: "S" });
    expect(enabledOptions.onShuffle).toHaveBeenCalledTimes(2);

    // Modifier chords (e.g. Cmd+S / Ctrl+S Save) must never be hijacked
    fireEvent.keyDown(window, { key: "s", metaKey: true });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    fireEvent.keyDown(window, { key: "s", altKey: true });
    expect(enabledOptions.onShuffle).toHaveBeenCalledTimes(2);

    // Editable targets ignore S
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "s" });
    expect(enabledOptions.onShuffle).toHaveBeenCalledTimes(2);
    input.remove();

    // Open search palette suppresses S
    rerender(createOptions({ canShuffle: true, isSearchOpen: true, onShuffle: enabledOptions.onShuffle }));
    fireEvent.keyDown(window, { key: "s" });
    expect(enabledOptions.onShuffle).toHaveBeenCalledTimes(2);
  });

  it("dispatches N/n to onEditNote only when hasActiveCard && revealed and ignores modifiers, editable targets, and open search", () => {
    const onEditNote = vi.fn();
    const { rerender } = renderHook(
      (props: DeckKeyboardShortcutOptions) => useDeckKeyboardShortcuts(props),
      { initialProps: createOptions({ revealed: false, onEditNote }) },
    );

    // Unrevealed card ignores N without preventing default
    const unrevealedEvent = new KeyboardEvent("keydown", {
      key: "n",
      cancelable: true,
    });
    window.dispatchEvent(unrevealedEvent);
    expect(onEditNote).not.toHaveBeenCalled();
    expect(unrevealedEvent.defaultPrevented).toBe(false);

    // No active card ignores N even if revealed is true
    rerender(createOptions({ hasActiveCard: false, revealed: true, onEditNote }));
    fireEvent.keyDown(window, { key: "n" });
    expect(onEditNote).not.toHaveBeenCalled();

    // Active + revealed dispatches both n and N
    rerender(createOptions({ hasActiveCard: true, revealed: true, onEditNote }));
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.keyDown(window, { key: "N" });
    expect(onEditNote).toHaveBeenCalledTimes(2);

    // Modifier chords (Cmd+N / Ctrl+N / Alt+N) are ignored
    fireEvent.keyDown(window, { key: "n", metaKey: true });
    fireEvent.keyDown(window, { key: "n", ctrlKey: true });
    fireEvent.keyDown(window, { key: "n", altKey: true });
    expect(onEditNote).toHaveBeenCalledTimes(2);

    // Editable targets (textarea/input) ignore N so learners can type "n"
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    fireEvent.keyDown(textarea, { key: "n" });
    expect(onEditNote).toHaveBeenCalledTimes(2);
    textarea.remove();

    // Open Quick Search suppresses N
    rerender(
      createOptions({
        hasActiveCard: true,
        revealed: true,
        isSearchOpen: true,
        onEditNote,
      }),
    );
    fireEvent.keyDown(window, { key: "n" });
    expect(onEditNote).toHaveBeenCalledTimes(2);
  });

  it("dispatches ? to onToggleShortcuts, ignores editable/select targets, modifiers, search, and note editor, and pauses deck shortcuts while open", () => {
    const onToggleShortcuts = vi.fn();
    const onToggleSearch = vi.fn();
    const base = createOptions({
      revealed: true,
      canUndo: true,
      canShuffle: true,
      onEditNote: vi.fn(),
      onToggleSearch,
      onToggleShortcuts,
    });
    const { rerender } = renderHook(
      (props: DeckKeyboardShortcutOptions) => useDeckKeyboardShortcuts(props),
      { initialProps: base },
    );

    // Shift+/ produces key "?" and toggles shortcuts help; direct "?" key also works
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    fireEvent.keyDown(window, { key: "?" });
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    // Modifier chords (Cmd/Ctrl/Alt + ?) are ignored
    fireEvent.keyDown(window, { key: "?", metaKey: true });
    fireEvent.keyDown(window, { key: "?", ctrlKey: true });
    fireEvent.keyDown(window, { key: "?", altKey: true });
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    // Input, textarea, select, and contentEditable targets ignore ?
    for (const tag of ["input", "textarea", "select"] as const) {
      const el = document.createElement(tag);
      document.body.appendChild(el);
      fireEvent.keyDown(el, { key: "?", shiftKey: true });
      el.remove();
    }
    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", {
      value: true,
      configurable: true,
    });
    document.body.appendChild(editable);
    fireEvent.keyDown(editable, { key: "?", shiftKey: true });
    editable.remove();
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    // Ignored when Quick Search or note editor is open
    rerender({ ...base, isSearchOpen: true });
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    rerender({ ...base, isNoteEditorOpen: true });
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    // While Shortcuts Help is open, all deck shortcuts (Space, ←/→, 1, 2, B, N, Z, S, M, /, Cmd+K) are paused and ? toggles it closed
    window.localStorage.clear();
    resetSoundPreferenceCache();

    const openUnrevealedOptions = createOptions({
      revealed: false,
      canUndo: true,
      canShuffle: true,
      isShortcutsOpen: true,
      onEditNote: vi.fn(),
      onToggleSearch,
      onToggleShortcuts,
    });
    rerender(openUnrevealedOptions);

    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(openUnrevealedOptions.onReveal).not.toHaveBeenCalled();

    const openRevealedOptions = createOptions({
      revealed: true,
      canUndo: true,
      canShuffle: true,
      isShortcutsOpen: true,
      onEditNote: vi.fn(),
      onToggleBlindRecall: vi.fn(),
      onToggleSearch,
      onToggleShortcuts,
    });
    rerender(openRevealedOptions);

    fireEvent.keyDown(window, { key: "ArrowLeft" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "2" });
    fireEvent.keyDown(window, { key: "b" });
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.keyDown(window, { key: "z" });
    fireEvent.keyDown(window, { key: "s" });
    fireEvent.keyDown(window, { key: "h" });
    fireEvent.keyDown(window, { key: "m" });
    fireEvent.keyDown(window, { key: "/" });
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(openRevealedOptions.onStep).not.toHaveBeenCalled();
    expect(openRevealedOptions.onMark).not.toHaveBeenCalled();
    expect(openRevealedOptions.onBookmark).not.toHaveBeenCalled();
    expect(openRevealedOptions.onEditNote).not.toHaveBeenCalled();
    expect(openRevealedOptions.onUndo).not.toHaveBeenCalled();
    expect(openRevealedOptions.onShuffle).not.toHaveBeenCalled();
    expect(openRevealedOptions.onToggleBlindRecall).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBeNull();
    expect(onToggleSearch).not.toHaveBeenCalled();
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    // Modifiers with ? and editable targets still do not toggle while open
    fireEvent.keyDown(window, { key: "?", metaKey: true });
    fireEvent.keyDown(window, { key: "?", ctrlKey: true });
    fireEvent.keyDown(window, { key: "?", altKey: true });
    const openInput = document.createElement("input");
    document.body.appendChild(openInput);
    fireEvent.keyDown(openInput, { key: "?", shiftKey: true });
    openInput.remove();
    expect(onToggleShortcuts).toHaveBeenCalledTimes(2);

    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    expect(onToggleShortcuts).toHaveBeenCalledTimes(3);
  });

  it("dispatches H/h to onToggleBlindRecall and ignores modifiers, editable targets, and open overlays", () => {
    const onToggleBlindRecall = vi.fn();
    const { rerender } = renderHook(
      (props: DeckKeyboardShortcutOptions) => useDeckKeyboardShortcuts(props),
      { initialProps: createOptions() },
    );

    // Without onToggleBlindRecall, pressing H does not call preventDefault
    const unboundEvent = new KeyboardEvent("keydown", {
      key: "h",
      cancelable: true,
    });
    window.dispatchEvent(unboundEvent);
    expect(unboundEvent.defaultPrevented).toBe(false);

    rerender(createOptions({ hasActiveCard: false, onToggleBlindRecall }));

    // Works case-insensitively even when hasActiveCard is false (persistent study preference)
    const lowerEvent = new KeyboardEvent("keydown", {
      key: "h",
      cancelable: true,
    });
    const upperEvent = new KeyboardEvent("keydown", {
      key: "H",
      shiftKey: true,
      cancelable: true,
    });
    window.dispatchEvent(lowerEvent);
    window.dispatchEvent(upperEvent);
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);
    expect(lowerEvent.defaultPrevented).toBe(true);
    expect(upperEvent.defaultPrevented).toBe(true);

    // Modifier chords (Cmd+H / Ctrl+H / Alt+H) must never be hijacked
    fireEvent.keyDown(window, { key: "h", metaKey: true });
    fireEvent.keyDown(window, { key: "h", ctrlKey: true });
    fireEvent.keyDown(window, { key: "h", altKey: true });
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);

    // Editable targets (input, textarea, select, contentEditable) ignore H
    for (const tag of ["input", "textarea", "select"] as const) {
      const el = document.createElement(tag);
      document.body.appendChild(el);
      fireEvent.keyDown(el, { key: "h" });
      el.remove();
    }
    const editable = document.createElement("div");
    Object.defineProperty(editable, "isContentEditable", {
      value: true,
      configurable: true,
    });
    document.body.appendChild(editable);
    fireEvent.keyDown(editable, { key: "h" });
    editable.remove();
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);

    // Open Quick Search and Shortcuts Help overlays suppress H
    rerender(createOptions({ isSearchOpen: true, onToggleBlindRecall }));
    fireEvent.keyDown(window, { key: "h" });
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);

    rerender(createOptions({ isShortcutsOpen: true, onToggleBlindRecall }));
    fireEvent.keyDown(window, { key: "h" });
    expect(onToggleBlindRecall).toHaveBeenCalledTimes(2);
  });
});
