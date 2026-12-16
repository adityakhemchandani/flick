"use client";

import { useCallback, useState } from "react";
import { RotateCcw } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ActiveStudyCard } from "@/components/deck/ActiveStudyCard";
import { DeckFiltersSidebar } from "@/components/deck/DeckFiltersSidebar";
import { DeckHeader } from "@/components/deck/DeckHeader";
import { DeckMobileFilters } from "@/components/deck/DeckMobileFilters";
import { DeckNavigationControls } from "@/components/deck/DeckNavigationControls";
import { DeckShortcutsSidebar } from "@/components/deck/DeckShortcutsSidebar";
import { QuickSearchPalette } from "@/components/deck/QuickSearchPalette";
import { SessionSummaryCard } from "@/components/deck/SessionSummaryCard";
import { useConceptDeck } from "@/components/deck/useConceptDeck";
import { Button } from "@/components/ui/Button";
import type { Card } from "@/lib/cards/schema";

/**
 * Props for the top-level ConceptDeck study workspace.
 */
export interface ConceptDeckProps {
  cards: readonly Card[];
}

/**
 * Interactive 3-column studio deck with floating topic & shortcut legends,
 * a prominent 3-card physical stack, Tinder-style swipe triage, and local progress tracking.
 */
export function ConceptDeck({ cards }: ConceptDeckProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const handleOpenSearch = useCallback(() => setIsSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setIsSearchOpen(false), []);
  const handleToggleSearch = useCallback(
    () => setIsSearchOpen((prev) => !prev),
    [],
  );

  const {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    revealed,
    revealFocusSignal,
    undoSnapshot,
    dragX,
    nextCardScale,
    progress,
    notes,
    activeCardNote,
    isNoteEditorOpen,
    noteEditorFocusSignal,
    dailyStreak,
    masteredCount,
    reviewCount,
    bookmarkedCount,
    unseenCount,
    weakestTopic,
    canStudyWeakestTopic,
    topics,
    filteredCards,
    safeIndex,
    activeCard,
    isBookmarked,
    isMastered,
    isReview,
    isSessionComplete,
    sessionSummary,
    hasActiveFilters,
    hasProgress,
    canShuffle,
    peekCount,
    getTopicStats,
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handleResetFilters,
    handleResetProgress,
    handleExportBackup,
    handleImportBackup,
    handleStudyReviewQueue,
    handleStudyWeakestTopic,
    handleStudyAgain,
    handleShufflePass,
    handleJumpToCard,
    handleStep,
    handleMark,
    handleBookmark,
    handleOpenNoteEditor,
    handleCloseNoteEditor,
    handleSaveNote,
    handleDeleteNote,
    handleUndo,
    handleReveal,
  } = useConceptDeck(cards, {
    isSearchOpen,
    onToggleSearch: handleToggleSearch,
  });

  const actionableWeakestTopic = canStudyWeakestTopic ? weakestTopic : null;

  const handleSelectSearchCard = useCallback(
    (cardId: string) => {
      handleJumpToCard(cardId);
      setIsSearchOpen(false);
    },
    [handleJumpToCard],
  );

  return (
    // Honor OS prefers-reduced-motion: reduce across card mount/exit and stack motion animations.
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen w-full flex-col">
        <DeckHeader
          masteredCount={masteredCount}
          totalCount={cards.length}
          dailyStreak={dailyStreak}
          isSearchOpen={isSearchOpen}
          onOpenSearch={handleOpenSearch}
        />

        {/* 3-Column Studio Workspace */}
        <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[240px_minmax(0,620px)_240px] lg:justify-center lg:gap-8">
          <DeckFiltersSidebar
            topics={topics}
            totalCards={cards.length}
            masteredCount={masteredCount}
            reviewCount={reviewCount}
            bookmarkedCount={bookmarkedCount}
            unseenCount={unseenCount}
            selectedTopic={selectedTopic}
            selectedDifficulty={selectedDifficulty}
            statusFilter={statusFilter}
            weakestTopic={actionableWeakestTopic}
            canShuffle={canShuffle}
            getTopicStats={getTopicStats}
            onTopicChange={handleTopicChange}
            onDifficultyChange={handleDifficultyChange}
            onStatusFilter={handleStatusFilter}
            onStudyWeakestTopic={handleStudyWeakestTopic}
            onShufflePass={handleShufflePass}
            onResetFilters={handleResetFilters}
            onResetProgress={handleResetProgress}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />

          {/* Center: Mobile Filters + Prominent 3-Card Physical Stack */}
          <main className="flex w-full flex-col gap-6">
            <h1 className="sr-only">flick Concept Cards</h1>

            <DeckMobileFilters
              topics={topics}
              totalCards={cards.length}
              masteredCount={masteredCount}
              reviewCount={reviewCount}
              bookmarkedCount={bookmarkedCount}
              unseenCount={unseenCount}
              selectedTopic={selectedTopic}
              selectedDifficulty={selectedDifficulty}
              statusFilter={statusFilter}
              weakestTopic={actionableWeakestTopic}
              canShuffle={canShuffle}
              getTopicStats={getTopicStats}
              onTopicChange={handleTopicChange}
              onDifficultyChange={handleDifficultyChange}
              onStatusFilter={handleStatusFilter}
              onStudyWeakestTopic={handleStudyWeakestTopic}
              onShufflePass={handleShufflePass}
              onResetFilters={handleResetFilters}
            />

            {/* Prominent 3-Card Physical Stack */}
            <section aria-label="Concept deck" className="flex flex-col gap-6">
              {sessionSummary ? (
                <SessionSummaryCard
                  summary={sessionSummary}
                  dailyStreak={dailyStreak}
                  reviewQueueCount={reviewCount}
                  weakestTopic={actionableWeakestTopic}
                  hasActiveFilters={hasActiveFilters}
                  hasProgress={hasProgress}
                  canStudyAgain={filteredCards.length > 0}
                  onStudyReviewQueue={handleStudyReviewQueue}
                  onStudyWeakestTopic={handleStudyWeakestTopic}
                  onStudyAgain={handleStudyAgain}
                  onResetFilters={handleResetFilters}
                  onResetProgress={handleResetProgress}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                />
              ) : !activeCard ? (
                <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border bg-surface p-10 text-center">
                  <p className="text-sm text-muted-foreground">
                    No cards match the current filter.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset filters
                  </Button>
                </div>
              ) : (
                <div className="relative pb-10">
                  {/* 3rd card in stack (deepest) */}
                  {peekCount >= 3 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-0 h-full translate-y-9 scale-[0.89] -rotate-[1.5deg] rounded-2xl border border-border bg-surface-muted/80 shadow-sm"
                    />
                  )}
                  {/* 2nd card in stack */}
                  {peekCount >= 2 && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full translate-y-6 scale-[0.93] rotate-[1.2deg] rounded-2xl border border-border bg-surface-muted shadow-sm"
                    />
                  )}
                  {/* Next card right behind active card (scales up on drag) */}
                  {peekCount >= 1 && (
                    <motion.div
                      style={{ scale: nextCardScale }}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 z-20 h-full translate-y-3 rounded-2xl border border-border bg-surface/95 shadow-md"
                    />
                  )}

                  <AnimatePresence mode="popLayout" initial={false}>
                    <ActiveStudyCard
                      key={activeCard.id}
                      card={activeCard}
                      cardPosition={safeIndex + 1}
                      totalFiltered={filteredCards.length}
                      revealed={revealed}
                      revealFocusSignal={revealFocusSignal}
                      isBookmarked={isBookmarked}
                      isMastered={isMastered}
                      isReview={isReview}
                      note={activeCardNote}
                      isNoteEditorOpen={isNoteEditorOpen}
                      noteEditorFocusSignal={noteEditorFocusSignal}
                      dragX={dragX}
                      onReveal={handleReveal}
                      onMark={(status) => handleMark(status)}
                      onBookmark={handleBookmark}
                      onOpenNoteEditor={handleOpenNoteEditor}
                      onCloseNoteEditor={handleCloseNoteEditor}
                      onSaveNote={handleSaveNote}
                      onDeleteNote={handleDeleteNote}
                    />
                  </AnimatePresence>
                </div>
              )}

              {/* Navigation & Undo Controls */}
              <DeckNavigationControls
                canStep={!isSessionComplete && filteredCards.length > 1}
                canUndo={Boolean(undoSnapshot)}
                onPrevious={() => handleStep(-1)}
                onUndo={handleUndo}
                onNext={() => handleStep(1)}
              />
            </section>
          </main>

          <DeckShortcutsSidebar />
        </div>

        {isSearchOpen && (
          <QuickSearchPalette
            cards={cards}
            activeCardId={activeCard?.id}
            progress={progress}
            notesByCardId={notes}
            onSelectCard={handleSelectSearchCard}
            onClose={handleCloseSearch}
          />
        )}
      </div>
    </MotionConfig>
  );
}
