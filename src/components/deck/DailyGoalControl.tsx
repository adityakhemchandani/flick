import { useId } from "react";
import { Button } from "@/components/ui/Button";
import {
  DAILY_GOAL_TARGETS,
  type DailyGoalTarget,
} from "@/lib/streak/goal";

/**
 * Props for the configurable daily study goal segmented control.
 */
export interface DailyGoalControlProps {
  dailyGoal: DailyGoalTarget;
  onDailyGoalChange: (goal: DailyGoalTarget) => void;
  layout: "sidebar" | "mobile";
}

/**
 * Accessible segmented control for configuring the daily study goal target
 * (`3`, `5`, `10`, or `15` cards/day) across desktop sidebar and mobile filter bar layouts.
 */
export function DailyGoalControl({
  dailyGoal,
  onDailyGoalChange,
  layout,
}: DailyGoalControlProps) {
  // Per-instance heading ID prevents duplicate DOM IDs when desktop and mobile controls mount together.
  const headingId = useId();

  if (layout === "sidebar") {
    return (
      <div>
        <h2
          id={headingId}
          className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
        >
          Daily goal
        </h2>
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex flex-wrap gap-1"
        >
          {DAILY_GOAL_TARGETS.map((target) => {
            const active = dailyGoal === target;
            return (
              <Button
                key={target}
                variant={active ? "primary" : "secondary"}
                size="sm"
                onClick={() => onDailyGoalChange(target)}
                aria-pressed={active}
                // Starts with the visible numeral to satisfy WCAG 2.5.3 Label in Name while staying distinct from Pass size.
                aria-label={`${target} cards daily goal`}
                className="h-7 flex-1 px-2 font-mono text-[11px] tabular-nums"
              >
                {target}
              </Button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Daily goal"
      className="flex max-w-full flex-wrap items-center gap-1"
    >
      <span className="mr-0.5 text-xs font-medium text-muted-foreground">
        Goal:
      </span>
      {DAILY_GOAL_TARGETS.map((target) => {
        const active = dailyGoal === target;
        return (
          <Button
            key={target}
            variant={active ? "primary" : "ghost"}
            size="sm"
            onClick={() => onDailyGoalChange(target)}
            aria-pressed={active}
            aria-label={`${target} cards daily goal`}
            className="font-mono tabular-nums"
          >
            {target}
          </Button>
        );
      })}
    </div>
  );
}
