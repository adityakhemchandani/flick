import { z } from "zod";

/**
 * Supported software engineering topic categories for concept cards.
 */
export const TopicSchema = z.enum([
  "backend-apis",
  "data-storage",
  "distributed-systems",
  "frontend-web",
  "concurrency-runtime",
]);

/**
 * Union of valid concept card topic identifiers.
 */
export type Topic = z.infer<typeof TopicSchema>;

/**
 * Supported difficulty tiers for concept cards.
 */
export const DifficultySchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
]);

/**
 * Union of valid concept card difficulty tiers.
 */
export type Difficulty = z.infer<typeof DifficultySchema>;

/**
 * Schema for a card's mandatory concrete example (code snippet or real-world scenario).
 */
export const CardExampleSchema = z.object({
  kind: z.enum(["code", "scenario"]),
  label: z.string().trim().min(1),
  language: z.string().trim().min(1).optional(),
  body: z.string().trim().min(1),
});

/**
 * Validated concrete example attached to a concept card.
 */
export type CardExample = z.infer<typeof CardExampleSchema>;

/**
 * Schema for a single open-licensed concept card, enforcing attribution and example invariants.
 */
export const CardSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  topic: TopicSchema,
  difficulty: DifficultySchema,
  prompt: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  example: CardExampleSchema,
  // Require https:// so attribution links never downgrade security or allow javascript: URLs.
  sourceUrl: z
    .string()
    .trim()
    .url()
    .refine((url) => url.startsWith("https://"), {
      message: "sourceUrl must use https://",
    }),
  sourceTitle: z.string().trim().min(1),
  license: z.string().trim().min(1),
});

/**
 * Validated concept card rendered in the study deck.
 */
export type Card = z.infer<typeof CardSchema>;

/**
 * Schema for a non-empty deck of concept cards with globally unique IDs.
 */
export const CardsArraySchema = z
  .array(CardSchema)
  .min(1)
  .superRefine((cards, ctx) => {
    // Enforce unique IDs because progress tracking and React keys index cards by `card.id`.
    const seenIds = new Set<string>();
    for (const [index, card] of cards.entries()) {
      if (seenIds.has(card.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate card id "${card.id}"`,
          path: [index, "id"],
        });
      }
      seenIds.add(card.id);
    }
  });

/**
 * Validates raw card data against CardSchema and enforces unique card IDs.
 */
export function parseCards(input: unknown): Card[] {
  return CardsArraySchema.parse(input);
}
