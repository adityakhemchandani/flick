"use client";

import { Bookmark, EyeOff, StickyNote } from "lucide-react";
import { motion } from "motion/react";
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
  /** Hides topic, difficulty, and status/note badges before explanation reveal during Blind recall. */
  hideHints?: boolean;
  /** Enables a subtle fade-in when badges reveal from a hidden Blind recall state. */
  animateReveal?: boolean;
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
  hideHints = false,
  animateReveal = false,
  onBookmark,
}: CardHeaderBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      {hideHints ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Keep header height stable without leaking topic, difficulty, or status cues before reveal. */}
          <Badge variant="outline" className="text-muted-foreground">
            <EyeOff className="h-3 w-3" aria-hidden="true" />
            Hints hidden
          </Badge>
        </div>
      ) : (
        <motion.div
          // Animate only when badges mount out of a hidden Blind recall state; MotionConfig honors reduced motion.
          initial={animateReveal ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.18 }}
          className="flex flex-wrap items-center gap-1.5"
        >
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
        </motion.div>
      )}

      {/* Stop pointer capture on interactive controls so clicks do not start a card drag. */}
      <div
        className="ml-auto flex items-center gap-2"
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
