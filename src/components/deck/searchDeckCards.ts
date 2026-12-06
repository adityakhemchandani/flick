import type { Card } from "@/lib/cards/schema";
import { TOPIC_LABELS } from "./constants";

/**
 * Computes a relevance tier (lower is better) for a card against a normalized query,
 * or returns `null` when any whitespace-separated token fails to match title, prompt, or topic.
 */
function scoreCardMatch(
  card: Card,
  normalizedQuery: string,
  tokens: readonly string[],
): number | null {
  const title = card.title.toLowerCase();
  const prompt = card.prompt.toLowerCase();
  const topicSlug = card.topic.toLowerCase();
  const topicLabel = TOPIC_LABELS[card.topic].toLowerCase();

  // Require every query token to match at least one searchable field so multi-word
  // queries narrow results predictably without needing backend fuzzy search.
  const allTokensMatch = tokens.every(
    (token) =>
      title.includes(token) ||
      prompt.includes(token) ||
      topicSlug.includes(token) ||
      topicLabel.includes(token),
  );
  if (!allTokensMatch) {
    return null;
  }

  if (title.startsWith(normalizedQuery)) {
    return 0;
  }
  if (title.includes(normalizedQuery)) {
    return 1;
  }
  if (tokens.every((token) => title.includes(token))) {
    return 2;
  }
  if (
    topicLabel.includes(normalizedQuery) ||
    topicSlug.includes(normalizedQuery)
  ) {
    return 3;
  }
  if (prompt.includes(normalizedQuery)) {
    return 4;
  }
  return 5;
}

/**
 * Filters and ranks concept cards locally by title, prompt, and topic (slug or display label).
 * Returns all cards in deck order when the query is blank, preserving deck order on ties.
 */
export function searchDeckCards(
  cards: readonly Card[],
  query: string,
): Card[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length === 0) {
    return [...cards];
  }

  const tokens = normalizedQuery.split(/\s+/);
  const scored: Array<{ card: Card; score: number; index: number }> = [];

  for (const [index, card] of cards.entries()) {
    const score = scoreCardMatch(card, normalizedQuery, tokens);
    if (score !== null) {
      scored.push({ card, score, index });
    }
  }

  // Tie-break by original deck index so ordering remains deterministic across runtimes.
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.map((entry) => entry.card);
}
