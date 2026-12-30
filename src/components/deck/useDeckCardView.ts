"use client";

import { useCallback, useState } from "react";
import { useMotionValue, useTransform } from "motion/react";
import type { Card } from "@/lib/cards/schema";
import { playSound } from "@/lib/sound";

/**
 * Manages the active card index, reveal state, explicit reveal focus signal,
 * and swipe drag motion values for the study deck.
 */
export function useDeckCardView(
  filteredCards: readonly Card[],
  isSessionComplete: boolean,
  initialIndex = 0,
) {
  // Keep null until the learner explicitly navigates, triages, filters, or resets so a
  // post-hydration ?card=<id> deep-link resolves cleanly without overwriting later navigation.
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [revealFocusSignal, setRevealFocusSignal] = useState(0);

  const dragX = useMotionValue(0);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.96, 0.99]);

  const effectiveIndex = currentIndex ?? initialIndex;
  const safeIndex =
    filteredCards.length === 0 ? 0 : effectiveIndex % filteredCards.length;
  const activeCard = filteredCards[safeIndex];
  // Derive effective revealed state so external cross-tab storage updates emptying the deck never leave reveal active.
  const effectiveRevealed = Boolean(activeCard) && revealed;

  const resetCardView = useCallback(
    (index = 0) => {
      setCurrentIndex(index);
      setRevealed(false);
      // Reset shared motion value so the newly shown card never inherits a stale drag offset.
      dragX.set(0);
    },
    [dragX],
  );

  const restoreCardView = useCallback(
    (index: number, nextRevealed: boolean) => {
      setCurrentIndex(index);
      setRevealed(nextRevealed);
      // Reset drag offset without bumping revealFocusSignal so Undo never steals keyboard focus.
      dragX.set(0);
    },
    [dragX],
  );

  const handleStep = useCallback(
    (delta: number) => {
      // Treat stepping on a completed summary or empty/single-card deck as a no-op so
      // ArrowLeft/ArrowRight never collapses an already-revealed card or mutates a hidden card.
      if (isSessionComplete || filteredCards.length <= 1) return;
      setCurrentIndex(
        (prev) =>
          ((prev ?? initialIndex) + delta + filteredCards.length) %
          filteredCards.length,
      );
      setRevealed(false);
      dragX.set(0);
    },
    [dragX, filteredCards.length, initialIndex, isSessionComplete],
  );

  const handleReveal = useCallback(() => {
    if (!activeCard || effectiveRevealed) return;
    setRevealed(true);
    // Increment only on explicit reveal actions so ActiveStudyCard never steals focus on Undo or mount.
    setRevealFocusSignal((prev) => prev + 1);
    playSound("flip");
  }, [activeCard, effectiveRevealed]);

  return {
    safeIndex,
    activeCard,
    revealed: effectiveRevealed,
    revealFocusSignal,
    dragX,
    nextCardScale,
    resetCardView,
    restoreCardView,
    handleStep,
    handleReveal,
  };
}
