"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import { Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import {
  MAX_BACKUP_BYTES,
  buildBackupFilename,
  formatBackupImportMessage,
  type ProgressBackupParseResult,
} from "@/lib/progress/backup";
import { cn } from "@/lib/utils";

/**
 * Props for the local progress and streak JSON export/import control.
 */
export interface ProgressBackupControlProps {
  /** Serializes current study progress and streak state into v1 backup JSON. */
  onExportBackup: () => string;
  /** Validates and restores backup JSON into local progress and streak stores. */
  onImportBackup: (rawJson: string) => ProgressBackupParseResult;
  /** Visual density matching the desktop sidebar, mobile filter bar, or end-of-session summary card. */
  layout?: "sidebar" | "summary" | "mobile";
  /**
   * When true, omits inline import-success `role="status"` feedback because a persistent
   * parent surface (such as `BackupStatusBanner`) announces the restored summary instead.
   */
  suppressImportSuccessFeedback?: boolean;
}

interface BackupFeedback {
  kind: "success" | "error";
  message: string;
}

function downloadJsonFile(content: string, filename: string): boolean {
  if (
    typeof window === "undefined" ||
    typeof document === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }

  const blob = new Blob([content], { type: "application/json" });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.rel = "noopener";
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return true;
  } finally {
    // Always release the temporary object URL even if link.click() throws.
    if (typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

function readBackupFileText(file: File): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : "");
    };
    reader.onerror = () => {
      reject(new Error("Failed to read backup file."));
    };
    reader.readAsText(file);
  });
}

/**
 * Compact, accessible local backup control exposing JSON `Export` download and
 * `.json` `Import` file-picker restore with inline `role="status"` / `role="alert"` feedback.
 */
export function ProgressBackupControl({
  onExportBackup,
  onImportBackup,
  layout = "sidebar",
  suppressImportSuccessFeedback = false,
}: ProgressBackupControlProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Unique per-instance heading ID prevents ARIA collisions across simultaneous desktop/mobile mounts.
  const headingId = useId();
  const [feedback, setFeedback] = useState<BackupFeedback | null>(null);

  const handleExport = () => {
    try {
      const serialized = onExportBackup();
      const downloaded = downloadJsonFile(serialized, buildBackupFilename());
      if (!downloaded) {
        setFeedback({
          kind: "error",
          message: "Export is unavailable in this browser.",
        });
        return;
      }
      setFeedback({
        kind: "success",
        message: "Backup exported.",
      });
    } catch {
      setFeedback({
        kind: "error",
        message: "Could not export backup file.",
      });
    }
  };

  const handleImportTrigger = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset the input immediately so re-selecting the same filename still fires change.
    event.target.value = "";
    if (!file) {
      return;
    }

    if (file.size > MAX_BACKUP_BYTES) {
      setFeedback({
        kind: "error",
        message: "Backup file is too large (max 1 MB).",
      });
      return;
    }

    try {
      const raw = await readBackupFileText(file);
      const result = onImportBackup(raw);
      if (!result.ok) {
        setFeedback({ kind: "error", message: result.error });
        return;
      }

      if (suppressImportSuccessFeedback) {
        // Clear any prior inline error/export notice so the parent deck banner is the sole status surface.
        setFeedback(null);
        return;
      }

      setFeedback({
        kind: "success",
        message: formatBackupImportMessage(result.data),
      });
    } catch {
      setFeedback({
        kind: "error",
        message: "Could not read the selected backup file.",
      });
    }
  };

  return (
    <div
      className={cn(
        // Keep mobile Export/Import inline in flex-wrap filter rows, expanding full-width when feedback renders.
        layout === "mobile"
          ? feedback
            ? "w-full max-w-full"
            : "max-w-full"
          : "w-full",
      )}
    >
      {layout === "sidebar" && (
        <h2
          id={headingId}
          className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
        >
          Backup
        </h2>
      )}

      {/* Keep the native file input screen-reader labeled for tests while tabbing only the visible button. */}
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        aria-label="Import backup JSON file"
        tabIndex={-1}
        onChange={handleFileChange}
        className="sr-only"
      />

      <div
        role="group"
        aria-labelledby={layout === "sidebar" ? headingId : undefined}
        aria-label={layout === "sidebar" ? undefined : "Backup"}
        className={cn(
          "flex flex-wrap items-center",
          layout === "summary" ? "gap-2" : "gap-1.5",
        )}
      >
        <Button
          variant="secondary"
          size="sm"
          onClick={handleExport}
          aria-label="Export backup"
          className={cn(
            "max-w-full",
            layout === "sidebar" ? "flex-1 justify-center" : undefined,
          )}
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Export
        </Button>

        <Button
          variant="secondary"
          size="sm"
          onClick={handleImportTrigger}
          aria-label="Import backup"
          className={cn(
            "max-w-full",
            layout === "sidebar" ? "flex-1 justify-center" : undefined,
          )}
        >
          <Upload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Import
        </Button>
      </div>

      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={cn(
            "mt-2 w-full rounded-lg border px-2.5 py-1.5 text-[11px] leading-snug break-words",
            feedback.kind === "error"
              ? "border-amber-300/80 bg-amber-50/80 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
          )}
        >
          {feedback.message}
        </p>
      )}
    </div>
  );
}
