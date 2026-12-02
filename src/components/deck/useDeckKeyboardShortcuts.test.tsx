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
    onReveal: vi.fn(),
    onStep: vi.fn(),
    onMark: vi.fn(),
    onBookmark: vi.fn(),
    onUndo: vi.fn(),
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
});
