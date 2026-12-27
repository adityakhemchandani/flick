"use client";

import { Play, RotateCcw, Target } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Topic } from "@/lib/cards/schema";
import { TOPIC_LABELS, type PassSize } from "./constants";

/**
 * Props for the primary and secondary next-step action buttons in `SessionSummaryCard`.
 */
export interface SessionSummaryActionsProps {
  missedCardIds?: readonly string[];
  reviewQueueCount: number;
  weakestTopic: Topic | null;
  hasActiveFilters: boolean;
  canStudyAgain: boolean;
  passSize: PassSize;
  nextSprintCount?: number;
  onRetryMissed?: () => void;
  onStudyReviewQueue: () => void;
  onStudyWeakestTopic: () => void;
  onStudyAgain: () => void;
  onResetFilters: () => void;
}

/**
 * Renders the end-of-session CTA row (`Retry missed`, `Study review queue`, `Study weakest`,
 * `Study again` / `Next sprint`, and `Reset filters`) with single-primary button hierarchy.
 */
export function SessionSummaryActions({
  missedCardIds = [],
  reviewQueueCount,
  weakestTopic,
  hasActiveFilters,
  canStudyAgain,
  passSize,
  nextSprintCount,
  onRetryMissed,
  onStudyReviewQueue,
  onStudyWeakestTopic,
  onStudyAgain,
  onResetFilters,
}: SessionSummaryActionsProps) {
  const hasRetryMissed = missedCardIds.length > 0 && Boolean(onRetryMissed);
  const hasPriorPrimary = hasRetryMissed || reviewQueueCount > 0;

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
