"use client";

import { useEffect, useRef, useState } from "react";
import { Bookmark, Check, EyeOff, Link2, StickyNote } from "lucide-react";
import { motion } from "motion/react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, TOPIC_LABELS } from "./constants";
import { copyCardShareUrl } from "./deepLink";

const COPY_FEEDBACK_DURATION_MS = 1500;

/**
 * Props for the study card header displaying metadata badges, note indicator, position, share link, and bookmark button.
 */
export interface CardHeaderBarProps {
  cardId: string;
  topic: Topic;
  difficulty: Difficulty;
  cardPosition: number;
  totalFiltered: number;
  isBookmarked: boolean;
  isMastered: boolean;
  isReview: boolean;
  isDue?: boolean;
  hasNote: boolean;
  /** Hides topic, difficulty, and status/note badges before explanation reveal during Blind recall. */
  hideHints?: boolean;
  /** Enables a subtle fade-in when badges reveal from a hidden Blind recall state. */
  animateReveal?: boolean;
  onBookmark: () => void;
}

/**
 * Renders the top metadata, share link, and bookmark bar for an active concept card while stopping
 * pointer capture on interactive controls so clicks never initiate a swipe drag.
 */
export function CardHeaderBar({
  cardId,
  topic,
  difficulty,
  cardPosition,
  totalFiltered,
  isBookmarked,
  isMastered,
  isReview,
  isDue = false,
  hasNote,
  hideHints = false,
  animateReveal = false,
  onBookmark,
}: CardHeaderBarProps) {
  // Key copied feedback by cardId so rerendering for a different card resets feedback without setState-in-effect.
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);
  const copied = copiedCardId === cardId;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, []);

  const handleCopyLink = async () => {
    const didCopy = await copyCardShareUrl(cardId);
    if (!didCopy || !isMountedRef.current) return;

    setCopiedCardId(cardId);
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = window.setTimeout(() => {
      timeoutRef.current = null;
      setCopiedCardId((prev) => (prev === cardId ? null : prev));
    }, COPY_FEEDBACK_DURATION_MS);
  };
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
          {isDue && <Badge variant="info">Due</Badge>}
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
        className="ml-auto flex flex-wrap items-center justify-end gap-2"
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
          {cardPosition} / {totalFiltered}
        </span>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleCopyLink}
          aria-label={copied ? "Copied card link" : "Copy card link"}
        >
          {copied ? (
            <>
              <Check
                className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              Copied
            </>
          ) : (
            <>
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Copy link
            </>
          )}
        </Button>
        <Button
          variant={isBookmarked ? "warning" : "secondary"}
          size="sm"
          onClick={onBookmark}
          aria-pressed={isBookmarked}
          aria-label={isBookmarked ? "Remove bookmark" : "Bookmark card"}
        >
          <Bookmark
            className={cn(
              "h-3.5 w-3.5 shrink-0",
              isBookmarked && "fill-current",
            )}
            aria-hidden="true"
          />
          {isBookmarked ? "Bookmarked" : "Bookmark"}
        </Button>
      </div>
    </div>
  );
}
