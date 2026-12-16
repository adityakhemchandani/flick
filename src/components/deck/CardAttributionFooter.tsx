"use client";

import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

/**
 * Props for the mandatory open-licensed source and license attribution footer on each study card.
 */
export interface CardAttributionFooterProps {
  sourceUrl: string;
  sourceTitle: string;
  license: string;
}

/**
 * Renders a concept card's mandatory source link and license badge while stopping
 * pointer capture so clicking the attribution link never initiates a swipe drag.
 */
export function CardAttributionFooter({
  sourceUrl,
  sourceTitle,
  license,
}: CardAttributionFooterProps) {
  return (
    <footer
      className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground"
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      <span className="inline-flex items-center gap-1">
        Source:{" "}
        <a
          href={sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {sourceTitle}
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      </span>
      <Badge variant="outline" className="font-mono text-[11px]">
        License: {license}
      </Badge>
    </footer>
  );
}
