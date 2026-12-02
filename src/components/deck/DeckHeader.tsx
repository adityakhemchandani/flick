import { FlickLogo } from "@/components/ui/FlickLogo";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * Props for the sticky top studio header.
 */
export interface DeckHeaderProps {
  masteredCount: number;
  totalCount: number;
}

/**
 * Sticky top header displaying the flick brand lockup, overall deck mastery, and theme toggle.
 */
export function DeckHeader({ masteredCount, totalCount }: DeckHeaderProps) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <FlickLogo />

        <div className="flex items-center gap-3">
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
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
