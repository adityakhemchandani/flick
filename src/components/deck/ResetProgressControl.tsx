"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

/**
 * Props for the two-step inline progress reset confirmation control.
 */
export interface ResetProgressControlProps {
  /** Whether the learner has any active card progress to clear. */
  hasProgress: boolean;
  /** Invoked only after explicit two-step confirmation. */
  onConfirmReset: () => void;
  /** Visual density matching the desktop sidebar, mobile filter bar, or end-of-session summary card. */
  layout?: "sidebar" | "summary" | "mobile";
}

interface ResetProgressConfirmProps {
  onConfirmReset: () => void;
  layout: "sidebar" | "summary" | "mobile";
}

function ResetProgressConfirm({
  onConfirmReset,
  layout,
}: ResetProgressConfirmProps) {
  const [isConfirming, setIsConfirming] = useState(false);
  // Gate programmatic focus moves on explicit button clicks so mount/hydration never steals focus.
  const pendingFocusRef = useRef<"cancel" | "trigger" | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const promptId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (isConfirming && pendingFocusRef.current === "cancel") {
      pendingFocusRef.current = null;
      cancelRef.current?.focus({ preventScroll: true });
    } else if (!isConfirming && pendingFocusRef.current === "trigger") {
      pendingFocusRef.current = null;
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, [isConfirming]);

  const handleStartConfirm = () => {
    pendingFocusRef.current = "cancel";
    setIsConfirming(true);
  };

  const handleCancel = () => {
    pendingFocusRef.current = "trigger";
    setIsConfirming(false);
  };

  const handleConfirm = () => {
    pendingFocusRef.current = null;
    setIsConfirming(false);
    onConfirmReset();
  };

  if (!isConfirming) {
    return (
      <Button
        ref={triggerRef}
        variant="ghost"
        size="sm"
        onClick={handleStartConfirm}
        className={cn(
          layout === "sidebar" ? "w-full justify-center" : undefined,
        )}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Reset progress
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={promptId}
      aria-describedby={descriptionId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          handleCancel();
        }
      }}
      className={cn(
        "rounded-xl border border-amber-300/80 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30",
        // Keep mobile confirmation compact like sidebar while spanning full width inside flex-wrap filter rows.
        layout === "sidebar"
          ? "p-2.5"
          : layout === "mobile"
            ? "w-full p-2.5"
            : "w-full p-3.5",
      )}
    >
      <p
        id={promptId}
        className={cn(
          "font-semibold text-foreground",
          layout === "summary" ? "text-sm" : "text-xs",
        )}
      >
        Reset progress?
      </p>
      <p
        id={descriptionId}
        className={cn(
          "mt-1 leading-snug text-muted-foreground",
          layout === "summary" ? "text-xs" : "text-[11px]",
        )}
      >
        Clears mastery, review, and bookmarks. Keeps your daily streak and
        settings.
      </p>
      <div
        className={cn(
          "flex flex-wrap items-center",
          layout === "summary" ? "mt-3 gap-2" : "mt-2.5 gap-1.5",
        )}
      >
        <Button
          variant="warning"
          size="sm"
          onClick={handleConfirm}
          className={cn(
            layout === "sidebar" ? "flex-1 justify-center" : undefined,
          )}
        >
          Confirm reset
        </Button>
        <Button
          ref={cancelRef}
          variant="ghost"
          size="sm"
          onClick={handleCancel}
        >
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * Two-step inline confirmation control (`Reset progress` -> `Reset progress?` /
 * `Confirm reset` / `Cancel`) for clearing local card mastery, review, and bookmark
 * progress while preserving daily streak, sound, and theme settings.
 */
export function ResetProgressControl({
  hasProgress,
  onConfirmReset,
  layout = "sidebar",
}: ResetProgressControlProps) {
  // Unmount confirmation state whenever progress becomes empty (including SSR EMPTY_PROGRESS).
  if (!hasProgress) {
    return null;
  }

  return (
    <ResetProgressConfirm onConfirmReset={onConfirmReset} layout={layout} />
  );
}
