import { z } from "zod";

export const TopicSchema = z.enum([
  "backend-apis",
  "data-storage",
  "distributed-systems",
  "frontend-web",
  "concurrency-runtime",
]);

export type Topic = z.infer<typeof TopicSchema>;

export const DifficultySchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
]);

export type Difficulty = z.infer<typeof DifficultySchema>;

export const CardExampleSchema = z.object({
  kind: z.enum(["code", "scenario"]),
  label: z.string().trim().min(1),
  language: z.string().trim().min(1).optional(),
  body: z.string().trim().min(1),
});

export type CardExample = z.infer<typeof CardExampleSchema>;

export const CardSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  topic: TopicSchema,
  difficulty: DifficultySchema,
  prompt: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  example: CardExampleSchema,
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

export type Card = z.infer<typeof CardSchema>;

export const CardsArraySchema = z
  .array(CardSchema)
  .min(1)
  .superRefine((cards, ctx) => {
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
