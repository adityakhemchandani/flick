"use client";

import { useCallback } from "react";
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
import { useDeckOverlays } from "@/components/deck/useDeckOverlays";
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
  const {
    isSearchOpen,
    isShortcutsOpen,
    handleOpenSearch,
    handleCloseSearch,
    handleToggleSearch,
    handleOpenShortcuts,
    handleCloseShortcuts,
    handleToggleShortcuts,
  } = useDeckOverlays();

  const deck = useConceptDeck(cards, {
    isSearchOpen,
    onToggleSearch: handleToggleSearch,
    isShortcutsOpen,
    onToggleShortcuts: handleToggleShortcuts,
  });

  const { handleJumpToCard } = deck;
  const actionableWeakestTopic = deck.canStudyWeakestTopic
    ? deck.weakestTopic
    : null;

  const handleSelectSearchCard = useCallback(
    (cardId: string) => {
      handleJumpToCard(cardId);
      handleCloseSearch();
    },
    [handleCloseSearch, handleJumpToCard],
  );

  return (
    // Honor OS prefers-reduced-motion: reduce across card mount/exit and stack motion animations.
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen w-full flex-col">
        <DeckHeader
          masteredCount={deck.masteredCount}
          totalCount={cards.length}
          dailyStreak={deck.dailyStreak}
          isSearchOpen={isSearchOpen}
          onOpenSearch={handleOpenSearch}
        />

        {/* 3-Column Studio Workspace */}
        <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[240px_minmax(0,620px)_240px] lg:justify-center lg:gap-8">
          <DeckFiltersSidebar
            topics={deck.topics}
            totalCards={cards.length}
            masteredCount={deck.masteredCount}
            reviewCount={deck.reviewCount}
            bookmarkedCount={deck.bookmarkedCount}
            unseenCount={deck.unseenCount}
            dueCount={deck.dueCount}
            notedCount={deck.notedCount}
            selectedTopic={deck.selectedTopic}
            selectedDifficulty={deck.selectedDifficulty}
            statusFilter={deck.statusFilter}
            passSize={deck.passSize}
            dailyGoal={deck.dailyGoal}
            hasRetryFilter={deck.isRetryPass}
            weakestTopic={actionableWeakestTopic}
            canShuffle={deck.canShuffle}
            blindRecall={deck.blindRecall}
            getTopicStats={deck.getTopicStats}
            onTopicChange={deck.handleTopicChange}
            onDifficultyChange={deck.handleDifficultyChange}
            onStatusFilter={deck.handleStatusFilter}
            onPassSizeChange={deck.handlePassSizeChange}
            onDailyGoalChange={deck.handleDailyGoalChange}
            onToggleBlindRecall={deck.handleToggleBlindRecall}
            onStudyWeakestTopic={deck.handleStudyWeakestTopic}
            onShufflePass={deck.handleShufflePass}
            onResetFilters={deck.handleResetFilters}
            onResetProgress={deck.handleResetProgress}
            onExportBackup={deck.handleExportBackup}
            onImportBackup={deck.handleImportBackup}
            suppressImportSuccessFeedback
          />

          {/* Center: Mobile Filters + Prominent 3-Card Physical Stack */}
          <main className="flex w-full flex-col gap-6">
            <h1 className="sr-only">flick Concept Cards</h1>

            <DeckMobileFilters
              topics={deck.topics}
              totalCards={cards.length}
              masteredCount={deck.masteredCount}
              reviewCount={deck.reviewCount}
              bookmarkedCount={deck.bookmarkedCount}
              unseenCount={deck.unseenCount}
              dueCount={deck.dueCount}
              notedCount={deck.notedCount}
              selectedTopic={deck.selectedTopic}
              selectedDifficulty={deck.selectedDifficulty}
              statusFilter={deck.statusFilter}
              passSize={deck.passSize}
              dailyGoal={deck.dailyGoal}
              hasRetryFilter={deck.isRetryPass}
              weakestTopic={actionableWeakestTopic}
              canShuffle={deck.canShuffle}
              blindRecall={deck.blindRecall}
              getTopicStats={deck.getTopicStats}
              onTopicChange={deck.handleTopicChange}
              onDifficultyChange={deck.handleDifficultyChange}
              onStatusFilter={deck.handleStatusFilter}
              onPassSizeChange={deck.handlePassSizeChange}
              onDailyGoalChange={deck.handleDailyGoalChange}
              onToggleBlindRecall={deck.handleToggleBlindRecall}
              onStudyWeakestTopic={deck.handleStudyWeakestTopic}
              onShufflePass={deck.handleShufflePass}
              onResetFilters={deck.handleResetFilters}
              onResetProgress={deck.handleResetProgress}
              onExportBackup={deck.handleExportBackup}
              onImportBackup={deck.handleImportBackup}
              suppressImportSuccessFeedback
              isShortcutsOpen={isShortcutsOpen}
              onOpenShortcuts={handleOpenShortcuts}
            />

            {/* Prominent 3-Card Physical Stack */}
            <section aria-label="Concept deck" className="flex flex-col gap-6">
              <BackupStatusBanner
                message={deck.backupImportNotice}
                onDismiss={deck.dismissBackupNotice}
              />

              {deck.sessionSummary ? (
                <SessionSummaryCard
                  summary={deck.sessionSummary}
                  dailyStreak={deck.dailyStreak}
                  missedCardIds={deck.actionableMissedCardIds}
                  reviewQueueCount={deck.reviewCount}
                  dueQueueCount={deck.dueCount}
                  weakestTopic={actionableWeakestTopic}
                  hasActiveFilters={deck.hasActiveFilters}
                  hasProgress={deck.hasProgress}
                  canStudyAgain={deck.availableCardCount > 0}
                  passSize={deck.passSize}
                  nextSprintCount={deck.nextSprintCount}
                  onRetryMissed={deck.handleRetryMissed}
                  onStudyReviewQueue={deck.handleStudyReviewQueue}
                  onStudyDueQueue={deck.handleStudyDueQueue}
                  onStudyWeakestTopic={deck.handleStudyWeakestTopic}
                  onStudyAgain={deck.handleStudyAgain}
                  onResetFilters={deck.handleResetFilters}
                  onResetProgress={deck.handleResetProgress}
                  onExportBackup={deck.handleExportBackup}
                  onImportBackup={deck.handleImportBackup}
                  suppressImportSuccessFeedback
                />
              ) : (
                <DeckCardStack
                  activeCard={deck.activeCard}
                  cardPosition={deck.safeIndex + 1}
                  totalFiltered={deck.filteredCards.length}
                  peekCount={deck.peekCount}
                  revealed={deck.revealed}
                  blindRecall={deck.blindRecall}
                  revealFocusSignal={deck.revealFocusSignal}
                  isBookmarked={deck.isBookmarked}
                  isMastered={deck.isMastered}
                  isReview={deck.isReview}
                  isDue={deck.isDue}
                  nextMasteryIntervalDays={deck.nextMasteryIntervalDays}
                  note={deck.activeCardNote}
                  isNoteEditorOpen={deck.isNoteEditorOpen}
                  noteEditorFocusSignal={deck.noteEditorFocusSignal}
                  dragX={deck.dragX}
                  nextCardScale={deck.nextCardScale}
                  onReveal={deck.handleReveal}
                  onMark={(status) => deck.handleMark(status)}
                  onBookmark={deck.handleBookmark}
                  onOpenNoteEditor={deck.handleOpenNoteEditor}
                  onCloseNoteEditor={deck.handleCloseNoteEditor}
                  onSaveNote={deck.handleSaveNote}
                  onDeleteNote={deck.handleDeleteNote}
                  onResetFilters={deck.handleResetFilters}
                />
              )}

              {/* Navigation & Undo Controls */}
              <DeckNavigationControls
                canStep={!deck.isSessionComplete && deck.filteredCards.length > 1}
                canUndo={Boolean(deck.undoSnapshot)}
                onPrevious={() => deck.handleStep(-1)}
                onUndo={deck.handleUndo}
                onNext={() => deck.handleStep(1)}
              />
            </section>
          </main>

          <DeckShortcutsSidebar />
        </div>

        {isSearchOpen && (
          <QuickSearchPalette
            cards={cards}
            activeCardId={deck.activeCard?.id}
            progress={deck.progress}
            notesByCardId={deck.notes}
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
