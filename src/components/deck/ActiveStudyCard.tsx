"use client";

import { useEffect, useId, useRef } from "react";
import { Check, Eye, RotateCcw } from "lucide-react";
import {
  motion,
  useTransform,
  type MotionValue,
  type PanInfo,
} from "motion/react";
import { Button } from "@/components/ui/Button";
import { ExampleBlock } from "@/components/ui/ExampleBlock";
import type { Card } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import { CardAttributionFooter } from "./CardAttributionFooter";
import { CardHeaderBar } from "./CardHeaderBar";
import { CardNotePanel } from "./CardNotePanel";
import {
  SWIPE_OFFSET_THRESHOLD,
  SWIPE_VELOCITY_THRESHOLD,
} from "./constants";

/**
 * Props for the top draggable study card in the physical stack.
 */
export interface ActiveStudyCardProps {
  card: Card;
  cardPosition: number;
  totalFiltered: number;
  revealed: boolean;
  blindRecall?: boolean;
  /**
   * Monotonic counter incremented on explicit reveal actions (button activation or Space shortcut)
   * so focus moves to the explanation only on user reveal, never on initial render, stepping, or Undo.
   */
  revealFocusSignal?: number;
  isBookmarked: boolean;
  isMastered: boolean;
  isReview: boolean;
  note?: string;
  isNoteEditorOpen?: boolean;
  noteEditorFocusSignal?: number;
  dragX: MotionValue<number>;
  onReveal: () => void;
  onMark: (status: "mastered" | "review", direction: 1 | -1) => void;
  onBookmark: () => void;
  onOpenNoteEditor?: () => void;
  onCloseNoteEditor?: () => void;
  onSaveNote?: (note: string) => void;
  onDeleteNote?: () => void;
}

/**
 * Interactive top concept card with reveal toggle, swipe-to-triage physics,
 * concrete example rendering, and mandatory source/license attribution.
 */
export function ActiveStudyCard({
  card,
  cardPosition,
  totalFiltered,
  revealed,
  blindRecall = false,
  revealFocusSignal,
  isBookmarked,
  isMastered,
  isReview,
  note = "",
  isNoteEditorOpen,
  noteEditorFocusSignal,
  dragX,
  onReveal,
  onMark,
  onBookmark,
  onOpenNoteEditor,
  onCloseNoteEditor,
  onSaveNote,
  onDeleteNote,
}: ActiveStudyCardProps) {
  const hasNote = note.trim().length > 0;
  const rotate = useTransform(dragX, [-220, 0, 220], [-7, 0, 7]);
  const rightStampOpacity = useTransform(dragX, [25, 110], [0, 1]);
  const leftStampOpacity = useTransform(dragX, [-110, -25], [1, 0]);

  const explanationId = useId();
  const explanationRegionRef = useRef<HTMLElement>(null);
  const pendingRevealFocusRef = useRef(false);
  const lastCardIdRef = useRef(card.id);
  const lastRevealSignalRef = useRef(revealFocusSignal);

  useEffect(() => {
    const cardChanged = card.id !== lastCardIdRef.current;
    lastCardIdRef.current = card.id;

    const signalAdvanced =
      revealFocusSignal !== undefined &&
      revealFocusSignal !== lastRevealSignalRef.current;
    lastRevealSignalRef.current = revealFocusSignal;

    // Discard any pending local button-reveal focus if the card unrevealed or switched cards.
    if (!revealed || cardChanged) {
      pendingRevealFocusRef.current = false;
      return;
    }

    if (pendingRevealFocusRef.current || signalAdvanced) {
      pendingRevealFocusRef.current = false;
      // Anchor keyboard and screen-reader focus inside the revealed explanation without jolting scroll.
      explanationRegionRef.current?.focus({ preventScroll: true });
    }
  }, [card.id, revealed, revealFocusSignal]);

  const handleRevealClick = () => {
    // Track local button activation so standalone ActiveStudyCard callers also preserve focus on reveal.
    pendingRevealFocusRef.current = true;
    onReveal();
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!revealed) {
      return;
    }
    if (
      info.offset.x > SWIPE_OFFSET_THRESHOLD ||
      info.velocity.x > SWIPE_VELOCITY_THRESHOLD
    ) {
      onMark("mastered", 1);
      return;
    }
    if (
      info.offset.x < -SWIPE_OFFSET_THRESHOLD ||
      info.velocity.x < -SWIPE_VELOCITY_THRESHOLD
    ) {
      onMark("review", -1);
    }
  };

  return (
    <motion.article
      style={{ x: dragX, rotate }}
      // Disable horizontal drag until revealed so learners cannot accidentally triage unseen cards.
      drag={revealed ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.65}
      onDragEnd={handleDragEnd}
      initial={{ scale: 0.96, y: 14, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
      transition={{ type: "spring", stiffness: 360, damping: 30 }}
      className={cn(
        "relative z-30 flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 shadow-lg touch-pan-y select-none sm:p-7",
        revealed && "cursor-grab active:cursor-grabbing",
      )}
    >
      {/* Swipe Stamp Overlays */}
      {revealed && (
        <>
          <motion.div
            style={{ opacity: rightStampOpacity }}
            aria-hidden="true"
            className="pointer-events-none absolute top-5 right-5 z-40 rounded-lg border-2 border-emerald-500 bg-emerald-500/15 px-3 py-1 text-xs font-bold tracking-widest text-emerald-600 uppercase dark:text-emerald-300"
          >
            Got it
          </motion.div>
          <motion.div
            style={{ opacity: leftStampOpacity }}
            aria-hidden="true"
            className="pointer-events-none absolute top-5 left-5 z-40 rounded-lg border-2 border-amber-500 bg-amber-500/15 px-3 py-1 text-xs font-bold tracking-widest text-amber-600 uppercase dark:text-amber-300"
          >
            Review
          </motion.div>
        </>
      )}

      {/* Card Header */}
      <CardHeaderBar
        topic={card.topic}
        difficulty={card.difficulty}
        cardPosition={cardPosition}
        totalFiltered={totalFiltered}
        isBookmarked={isBookmarked}
        isMastered={isMastered}
        isReview={isReview}
        hasNote={hasNote}
        hideHints={blindRecall && !revealed}
        animateReveal={blindRecall && revealed}
        onBookmark={onBookmark}
      />

      {/* Prompt */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {card.title}
        </h2>
        <p className="text-base leading-relaxed text-foreground/80">
          {card.prompt}
        </p>
      </div>

      {/* Reveal / Explanation + Required Example */}
      {!revealed ? (
        <div
          className="pt-1"
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          <Button
            variant="primary"
            size="lg"
            onClick={handleRevealClick}
            className="w-full"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            Reveal explanation
          </Button>
        </div>
      ) : (
        <div className="border-t border-border pt-4">
          <section
            ref={explanationRegionRef}
            tabIndex={-1}
            aria-label="Explanation"
            aria-describedby={explanationId}
            // Programmatic focus target with focus-visible-only outline so keyboard reveal stays anchored without mouse outlines.
            className="flex flex-col gap-4 rounded-lg focus:outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
          >
            <p
              id={explanationId}
              // Re-enable text selection and stop pointer capture so learners can highlight explanations without dragging the card.
              className="select-text cursor-text text-sm leading-relaxed text-foreground/90 sm:text-[15px]"
              onPointerDownCapture={(e) => e.stopPropagation()}
            >
              {card.explanation}
            </p>

            <ExampleBlock example={card.example} />

            {onSaveNote && onDeleteNote && (
              <CardNotePanel
                note={note}
                isEditing={isNoteEditorOpen}
                focusSignal={noteEditorFocusSignal}
                onOpenEditor={onOpenNoteEditor}
                onCloseEditor={onCloseNoteEditor}
                onSaveNote={onSaveNote}
                onDeleteNote={onDeleteNote}
              />
            )}

            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Swipe left to review, right if you got it</span>
            </div>

            <div
              className="flex flex-wrap items-center gap-3"
              onPointerDownCapture={(e) => e.stopPropagation()}
            >
              <Button
                variant="warning"
                size="lg"
                onClick={() => onMark("review", -1)}
                className="flex-1"
              >
                <RotateCcw className="h-4 w-4" />
                Review again
              </Button>
              <Button
                variant="success"
                size="lg"
                onClick={() => onMark("mastered", 1)}
                className="flex-1"
              >
                <Check className="h-4 w-4" />
                Got it
              </Button>
            </div>
          </section>
        </div>
      )}

      {/* Mandatory Source & License Attribution */}
      <CardAttributionFooter
        sourceUrl={card.sourceUrl}
        sourceTitle={card.sourceTitle}
        license={card.license}
      />
    </motion.article>
  );
}
