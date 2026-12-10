import { Target } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Difficulty, Topic } from "@/lib/cards/schema";
import {
  DIFFICULTIES,
  DIFFICULTY_LABELS,
  TOPIC_LABELS,
  type StatusFilter,
} from "./constants";

/**
 * Props for the compact mobile/tablet inline filter bar.
 */
export interface DeckMobileFiltersProps {
  topics: readonly Topic[];
  totalCards: number;
  reviewCount: number;
  bookmarkedCount: number;
  unseenCount: number;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  weakestTopic: Topic | null;
  onTopicChange: (topic: Topic | "all") => void;
  onDifficultyChange: (difficulty: Difficulty | "all") => void;
  onStatusFilter: (next: StatusFilter) => void;
  onStudyWeakestTopic: () => void;
}

/**
 * Compact inline topic, difficulty, and queue filters shown on viewports below `lg`.
 */
export function DeckMobileFilters({
  topics,
  totalCards,
  reviewCount,
  bookmarkedCount,
  unseenCount,
  selectedTopic,
  selectedDifficulty,
  statusFilter,
  weakestTopic,
  onTopicChange,
  onDifficultyChange,
  onStatusFilter,
  onStudyWeakestTopic,
}: DeckMobileFiltersProps) {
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
          className="rounded-full"
        >
          All ({totalCards})
        </Button>
        {topics.map((topic) => (
          <Button
            key={topic}
            variant={selectedTopic === topic ? "primary" : "secondary"}
            size="sm"
            onClick={() => onTopicChange(topic)}
            aria-pressed={selectedTopic === topic}
            className="rounded-full"
          >
            {TOPIC_LABELS[topic]}
          </Button>
        ))}
      </div>

      {actionableWeakestTopic && (
        <div className="flex items-center">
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
          <Button
            variant={statusFilter === "unseen" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("unseen")}
            aria-pressed={statusFilter === "unseen"}
          >
            Unseen ({unseenCount})
          </Button>
          <Button
            variant={statusFilter === "review" ? "warning" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("review")}
            aria-pressed={statusFilter === "review"}
          >
            Needs review ({reviewCount})
          </Button>
          <Button
            variant={statusFilter === "bookmarked" ? "warning" : "secondary"}
            size="sm"
            onClick={() => onStatusFilter("bookmarked")}
            aria-pressed={statusFilter === "bookmarked"}
          >
            Bookmarked ({bookmarkedCount})
          </Button>
        </div>
      </div>
    </section>
  );
}
