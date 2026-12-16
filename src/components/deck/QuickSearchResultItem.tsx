import { Bookmark, CheckCircle2, RotateCcw, StickyNote } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { Card } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import { DIFFICULTY_LABELS, TOPIC_LABELS } from "./constants";
import type { SearchMatchContext } from "./searchDeckCards";

const MATCH_CONTEXT_LABELS: Record<SearchMatchContext, string> = {
  explanation: "Matched in explanation",
  example: "Matched in example",
  "explanation-and-example": "Matched in explanation & example",
  note: "Matched in note",
};

/**
 * Props for a single selectable concept option rendered inside QuickSearchPalette.
 */
export interface QuickSearchResultItemProps {
  id: string;
  card: Card;
  matchContext?: SearchMatchContext;
  isSelected: boolean;
  isActive: boolean;
  isMastered: boolean;
  isReview: boolean;
  isBookmarked: boolean;
  hasNote?: boolean;
  onHighlight: () => void;
  onSelect: () => void;
}

/**
 * Accessible listbox option displaying a concept card's title, prompt preview,
 * topic/difficulty badges, optional secondary match-context hint, and current progress indicators.
 */
export function QuickSearchResultItem({
  id,
  card,
  matchContext,
  isSelected,
  isActive,
  isMastered,
  isReview,
  isBookmarked,
  hasNote = false,
  onHighlight,
  onSelect,
}: QuickSearchResultItemProps) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={isSelected}
      onMouseEnter={onHighlight}
      onClick={onSelect}
      className={cn(
        "flex cursor-pointer flex-col gap-1.5 rounded-xl px-3 py-2.5 text-left transition-colors",
        isSelected
          ? "bg-surface-muted text-foreground"
          : "text-foreground/90 hover:bg-surface-muted/60",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-medium leading-snug">{card.title}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {/* Pair each decorative status icon with sr-only text so screen readers announce card status. */}
          {isMastered && (
            <span className="inline-flex items-center">
              <CheckCircle2
                className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span className="sr-only">Mastered</span>
            </span>
          )}{" "}
          {isReview && (
            <span className="inline-flex items-center">
              <RotateCcw
                className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400"
                aria-hidden="true"
              />
              <span className="sr-only">Needs review</span>
            </span>
          )}{" "}
          {isBookmarked && (
            <span className="inline-flex items-center">
              <Bookmark
                className="h-3.5 w-3.5 fill-current text-foreground/70"
                aria-hidden="true"
              />
              <span className="sr-only">Bookmarked</span>
            </span>
          )}{" "}
          {hasNote && (
            <span className="inline-flex items-center">
              <StickyNote
                className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400"
                aria-hidden="true"
              />
              <span className="sr-only">Has note</span>
            </span>
          )}{" "}
          {isActive && <Badge variant="info">Current</Badge>}
        </div>
      </div>
      <p className="line-clamp-1 text-xs text-muted-foreground">
        {card.prompt}
      </p>
      {/* Insert explicit whitespace between flex-wrapped badges so accessible names never concatenate. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="neutral">{TOPIC_LABELS[card.topic]}</Badge>{" "}
        <Badge variant="outline">{DIFFICULTY_LABELS[card.difficulty]}</Badge>
        {matchContext && (
          <>
            {" "}
            <Badge variant="info">{MATCH_CONTEXT_LABELS[matchContext]}</Badge>
          </>
        )}
      </div>
    </li>
  );
}
