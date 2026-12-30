import { z } from "zod";
import type { Card } from "@/lib/cards/schema";

/**
 * URL query parameter key used to deep-link directly to a concept card.
 */
export const CARD_QUERY_PARAM = "card";

const DeepLinkCardIdSchema = z.string().trim().min(1);

const locationListeners = new Set<() => void>();

function handlePopState() {
  for (const listener of locationListeners) {
    listener();
  }
}

/**
 * Parses and validates the `?card=<id>` query parameter from a URL search string.
 * Returns the trimmed card ID when non-empty, or `null` when absent or blank.
 */
export function parseDeepLinkCardId(search: string): string | null {
  const rawValue = new URLSearchParams(search).get(CARD_QUERY_PARAM);
  const parsed = DeepLinkCardIdSchema.safeParse(rawValue);
  return parsed.success ? parsed.data : null;
}

/**
 * Resolves a `?card=<id>` query parameter against the active deck cards,
 * returning the matched card ID or `null` when absent, blank, or unknown.
 */
export function resolveDeepLinkCardId(
  cards: readonly Card[],
  search: string,
): string | null {
  const cardId = parseDeepLinkCardId(search);
  if (!cardId) return null;
  return cards.some((card) => card.id === cardId) ? cardId : null;
}

/**
 * Builds a canonical share URL (`origin + pathname + ?card=<encodedId>`) for a card,
 * omitting unrelated query parameters and hash fragments.
 */
export function buildCardShareUrl(
  cardId: string,
  location?: Pick<Location, "origin" | "pathname">,
): string | null {
  const parsedId = DeepLinkCardIdSchema.safeParse(cardId);
  if (!parsedId.success) return null;

  let targetLocation = location;
  if (!targetLocation) {
    try {
      targetLocation =
        typeof window !== "undefined" ? window.location : undefined;
    } catch {
      return null;
    }
  }

  if (
    !targetLocation ||
    !targetLocation.origin ||
    targetLocation.origin === "null"
  ) {
    return null;
  }

  return `${targetLocation.origin}${targetLocation.pathname}?${CARD_QUERY_PARAM}=${encodeURIComponent(parsedId.data)}`;
}

/**
 * Copies the canonical share URL for a card to the clipboard when available.
 * Returns `true` only after `navigator.clipboard.writeText` resolves, and `false` on any error.
 */
export async function copyCardShareUrl(
  cardId: string,
  location?: Pick<Location, "origin" | "pathname">,
): Promise<boolean> {
  const shareUrl = buildCardShareUrl(cardId, location);
  if (!shareUrl) return false;
  if (
    typeof navigator === "undefined" ||
    typeof navigator.clipboard?.writeText !== "function"
  ) {
    return false;
  }

  try {
    await navigator.clipboard.writeText(shareUrl);
    return true;
  } catch {
    // Clipboard writes may be blocked in non-HTTPS contexts, permissions-denied tabs, or test environments.
    return false;
  }
}

/**
 * Reads the current `window.location.search` string safely on the client.
 */
export function getLocationSearchSnapshot(): string {
  if (typeof window === "undefined") {
    return "";
  }
  try {
    return window.location.search;
  } catch {
    return "";
  }
}

/**
 * Deterministic empty search snapshot used during SSR and initial hydration
 * so Next.js 16 `cacheComponents: true` prerendering stays static and mismatch-free.
 */
export function getServerLocationSearchSnapshot(): string {
  return "";
}

/**
 * Subscribes to browser `popstate` updates with a single shared `window` listener.
 */
export function subscribeLocationSearch(listener: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  if (locationListeners.size === 0) {
    window.addEventListener("popstate", handlePopState);
  }
  locationListeners.add(listener);

  return () => {
    locationListeners.delete(listener);
    if (locationListeners.size === 0) {
      window.removeEventListener("popstate", handlePopState);
    }
  };
}
