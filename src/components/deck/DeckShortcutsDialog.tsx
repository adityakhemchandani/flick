"use client";

import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { ArrowLeft, ArrowRight, Keyboard, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Kbd } from "@/components/ui/Kbd";
import {
  DECK_SHORTCUTS,
  DECK_SWIPE_GESTURES,
  SWIPE_GESTURE_HINT,
} from "./shortcuts";

/**
 * Props for the accessible keyboard shortcuts and swipe gestures help dialog.
 */
export interface DeckShortcutsDialogProps {
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Lightweight modal dialog displaying flick's keyboard shortcuts and swipe triage gestures
 * for viewports where the desktop sidebar is hidden (or whenever triggered via `?`).
 */
export function DeckShortcutsDialog({ onClose }: DeckShortcutsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const pointerStartedInsideRef = useRef(false);
  const titleId = useId();

  // Move focus into the dialog on mount and restore the previously focused control on unmount.
  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeButtonRef.current?.focus();

    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  // Listen for Escape at the window level so closing works regardless of focus target.
  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [onClose]);

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    // Track drags starting inside the dialog so releasing on the backdrop does not accidentally dismiss it.
    pointerStartedInsideRef.current = event.target !== event.currentTarget;
  };

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    const startedInside = pointerStartedInsideRef.current;
    pointerStartedInsideRef.current = false;
    if (!startedInside && event.target === event.currentTarget) {
      onClose();
    }
  };

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") {
      return;
    }

    const focusable = dialogRef.current
      ? Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        )
      : [];
    if (focusable.length === 0) {
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeInside = dialogRef.current?.contains(document.activeElement);

    if (!activeInside) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-xs"
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={handleDialogKeyDown}
        className="flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Keyboard
              className="h-4 w-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <h2
              id={titleId}
              className="truncate text-sm font-semibold text-foreground"
            >
              Shortcuts &amp; gestures
            </h2>
          </div>
          <Button
            ref={closeButtonRef}
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Close shortcuts dialog"
            className="h-8 w-8 shrink-0 p-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="overflow-y-auto px-4 py-3.5">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Shortcuts
          </h3>
          <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
            {DECK_SHORTCUTS.map((item) => (
              <li
                key={item.label}
                className="flex items-center justify-between gap-3"
              >
                <span className="min-w-0">{item.label}</span>
                <span className="inline-flex shrink-0 items-center gap-1">
                  {item.keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>

          <div className="my-3.5 border-t border-border" />

          <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Swipe Gesture
          </h3>
          <div className="flex flex-col gap-2 text-xs">
            {DECK_SWIPE_GESTURES.map((gesture) => (
              <div
                key={gesture.label}
                className={
                  gesture.tone === "success"
                    ? "flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300"
                    : "flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300"
                }
              >
                {gesture.direction === "left" && (
                  <ArrowLeft
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span className="font-medium">{gesture.label}</span>
                {gesture.direction === "right" && (
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
            ))}
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {SWIPE_GESTURE_HINT}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-4 py-2.5">
          <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <Kbd>?</Kbd>
            <span>toggle</span>
            <span aria-hidden="true" className="opacity-40">
              ·
            </span>
            <Kbd>Esc</Kbd>
            <span>close</span>
          </span>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
