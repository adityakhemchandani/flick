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
  onReveal: () => void;
  onStep: (delta: number) => void;
  onMark: (status: "mastered" | "review") => void;
  onBookmark: () => void;
  onUndo: () => void;
}

/**
 * Registers global keyboard shortcuts (`Space`, `←`/`→`, `1`, `2`, `B`, `Z`, `M`)
 * for deck navigation, triage, and sound mute while ignoring inputs, modifier keys, and focused controls.
 */
export function useDeckKeyboardShortcuts({
  hasActiveCard,
  revealed,
  canUndo,
  onReveal,
  onStep,
  onMark,
  onBookmark,
  onUndo,
}: DeckKeyboardShortcutOptions): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      // Narrow via instanceof HTMLElement because window-dispatched events set target to Window.
      const target =
        event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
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
      } else if (event.key === "1" && revealed) {
        event.preventDefault();
        onMark("review");
      } else if (event.key === "2" && revealed) {
        event.preventDefault();
        onMark("mastered");
      } else if (event.key.toLowerCase() === "b" && hasActiveCard) {
        event.preventDefault();
        onBookmark();
      } else if (event.key.toLowerCase() === "z" && canUndo) {
        event.preventDefault();
        onUndo();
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
    canUndo,
    hasActiveCard,
    onBookmark,
    onMark,
    onReveal,
    onStep,
    onUndo,
    revealed,
  ]);
}
