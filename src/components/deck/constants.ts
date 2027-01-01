import type { Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
import type { SrsMap } from "@/lib/srs/schedule";
import type { StreakState } from "@/lib/streak/storage";

/**
 * Human-readable labels for each concept card topic.
 */
export const TOPIC_LABELS: Record<Topic, string> = {
  "backend-apis": "Backend & APIs",
  "data-storage": "Data & Storage",
  "distributed-systems": "Distributed Systems",
  "frontend-web": "Frontend & Web",
  "concurrency-runtime": "Concurrency & Runtime",
};

/**
 * Human-readable labels for each concept card difficulty tier.
 */
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/**
 * Ordered difficulty options rendered in desktop and mobile filter bars.
 */
export const DIFFICULTIES: readonly Difficulty[] = [
  "beginner",
  "intermediate",
  "advanced",
];

/**
 * Horizontal drag distance (px) required to commit a swipe triage gesture.
 */
export const SWIPE_OFFSET_THRESHOLD = 100;

/**
 * Horizontal drag velocity (px/s) that commits a quick flick triage gesture.
 */
export const SWIPE_VELOCITY_THRESHOLD = 450;

/**
 * Active queue filter limiting the deck to all cards, due reviews, unseen cards, mastered cards,
 * review queue, bookmarks, or cards with personal study notes.
 */
export type StatusFilter =
  | "all"
  | "due"
  | "unseen"
  | "mastered"
  | "review"
  | "bookmarked"
  | "noted";

/**
 * Maximum number of cards included in a single study pass (`"all"` for the full filtered deck,
 * or a focused 5-card / 10-card sprint).
 */
export type PassSize = "all" | 5 | 10;

/**
 * Ordered pass-size options rendered in desktop and mobile sprint controls.
 */
export const PASS_SIZES: readonly PassSize[] = ["all", 5, 10];

/**
 * Compact visible button labels for each pass-size option.
 */
export const PASS_SIZE_LABELS: Record<PassSize, string> = {
  all: "All",
  5: "5",
  10: "10",
};

/**
 * Descriptive accessible names for pass-size buttons (preserving visible labels at the start
 * for WCAG 2.5.3 Label in Name while avoiding collisions with the Level "All" button).
 */
export const PASS_SIZE_ARIA_LABELS: Record<PassSize, string> = {
  all: "All cards",
  5: "5-card sprint",
  10: "10-card sprint",
};

/**
 * Per-card triage outcomes recorded during the active study session pass.
 */
export type SessionTriageMap = Record<string, "mastered" | "review">;

/**
 * Reason the current study session pass completed.
 */
export type SessionCompleteReason =
  | "deck-pass"
  | "due-cleared"
  | "review-cleared"
  | "unseen-cleared"
  | "mastered-cleared";

/**
 * Aggregated triage counts and completion reason for the active session pass.
 */
export interface SessionSummary {
  masteredCount: number;
  reviewCount: number;
  totalTriaged: number;
  reason: SessionCompleteReason;
}

/**
 * Triage state captured before a mark action so 1-step undo restores
 * mastered/review progress, SRS schedule, daily streak state, session triage counts, active sprint slice,
 * card position, reveal state, and the exact filter context without overwriting later bookmark toggles.
 */
export interface UndoSnapshot {
  masteredIds: ProgressState["masteredIds"];
  reviewIds: ProgressState["reviewIds"];
  previousSrs?: SrsMap;
  previousStreak: StreakState;
  sessionTriage: SessionTriageMap;
  sessionOrderIds: readonly string[] | null;
  passSize: PassSize;
  sprintCardIds: readonly string[] | null;
  index: number;
  revealed: boolean;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
  retryCardIds?: readonly string[] | null;
}

/**
 * Mastered vs. total card count for a single topic.
 */
export interface TopicStats {
  mastered: number;
  total: number;
}
