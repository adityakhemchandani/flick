import type { Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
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
 * Active queue filter limiting the deck to all cards, unseen cards, mastered cards, review queue, or bookmarks.
 */
export type StatusFilter =
  | "all"
  | "unseen"
  | "mastered"
  | "review"
  | "bookmarked";

/**
 * Per-card triage outcomes recorded during the active study session pass.
 */
export type SessionTriageMap = Record<string, "mastered" | "review">;

/**
 * Reason the current study session pass completed.
 */
export type SessionCompleteReason =
  | "deck-pass"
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
 * mastered/review progress, daily streak state, session triage counts, card position,
 * reveal state, and the exact filter context without overwriting later bookmark toggles.
 */
export interface UndoSnapshot {
  masteredIds: ProgressState["masteredIds"];
  reviewIds: ProgressState["reviewIds"];
  previousStreak: StreakState;
  sessionTriage: SessionTriageMap;
  sessionOrderIds: readonly string[] | null;
  index: number;
  revealed: boolean;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
}

/**
 * Mastered vs. total card count for a single topic.
 */
export interface TopicStats {
  mastered: number;
  total: number;
}
