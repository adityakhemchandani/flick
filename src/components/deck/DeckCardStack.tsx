"use client";

import { RotateCcw } from "lucide-react";
import { AnimatePresence, motion, type MotionValue } from "motion/react";
import { Button } from "@/components/ui/Button";
import type { Card } from "@/lib/cards/schema";
import { ActiveStudyCard } from "./ActiveStudyCard";

/**
 * Props for the 3-card physical concept stack and its empty-filter fallback state.
 */
export interface DeckCardStackProps {
  activeCard?: Card;
  cardPosition: number;
  totalFiltered: number;
  peekCount: number;
  revealed: boolean;
  blindRecall?: boolean;
  revealFocusSignal: number;
  isBookmarked: boolean;
  isMastered: boolean;
  isReview: boolean;
  isDue?: boolean;
  nextMasteryIntervalDays?: number;
  note: string;
  isNoteEditorOpen: boolean;
  noteEditorFocusSignal: number;
  dragX: MotionValue<number>;
  nextCardScale: MotionValue<number>;
  onReveal: () => void;
  onMark: (status: "mastered" | "review") => void;
  onBookmark: () => void;
  onOpenNoteEditor: () => void;
  onCloseNoteEditor: () => void;
  onSaveNote: (noteText: string) => void;
  onDeleteNote: () => void;
  onResetFilters: () => void;
}

/**
 * Renders the stacked concept card stage (depth layers + active swipeable card)
 * or an empty-filter fallback with a one-click filter reset CTA.
 */
export function DeckCardStack({
  activeCard,
  cardPosition,
  totalFiltered,
  peekCount,
  revealed,
  blindRecall = false,
  revealFocusSignal,
  isBookmarked,
  isMastered,
  isReview,
  isDue = false,
  nextMasteryIntervalDays,
  note,
  isNoteEditorOpen,
  noteEditorFocusSignal,
  dragX,
  nextCardScale,
  onReveal,
  onMark,
  onBookmark,
  onOpenNoteEditor,
  onCloseNoteEditor,
  onSaveNote,
  onDeleteNote,
  onResetFilters,
}: DeckCardStackProps) {
  if (!activeCard) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
        <p className="text-sm text-muted-foreground">
          No cards match the current filter.
        </p>
        <Button variant="secondary" size="sm" onClick={onResetFilters}>
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset filters
        </Button>
      </div>
    );
  }

  return (
    <div className="relative pb-10">
      {/* 3rd card in stack (deepest) */}
      {peekCount >= 3 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-0 h-full translate-y-9 scale-[0.89] -rotate-[1.5deg] rounded-2xl border border-border bg-surface-muted/80 shadow-sm"
        />
      )}
      {/* 2nd card in stack */}
      {peekCount >= 2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full translate-y-6 scale-[0.93] rotate-[1.2deg] rounded-2xl border border-border bg-surface-muted shadow-sm"
        />
      )}
      {/* Next card right behind active card (scales up on drag) */}
      {peekCount >= 1 && (
        <motion.div
          style={{ scale: nextCardScale }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-full translate-y-3 rounded-2xl border border-border bg-surface/95 shadow-md"
        />
      )}

      <AnimatePresence mode="popLayout" initial={false}>
        <ActiveStudyCard
          key={activeCard.id}
          card={activeCard}
          cardPosition={cardPosition}
          totalFiltered={totalFiltered}
          revealed={revealed}
          blindRecall={blindRecall}
          revealFocusSignal={revealFocusSignal}
          isBookmarked={isBookmarked}
          isMastered={isMastered}
          isReview={isReview}
          isDue={isDue}
          nextMasteryIntervalDays={nextMasteryIntervalDays}
          note={note}
          isNoteEditorOpen={isNoteEditorOpen}
          noteEditorFocusSignal={noteEditorFocusSignal}
          dragX={dragX}
          onReveal={onReveal}
          onMark={onMark}
          onBookmark={onBookmark}
          onOpenNoteEditor={onOpenNoteEditor}
          onCloseNoteEditor={onCloseNoteEditor}
          onSaveNote={onSaveNote}
          onDeleteNote={onDeleteNote}
        />
      </AnimatePresence>
    </div>
  );
}
