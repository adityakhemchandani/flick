import { useId } from "react";
import { Target } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { Topic } from "@/lib/cards/schema";
import { cn } from "@/lib/utils";
import { TOPIC_LABELS, type TopicStats } from "./constants";

/**
 * Props for the desktop sidebar topic navigation list and weakest-topic CTA.
 */
export interface DeckTopicNavProps {
  topics: readonly Topic[];
  totalCards: number;
  masteredCount: number;
  selectedTopic: Topic | "all";
  actionableWeakestTopic: Topic | null;
  getTopicStats: (topic: Topic) => TopicStats;
  onTopicChange: (topic: Topic | "all") => void;
  onStudyWeakestTopic: () => void;
}

/**
 * Renders the desktop topic filter list with per-topic mastery ratios and
 * optional one-click weakest-topic focus card.
 */
export function DeckTopicNav({
  topics,
  totalCards,
  masteredCount,
  selectedTopic,
  actionableWeakestTopic,
  getTopicStats,
  onTopicChange,
  onStudyWeakestTopic,
}: DeckTopicNavProps) {
  const weakestDescriptionId = useId();
  const weakestStats = actionableWeakestTopic
    ? getTopicStats(actionableWeakestTopic)
    : null;

  return (
    <>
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
    </>
  );
}
