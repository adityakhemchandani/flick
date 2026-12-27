import { Button, type ButtonProps } from "@/components/ui/Button";
import type { StatusFilter } from "./constants";

type QueueFilterOption = Exclude<StatusFilter, "all">;
type ActiveButtonVariant = NonNullable<ButtonProps["variant"]>;

/**
 * Props for the shared study-queue toggle buttons rendered in desktop sidebar and mobile filter rows.
 */
export interface DeckQueueFilterButtonsProps {
  statusFilter: StatusFilter;
  unseenCount: number;
  reviewCount: number;
  masteredCount: number;
  bookmarkedCount: number;
  notedCount: number;
  onStatusFilter: (next: StatusFilter) => void;
  layout: "sidebar" | "mobile";
}

/**
 * Accessible queue filter toggle buttons (`Unseen`, `Needs review`, `Mastered`, `Bookmarked`, `Noted`)
 * shared between the desktop sidebar and mobile filter bar so labels, order, and `aria-pressed` semantics stay in lockstep.
 */
export function DeckQueueFilterButtons({
  statusFilter,
  unseenCount,
  reviewCount,
  masteredCount,
  bookmarkedCount,
  notedCount,
  onStatusFilter,
  layout,
}: DeckQueueFilterButtonsProps) {
  const items: ReadonlyArray<
    readonly [QueueFilterOption, string, ActiveButtonVariant, number]
  > = [
    ["unseen", "Unseen", "primary", unseenCount],
    ["review", "Needs review", "warning", reviewCount],
    ["mastered", "Mastered", "success", masteredCount],
    ["bookmarked", "Bookmarked", "warning", bookmarkedCount],
    ["noted", "Noted", "primary", notedCount],
  ];

  if (layout === "sidebar") {
    return (
      <div className="flex flex-col gap-1.5">
        {items.map(([filter, label, activeVariant, count]) => (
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

  // Return inline fragments so mobile queue pills share the parent flex-wrap row with Shuffle and Shortcuts.
  return (
    <>
      {items.map(([filter, label, activeVariant, count]) => (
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
