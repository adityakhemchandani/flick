"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import { Search, X } from "lucide-react";
import { Kbd } from "@/components/ui/Kbd";
import type { Card } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
import { QuickSearchResultItem } from "./QuickSearchResultItem";
import { searchDeckCardMatches } from "./searchDeckCards";

/**
 * Props for the keyboard-accessible Quick Search command palette modal.
 */
export interface QuickSearchPaletteProps {
  cards: readonly Card[];
  activeCardId?: string;
  progress: ProgressState;
  notesByCardId?: Readonly<Record<string, string>>;
  onSelectCard: (cardId: string) => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Local-first command palette modal for searching concepts by title, prompt, topic,
 * explanation, example, or personal notes and jumping directly to any card via keyboard or pointer.
 */
export function QuickSearchPalette({
  cards,
  activeCardId,
  progress,
  notesByCardId,
  onSelectCard,
  onClose,
}: QuickSearchPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();
  const optionPrefix = useId();

  const results = useMemo(
    () => searchDeckCardMatches(cards, query, notesByCardId),
    [cards, notesByCardId, query],
  );
  const hasResults = results.length > 0;
  const safeActiveIndex = hasResults
    ? Math.min(activeIndex, results.length - 1)
    : -1;
  const activeOptionId =
    safeActiveIndex >= 0
      ? `${optionPrefix}-${results[safeActiveIndex].card.id}`
      : undefined;

  // Move focus into the search input on mount and restore prior focus on unmount.
  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    inputRef.current?.focus();

    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus();
      }
    };
  }, []);

  // Listen for Escape at the window level so closing works regardless of focus target.
  useEffect(() => {
    const onWindowKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener("keydown", onWindowKeyDown);
    return () => window.removeEventListener("keydown", onWindowKeyDown);
  }, [onClose]);

  // Keep the keyboard-highlighted option visible inside the scrollable listbox.
  useEffect(() => {
    if (!activeOptionId) {
      return;
    }
    const activeOption = document.getElementById(activeOptionId);
    activeOption?.scrollIntoView?.({ block: "nearest" });
  }, [activeOptionId]);

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    // Only dismiss when pressing directly on the backdrop, never on drags from inside the dialog.
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      const focusable = dialogRef.current
        ? Array.from(
            dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
          )
        : [];
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }

    // Let focused Clear/Close buttons handle Enter natively instead of selecting a card.
    if (
      event.key === "Enter" &&
      !(event.target instanceof HTMLButtonElement) &&
      safeActiveIndex >= 0
    ) {
      event.preventDefault();
      onSelectCard(results[safeActiveIndex].card.id);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-background/70 px-4 pt-[10vh] backdrop-blur-xs sm:pt-[14vh]"
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Quick search concepts"
        onKeyDown={handleDialogKeyDown}
        className="flex max-h-[75vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-label="Search concepts"
            // Only advertise an expanded listbox and reference listboxId while the <ul> is mounted.
            aria-expanded={hasResults}
            aria-controls={hasResults ? listboxId : undefined}
            aria-autocomplete="list"
            aria-activedescendant={activeOptionId}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search concepts, explanations, examples, or notes..."
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface-muted/70 px-2 font-mono text-[11px] font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            Esc
          </button>
        </div>

        <div className="overflow-y-auto p-2">
          {!hasResults ? (
            <div
              role="status"
              className="px-4 py-10 text-center text-sm text-muted-foreground"
            >
              No concepts match &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            <ul
              id={listboxId}
              role="listbox"
              aria-label="Matching concepts"
              className="flex flex-col gap-1"
            >
              {results.map(({ card, matchContext }, index) => (
                <QuickSearchResultItem
                  key={card.id}
                  id={`${optionPrefix}-${card.id}`}
                  card={card}
                  matchContext={matchContext}
                  isSelected={index === safeActiveIndex}
                  isActive={card.id === activeCardId}
                  isMastered={progress.masteredIds.includes(card.id)}
                  isReview={progress.reviewIds.includes(card.id)}
                  isBookmarked={progress.bookmarkedIds.includes(card.id)}
                  hasNote={Boolean(
                    notesByCardId &&
                      Object.prototype.hasOwnProperty.call(
                        notesByCardId,
                        card.id,
                      ) &&
                      notesByCardId[card.id].trim().length > 0,
                  )}
                  onHighlight={() => setActiveIndex(index)}
                  onSelect={() => onSelectCard(card.id)}
                />
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
          <div className="hidden items-center gap-3 sm:flex">
            <span className="inline-flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>Enter</Kbd>
              <span>Jump</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Kbd>Esc</Kbd>
              <span>Close</span>
            </span>
          </div>
          <span className="ml-auto font-mono tabular-nums">
            {results.length} of {cards.length}
          </span>
        </div>
      </div>
    </div>
  );
}
