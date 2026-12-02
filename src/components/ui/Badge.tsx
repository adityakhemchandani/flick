import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "neutral" | "success" | "warning" | "info" | "outline";

/**
 * Props for the compact status/metadata Badge pill.
 */
export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-surface-muted text-foreground/80 border-transparent",
  success:
    "bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-300",
  warning:
    "bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-300",
  info: "bg-sky-500/10 text-sky-700 border-sky-500/20 dark:text-sky-300",
  outline: "bg-transparent text-muted-foreground border-border",
};

/**
 * Compact status/metadata pill for topics, difficulty levels, and card state.
 */
export function Badge({
  variant = "neutral",
  className,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium tracking-tight",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    />
  );
}
