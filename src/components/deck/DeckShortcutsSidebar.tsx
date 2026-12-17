import { ArrowLeft, ArrowRight, Keyboard, Sparkles } from "lucide-react";
import { Kbd } from "@/components/ui/Kbd";
import {
  DECK_SHORTCUTS,
  DECK_SWIPE_GESTURES,
  SWIPE_GESTURE_HINT,
} from "./shortcuts";

/**
 * Desktop floating right legend listing keyboard shortcuts and swipe gesture directions.
 */
export function DeckShortcutsSidebar() {
  return (
    <aside
      aria-label="Shortcuts and gestures"
      className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4"
    >
      <div className="rounded-2xl border border-border bg-surface/90 p-4 shadow-xs backdrop-blur-sm">
        <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <Keyboard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Shortcuts
        </h2>
        <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
          {DECK_SHORTCUTS.map((item) => (
            <li
              key={item.label}
              className="flex items-center justify-between gap-2"
            >
              <span>{item.label}</span>
              <span className="inline-flex shrink-0 items-center gap-1">
                {item.keys.map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>

        <div className="my-3.5 border-t border-border" />

        <h2 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Swipe Gesture
        </h2>
        <div className="flex flex-col gap-2 text-xs">
          {DECK_SWIPE_GESTURES.map((gesture) => (
            <div
              key={gesture.label}
              className={
                gesture.tone === "success"
                  ? "flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300"
                  : "flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300"
              }
            >
              {gesture.direction === "left" && (
                <ArrowLeft
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="font-medium">{gesture.label}</span>
              {gesture.direction === "right" && (
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            {SWIPE_GESTURE_HINT}
          </p>
        </div>
      </div>
    </aside>
  );
}
