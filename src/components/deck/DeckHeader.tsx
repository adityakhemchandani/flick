import { Search } from "lucide-react";
import { FlickLogo } from "@/components/ui/FlickLogo";
import { Kbd } from "@/components/ui/Kbd";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Props for the sticky top studio header.
 */
export interface DeckHeaderProps {
  masteredCount: number;
  totalCount: number;
  isSearchOpen?: boolean;
  onOpenSearch?: () => void;
}

/**
 * Sticky top header displaying the flick brand lockup, quick search trigger,
 * overall deck mastery, sound toggle, and theme toggle.
 */
export function DeckHeader({
  masteredCount,
  totalCount,
  isSearchOpen = false,
  onOpenSearch,
}: DeckHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <FlickLogo />

        <div className="flex items-center gap-2 sm:gap-3">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search concepts"
              aria-haspopup="dialog"
              aria-expanded={isSearchOpen}
              aria-keyshortcuts="Control+K Meta+K /"
              className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface-muted/60 px-2 text-xs text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground sm:px-2.5"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Search</span>
              <Kbd className="hidden sm:inline-flex">/</Kbd>
            </button>
          )}
          {/* Compact mobile-only mastery count keeps overall progress visible below 640px without crowding FlickLogo. */}
          <span
            aria-label={`Mastery: ${masteredCount} of ${totalCount} cards`}
            className="inline-flex shrink-0 items-center rounded-md border border-border bg-surface-muted/70 px-2 py-0.5 font-mono text-xs font-medium text-foreground tabular-nums sm:hidden"
          >
            {masteredCount}/{totalCount}
          </span>
          <div className="hidden w-40 flex-col gap-1 sm:flex">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Mastery</span>
              <span className="font-mono font-medium text-foreground">
                {masteredCount}/{totalCount}
              </span>
            </div>
            <ProgressBar
              value={masteredCount}
              max={totalCount}
              label="Deck mastery"
            />
          </div>
          <div className="flex items-center gap-1">
            <SoundToggle />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
