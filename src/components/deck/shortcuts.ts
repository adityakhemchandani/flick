/**
 * Single keyboard shortcut entry displayed in the desktop sidebar and mobile help dialog.
 */
export interface DeckShortcutItem {
  readonly label: string;
  readonly keys: readonly string[];
}

/**
 * Swipe triage gesture definition displayed in the desktop sidebar and mobile help dialog.
 */
export interface DeckSwipeGestureItem {
  readonly label: string;
  readonly direction: "left" | "right";
  readonly tone: "success" | "warning";
}

/**
 * Ordered keyboard shortcuts supported across the study deck workspace.
 */
export const DECK_SHORTCUTS: readonly DeckShortcutItem[] = [
  { label: "Quick search", keys: ["⌘K", "/"] },
  { label: "Reveal card", keys: ["Space"] },
  { label: "Review again", keys: ["1"] },
  { label: "Got it", keys: ["2"] },
  { label: "Bookmark", keys: ["B"] },
  { label: "Personal note", keys: ["N"] },
  { label: "Undo last", keys: ["Z"] },
  { label: "Shuffle pass", keys: ["S"] },
  { label: "Blind recall", keys: ["H"] },
  { label: "Mute sound", keys: ["M"] },
  { label: "Prev / Next", keys: ["←", "→"] },
  { label: "Shortcuts help", keys: ["?"] },
];

/**
 * Tactile swipe directions for post-reveal card triage.
 */
export const DECK_SWIPE_GESTURES: readonly DeckSwipeGestureItem[] = [
  { label: "Got it", direction: "right", tone: "success" },
  { label: "Review again", direction: "left", tone: "warning" },
];

/**
 * Shared instructional copy explaining when swipe triage becomes active.
 */
export const SWIPE_GESTURE_HINT =
  "Reveal the explanation first, then flick left or right.";
