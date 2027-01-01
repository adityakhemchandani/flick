import { Button } from "@/components/ui/Button";
import type { Topic } from "@/lib/cards/schema";
import { TOPIC_LABELS, type TopicStats } from "./constants";

/**
 * Props for the compact mobile/tablet topic filter pill bar.
 */
export interface DeckMobileTopicPillsProps {
  topics: readonly Topic[];
  totalCards: number;
  masteredCount: number;
  selectedTopic: Topic | "all";
  getTopicStats: (topic: Topic) => TopicStats;
  onTopicChange: (topic: Topic | "all") => void;
}

/**
 * Renders the wrapped `All` and per-topic mastery filter pills for viewports below `lg`.
 */
export function DeckMobileTopicPills({
  topics,
  totalCards,
  masteredCount,
  selectedTopic,
  getTopicStats,
  onTopicChange,
}: DeckMobileTopicPillsProps) {
  return (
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
  );
}
