"use client";

import { useCallback, useState } from "react";
import { MotionConfig } from "motion/react";
import { BackupStatusBanner } from "@/components/deck/BackupStatusBanner";
import { DeckCardStack } from "@/components/deck/DeckCardStack";
import { DeckFiltersSidebar } from "@/components/deck/DeckFiltersSidebar";
import { DeckHeader } from "@/components/deck/DeckHeader";
import { DeckMobileFilters } from "@/components/deck/DeckMobileFilters";
import { DeckNavigationControls } from "@/components/deck/DeckNavigationControls";
import { DeckShortcutsDialog } from "@/components/deck/DeckShortcutsDialog";
import { DeckShortcutsSidebar } from "@/components/deck/DeckShortcutsSidebar";
import { QuickSearchPalette } from "@/components/deck/QuickSearchPalette";
import { SessionSummaryCard } from "@/components/deck/SessionSummaryCard";
import { useConceptDeck } from "@/components/deck/useConceptDeck";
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
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  const handleOpenSearch = useCallback(() => {
    // Keep overlays mutually exclusive so focus traps never stack.
    setIsShortcutsOpen(false);
    setIsSearchOpen(true);
  }, []);
  const handleCloseSearch = useCallback(() => setIsSearchOpen(false), []);
  const handleToggleSearch = useCallback(() => {
    setIsShortcutsOpen(false);
    setIsSearchOpen((prev) => !prev);
  }, []);

  const handleOpenShortcuts = useCallback(() => {
    setIsSearchOpen(false);
    setIsShortcutsOpen(true);
  }, []);
  const handleCloseShortcuts = useCallback(() => setIsShortcutsOpen(false), []);
  const handleToggleShortcuts = useCallback(
    () => setIsShortcutsOpen((prev) => !prev),
    [],
  );

  const {
    selectedTopic,
    selectedDifficulty,
    statusFilter,
    passSize,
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
    availableCardCount,
    nextSprintCount,
    safeIndex,
    activeCard,
    isBookmarked,
    isMastered,
    isReview,
    isSessionComplete,
    sessionSummary,
    backupImportNotice,
    dismissBackupNotice,
    hasActiveFilters,
    hasProgress,
    canShuffle,
    peekCount,
    getTopicStats,
    handleTopicChange,
    handleDifficultyChange,
    handleStatusFilter,
    handlePassSizeChange,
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
    isShortcutsOpen,
    onToggleShortcuts: handleToggleShortcuts,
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
            passSize={passSize}
            weakestTopic={actionableWeakestTopic}
            canShuffle={canShuffle}
            getTopicStats={getTopicStats}
            onTopicChange={handleTopicChange}
            onDifficultyChange={handleDifficultyChange}
            onStatusFilter={handleStatusFilter}
            onPassSizeChange={handlePassSizeChange}
            onStudyWeakestTopic={handleStudyWeakestTopic}
            onShufflePass={handleShufflePass}
            onResetFilters={handleResetFilters}
            onResetProgress={handleResetProgress}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            suppressImportSuccessFeedback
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
              passSize={passSize}
              weakestTopic={actionableWeakestTopic}
              canShuffle={canShuffle}
              getTopicStats={getTopicStats}
              onTopicChange={handleTopicChange}
              onDifficultyChange={handleDifficultyChange}
              onStatusFilter={handleStatusFilter}
              onPassSizeChange={handlePassSizeChange}
              onStudyWeakestTopic={handleStudyWeakestTopic}
              onShufflePass={handleShufflePass}
              onResetFilters={handleResetFilters}
              onResetProgress={handleResetProgress}
              isShortcutsOpen={isShortcutsOpen}
              onOpenShortcuts={handleOpenShortcuts}
            />

            {/* Prominent 3-Card Physical Stack */}
            <section aria-label="Concept deck" className="flex flex-col gap-6">
              <BackupStatusBanner
                message={backupImportNotice}
                onDismiss={dismissBackupNotice}
              />

              {sessionSummary ? (
                <SessionSummaryCard
                  summary={sessionSummary}
                  dailyStreak={dailyStreak}
                  reviewQueueCount={reviewCount}
                  weakestTopic={actionableWeakestTopic}
                  hasActiveFilters={hasActiveFilters}
                  hasProgress={hasProgress}
                  canStudyAgain={availableCardCount > 0}
                  passSize={passSize}
                  nextSprintCount={nextSprintCount}
                  onStudyReviewQueue={handleStudyReviewQueue}
                  onStudyWeakestTopic={handleStudyWeakestTopic}
                  onStudyAgain={handleStudyAgain}
                  onResetFilters={handleResetFilters}
                  onResetProgress={handleResetProgress}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  suppressImportSuccessFeedback
                />
              ) : (
                <DeckCardStack
                  activeCard={activeCard}
                  cardPosition={safeIndex + 1}
                  totalFiltered={filteredCards.length}
                  peekCount={peekCount}
                  revealed={revealed}
                  revealFocusSignal={revealFocusSignal}
                  isBookmarked={isBookmarked}
                  isMastered={isMastered}
                  isReview={isReview}
                  note={activeCardNote}
                  isNoteEditorOpen={isNoteEditorOpen}
                  noteEditorFocusSignal={noteEditorFocusSignal}
                  dragX={dragX}
                  nextCardScale={nextCardScale}
                  onReveal={handleReveal}
                  onMark={(status) => handleMark(status)}
                  onBookmark={handleBookmark}
                  onOpenNoteEditor={handleOpenNoteEditor}
                  onCloseNoteEditor={handleCloseNoteEditor}
                  onSaveNote={handleSaveNote}
                  onDeleteNote={handleDeleteNote}
                  onResetFilters={handleResetFilters}
                />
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

        {isShortcutsOpen && (
          <DeckShortcutsDialog onClose={handleCloseShortcuts} />
        )}
      </div>
    </MotionConfig>
  );
}
