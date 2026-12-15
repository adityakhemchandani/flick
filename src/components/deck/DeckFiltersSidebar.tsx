import { useId } from "react";
import { RotateCcw, Shuffle, Target } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  TOPIC_LABELS,
  type StatusFilter,
  type TopicStats,
} from "./constants";
import { ResetProgressControl } from "./ResetProgressControl";

/**
 * Props for the desktop left-hand topic, difficulty, and queue filter sidebar.
 */
export interface DeckFiltersSidebarProps {
  topics: readonly Topic[];
  totalCards: number;
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  weakestTopic: Topic | null;
  canShuffle: boolean;
  getTopicStats: (topic: Topic) => TopicStats;
  onTopicChange: (topic: Topic | "all") => void;
  onDifficultyChange: (difficulty: Difficulty | "all") => void;
  onStatusFilter: (next: StatusFilter) => void;
  onStudyWeakestTopic: () => void;
  onShufflePass: () => void;
  onResetFilters: () => void;
  onResetProgress: () => void;
}

/**
 * Desktop floating left legend for filtering cards by topic, difficulty level, and study queue.
 */
export function DeckFiltersSidebar({
  topics,
  totalCards,
  masteredCount,
  reviewCount,
  bookmarkedCount,
  unseenCount,
  selectedTopic,
  selectedDifficulty,
  statusFilter,
  weakestTopic,
  canShuffle,
  getTopicStats,
  onTopicChange,
  onDifficultyChange,
  onStatusFilter,
  onStudyWeakestTopic,
  onShufflePass,
  onResetFilters,
  onResetProgress,
}: DeckFiltersSidebarProps) {
  const weakestDescriptionId = useId();
  // Derive at the component boundary so standalone renders stay consistent without an extra boolean prop.
  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    statusFilter !== "all";
  // Derive from active-card progress counts so SSR (EMPTY_PROGRESS) renders deterministically.
  const hasProgress =
    masteredCount > 0 || reviewCount > 0 || bookmarkedCount > 0;
  // Guard at the component boundary as well so standalone renders also hide the CTA when solely selected.
  const actionableWeakestTopic =
    weakestTopic !== null &&
    !(
      selectedTopic === weakestTopic &&
      selectedDifficulty === "all" &&
      statusFilter === "all"
    )
      ? weakestTopic
      : null;
  const weakestStats = actionableWeakestTopic
    ? getTopicStats(actionableWeakestTopic)
    : null;
  return (
    <aside
      aria-label="Topics and filters"
      className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4"
    >
      <div className="rounded-2xl border border-border bg-surface/90 p-4 shadow-xs backdrop-blur-sm">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h2 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            Topics
          </h2>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              aria-label="Reset filters"
              className="h-6 px-2 text-[11px]"
            >
              <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
              Reset
            </Button>
          )}
        </div>
        <nav className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onTopicChange("all")}
            aria-pressed={selectedTopic === "all"}
            className={cn(
              "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
              selectedTopic === "all"
                ? "bg-accent text-accent-foreground"
                : "text-foreground/80 hover:bg-surface-muted",
            )}
          >
            <span>All topics</span>
            <span className="font-mono text-[11px] opacity-75">
              {masteredCount}/{totalCards}
            </span>
          </button>
          {topics.map((topic) => {
            const stats = getTopicStats(topic);
            const active = selectedTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => onTopicChange(topic)}
                aria-pressed={active}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground/80 hover:bg-surface-muted",
                )}
              >
                <span className="truncate">{TOPIC_LABELS[topic]}</span>
                <span className="ml-2 shrink-0 font-mono text-[11px] opacity-75">
                  {stats.mastered}/{stats.total}
                </span>
              </button>
            );
          })}
        </nav>

        {actionableWeakestTopic && weakestStats && (
          <div className="mt-2.5 rounded-xl border border-border/80 bg-surface-muted/50 p-2.5">
            <div
              id={weakestDescriptionId}
              className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground"
            >
              <span className="truncate font-medium text-foreground">
                {TOPIC_LABELS[actionableWeakestTopic]}
              </span>
              <span className="shrink-0 font-mono">
                {weakestStats.mastered}/{weakestStats.total}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={onStudyWeakestTopic}
              aria-describedby={weakestDescriptionId}
              className="w-full justify-center"
            >
              <Target className="h-3.5 w-3.5" aria-hidden="true" />
              Study weakest topic
            </Button>
          </div>
        )}

        <div className="my-3 border-t border-border" />

        <h2 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          Level
        </h2>
        <div className="flex flex-wrap gap-1">
          <Button
            variant={selectedDifficulty === "all" ? "primary" : "ghost"}
            size="sm"
            onClick={() => onDifficultyChange("all")}
            aria-pressed={selectedDifficulty === "all"}
            className="h-7 px-2 text-[11px]"
          >
            All
          </Button>
          {DIFFICULTIES.map((level) => (
            <Button
              key={level}
              variant={selectedDifficulty === level ? "primary" : "ghost"}
              size="sm"
              onClick={() => onDifficultyChange(level)}
              aria-pressed={selectedDifficulty === level}
              className="h-7 px-2 text-[11px]"
            >
              {DIFFICULTY_LABELS[level]}
            </Button>
          ))}
        </div>

        <div className="my-3 border-t border-border" />

        <h2 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          Queue
        </h2>
        <div className="flex flex-col gap-1.5">
          <Button
            variant={statusFilter === "unseen" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("unseen")}
            aria-pressed={statusFilter === "unseen"}
            className="justify-between"
          >
            <span>Unseen</span>
            <span className="font-mono text-[11px]">{unseenCount}</span>
          </Button>
          <Button
            variant={statusFilter === "review" ? "warning" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("review")}
            aria-pressed={statusFilter === "review"}
            className="justify-between"
          >
            <span>Needs review</span>
            <span className="font-mono text-[11px]">{reviewCount}</span>
          </Button>
          <Button
            variant={statusFilter === "mastered" ? "success" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("mastered")}
            aria-pressed={statusFilter === "mastered"}
            className="justify-between"
          >
            <span>Mastered</span>
            <span className="font-mono text-[11px]">{masteredCount}</span>
          </Button>
          <Button
            variant={statusFilter === "bookmarked" ? "warning" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("bookmarked")}
            aria-pressed={statusFilter === "bookmarked"}
            className="justify-between"
          >
            <span>Bookmarked</span>
            <span className="font-mono text-[11px]">{bookmarkedCount}</span>
          </Button>
        </div>

        <div className="my-3 border-t border-border" />

        <Button
          variant="secondary"
          size="sm"
          onClick={onShufflePass}
          disabled={!canShuffle}
          aria-label="Shuffle pass"
          title="Shuffle pass (S)"
          className="w-full justify-center"
        >
          <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Shuffle pass
        </Button>

        {hasProgress && (
          <>
            <div className="my-3 border-t border-border" />
            <ResetProgressControl
              hasProgress={hasProgress}
              onConfirmReset={onResetProgress}
              layout="sidebar"
            />
          </>
        )}
      </div>
    </aside>
  );
}
