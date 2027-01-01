import { RotateCcw, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressBackupParseResult } from "@/lib/progress/backup";
import {
  DEFAULT_DAILY_GOAL,
  type DailyGoalTarget,
} from "@/lib/streak/goal";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  type PassSize,
  type StatusFilter,
  type TopicStats,
} from "./constants";
import { BlindRecallToggle } from "./BlindRecallToggle";
import { DailyGoalControl } from "./DailyGoalControl";
import { DeckQueueFilterButtons } from "./DeckQueueFilterButtons";
import { DeckTopicNav } from "./DeckTopicNav";
import { PassSizeControl } from "./PassSizeControl";
import { ProgressBackupControl } from "./ProgressBackupControl";
import { ResetProgressControl } from "./ResetProgressControl";

/**
 * Props for the desktop left-hand topic, difficulty, queue, and sprint filter sidebar.
 */
export interface DeckFiltersSidebarProps {
  topics: readonly Topic[];
  totalCards: number;
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
  dueCount?: number;
  notedCount?: number;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  passSize?: PassSize;
  dailyGoal?: DailyGoalTarget;
  hasRetryFilter?: boolean;
  weakestTopic: Topic | null;
  canShuffle: boolean;
  blindRecall?: boolean;
  getTopicStats: (topic: Topic) => TopicStats;
  onTopicChange: (topic: Topic | "all") => void;
  onDifficultyChange: (difficulty: Difficulty | "all") => void;
  onStatusFilter: (next: StatusFilter) => void;
  onPassSizeChange?: (size: PassSize) => void;
  onDailyGoalChange?: (goal: DailyGoalTarget) => void;
  onToggleBlindRecall?: () => void;
  onStudyWeakestTopic: () => void;
  onShufflePass: () => void;
  onResetFilters: () => void;
  onResetProgress: () => void;
  onExportBackup?: () => string;
  onImportBackup?: (rawJson: string) => ProgressBackupParseResult;
  suppressImportSuccessFeedback?: boolean;
}

/**
 * Desktop floating left legend for filtering cards by topic, difficulty level, study queue, and sprint size.
 */
export function DeckFiltersSidebar({
  topics,
  totalCards,
  masteredCount,
  reviewCount,
  bookmarkedCount,
  unseenCount,
  dueCount = 0,
  notedCount = 0,
  selectedTopic,
  selectedDifficulty,
  statusFilter,
  passSize = "all",
  dailyGoal = DEFAULT_DAILY_GOAL,
  hasRetryFilter = false,
  weakestTopic,
  canShuffle,
  blindRecall = false,
  getTopicStats,
  onTopicChange,
  onDifficultyChange,
  onStatusFilter,
  onPassSizeChange,
  onDailyGoalChange,
  onToggleBlindRecall,
  onStudyWeakestTopic,
  onShufflePass,
  onResetFilters,
  onResetProgress,
  onExportBackup,
  onImportBackup,
  suppressImportSuccessFeedback = false,
}: DeckFiltersSidebarProps) {
  // Derive at the component boundary so standalone renders stay consistent without an extra boolean prop.
  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    statusFilter !== "all" ||
    passSize !== "all" ||
    hasRetryFilter;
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

        <DeckTopicNav
          topics={topics}
          totalCards={totalCards}
          masteredCount={masteredCount}
          selectedTopic={selectedTopic}
          actionableWeakestTopic={actionableWeakestTopic}
          getTopicStats={getTopicStats}
          onTopicChange={onTopicChange}
          onStudyWeakestTopic={onStudyWeakestTopic}
        />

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
        <DeckQueueFilterButtons
          statusFilter={statusFilter}
          dueCount={dueCount}
          unseenCount={unseenCount}
          reviewCount={reviewCount}
          masteredCount={masteredCount}
          bookmarkedCount={bookmarkedCount}
          notedCount={notedCount}
          onStatusFilter={onStatusFilter}
          layout="sidebar"
        />

        {onPassSizeChange && (
          <>
            <div className="my-3 border-t border-border" />
            <PassSizeControl
              passSize={passSize}
              onPassSizeChange={onPassSizeChange}
              layout="sidebar"
            />
          </>
        )}

        {onDailyGoalChange && (
          <>
            <div className="my-3 border-t border-border" />
            <DailyGoalControl
              dailyGoal={dailyGoal}
              onDailyGoalChange={onDailyGoalChange}
              layout="sidebar"
            />
          </>
        )}

        <div className="my-3 border-t border-border" />

        <div className="flex flex-col gap-2">
          {onToggleBlindRecall && (
            <BlindRecallToggle
              enabled={blindRecall}
              onToggle={onToggleBlindRecall}
              layout="sidebar"
            />
          )}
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
        </div>

        {onExportBackup && onImportBackup && (
          <>
            <div className="my-3 border-t border-border" />
            <ProgressBackupControl
              onExportBackup={onExportBackup}
              onImportBackup={onImportBackup}
              layout="sidebar"
              suppressImportSuccessFeedback={suppressImportSuccessFeedback}
            />
          </>
        )}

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
