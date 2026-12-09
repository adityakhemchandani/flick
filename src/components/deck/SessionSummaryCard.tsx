"use client";

import {
  Check,
  CheckCircle2,
  Play,
  RotateCcw,
  Sparkles,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ProgressBar } from "@/components/ui/ProgressBar";
import type { Topic } from "@/lib/cards/schema";
import { TOPIC_LABELS, type SessionSummary } from "./constants";

/**
 * Props for the session completion summary card rendered when a deck pass
 * finishes or the Needs review queue is cleared.
 */
export interface SessionSummaryCardProps {
  summary: SessionSummary;
  reviewQueueCount: number;
  weakestTopic: Topic | null;
  hasActiveFilters: boolean;
  canStudyAgain: boolean;
  onStudyReviewQueue: () => void;
  onStudyWeakestTopic: () => void;
  onStudyAgain: () => void;
  onResetFilters: () => void;
}

/**
 * Displays a concise end-of-session summary (mastered vs. needs review counts)
 * and one-click next actions using shared UI primitives.
 */
export function SessionSummaryCard({
  summary,
  reviewQueueCount,
  weakestTopic,
  hasActiveFilters,
  canStudyAgain,
  onStudyReviewQueue,
  onStudyWeakestTopic,
  onStudyAgain,
  onResetFilters,
}: SessionSummaryCardProps) {
  const { masteredCount, reviewCount, totalTriaged, reason } = summary;
  const isReviewCleared = reason === "review-cleared";
  const cardLabel = totalTriaged === 1 ? "card" : "cards";

  return (
    <article
      aria-labelledby="session-summary-heading"
      className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">
            {isReviewCleared ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {isReviewCleared ? "Queue cleared" : "Pass complete"}
          </Badge>
        </div>

        <div className="space-y-1">
          <h2
            id="session-summary-heading"
            className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
          >
            {isReviewCleared ? "Review queue cleared" : "Session complete"}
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

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        {reviewQueueCount > 0 && (
          <Button
            variant="primary"
            size="md"
            onClick={onStudyReviewQueue}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Study review queue ({reviewQueueCount})
          </Button>
        )}

        {weakestTopic && (
          <Button
            variant={reviewQueueCount > 0 ? "secondary" : "primary"}
            size="md"
            onClick={onStudyWeakestTopic}
          >
            <Target className="h-4 w-4" aria-hidden="true" />
            Study weakest: {TOPIC_LABELS[weakestTopic]}
          </Button>
        )}

        {canStudyAgain && (
          <Button
            variant={
              reviewQueueCount > 0 || weakestTopic ? "secondary" : "primary"
            }
            size="md"
            onClick={onStudyAgain}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Study again
          </Button>
        )}

        {hasActiveFilters && (
          <Button
            variant={
              reviewQueueCount === 0 && !weakestTopic && !canStudyAgain
                ? "primary"
                : "secondary"
            }
            size="md"
            onClick={onResetFilters}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset filters
          </Button>
        )}
      </div>
    </article>
  );
}
