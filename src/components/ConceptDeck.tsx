"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  Keyboard,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
  type PanInfo,
} from "motion/react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ExampleBlock } from "@/components/ui/ExampleBlock";
import { FlickLogo } from "@/components/ui/FlickLogo";
import { Kbd } from "@/components/ui/Kbd";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { SoundToggle } from "@/components/ui/SoundToggle";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import type { Card, Difficulty, Topic } from "@/lib/cards/schema";
import {
  getProgressSnapshot,
  getServerProgressSnapshot,
  markCardStatus,
  saveProgress,
  subscribeProgress,
  toggleBookmark,
  type ProgressState,
} from "@/lib/progress/storage";
import { playSound, toggleSoundPreference } from "@/lib/sound";
import { cn } from "@/lib/utils";

interface ConceptDeckProps {
  cards: readonly Card[];
}

const TOPIC_LABELS: Record<Topic, string> = {
  "backend-apis": "Backend & APIs",
  "data-storage": "Data & Storage",
  "distributed-systems": "Distributed Systems",
  "frontend-web": "Frontend & Web",
  "concurrency-runtime": "Concurrency & Runtime",
};

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

const SWIPE_OFFSET_THRESHOLD = 100;
const SWIPE_VELOCITY_THRESHOLD = 450;

type StatusFilter = "all" | "review" | "bookmarked";

interface UndoSnapshot {
  progress: ProgressState;
  index: number;
  revealed: boolean;
  selectedTopic: Topic | "all";
  selectedDifficulty: Difficulty | "all";
  statusFilter: StatusFilter;
}

interface ActiveCardProps {
  card: Card;
  cardPosition: number;
  totalFiltered: number;
  revealed: boolean;
  isBookmarked: boolean;
  isMastered: boolean;
  isReview: boolean;
  dragX: MotionValue<number>;
  onReveal: () => void;
  onMark: (status: "mastered" | "review", direction: 1 | -1) => void;
  onBookmark: () => void;
}

function ActiveStudyCard({
  card,
  cardPosition,
  totalFiltered,
  revealed,
  isBookmarked,
  isMastered,
  isReview,
  dragX,
  onReveal,
  onMark,
  onBookmark,
}: ActiveCardProps) {
  const rotate = useTransform(dragX, [-220, 0, 220], [-7, 0, 7]);
  const rightStampOpacity = useTransform(dragX, [25, 110], [0, 1]);
  const leftStampOpacity = useTransform(dragX, [-110, -25], [1, 0]);

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => {
    if (!revealed) {
      return;
    }
    if (
      info.offset.x > SWIPE_OFFSET_THRESHOLD ||
      info.velocity.x > SWIPE_VELOCITY_THRESHOLD
    ) {
      onMark("mastered", 1);
      return;
    }
    if (
      info.offset.x < -SWIPE_OFFSET_THRESHOLD ||
      info.velocity.x < -SWIPE_VELOCITY_THRESHOLD
    ) {
      onMark("review", -1);
    }
  };

  return (
    <motion.article
      style={{ x: dragX, rotate }}
      drag={revealed ? "x" : false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.65}
      onDragEnd={handleDragEnd}
      initial={{ scale: 0.96, y: 14, opacity: 0 }}
      animate={{ scale: 1, y: 0, opacity: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.16 } }}
      transition={{ type: "spring", stiffness: 360, damping: 30 }}
      className={cn(
        "relative z-30 flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 shadow-lg touch-pan-y select-none sm:p-7",
        revealed && "cursor-grab active:cursor-grabbing",
      )}
    >
      {/* Swipe Stamp Overlays */}
      {revealed && (
        <>
          <motion.div
            style={{ opacity: rightStampOpacity }}
            aria-hidden="true"
            className="pointer-events-none absolute top-5 right-5 z-40 rounded-lg border-2 border-emerald-500 bg-emerald-500/15 px-3 py-1 text-xs font-bold tracking-widest text-emerald-600 uppercase dark:text-emerald-300"
          >
            Got it
          </motion.div>
          <motion.div
            style={{ opacity: leftStampOpacity }}
            aria-hidden="true"
            className="pointer-events-none absolute top-5 left-5 z-40 rounded-lg border-2 border-amber-500 bg-amber-500/15 px-3 py-1 text-xs font-bold tracking-widest text-amber-600 uppercase dark:text-amber-300"
          >
            Review
          </motion.div>
        </>
      )}

      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="neutral">{TOPIC_LABELS[card.topic]}</Badge>
          <Badge variant="outline">{DIFFICULTY_LABELS[card.difficulty]}</Badge>
          {isMastered && <Badge variant="success">Mastered</Badge>}
          {isReview && <Badge variant="warning">Needs review</Badge>}
        </div>

        <div
          className="flex items-center gap-2"
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          <span className="font-mono text-xs text-muted-foreground">
            {cardPosition} / {totalFiltered}
          </span>
          <Button
            variant={isBookmarked ? "warning" : "secondary"}
            size="sm"
            onClick={onBookmark}
            aria-pressed={isBookmarked}
            aria-label={isBookmarked ? "Remove bookmark" : "Bookmark card"}
          >
            <Bookmark
              className={cn("h-3.5 w-3.5", isBookmarked && "fill-current")}
            />
            {isBookmarked ? "Bookmarked" : "Bookmark"}
          </Button>
        </div>
      </div>

      {/* Prompt */}
      <div className="flex flex-col gap-2.5">
        <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {card.title}
        </h2>
        <p className="text-base leading-relaxed text-foreground/80">
          {card.prompt}
        </p>
      </div>

      {/* Reveal / Explanation + Required Example */}
      {!revealed ? (
        <div
          className="pt-1"
          onPointerDownCapture={(e) => e.stopPropagation()}
        >
          <Button
            variant="primary"
            size="lg"
            onClick={onReveal}
            className="w-full"
          >
            <Eye className="h-4 w-4" />
            Reveal explanation
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4 border-t border-border pt-4">
          <p className="text-sm leading-relaxed text-foreground/90 sm:text-[15px]">
            {card.explanation}
          </p>

          <ExampleBlock example={card.example} />

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Swipe left to review, right if you got it</span>
          </div>

          <div
            className="flex flex-wrap items-center gap-3"
            onPointerDownCapture={(e) => e.stopPropagation()}
          >
            <Button
              variant="warning"
              size="lg"
              onClick={() => onMark("review", -1)}
              className="flex-1"
            >
              <RotateCcw className="h-4 w-4" />
              Review again
            </Button>
            <Button
              variant="success"
              size="lg"
              onClick={() => onMark("mastered", 1)}
              className="flex-1"
            >
              <Check className="h-4 w-4" />
              Got it
            </Button>
          </div>
        </div>
      )}

      {/* Mandatory Source & License Attribution */}
      <footer
        className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs text-muted-foreground"
        onPointerDownCapture={(e) => e.stopPropagation()}
      >
        <span className="inline-flex items-center gap-1">
          Source:{" "}
          <a
            href={card.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
          >
            {card.sourceTitle}
            <ExternalLink className="h-3 w-3" />
          </a>
        </span>
        <Badge variant="outline" className="font-mono text-[11px]">
          License: {card.license}
        </Badge>
      </footer>
    </motion.article>
  );
}

/**
 * Interactive 3-column studio deck with floating topic & shortcut legends,
 * a prominent 3-card physical stack, Tinder-style swipe triage, and local progress tracking.
 */
export function ConceptDeck({ cards }: ConceptDeckProps) {
  const [selectedTopic, setSelectedTopic] = useState<Topic | "all">("all");
  const [selectedDifficulty, setSelectedDifficulty] = useState<
    Difficulty | "all"
  >("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);

  const dragX = useMotionValue(0);
  const nextCardScale = useTransform(dragX, [-180, 0, 180], [0.99, 0.96, 0.99]);

  const progress = useSyncExternalStore(
    subscribeProgress,
    getProgressSnapshot,
    getServerProgressSnapshot,
  );

  const topics = Array.from(new Set(cards.map((card) => card.topic)));
  const difficulties: Difficulty[] = ["beginner", "intermediate", "advanced"];

  const filteredCards = cards.filter((card) => {
    if (selectedTopic !== "all" && card.topic !== selectedTopic) {
      return false;
    }
    if (
      selectedDifficulty !== "all" &&
      card.difficulty !== selectedDifficulty
    ) {
      return false;
    }
    if (statusFilter === "review" && !progress.reviewIds.includes(card.id)) {
      return false;
    }
    if (
      statusFilter === "bookmarked" &&
      !progress.bookmarkedIds.includes(card.id)
    ) {
      return false;
    }
    return true;
  });

  const safeIndex =
    filteredCards.length === 0 ? 0 : currentIndex % filteredCards.length;
  const activeCard = filteredCards[safeIndex];

  const handleTopicChange = (topic: Topic | "all") => {
    setSelectedTopic(topic);
    setCurrentIndex(0);
    setRevealed(false);
    dragX.set(0);
  };

  const handleDifficultyChange = (difficulty: Difficulty | "all") => {
    setSelectedDifficulty(difficulty);
    setCurrentIndex(0);
    setRevealed(false);
    dragX.set(0);
  };

  const handleStatusFilter = (next: StatusFilter) => {
    setStatusFilter((prev) => (prev === next ? "all" : next));
    setCurrentIndex(0);
    setRevealed(false);
    dragX.set(0);
  };

  const handleStep = useCallback(
    (delta: number) => {
      if (filteredCards.length === 0) {
        return;
      }
      setCurrentIndex(
        (prev) => (prev + delta + filteredCards.length) % filteredCards.length,
      );
      setRevealed(false);
      dragX.set(0);
    },
    [dragX, filteredCards.length],
  );

  const handleReveal = useCallback(() => {
    setRevealed(true);
    playSound("flip");
  }, []);

  const handleMark = useCallback(
    (status: "mastered" | "review") => {
      if (!activeCard) {
        return;
      }
      playSound(status === "mastered" ? "master" : "review");
      setUndoSnapshot({
        progress,
        index: safeIndex,
        revealed,
        selectedTopic,
        selectedDifficulty,
        statusFilter,
      });
      saveProgress(markCardStatus(progress, activeCard.id, status));

      const removedFromReviewQueue =
        statusFilter === "review" && status === "mastered";
      if (removedFromReviewQueue) {
        const remainingLength = filteredCards.length - 1;
        setCurrentIndex(
          remainingLength <= 0 ? 0 : Math.min(safeIndex, remainingLength - 1),
        );
        setRevealed(false);
        dragX.set(0);
        return;
      }

      handleStep(1);
    },
    [
      activeCard,
      dragX,
      filteredCards.length,
      handleStep,
      progress,
      revealed,
      safeIndex,
      selectedDifficulty,
      selectedTopic,
      statusFilter,
    ],
  );

  const handleBookmark = useCallback(() => {
    if (!activeCard) {
      return;
    }
    playSound("tick");
    const removedFromBookmarkedQueue =
      statusFilter === "bookmarked" &&
      progress.bookmarkedIds.includes(activeCard.id);

    saveProgress(toggleBookmark(progress, activeCard.id));

    if (removedFromBookmarkedQueue) {
      const remainingLength = filteredCards.length - 1;
      setCurrentIndex(
        remainingLength <= 0 ? 0 : Math.min(safeIndex, remainingLength - 1),
      );
      setRevealed(false);
      dragX.set(0);
    }
  }, [
    activeCard,
    dragX,
    filteredCards.length,
    progress,
    safeIndex,
    statusFilter,
  ]);

  const handleUndo = useCallback(() => {
    if (!undoSnapshot) {
      return;
    }
    playSound("tick");
    saveProgress(undoSnapshot.progress);
    setSelectedTopic(undoSnapshot.selectedTopic);
    setSelectedDifficulty(undoSnapshot.selectedDifficulty);
    setStatusFilter(undoSnapshot.statusFilter);
    setCurrentIndex(undoSnapshot.index);
    setRevealed(undoSnapshot.revealed);
    setUndoSnapshot(null);
    dragX.set(0);
  }, [dragX, undoSnapshot]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const target =
        event.target instanceof HTMLElement ? event.target : null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const isInteractiveTarget = Boolean(
        target?.closest("button, a, select, [role='button'], [tabindex]"),
      );

      if (
        event.code === "Space" &&
        !revealed &&
        activeCard &&
        !isInteractiveTarget
      ) {
        event.preventDefault();
        handleReveal();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        handleStep(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        handleStep(-1);
      } else if (event.key === "1" && revealed) {
        event.preventDefault();
        handleMark("review");
      } else if (event.key === "2" && revealed) {
        event.preventDefault();
        handleMark("mastered");
      } else if (event.key.toLowerCase() === "b" && activeCard) {
        event.preventDefault();
        handleBookmark();
      } else if (event.key.toLowerCase() === "z" && undoSnapshot) {
        event.preventDefault();
        handleUndo();
      } else if (event.key.toLowerCase() === "m") {
        event.preventDefault();
        const next = toggleSoundPreference();
        if (next === "enabled") {
          playSound("tick");
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeCard,
    handleBookmark,
    handleMark,
    handleReveal,
    handleStep,
    handleUndo,
    revealed,
    undoSnapshot,
  ]);

  const isBookmarked = activeCard
    ? progress.bookmarkedIds.includes(activeCard.id)
    : false;
  const isMastered = activeCard
    ? progress.masteredIds.includes(activeCard.id)
    : false;
  const isReview = activeCard
    ? progress.reviewIds.includes(activeCard.id)
    : false;

  const peekCount = Math.min(3, Math.max(0, filteredCards.length - 1));

  const getTopicStats = (topic: Topic) => {
    const topicCards = cards.filter((c) => c.topic === topic);
    const mastered = topicCards.filter((c) =>
      progress.masteredIds.includes(c.id),
    ).length;
    return { mastered, total: topicCards.length };
  };

  return (
    <div className="flex min-h-screen w-full flex-col">
      {/* Sticky Studio Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <FlickLogo />

          <div className="flex items-center gap-3">
            <div className="hidden w-40 flex-col gap-1 sm:flex">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Mastery</span>
                <span className="font-mono font-medium text-foreground">
                  {progress.masteredIds.length}/{cards.length}
                </span>
              </div>
              <ProgressBar
                value={progress.masteredIds.length}
                max={cards.length}
                label="Deck mastery"
              />
            </div>
            <div className="flex items-center gap-1">
              <SoundToggle />
              <ThemeToggle />
            </div>
          </div>
        </div>
      </header>

      {/* 3-Column Studio Workspace */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 items-start gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[240px_minmax(0,620px)_240px] lg:justify-center lg:gap-8">
        {/* Left Floating Legend (Desktop) */}
        <aside
          aria-label="Topics and filters"
          className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4"
        >
          <div className="rounded-2xl border border-border bg-surface/90 p-4 shadow-xs backdrop-blur-sm">
            <h2 className="mb-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Topics
            </h2>
            <nav className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => handleTopicChange("all")}
                aria-pressed={selectedTopic === "all"}
                className={cn(
                  "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
                  selectedTopic === "all"
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground/80 hover:bg-surface-muted",
                )}
              >
                <span>All topics</span>
                <span className="font-mono text-[11px] opacity-75">
                  {progress.masteredIds.length}/{cards.length}
                </span>
              </button>
              {topics.map((topic) => {
                const stats = getTopicStats(topic);
                const active = selectedTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => handleTopicChange(topic)}
                    aria-pressed={active}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-accent text-accent-foreground"
                        : "text-foreground/80 hover:bg-surface-muted",
                    )}
                  >
                    <span className="truncate">{TOPIC_LABELS[topic]}</span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] opacity-75">
                      {stats.mastered}/{stats.total}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="my-3 border-t border-border" />

            <h2 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Level
            </h2>
            <div className="flex flex-wrap gap-1">
              <Button
                variant={selectedDifficulty === "all" ? "primary" : "ghost"}
                size="sm"
                onClick={() => handleDifficultyChange("all")}
                aria-pressed={selectedDifficulty === "all"}
                className="h-7 px-2 text-[11px]"
              >
                All
              </Button>
              {difficulties.map((level) => (
                <Button
                  key={level}
                  variant={selectedDifficulty === level ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => handleDifficultyChange(level)}
                  aria-pressed={selectedDifficulty === level}
                  className="h-7 px-2 text-[11px]"
                >
                  {DIFFICULTY_LABELS[level]}
                </Button>
              ))}
            </div>

            <div className="my-3 border-t border-border" />

            <h2 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Queue
            </h2>
            <div className="flex flex-col gap-1.5">
              <Button
                variant={statusFilter === "review" ? "warning" : "secondary"}
                size="sm"
                onClick={() => handleStatusFilter("review")}
                aria-pressed={statusFilter === "review"}
                className="justify-between"
              >
                <span>Needs review</span>
                <span className="font-mono text-[11px]">
                  {progress.reviewIds.length}
                </span>
              </Button>
              <Button
                variant={statusFilter === "bookmarked" ? "warning" : "secondary"}
                size="sm"
                onClick={() => handleStatusFilter("bookmarked")}
                aria-pressed={statusFilter === "bookmarked"}
                className="justify-between"
              >
                <span>Bookmarked</span>
                <span className="font-mono text-[11px]">
                  {progress.bookmarkedIds.length}
                </span>
              </Button>
            </div>
          </div>
        </aside>

        {/* Center: Mobile Filters + Prominent 3-Card Physical Stack */}
        <main className="flex w-full flex-col gap-6">
          <h1 className="sr-only">flick Concept Cards</h1>
          {/* Compact Inline Filters for Mobile/Tablet (< lg) */}
          <section
            aria-label="Deck filters"
            className="flex flex-col gap-2.5 lg:hidden"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={selectedTopic === "all" ? "primary" : "secondary"}
                size="sm"
                onClick={() => handleTopicChange("all")}
                aria-pressed={selectedTopic === "all"}
                className="rounded-full"
              >
                All ({cards.length})
              </Button>
              {topics.map((topic) => (
                <Button
                  key={topic}
                  variant={selectedTopic === topic ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => handleTopicChange(topic)}
                  aria-pressed={selectedTopic === topic}
                  className="rounded-full"
                >
                  {TOPIC_LABELS[topic]}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  variant={selectedDifficulty === "all" ? "primary" : "ghost"}
                  size="sm"
                  onClick={() => handleDifficultyChange("all")}
                  aria-pressed={selectedDifficulty === "all"}
                >
                  All levels
                </Button>
                {difficulties.map((level) => (
                  <Button
                    key={level}
                    variant={selectedDifficulty === level ? "primary" : "ghost"}
                    size="sm"
                    onClick={() => handleDifficultyChange(level)}
                    aria-pressed={selectedDifficulty === level}
                  >
                    {DIFFICULTY_LABELS[level]}
                  </Button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant={statusFilter === "review" ? "warning" : "secondary"}
                  size="sm"
                  onClick={() => handleStatusFilter("review")}
                  aria-pressed={statusFilter === "review"}
                >
                  Needs review ({progress.reviewIds.length})
                </Button>
                <Button
                  variant={
                    statusFilter === "bookmarked" ? "warning" : "secondary"
                  }
                  size="sm"
                  onClick={() => handleStatusFilter("bookmarked")}
                  aria-pressed={statusFilter === "bookmarked"}
                >
                  Bookmarked ({progress.bookmarkedIds.length})
                </Button>
              </div>
            </div>
          </section>

          {/* Prominent 3-Card Physical Stack */}
          <section aria-label="Concept deck" className="flex flex-col gap-6">
            {!activeCard ? (
              <div className="rounded-2xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted-foreground">
                No cards match the current filter.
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
                    isBookmarked={isBookmarked}
                    isMastered={isMastered}
                    isReview={isReview}
                    dragX={dragX}
                    onReveal={handleReveal}
                    onMark={(status) => handleMark(status)}
                    onBookmark={handleBookmark}
                  />
                </AnimatePresence>
              </div>
            )}

            {/* Navigation & Undo Controls */}
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => handleStep(-1)}
                disabled={filteredCards.length <= 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleUndo}
                disabled={!undoSnapshot}
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </Button>

              <Button
                variant="secondary"
                size="md"
                onClick={() => handleStep(1)}
                disabled={filteredCards.length <= 1}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
        </main>

        {/* Right Floating Legend (Desktop) */}
        <aside
          aria-label="Shortcuts and gestures"
          className="hidden lg:sticky lg:top-20 lg:flex lg:flex-col lg:gap-4"
        >
          <div className="rounded-2xl border border-border bg-surface/90 p-4 shadow-xs backdrop-blur-sm">
            <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <Keyboard className="h-3.5 w-3.5" />
              Shortcuts
            </h2>
            <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
              <li className="flex items-center justify-between">
                <span>Reveal card</span>
                <Kbd>Space</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Review again</span>
                <Kbd>1</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Got it</span>
                <Kbd>2</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Bookmark</span>
                <Kbd>B</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Undo last</span>
                <Kbd>Z</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Mute sound</span>
                <Kbd>M</Kbd>
              </li>
              <li className="flex items-center justify-between">
                <span>Prev / Next</span>
                <span className="inline-flex items-center gap-1">
                  <Kbd>←</Kbd>
                  <Kbd>→</Kbd>
                </span>
              </li>
            </ul>

            <div className="my-3.5 border-t border-border" />

            <h2 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              Swipe Gesture
            </h2>
            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-700 dark:text-emerald-300">
                <span className="font-medium">Got it</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-amber-700 dark:text-amber-300">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="font-medium">Review again</span>
              </div>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                Reveal the explanation first, then flick left or right.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
