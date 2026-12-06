"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Terminal } from "lucide-react";
import type { CardExample } from "@/lib/cards/schema";

interface ExampleBlockProps {
  example: CardExample;
}

/**
 * Renders a card's concrete example (either a copyable code snippet or a real-world scenario).
 */
export function ExampleBlock({ example }: ExampleBlockProps) {
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(example.body);
      setCopied(true);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in non-HTTPS or test environments.
    }
  };

  if (example.kind === "scenario") {
    return (
      <div
        className="select-text cursor-text rounded-xl border border-border bg-surface-muted/60 p-3.5"
        // Stop pointer capture before it reaches the card's native drag listener so learners can highlight scenario text.
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {example.label}
        </div>
        <p className="text-sm leading-relaxed text-foreground/90">
          {example.body}
        </p>
      </div>
    );
  }

  return (
    <div
      className="select-text cursor-auto overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 text-zinc-100"
      // Stop pointer capture before it reaches the card's native drag listener so learners can select or copy code.
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between border-b border-zinc-800/80 px-3.5 py-2 text-xs text-zinc-400">
        <span className="inline-flex items-center gap-1.5 font-mono">
          <Terminal className="h-3.5 w-3.5 text-zinc-500" />
          {example.label}
          {example.language ? ` (${example.language})` : ""}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? "Copied example" : "Copy example"}
          className="inline-flex select-none items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-white cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="cursor-text overflow-x-auto p-3.5 font-mono text-xs leading-relaxed">
        <code>{example.body}</code>
      </pre>
    </div>
  );
}
