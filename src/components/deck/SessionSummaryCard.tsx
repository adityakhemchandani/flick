"use client";

import {
  Check,
  CheckCircle2,
  Flame,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/ProgressBar";
import type { Topic } from "@/lib/cards/schema";
import type { ProgressBackupParseResult } from "@/lib/progress/backup";
import type { DailyStreakSummary } from "@/lib/streak/storage";
import type { PassSize, SessionSummary } from "./constants";
import { ProgressBackupControl } from "./ProgressBackupControl";
import { ResetProgressControl } from "./ResetProgressControl";
import { SessionSummaryActions } from "./SessionSummaryActions";

/**
 * Props for the session completion summary card rendered when a deck pass
 * finishes or the Due / Needs review / Mastered / Unseen queue is cleared.
 */
export interface SessionSummaryCardProps {
  summary: SessionSummary;
  dailyStreak?: DailyStreakSummary;
  missedCardIds?: readonly string[];
  reviewQueueCount: number;
  dueQueueCount?: number;
  weakestTopic: Topic | null;
  hasActiveFilters: boolean;
  hasProgress?: boolean;
  canStudyAgain: boolean;
  passSize?: PassSize;
  nextSprintCount?: number;
  onRetryMissed?: () => void;
  onStudyReviewQueue: () => void;
  onStudyDueQueue?: () => void;
  onStudyWeakestTopic: () => void;
  onStudyAgain: () => void;
  onResetFilters: () => void;
  onResetProgress?: () => void;
  onExportBackup?: () => string;
  onImportBackup?: (rawJson: string) => ProgressBackupParseResult;
  suppressImportSuccessFeedback?: boolean;
}

/**
 * Displays a concise end-of-session summary (mastered vs. needs review counts)
 * and one-click next actions using shared UI primitives.
 */
export function SessionSummaryCard({
  summary,
  dailyStreak,
  missedCardIds = [],
  reviewQueueCount,
  dueQueueCount = 0,
  weakestTopic,
  hasActiveFilters,
  hasProgress = false,
  canStudyAgain,
  passSize = "all",
  nextSprintCount,
  onRetryMissed,
  onStudyReviewQueue,
  onStudyDueQueue,
  onStudyWeakestTopic,
  onStudyAgain,
  onResetFilters,
  onResetProgress,
  onExportBackup,
  onImportBackup,
  suppressImportSuccessFeedback = false,
}: SessionSummaryCardProps) {
  const { masteredCount, reviewCount, totalTriaged, reason } = summary;
  const isQueueCleared =
    reason === "due-cleared" ||
    reason === "review-cleared" ||
    reason === "unseen-cleared" ||
    reason === "mastered-cleared";
  const headingText =
    reason === "due-cleared"
      ? "Due queue cleared"
      : reason === "review-cleared"
        ? "Review queue cleared"
        : reason === "unseen-cleared"
          ? "Unseen queue cleared"
          : reason === "mastered-cleared"
            ? "Mastered queue cleared"
            : "Session complete";
  const cardLabel = totalTriaged === 1 ? "card" : "cards";

  return (
    <article
      aria-labelledby="session-summary-heading"
      className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">
            {isQueueCleared ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isQueueCleared ? "Queue cleared" : "Pass complete"}
          </Badge>
          {passSize !== "all" && (
            <Badge variant="info">{passSize}-card sprint</Badge>
          )}
        </div>

        <div className="space-y-1">
          <h2
            id="session-summary-heading"
            className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            {headingText}
          </h2>
          <p className="text-sm text-muted-foreground">
            You triaged {totalTriaged} {cardLabel} in this session.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Mastered
          </span>
          <span
            data-testid="session-mastered-count"
            className="font-mono text-2xl font-semibold tracking-tight text-foreground"
          >
            {masteredCount}
          </span>
        </div>

        <div className="flex flex-col gap-1 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Needs review
          </span>
          <span
            data-testid="session-review-count"
            className="font-mono text-2xl font-semibold tracking-tight text-foreground"
          >
            {reviewCount}
          </span>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>Session mastery</span>
          <span className="font-mono">
            {masteredCount}/{totalTriaged}
          </span>
        </div>
        <ProgressBar
          value={masteredCount}
          max={totalTriaged}
          label="Session mastery"
        />
      </div>

      {dailyStreak && (
        <div className="space-y-2 rounded-xl border border-border bg-surface-muted/40 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Flame
                className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              Daily goal
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {dailyStreak.streakDays > 0 && (
                <Badge variant={dailyStreak.isGoalComplete ? "success" : "warning"}>
                  {dailyStreak.streakDays}-day streak
                </Badge>
              )}
              <span className="font-mono text-muted-foreground tabular-nums">
                Today: {dailyStreak.todayCount}/{dailyStreak.goalCards}
              </span>
            </div>
          </div>
          {/* Clamp progressbar valuenow to goalCards while keeping overflow counts visible in text. */}
          <ProgressBar
            value={Math.min(dailyStreak.todayCount, dailyStreak.goalCards)}
            max={dailyStreak.goalCards}
            label="Daily study goal"
          />
        </div>
      )}

      <SessionSummaryActions
        missedCardIds={missedCardIds}
        reviewQueueCount={reviewQueueCount}
        dueQueueCount={dueQueueCount}
        weakestTopic={weakestTopic}
        hasActiveFilters={hasActiveFilters}
        canStudyAgain={canStudyAgain}
        passSize={passSize}
        nextSprintCount={nextSprintCount}
        onRetryMissed={onRetryMissed}
        onStudyReviewQueue={onStudyReviewQueue}
        onStudyDueQueue={onStudyDueQueue}
        onStudyWeakestTopic={onStudyWeakestTopic}
        onStudyAgain={onStudyAgain}
        onResetFilters={onResetFilters}
      />

      {((onExportBackup && onImportBackup) ||
        (hasProgress && onResetProgress)) && (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          {onExportBackup && onImportBackup && (
            <ProgressBackupControl
              onExportBackup={onExportBackup}
              onImportBackup={onImportBackup}
              layout="summary"
              suppressImportSuccessFeedback={suppressImportSuccessFeedback}
            />
          )}
          {hasProgress && onResetProgress && (
            <ResetProgressControl
              hasProgress={hasProgress}
              onConfirmReset={onResetProgress}
              layout="summary"
            />
          )}
        </div>
      )}
    </article>
  );
}
