"use client";

import { useEffect, useRef } from "react";

/**
 * Inputs for gating programmatic focus on the revealed explanation landmark.
 */
export interface UseRevealFocusOptions {
  cardId: string;
  revealed: boolean;
  revealFocusSignal?: number;
  onReveal: () => void;
}

/**
 * Anchors keyboard and screen-reader focus inside the revealed explanation strictly on
 * explicit user reveal actions (button click or Space shortcut), never on initial mount,
 * deep-link load, card stepping, or 1-step Undo.
 */
export function useRevealFocus({
  cardId,
  revealed,
  revealFocusSignal,
  onReveal,
}: UseRevealFocusOptions) {
  const explanationRegionRef = useRef<HTMLElement>(null);
  const pendingRevealFocusRef = useRef(false);
  const lastCardIdRef = useRef(cardId);
  const lastRevealSignalRef = useRef(revealFocusSignal);

  useEffect(() => {
    const cardChanged = cardId !== lastCardIdRef.current;
    lastCardIdRef.current = cardId;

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
  }, [cardId, revealed, revealFocusSignal]);

  const handleRevealClick = () => {
    // Track local button activation so standalone ActiveStudyCard callers also preserve focus on reveal.
    pendingRevealFocusRef.current = true;
    onReveal();
  };

  return {
    explanationRegionRef,
    handleRevealClick,
  };
}
