"use client";

import { Clock, Play, RotateCcw, Target } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Topic } from "@/lib/cards/schema";
import { TOPIC_LABELS, type PassSize } from "./constants";

/**
 * Props for the primary and secondary next-step action buttons in `SessionSummaryCard`.
 */
export interface SessionSummaryActionsProps {
  missedCardIds?: readonly string[];
  reviewQueueCount: number;
  dueQueueCount?: number;
  weakestTopic: Topic | null;
  hasActiveFilters: boolean;
  canStudyAgain: boolean;
  passSize: PassSize;
  nextSprintCount?: number;
  onRetryMissed?: () => void;
  onStudyReviewQueue: () => void;
  onStudyDueQueue?: () => void;
  onStudyWeakestTopic: () => void;
  onStudyAgain: () => void;
  onResetFilters: () => void;
}

/**
 * Renders the end-of-session CTA row (`Retry missed`, `Study review queue`, `Study due queue`,
 * `Study weakest`, `Study again` / `Next sprint`, and `Reset filters`) with single-primary button hierarchy.
 */
export function SessionSummaryActions({
  missedCardIds = [],
  reviewQueueCount,
  dueQueueCount = 0,
  weakestTopic,
  hasActiveFilters,
  canStudyAgain,
  passSize,
  nextSprintCount,
  onRetryMissed,
  onStudyReviewQueue,
  onStudyDueQueue,
  onStudyWeakestTopic,
  onStudyAgain,
  onResetFilters,
}: SessionSummaryActionsProps) {
  const hasRetryMissed = missedCardIds.length > 0 && Boolean(onRetryMissed);
  const hasStudyDueQueue = dueQueueCount > 0 && Boolean(onStudyDueQueue);
  const hasReviewPrimary = hasRetryMissed || reviewQueueCount > 0;
  const hasPriorPrimary = hasReviewPrimary || hasStudyDueQueue;

  return (
    <div className="flex flex-wrap items-center gap-2.5 pt-1">
      {hasRetryMissed && (
        <Button variant="primary" size="md" onClick={onRetryMissed}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          {`Retry missed (${missedCardIds.length})`}
        </Button>
      )}

      {reviewQueueCount > 0 && (
        <Button
          variant={hasRetryMissed ? "secondary" : "primary"}
          size="md"
          onClick={onStudyReviewQueue}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Study review queue ({reviewQueueCount})
        </Button>
      )}

      {hasStudyDueQueue && (
        <Button
          variant={hasReviewPrimary ? "secondary" : "primary"}
          size="md"
          onClick={onStudyDueQueue}
        >
          <Clock className="h-4 w-4" aria-hidden="true" />
          Study due queue ({dueQueueCount})
        </Button>
      )}

      {weakestTopic && (
        <Button
          variant={hasPriorPrimary ? "secondary" : "primary"}
          size="md"
          onClick={onStudyWeakestTopic}
        >
          <Target className="h-4 w-4" aria-hidden="true" />
          Study weakest: {TOPIC_LABELS[weakestTopic]}
        </Button>
      )}

      {canStudyAgain && (
        <Button
          variant={hasPriorPrimary || weakestTopic ? "secondary" : "primary"}
          size="md"
          onClick={onStudyAgain}
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          {passSize === "all"
            ? "Study again"
            : `Next sprint (${nextSprintCount ?? passSize})`}
        </Button>
      )}

      {hasActiveFilters && (
        <Button
          variant={
            !hasPriorPrimary && !weakestTopic && !canStudyAgain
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
  );
}
