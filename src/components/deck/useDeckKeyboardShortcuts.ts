"use client";

import { useEffect } from "react";
import { playSound, toggleSoundPreference } from "@/lib/sound";

/**
 * Options for binding global study deck keyboard shortcuts.
 */
export interface DeckKeyboardShortcutOptions {
  hasActiveCard: boolean;
  revealed: boolean;
  canUndo: boolean;
  canShuffle?: boolean;
  isSearchOpen?: boolean;
  onReveal: () => void;
  onStep: (delta: number) => void;
  onMark: (status: "mastered" | "review") => void;
  onBookmark: () => void;
  onEditNote?: () => void;
  onUndo: () => void;
  onShuffle?: () => void;
  onToggleSearch?: () => void;
}

/**
 * Registers global keyboard shortcuts (`Cmd/Ctrl+K`, `/`, `Space`, `←`/`→`, `1`, `2`, `B`, `N`, `Z`, `S`, `M`)
 * for quick search, deck navigation, triage, personal notes, shuffling, and sound mute while ignoring inputs, modifier keys, and focused controls.
 */
export function useDeckKeyboardShortcuts({
  hasActiveCard,
  revealed,
  canUndo,
  canShuffle = false,
  isSearchOpen = false,
  onReveal,
  onStep,
  onMark,
  onBookmark,
  onEditNote,
  onUndo,
  onShuffle,
  onToggleSearch,
}: DeckKeyboardShortcutOptions): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Narrow via instanceof HTMLElement because window-dispatched events set target to Window.
      const target =
        event.target instanceof HTMLElement ? event.target : null;
      const isEditableTarget = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable),
      );
      const isSearchChord =
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === "k";

      // While Quick Search is open, allow Cmd/Ctrl+K to toggle it closed and suppress all deck shortcuts.
      if (isSearchOpen) {
        if (isSearchChord && onToggleSearch) {
          event.preventDefault();
          onToggleSearch();
        }
        return;
      }

      if (isEditableTarget) {
        return;
      }

      // Handle Cmd/Ctrl+K before the generic modifier guard so it opens Quick Search globally.
      if (isSearchChord && onToggleSearch) {
        event.preventDefault();
        onToggleSearch();
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }

      if (event.key === "/" && onToggleSearch) {
        event.preventDefault();
        onToggleSearch();
        return;
      }

      // Avoid hijacking Space when focus is already on a button, link, or other interactive control.
      const isInteractiveTarget = Boolean(
        target?.closest("button, a, select, [role='button'], [tabindex]"),
      );

      if (
        event.code === "Space" &&
        !revealed &&
        hasActiveCard &&
        !isInteractiveTarget
      ) {
        event.preventDefault();
        onReveal();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onStep(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        onStep(-1);
      } else if (event.key === "1" && hasActiveCard && revealed) {
        event.preventDefault();
        onMark("review");
      } else if (event.key === "2" && hasActiveCard && revealed) {
        event.preventDefault();
        onMark("mastered");
      } else if (event.key.toLowerCase() === "b" && hasActiveCard) {
        event.preventDefault();
        onBookmark();
      } else if (
        event.key.toLowerCase() === "n" &&
        hasActiveCard &&
        revealed &&
        onEditNote
      ) {
        event.preventDefault();
        onEditNote();
      } else if (event.key.toLowerCase() === "z" && canUndo) {
        event.preventDefault();
        onUndo();
      } else if (event.key.toLowerCase() === "s" && canShuffle && onShuffle) {
        event.preventDefault();
        onShuffle();
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        const next = toggleSoundPreference();
        // Play a subtle confirmation tick only when unmuting, never when muting.
        if (next === "enabled") {
          playSound("tick");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    canShuffle,
    canUndo,
    hasActiveCard,
    isSearchOpen,
    onBookmark,
    onEditNote,
    onMark,
    onReveal,
    onShuffle,
    onStep,
    onToggleSearch,
    onUndo,
    revealed,
  ]);
}
