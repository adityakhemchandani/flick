import { CircleHelp, RotateCcw, Shuffle, Target } from "lucide-react";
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
  TOPIC_LABELS,
  type PassSize,
  type StatusFilter,
  type TopicStats,
} from "./constants";
import { BlindRecallToggle } from "./BlindRecallToggle";
import { DailyGoalControl } from "./DailyGoalControl";
import { DeckQueueFilterButtons } from "./DeckQueueFilterButtons";
import { PassSizeControl } from "./PassSizeControl";
import { ProgressBackupControl } from "./ProgressBackupControl";
import { ResetProgressControl } from "./ResetProgressControl";

/**
 * Props for the compact mobile/tablet inline filter bar.
 */
export interface DeckMobileFiltersProps {
  topics: readonly Topic[];
  totalCards: number;
  masteredCount: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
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
  onResetProgress?: () => void;
  onExportBackup?: () => string;
  onImportBackup?: (rawJson: string) => ProgressBackupParseResult;
  suppressImportSuccessFeedback?: boolean;
  isShortcutsOpen?: boolean;
  onOpenShortcuts?: () => void;
}

/**
 * Compact inline topic, difficulty, queue, sprint, backup, and progress reset controls shown on viewports below `lg`.
 */
export function DeckMobileFilters({
  topics,
  totalCards,
  masteredCount,
  reviewCount,
  bookmarkedCount,
  unseenCount,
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
  isShortcutsOpen = false,
  onOpenShortcuts,
}: DeckMobileFiltersProps) {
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
    <section
      aria-label="Deck filters"
      className="flex flex-col gap-2.5 lg:hidden"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          variant={selectedTopic === "all" ? "primary" : "secondary"}
          size="sm"
          onClick={() => onTopicChange("all")}
          aria-pressed={selectedTopic === "all"}
          className="max-w-full rounded-full"
        >
          <span>All</span>
          <span className="shrink-0 font-mono text-[11px] opacity-75">
            {masteredCount}/{totalCards}
          </span>
        </Button>
        {topics.map((topic) => {
          const stats = getTopicStats(topic);
          return (
            <Button
              key={topic}
              variant={selectedTopic === topic ? "primary" : "secondary"}
              size="sm"
              onClick={() => onTopicChange(topic)}
              aria-pressed={selectedTopic === topic}
              className="max-w-full rounded-full"
            >
              <span className="truncate">{TOPIC_LABELS[topic]}</span>
              <span className="shrink-0 font-mono text-[11px] opacity-75">
                {stats.mastered}/{stats.total}
              </span>
            </Button>
          );
        })}
      </div>

      {(actionableWeakestTopic || hasActiveFilters) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {actionableWeakestTopic && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onStudyWeakestTopic}
              className="max-w-full"
            >
              <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {`Study weakest: ${TOPIC_LABELS[actionableWeakestTopic]}`}
              </span>
            </Button>
          )}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onResetFilters}
              aria-label="Reset filters"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Reset
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant={selectedDifficulty === "all" ? "primary" : "ghost"}
            size="sm"
            onClick={() => onDifficultyChange("all")}
            aria-pressed={selectedDifficulty === "all"}
          >
            All levels
          </Button>
          {DIFFICULTIES.map((level) => (
            <Button
              key={level}
              variant={selectedDifficulty === level ? "primary" : "ghost"}
              size="sm"
              onClick={() => onDifficultyChange(level)}
              aria-pressed={selectedDifficulty === level}
            >
              {DIFFICULTY_LABELS[level]}
            </Button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <DeckQueueFilterButtons
            statusFilter={statusFilter}
            unseenCount={unseenCount}
            reviewCount={reviewCount}
            masteredCount={masteredCount}
            bookmarkedCount={bookmarkedCount}
            notedCount={notedCount}
            onStatusFilter={onStatusFilter}
            layout="mobile"
          />
          {onToggleBlindRecall && (
            <BlindRecallToggle
              enabled={blindRecall}
              onToggle={onToggleBlindRecall}
              layout="mobile"
            />
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={onShufflePass}
            disabled={!canShuffle}
            aria-label="Shuffle pass"
            title="Shuffle pass (S)"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Shuffle
          </Button>
          {onOpenShortcuts && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenShortcuts}
              aria-label="Shortcuts & gestures"
              aria-haspopup="dialog"
              aria-expanded={isShortcutsOpen}
              aria-keyshortcuts="?"
              title="Shortcuts & gestures (?)"
            >
              <CircleHelp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Shortcuts
            </Button>
          )}
        </div>
        {onPassSizeChange && (
          <PassSizeControl
            passSize={passSize}
            onPassSizeChange={onPassSizeChange}
            layout="mobile"
          />
        )}
        {onDailyGoalChange && (
          <DailyGoalControl
            dailyGoal={dailyGoal}
            onDailyGoalChange={onDailyGoalChange}
            layout="mobile"
          />
        )}
        {onExportBackup && onImportBackup && (
          <ProgressBackupControl
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
            layout="mobile"
            suppressImportSuccessFeedback={suppressImportSuccessFeedback}
          />
        )}
        {hasProgress && onResetProgress && (
          <ResetProgressControl
            hasProgress={hasProgress}
            onConfirmReset={onResetProgress}
            layout="mobile"
          />
        )}
      </div>
    </section>
  );
}
