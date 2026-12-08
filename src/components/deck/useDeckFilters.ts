"use client";

import { useCallback, useState } from "react";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import type { ProgressState } from "@/lib/progress/storage";
import type { StatusFilter, TopicStats } from "./constants";
import { computeTopicStats, filterDeckCards } from "./filterDeckCards";

/**
 * Filter state snapshot applied atomically during resets, review queue switches, or undo.
 */
export interface DeckFilterPatch {
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
}

/**
 * Manages active topic, difficulty, and queue status filters along with derived
 * topic lists, filtered cards, and per-topic mastery statistics.
 */
export function useDeckFilters(
  cards: readonly Card[],
  progress: ProgressState,
) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    Difficulty | "all"
  >("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const topics = Array.from(new Set(cards.map((card) => card.topic)));
  const filteredCards = filterDeckCards(cards, {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    progress,
  });
  const hasActiveFilters =
    selectedTopic !== "all" ||
    selectedDifficulty !== "all" ||
    statusFilter !== "all";

  const applyFilters = useCallback((patch: DeckFilterPatch) => {
    setSelectedTopic(patch.selectedTopic);
    setSelectedDifficulty(patch.selectedDifficulty);
    setStatusFilter(patch.statusFilter);
  }, []);

  const clearFilters = useCallback(() => {
    setSelectedTopic("all");
    setSelectedDifficulty("all");
    setStatusFilter("all");
  }, []);

  const toggleStatusFilter = useCallback((next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
  }, []);

  const getTopicStats = (topic: Topic): TopicStats =>
    computeTopicStats(cards, progress.masteredIds, topic);

  return {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    topics,
    filteredCards,
    hasActiveFilters,
    setSelectedTopic,
    setSelectedDifficulty,
    toggleStatusFilter,
    applyFilters,
    clearFilters,
    getTopicStats,
  };
}
