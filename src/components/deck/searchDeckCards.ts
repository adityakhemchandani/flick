import type { Card } from "@/lib/cards/schema";
import { TOPIC_LABELS } from "./constants";

/**
 * Secondary card field that satisfied a Quick Search query when primary fields
 * (title, topic, prompt) did not match every token on their own.
 */
export type SearchMatchContext =
  | "explanation"
  | "example"
  | "explanation-and-example"
  | "note";

/**
 * Ranked Quick Search result pairing a concept card with optional secondary-field context.
 */
export interface CardSearchMatch {
  card: Card;
  matchContext?: SearchMatchContext;
}

interface MatchScore {
  score: number;
  matchContext?: SearchMatchContext;
}

/**
 * Computes a relevance tier (lower is better) and optional secondary-field match context
 * for a card against a normalized query, or returns `null` when any whitespace-separated
 * token fails to match title, topic, prompt, explanation, or example fields.
 */
function scoreCardMatch(
  card: Card,
  normalizedQuery: string,
  tokens: readonly string[],
  rawNote: string,
): MatchScore | null {
  const title = card.title.toLowerCase();
  const prompt = card.prompt.toLowerCase();
  const topicSlug = card.topic.toLowerCase();
  const topicLabel = TOPIC_LABELS[card.topic].toLowerCase();
  const explanation = card.explanation.toLowerCase();
  const exampleLabel = card.example.label.toLowerCase();
  const exampleBody = card.example.body.toLowerCase();
  const note = rawNote.trim().toLowerCase();

  const matchesPrimary = (token: string): boolean =>
    title.includes(token) ||
    prompt.includes(token) ||
    topicSlug.includes(token) ||
    topicLabel.includes(token);

  const matchesExample = (token: string): boolean =>
    exampleLabel.includes(token) || exampleBody.includes(token);

  const matchesNote = (token: string): boolean =>
    note.length > 0 && note.includes(token);

  // Require every query token to match at least one searchable field so multi-word
  // queries narrow results predictably without needing backend fuzzy search.
  const allTokensMatch = tokens.every(
    (token) =>
      matchesPrimary(token) ||
      explanation.includes(token) ||
      matchesExample(token) ||
      matchesNote(token),
  );
  if (!allTokensMatch) {
    return null;
  }

  // Keep primary fields (title, topic, prompt) strictly ahead of explanation,
  // example, and personal note fallbacks so direct concept hits always rank first.
  if (title.startsWith(normalizedQuery)) {
    return { score: 0 };
  }
  if (title.includes(normalizedQuery)) {
    return { score: 1 };
  }
  if (tokens.every((token) => title.includes(token))) {
    return { score: 2 };
  }
  if (
    topicLabel.includes(normalizedQuery) ||
    topicSlug.includes(normalizedQuery)
  ) {
    return { score: 3 };
  }
  if (prompt.includes(normalizedQuery)) {
    return { score: 4 };
  }
  if (tokens.every(matchesPrimary)) {
    return { score: 5 };
  }

  if (explanation.includes(normalizedQuery)) {
    return { score: 6, matchContext: "explanation" };
  }
  if (tokens.every((token) => explanation.includes(token))) {
    return { score: 7, matchContext: "explanation" };
  }
  if (exampleLabel.includes(normalizedQuery)) {
    return { score: 8, matchContext: "example" };
  }
  if (exampleBody.includes(normalizedQuery)) {
    return { score: 9, matchContext: "example" };
  }
  if (tokens.every(matchesExample)) {
    return { score: 10, matchContext: "example" };
  }
  if (note.length > 0 && note.includes(normalizedQuery)) {
    return { score: 11, matchContext: "note" };
  }
  if (note.length > 0 && tokens.every(matchesNote)) {
    return { score: 12, matchContext: "note" };
  }

  // Attribute cross-field fallback matches to whichever secondary field(s) resolved
  // the tokens missing from primary fields so the UI hint stays accurate.
  const secondaryOnlyTokens = tokens.filter((token) => !matchesPrimary(token));
  const resolvedByExplanation = secondaryOnlyTokens.every((token) =>
    explanation.includes(token),
  );
  const resolvedByExample = secondaryOnlyTokens.every(matchesExample);
  const resolvedByNote =
    note.length > 0 && secondaryOnlyTokens.every(matchesNote);
  const needsNote = secondaryOnlyTokens.some(
    (token) => !explanation.includes(token) && !matchesExample(token),
  );
  const matchContext: SearchMatchContext = resolvedByExplanation
    ? "explanation"
    : resolvedByExample
      ? "example"
      : resolvedByNote || needsNote
        ? "note"
        : "explanation-and-example";

  return { score: 13, matchContext };
}

/**
 * Filters and ranks concept cards locally by title, prompt, topic (slug or display label),
 * explanation, example (label or body), and optional personal notes, returning secondary-field match metadata.
 * Returns all cards in deck order when the query is blank, preserving deck order on ties.
 */
export function searchDeckCardMatches(
  cards: readonly Card[],
  query: string,
  notesByCardId?: Readonly<Record<string, string>>,
): CardSearchMatch[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedQuery.length === 0) {
    return cards.map((card) => ({ card }));
  }

  const tokens = normalizedQuery.split(/\s+/);
  const scored: Array<{
    match: CardSearchMatch;
    score: number;
    index: number;
  }> = [];

  for (const [index, card] of cards.entries()) {
    const rawNote =
      notesByCardId &&
      Object.prototype.hasOwnProperty.call(notesByCardId, card.id)
        ? notesByCardId[card.id]
        : "";
    const result = scoreCardMatch(card, normalizedQuery, tokens, rawNote);
    if (result !== null) {
      scored.push({
        match: result.matchContext
          ? { card, matchContext: result.matchContext }
          : { card },
        score: result.score,
        index,
      });
    }
  }

  // Tie-break by original deck index so ordering remains deterministic across runtimes.
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored.map((entry) => entry.match);
}

/**
 * Filters and ranks concept cards locally by title, prompt, topic (slug or display label),
 * explanation, example (label or body), and optional personal notes.
 * Returns all cards in deck order when the query is blank, preserving deck order on ties.
 */
export function searchDeckCards(
  cards: readonly Card[],
  query: string,
  notesByCardId?: Readonly<Record<string, string>>,
): Card[] {
  return searchDeckCardMatches(cards, query, notesByCardId).map(
    (entry) => entry.card,
  );
}
