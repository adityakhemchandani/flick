import { cn } from "@/lib/utils";

interface FlickLogoProps {
  className?: string;
}

/**
 * Brand lockup: stacked-card `f.` badge and `flick` wordmark unified in Capriola.
 */
export function FlickLogo({ className }: FlickLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <div className="relative flex h-9 w-9 shrink-0 items-end justify-center">
        <svg
          width="36"
          height="36"
          viewBox="0 0 38 38"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full"
        >
          {/* Stack layer 3 */}
          <rect
            x="8"
            y="2.5"
            width="22"
            height="22"
            rx="6"
            className="fill-surface-muted stroke-border"
            strokeWidth="1.25"
          />
          {/* Stack layer 2 */}
          <rect
            x="6"
            y="5.5"
            width="26"
            height="24"
            rx="6.5"
            className="fill-surface stroke-border"
            strokeWidth="1.25"
          />
          {/* Front primary squircle card */}
          <rect
            x="4"
            y="9"
            width="30"
            height="26"
            rx="7.5"
            className="fill-accent stroke-accent"
            strokeWidth="1.5"
          />
        </svg>

        {/* `f.` rendered in Capriola to match the wordmark */}
        <span
          aria-hidden="true"
          className="font-display relative z-10 mb-[3px] flex items-baseline text-[21px] leading-none text-accent-foreground select-none"
        >
          f
          <span className="ml-[1px] text-emerald-400 dark:text-emerald-500">
            .
          </span>
        </span>
      </div>

      <span className="font-display text-2xl leading-none tracking-normal text-foreground select-none">
        flick
      </span>
    </div>
  );
}
