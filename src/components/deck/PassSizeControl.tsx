import { useId } from "react";
import { Button } from "@/components/ui/Button";
import {
  PASS_SIZE_ARIA_LABELS,
  PASS_SIZE_LABELS,
  PASS_SIZES,
  type PassSize,
} from "./constants";

/**
 * Props for the reusable study sprint pass-size segmented control.
 */
export interface PassSizeControlProps {
  passSize: PassSize;
  onPassSizeChange: (size: PassSize) => void;
  layout: "sidebar" | "mobile";
}

/**
 * Accessible segmented control for choosing between a full pass (`All`) or focused
 * 5-card / 10-card priority-ordered study sprints across desktop and mobile viewports.
 */
export function PassSizeControl({
  passSize,
  onPassSizeChange,
  layout,
}: PassSizeControlProps) {
  const headingId = useId();

  if (layout === "sidebar") {
    return (
      <div>
        <h2
          id={headingId}
          className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
        >
          Pass size
        </h2>
        <div
          role="group"
          aria-labelledby={headingId}
          className="flex flex-wrap gap-1"
        >
          {PASS_SIZES.map((size) => {
            const active = passSize === size;
            return (
              <Button
                key={String(size)}
                variant={active ? "primary" : "secondary"}
                size="sm"
                onClick={() => onPassSizeChange(size)}
                aria-pressed={active}
                aria-label={PASS_SIZE_ARIA_LABELS[size]}
                className="h-7 flex-1 px-2 text-[11px]"
              >
                {PASS_SIZE_LABELS[size]}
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
      aria-label="Pass size"
      className="flex flex-wrap items-center gap-1"
    >
      <span className="mr-0.5 text-xs font-medium text-muted-foreground">
        Pass:
      </span>
      {PASS_SIZES.map((size) => {
        const active = passSize === size;
        return (
          <Button
            key={String(size)}
            variant={active ? "primary" : "ghost"}
            size="sm"
            onClick={() => onPassSizeChange(size)}
            aria-pressed={active}
            aria-label={PASS_SIZE_ARIA_LABELS[size]}
          >
            {PASS_SIZE_LABELS[size]}
          </Button>
        );
      })}
    </div>
  );
}
