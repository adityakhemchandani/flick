import { ArrowLeft, ArrowRight, Keyboard, Sparkles } from "lucide-react";
import { Kbd } from "@/components/ui/Kbd";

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
          <Keyboard className="h-3.5 w-3.5" />
          Shortcuts
        </h2>
        <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
          <li className="flex items-center justify-between">
            <span>Quick search</span>
            <span className="inline-flex items-center gap-1">
              <Kbd>⌘K</Kbd>
              <Kbd>/</Kbd>
            </span>
          </li>
          <li className="flex items-center justify-between">
            <span>Reveal card</span>
            <Kbd>Space</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Review again</span>
            <Kbd>1</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Got it</span>
            <Kbd>2</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Bookmark</span>
            <Kbd>B</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Personal note</span>
            <Kbd>N</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Undo last</span>
            <Kbd>Z</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Shuffle pass</span>
            <Kbd>S</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Mute sound</span>
            <Kbd>M</Kbd>
          </li>
          <li className="flex items-center justify-between">
            <span>Prev / Next</span>
            <span className="inline-flex items-center gap-1">
              <Kbd>←</Kbd>
              <Kbd>→</Kbd>
            </span>
          </li>
        </ul>

        <div className="my-3.5 border-t border-border" />

        <h2 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <Sparkles className="h-3.5 w-3.5" />
          Swipe Gesture
        </h2>
        <div className="flex flex-col gap-2 text-xs">
          <div className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
            <span className="font-medium">Got it</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
          <div className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="font-medium">Review again</span>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Reveal the explanation first, then flick left or right.
          </p>
        </div>
      </div>
    </aside>
  );
}
