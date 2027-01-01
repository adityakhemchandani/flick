import { Button } from "@/components/ui/Button";
import type { StatusFilter } from "./constants";

type QueueFilterKey = Exclude<StatusFilter, "all">;
type ActiveQueueVariant = "primary" | "warning" | "success";

/**
 * Props for the shared study queue filter toggle buttons rendered across desktop and mobile filters.
 */
export interface DeckQueueFilterButtonsProps {
  statusFilter: StatusFilter;
  dueCount?: number;
  unseenCount: number;
  reviewCount: number;
  masteredCount: number;
  bookmarkedCount: number;
  notedCount?: number;
  onStatusFilter: (next: StatusFilter) => void;
  layout: "sidebar" | "mobile";
}

/**
 * Renders accessible `aria-pressed` queue isolation toggles (`Due`, `Unseen`, `Needs review`, `Mastered`,
 * `Bookmarked`, and `Noted`) for both the desktop sidebar stack and the `flex-wrap` mobile bar.
 */
export function DeckQueueFilterButtons({
  statusFilter,
  dueCount = 0,
  unseenCount,
  reviewCount,
  masteredCount,
  bookmarkedCount,
  notedCount = 0,
  onStatusFilter,
  layout,
}: DeckQueueFilterButtonsProps) {
  const queueItems: readonly (readonly [
    QueueFilterKey,
    string,
    ActiveQueueVariant,
    number,
  ])[] = [
    ["due", "Due", "primary", dueCount],
    ["unseen", "Unseen", "primary", unseenCount],
    ["review", "Needs review", "warning", reviewCount],
    ["mastered", "Mastered", "success", masteredCount],
    ["bookmarked", "Bookmarked", "warning", bookmarkedCount],
    ["noted", "Noted", "primary", notedCount],
  ];

  if (layout === "sidebar") {
    return (
      <div className="flex flex-col gap-1.5">
        {queueItems.map(([filter, label, activeVariant, count]) => (
          <Button
            key={filter}
            variant={statusFilter === filter ? activeVariant : "secondary"}
            size="sm"
            onClick={() => onStatusFilter(filter)}
            aria-pressed={statusFilter === filter}
            className="justify-between"
          >
            <span>{label}</span>
            <span className="font-mono text-[11px]">{count}</span>
          </Button>
        ))}
      </div>
    );
  }

  // Return a Fragment in mobile layout so queue toggles share the parent flex-wrap row with Shuffle and Shortcuts.
  return (
    <>
      {queueItems.map(([filter, label, activeVariant, count]) => (
        <Button
          key={filter}
          variant={statusFilter === filter ? activeVariant : "secondary"}
          size="sm"
          onClick={() => onStatusFilter(filter)}
          aria-pressed={statusFilter === filter}
        >
          {`${label} (${count})`}
        </Button>
      ))}
    </>
  );
}
