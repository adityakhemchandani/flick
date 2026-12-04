# flick Factory Roadmap

Managed autonomously by the **Product** and **Manager** agents.

## Next Up (Prioritized by Product)

1. **UX/UI: Reset Filters CTA in Empty State & Mobile Mastery Count (Issue #13)**
   - *Why*: Learners hitting an empty filtered deck need a one-click reset, and mobile learners need visible mastery progress.
   - *Scope*: 1 PR in `ConceptDeck` + RTL tests.

2. **Quick Search / Command Palette (`Cmd+K` / `/`) (Issue #14)**
   - *Why*: With 50+ cards across 5 topics, learners need a fast way to jump to a specific concept (e.g., "MVCC", "CORS", "Deadlocks") without stepping card-by-card.
   - *Scope*: 1 PR, local-first, keyboard-accessible modal/popover.

3. **Session Complete & Review Summary Card (Issue #15)**
   - *Why*: When a learner finishes a filtered deck or review queue, show a crisp summary (mastered vs. review count, one-click "Study review queue" or "Reset filter").
   - *Scope*: 1 PR inside `ConceptDeck`.

4. **Lightweight Spaced Repetition (Review Priority) (Issue #16)**
   - *Why*: Prioritize `Needs review` and unseen cards ahead of already-mastered cards in the default deck order.
   - *Scope*: 1 PR in `src/lib/progress/` + deck ordering.

## Shipped Log

- **Sync `ThemeToggle` Across `localStorage` Failures & Tabs (Issue #31 / PR #32)**: Extracted a Zod-validated (`ThemeSchema`) theme store in `src/lib/theme/storage.ts` with `cachedSnapshot`/`cachedRaw` fallback when `localStorage` throws (`SecurityError`/`QuotaExceededError`), single shared cross-tab `storage` listener (`flick.theme.v1` and `key === null`) syncing `document.documentElement.classList`, deterministic SSR snapshot (`"light"`), refactored `src/components/ui/ThemeToggle.tsx`, and added unit + RTL regression coverage in `src/lib/theme/storage.test.ts` and `src/components/ui/ThemeToggle.test.tsx`.
- **Guard `handleStep` on Single-Card Decks (Issue #27 / PR #30)**: Guarded `handleStep` in `src/components/deck/useConceptDeck.ts` with `filteredCards.length <= 1` so `ArrowLeft`/`ArrowRight` (and programmatic stepping) on a single-card deck is a clean no-op preserving `revealed` and `dragX` (matching disabled `Previous`/`Next` buttons), while explicitly resetting `revealed` (`false`) and `dragX` (`0`) in `handleMark` when triaging a 1-card deck, with unit and RTL regression coverage in `src/components/deck/useConceptDeck.test.ts` and `src/components/ConceptDeck.test.tsx`.
- **Guard Progress Storage Snapshot & Writes Against `localStorage` Errors (Issue #26 / PR #28)**: Wrapped `window.localStorage` access and `getItem` in `getProgressSnapshot()` inside `try/catch` with optional chaining + `cachedSnapshot` fallback, updated `saveProgress()` to refresh `cachedSnapshot` and notify `listeners` even when `setItem` throws (updating `cachedRaw` only on successful write), added `resetProgressCache()`, and expanded unit/hook resilience tests in `src/lib/progress/storage.test.ts` and `src/components/deck/useConceptDeck.test.ts`.
- **Commenting & Modularity Standards + `ConceptDeck` Decomposition (Issue #24 / PR #25)**: Enforced JSDoc on exported symbols, concise `"why"` inline comments, and a ~250–300 line soft cap per module across `GEMINI.md`, `.agents/skills/flick/SKILL.md`, `.github/pull_request_template.md`, and `docs/factory/LESSONS.md` (#14–15); decomposed `src/components/ConceptDeck.tsx` (907 → 184 lines) into cohesive `src/components/deck/*` modules (`constants.ts`, `useConceptDeck.ts`, `useDeckKeyboardShortcuts.ts`, `ActiveStudyCard.tsx`, `DeckHeader.tsx`, `DeckFiltersSidebar.tsx`, `DeckMobileFilters.tsx`, `DeckShortcutsSidebar.tsx`) with zero behavior changes; audited `src/` for JSDoc + `"why"` comments; and expanded unit/RTL coverage.
- **Tactile Web Audio SFX & Header SoundToggle (Issue #22 / PR #23)**: Added zero-asset synthesized Web Audio sound effects (`flip`, `master`, `review`, `tick`) in `src/lib/sound/sfx.ts` with safe SSR/jsdom/no-`AudioContext` fallbacks, Zod-validated `flick.sound.v1` `localStorage` persistence via `useSyncExternalStore` in `src/lib/sound/storage.ts`, accessible header `SoundToggle` (`aria-pressed`, `aria-label`) beside `ThemeToggle`, `M` keyboard mute shortcut + Shortcuts legend entry in `src/components/ConceptDeck.tsx`, and unit + RTL test suites.
- **Brand Favicon, App Metadata, OpenGraph Preview & Web Manifest (Issue #20 / PR #21)**: Replaced default `src/app/favicon.ico` and unused `public/` starter SVGs with `src/app/icon.svg` and `src/app/apple-icon.tsx` (`180x180` PNG), added `src/app/opengraph-image.tsx` (`1200x630` PNG) and `src/app/manifest.ts`, updated `src/app/layout.tsx` `metadata` (`flick — Engineering Flashcards`, Zod-validated `metadataBase`, OpenGraph/Twitter) and adaptive `viewport` `themeColor`, and added Node-environment unit tests in `src/app/metadata.test.ts`.
- **Preserve Filter Context in Undo Snapshot (Issue #12 / PR #18)**: Extended `UndoSnapshot` in `src/components/ConceptDeck.tsx` with `selectedTopic`, `selectedDifficulty`, and `statusFilter` (`StatusFilter`) so `handleUndo` restores the exact prior filter context alongside `progress`, `currentIndex`, `revealed`, and `dragX.set(0)`, with RTL regression coverage for button and `Z`-shortcut undo across populated and empty filtered states.
- **Unbookmark State Reset & Index Clamp in Bookmarked Filter (Issue #11 / PR #17)**: Fixed `handleBookmark` in `src/components/ConceptDeck.tsx` to reset `revealed` and `dragX` and clamp `currentIndex` when unbookmarking inside the `bookmarked` filter (preserving state in other filters), replaced unsafe `event.target` cast in `onKeyDown` with `instanceof HTMLElement`, and added RTL regression coverage.
- **Swarm-Based 5-Role Factory Orchestration (Issue #9 / PR #10)**: Adopted `swarm` as the sole orchestration mechanism for the 5-role factory loop with per-role model pinning, `share` vs. `inherit` workspace isolation, lean 5-worker + `swarm_pane` lifecycle, and mandatory pre-`kill` branch-landing invariants across `GEMINI.md`, `.agents/skills/flick/SKILL.md`, and `docs/factory/LESSONS.md`.
- **v1.0 Initial Build**: 50 open-licensed cards (5 topics × 10), Zod schema + `parseCards`, `localStorage` progress via `useSyncExternalStore`, `FlickLogo`, 3-column floating legends, 3-card physical stack, `motion/react` swipe triage, Light/Dark theme, Vitest + RTL suite.
