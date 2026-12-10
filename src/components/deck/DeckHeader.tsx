import { Flame, Search } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { FlickLogo } from "@/components/ui/FlickLogo";
import { Kbd } from "@/components/ui/Kbd";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { DailyStreakSummary } from "@/lib/streak/storage";

/**
 * Props for the sticky top studio header.
 */
export interface DeckHeaderProps {
  masteredCount: number;
  totalCount: number;
  dailyStreak?: DailyStreakSummary;
  isSearchOpen?: boolean;
  onOpenSearch?: () => void;
}

function formatStreakLabel(dailyStreak: DailyStreakSummary): string {
  const base = `Daily goal: ${dailyStreak.todayCount} of ${dailyStreak.goalCards} cards today`;
  const withStreak =
    dailyStreak.streakDays > 0
      ? `${base}, ${dailyStreak.streakDays}-day streak`
      : base;
  return dailyStreak.isGoalComplete
    ? `${withStreak} (goal complete)`
    : withStreak;
}

/**
 * Sticky top header displaying the flick brand lockup, quick search trigger,
 * daily study goal & streak badge, overall deck mastery, sound toggle, and theme toggle.
 */
export function DeckHeader({
  masteredCount,
  totalCount,
  dailyStreak,
  isSearchOpen = false,
  onOpenSearch,
}: DeckHeaderProps) {
  const streakLabel = dailyStreak ? formatStreakLabel(dailyStreak) : null;
  const streakVariant = !dailyStreak
    ? "outline"
    : dailyStreak.isGoalComplete
      ? "success"
      : dailyStreak.streakDays > 0
        ? "warning"
        : "outline";

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6">
        <FlickLogo />

        <div className="flex items-center gap-1.5 sm:gap-3">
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
          {dailyStreak && streakLabel && (
            <Badge
              variant={streakVariant}
              aria-label={streakLabel}
              title={streakLabel}
              className="shrink-0 gap-1 whitespace-nowrap px-1.5 py-0.5 text-[11px] sm:gap-1.5 sm:px-2 sm:text-xs"
            >
              <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Today:</span>
              <span className="font-mono tabular-nums">
                {dailyStreak.todayCount}/{dailyStreak.goalCards}
              </span>
              {dailyStreak.streakDays > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span className="font-mono tabular-nums sm:hidden">
                    {dailyStreak.streakDays}d
                  </span>
                  <span className="hidden sm:inline">
                    {dailyStreak.streakDays}-day streak
                  </span>
                </>
              )}
            </Badge>
          )}
          {/* Compact mobile-only mastery count keeps overall progress visible below 640px without crowding FlickLogo. */}
          <span
            aria-label={`Mastery: ${masteredCount} of ${totalCount} cards`}
            className="inline-flex shrink-0 items-center rounded-md border border-border bg-surface-muted/70 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground tabular-nums sm:hidden"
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
          <div className="flex items-center gap-0.5 sm:gap-1">
            <SoundToggle />
            <ThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
