"use client";

import { useSyncExternalStore } from "react";
import type { Card } from "@/lib/cards/schema";
import {
  getLocationSearchSnapshot,
  getServerLocationSearchSnapshot,
  resolveDeepLinkCardId,
  subscribeLocationSearch,
} from "./deepLink";
import type { CardJumpTarget } from "./filterDeckCards";

/**
 * Resolves the initial deck index for a `?card=<id>` URL deep-link post-hydration
 * without triggering audio feedback, focus theft, or React 19 `set-state-in-effect` warnings.
 */
export function useCardDeepLink(
  cards: readonly Card[],
  resolveJump: (
    cardId: string,
    isSessionComplete: boolean,
  ) => CardJumpTarget | null,
): number {
  // useSyncExternalStore renders deterministically from "" on SSR/hydration,
  // then synchronously resolves the live ?card=<id> against hydrated priority order.
  const locationSearch = useSyncExternalStore(
    subscribeLocationSearch,
    getLocationSearchSnapshot,
    getServerLocationSearchSnapshot,
  );

  const cardId = resolveDeepLinkCardId(cards, locationSearch);
  if (!cardId) {
    return 0;
  }

  return resolveJump(cardId, false)?.index ?? 0;
}
