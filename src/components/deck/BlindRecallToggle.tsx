import { EyeOff } from "lucide-react";
import { Button } from "@/components/ui/Button";

/**
 * Props for the Blind recall study-mode toggle button across desktop and mobile filters.
 */
export interface BlindRecallToggleProps {
  enabled: boolean;
  onToggle: () => void;
  layout: "sidebar" | "mobile";
}

/**
 * Accessible toggle button for Blind recall mode, hiding topic, difficulty, and status
 * badges on unrevealed cards until the learner reveals the explanation.
 */
export function BlindRecallToggle({
  enabled,
  onToggle,
  layout,
}: BlindRecallToggleProps) {
  const title = enabled
    ? "Show topic, difficulty, and status badges before reveal (H)"
    : "Hide topic, difficulty, and status badges until reveal (H)";

  if (layout === "sidebar") {
    return (
      <Button
        variant={enabled ? "primary" : "secondary"}
        size="sm"
        onClick={onToggle}
        aria-pressed={enabled}
        title={title}
        className="w-full justify-between"
      >
        <span className="inline-flex items-center gap-1.5">
          <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Blind recall
        </span>
        {/* Visual status cue only; aria-pressed communicates toggled state to assistive tech. */}
        <span aria-hidden="true" className="font-mono text-[11px] opacity-75">
          {enabled ? "On" : "Off"}
        </span>
      </Button>
    );
  }

  return (
    <Button
      variant={enabled ? "primary" : "secondary"}
      size="sm"
      onClick={onToggle}
      aria-pressed={enabled}
      title={title}
    >
      <EyeOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Blind recall
    </Button>
  );
}
