"use client";

import { ChevronLeft, ChevronRight, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Props for the study deck's bottom Previous, Undo, and Next action bar.
 */
export interface DeckNavigationControlsProps {
  canStep: boolean;
  canUndo: boolean;
  onPrevious: () => void;
  onUndo: () => void;
  onNext: () => void;
}

/**
 * Bottom navigation and 1-step undo bar rendered beneath the concept card stack.
 */
export function DeckNavigationControls({
  canStep,
  canUndo,
  onPrevious,
  onUndo,
  onNext,
}: DeckNavigationControlsProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <Button
        variant="secondary"
        size="md"
        onClick={onPrevious}
        disabled={!canStep}
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Previous
      </Button>

      <Button variant="ghost" size="sm" onClick={onUndo} disabled={!canUndo}>
        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        Undo
      </Button>

      <Button variant="secondary" size="md" onClick={onNext} disabled={!canStep}>
        Next
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
