"use client";

import { Bookmark, StickyNote } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, TOPIC_LABELS } from "./constants";

/**
 * Props for the study card header displaying metadata badges, note indicator, position, and bookmark button.
 */
export interface CardHeaderBarProps {
  topic: Topic;
  difficulty: Difficulty;
  cardPosition: number;
  totalFiltered: number;
  isBookmarked: boolean;
  isMastered: boolean;
  isReview: boolean;
  hasNote: boolean;
  onBookmark: () => void;
}

/**
 * Renders the top metadata and bookmark bar for an active concept card while stopping
 * pointer capture on interactive controls so clicks never initiate a swipe drag.
 */
export function CardHeaderBar({
  topic,
  difficulty,
  cardPosition,
  totalFiltered,
  isBookmarked,
  isMastered,
  isReview,
  hasNote,
  onBookmark,
}: CardHeaderBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="neutral">{TOPIC_LABELS[topic]}</Badge>
        <Badge variant="outline">{DIFFICULTY_LABELS[difficulty]}</Badge>
        {isMastered && <Badge variant="success">Mastered</Badge>}
        {isReview && <Badge variant="warning">Needs review</Badge>}
        {hasNote && (
          <Badge variant="info">
            <StickyNote className="h-3 w-3" aria-hidden="true" />
            Noted
          </Badge>
        )}
      </div>

      {/* Stop pointer capture on interactive controls so clicks do not start a card drag. */}
      <div
        className="flex items-center gap-2"
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        <span className="font-mono text-xs text-muted-foreground">
          {cardPosition} / {totalFiltered}
        </span>
        <Button
          variant={isBookmarked ? "warning" : "secondary"}
          size="sm"
          onClick={onBookmark}
          aria-pressed={isBookmarked}
          aria-label={isBookmarked ? "Remove bookmark" : "Bookmark card"}
        >
          <Bookmark
            className={cn("h-3.5 w-3.5", isBookmarked && "fill-current")}
            aria-hidden="true"
          />
          {isBookmarked ? "Bookmarked" : "Bookmark"}
        </Button>
      </div>
    </div>
  );
}
