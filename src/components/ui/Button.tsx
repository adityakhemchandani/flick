import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "success" | "warning";
type ButtonSize = "sm" | "md" | "lg";

/**
 * Props for the shared Button primitive with variant and size styling.
 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-foreground hover:opacity-90 shadow-xs",
  secondary:
    "border border-border bg-surface text-foreground hover:bg-surface-muted",
  ghost:
    "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
  success:
    "bg-emerald-600 text-white hover:bg-emerald-500 shadow-xs dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400",
  warning:
    "border border-amber-300/80 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-2.5 text-xs rounded-lg gap-1.5",
  md: "h-9 px-3.5 text-sm rounded-xl gap-2",
  lg: "h-11 px-4 text-sm rounded-xl gap-2",
};

/**
 * Shared button primitive with consistent focus rings, variants, and sizes.
 */
export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:pointer-events-none disabled:opacity-40 cursor-pointer",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
