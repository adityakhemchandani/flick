"use client";

import { CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Props for the persistent deck-level backup import status banner.
 */
export interface BackupStatusBannerProps {
  /** Formatted backup confirmation message, or `null` when no notice is active. */
  message: string | null;
  /** Dismisses the active backup confirmation banner. */
  onDismiss: () => void;
}

/**
 * Persistent deck-level `role="status"` confirmation banner shown above the card stack
 * so backup import feedback triggered from `SessionSummaryCard` survives `restartPass()`.
 */
export function BackupStatusBanner({
  message,
  onDismiss,
}: BackupStatusBannerProps) {
  if (!message) {
    return null;
  }

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:text-emerald-200"
    >
      <div className="flex min-w-0 items-start gap-2">
        <CheckCircle2
          className="mt-0.5 h-4 w-4 shrink-0"
          aria-hidden="true"
        />
        <span className="min-w-0 break-words leading-snug">{message}</span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={onDismiss}
        aria-label="Dismiss backup confirmation"
        className="h-6 w-6 shrink-0 p-0 text-emerald-800 hover:bg-emerald-500/15 hover:text-emerald-900 dark:text-emerald-200 dark:hover:bg-emerald-500/20 dark:hover:text-emerald-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}
