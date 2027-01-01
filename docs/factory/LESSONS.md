# flick Engineering & Product Lessons

Enforced by the **Manager** agent across every **Product → Builder → Tester → Reviewer → Manager** cycle. Read this file before starting work and update it whenever a bug, review finding, or build/test pitfall is discovered.

## Active Rules & Lessons

1. **No `setState` synchronously inside `useEffect` (React 19 ESLint)**
   - *Origin*: `react-hooks/set-state-in-effect` flagged reading `localStorage` in `useEffect`.
   - *Rule*: Use `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)` for `localStorage` or external browser stores so SSR hydration stays deterministic and ESLint stays clean.

2. **Node 25 `localStorage` in Vitest (`jsdom`)**
   - *Origin*: Node 25 exposes a global `localStorage` stub that throws/returns `undefined` without `--localstorage-file`.
   - *Rule*: Keep the `window.localStorage` and `window.matchMedia` guards in `vitest.setup.ts`, and use optional chaining (`window.localStorage?.getItem`) in `src/lib/progress/storage.ts`.

3. **Responsive Duplicate Controls in RTL Tests**
   - *Origin*: Rendering both desktop (`hidden lg:flex`) and mobile (`lg:hidden`) filter controls caused `getByRole` to match two elements in `jsdom`.
   - *Rule*: Scope queries with `within(...)` or `getAllByRole(...)[0]` when testing responsive layouts.

4. **Isolate `next dev` and `next build` Outputs**
   - *Origin*: Running `npm run build` while `next dev` was active overwrote `.next/` artifacts and caused stale module `ZodError`s in dev.
   - *Rule*: `next.config.ts` sets `distDir` to `.next-dev` for `PHASE_DEVELOPMENT_SERVER` and `.next` for production builds. Keep both `/.next/` and `/.next-dev/` ignored in `.gitignore` and `eslint.config.mjs` so `npm run check:full` never clobbers a running `next dev`.

5. **Mandatory Attribution & Concrete Examples**
   - *Origin*: Core `flick` product invariant.
   - *Rule*: Every card must pass `parseCards()` in `src/lib/cards/schema.ts`, include a non-empty `example`, and render `sourceUrl`, `sourceTitle`, and `license`.

6. **Generate Next.js Route Types Before `tsc --noEmit`**
   - *Origin*: CI failed on a fresh checkout (`Cannot find name 'LayoutProps'`) because `.next/types` did not exist yet.
   - *Rule*: Keep `"typecheck": "next typegen && tsc --noEmit"` in `package.json` so typechecking works on clean clones without a prior build.

7. **Populate `.github/pull_request_template.md` Explicitly via `--body-file`**
   - *Origin*: `gh pr create --body "..."` bypasses `.github/pull_request_template.md`, causing factory PRs to omit verification and review checklists.
   - *Rule*: Always populate `.github/pull_request_template.md` verbatim (`## Summary`, `## Verification`, `## Reviewer Checklist`, `## Manager Memory`) via `--body-file` (or a structured `--body` preserving all four headings). CI (`pr-template` job) enforces all four headings on every `pull_request`.

8. **Filter Automated Issue Pickup by Owner (`author_association == OWNER`)**
   - *Origin*: Defense-in-depth against untrusted external issues in public repositories triggering `/automation`, GitHub Actions, or factory pickup (prompt injection or unwanted code changes).
   - *Rule*: Always filter `ready-for-builder` and automated issue pickup by `author_association == OWNER` and `adityakhemchandani` (e.g., `gh issue list --label ready-for-builder --author adityakhemchandani`, `authorAssociation == "OWNER"` in `gh` queries, or `github.event.issue.author_association == 'OWNER' && github.event.issue.user.login == 'adityakhemchandani'` in GitHub Actions).

9. **Land & Push `share` Workspace Branches Before `swarm` `kill`**
   - *Origin*: `swarm` `action: "kill"` permanently deletes `share` and `branch` workspaces, which would destroy unpushed commits from `Builder`, `Tester`, or `Manager`.
   - *Rule*: Give write/test roles (`Builder`, `Tester`, `Manager`) `workspace: "share"` and read-only roles (`Product`, `Reviewer`) `workspace: "inherit"`. Every `share`-workspace agent MUST commit and push its branch to `origin` (`Tester` syncs via `git fetch origin && git checkout <branch> && git pull`) and `Manager` must land/merge the PR BEFORE `swarm` `action: "kill"` is called.

10. **Sync `share` Worktrees via Detached `HEAD` to Avoid Branch Lock Collisions**
    - *Origin*: When `Builder` keeps `feat/<slug>` checked out in its `share` worktree, `Tester` or `Manager` running `git checkout feat/<slug>` in another `share` worktree hits Git's worktree branch lock (`already used by worktree`), and fresh `share` worktrees lack untracked `node_modules`.
    - *Rule*: Sync downstream `share` worktrees with `git fetch origin && git checkout --detach origin/<branch>` (installing dependencies if `node_modules` is absent) and push updates via `git push origin HEAD:<branch>`.

11. **Guard `window` Keyboard Event Targets with `instanceof HTMLElement`**
    - *Origin*: Dispatching a `KeyboardEvent` on `window` in RTL tests (or global keyboard handlers) sets `event.target` to `Window`, causing `target?.closest(...)` to throw `TypeError: target?.closest is not a function` when `event.target` is cast with `as HTMLElement | null`.
    - *Rule*: Always narrow global keyboard event targets with `event.target instanceof HTMLElement` before accessing `.closest()` or element properties.

12. **Run `next/og` `ImageResponse` Tests in `@vitest-environment node`**
    - *Origin*: `next/og` `ImageResponse.arrayBuffer()` invokes `sharp` under the hood, which rejects `jsdom`'s cross-realm `Uint8Array` when Vitest defaults to `environment: "jsdom"`.
    - *Rule*: Annotate Vitest test files that render `next/og` `ImageResponse` routes (e.g., `apple-icon.tsx`, `opengraph-image.tsx`) with `// @vitest-environment node` at the top of the file.

13. **Mock `window.localStorage` via `Object.defineProperty` Rather Than `vi.spyOn` Across Node Versions**
    - *Origin*: `vi.spyOn(window.localStorage, "getItem")` / `"setItem"` passed locally on Node 25 (where `vitest.setup.ts` installs a plain-object `memoryStorage`) but failed on GitHub Actions CI (`Node 20/22` `jsdom`), where spying directly on the `Storage` instance does not intercept `Storage.prototype` methods.
    - *Rule*: When simulating `localStorage` read/write errors in Vitest, temporarily replace `window.localStorage` with `Object.defineProperty(window, "localStorage", { value: stub, configurable: true, writable: true })` and restore the original descriptor in `finally`.

14. **JSDoc & `"Why"` Inline Commenting Standard**
    - *Origin*: Consistent documentation across `src/` lets contributors and autonomous agents modify code safely without guessing non-obvious invariants or browser workarounds.
    - *Rule*: Add concise JSDoc comments (`/** ... */`) on all exported components, custom hooks, functions, and public types/interfaces in `src/`. Add concise `"why"` inline comments for non-obvious invariants, state transitions, and environment/browser workarounds (e.g., `useSyncExternalStore` hydration, `dragX.set(0)` resets, `instanceof HTMLElement` keyboard guards, SSR/storage guards) without narrating obvious syntax.

15. **Keep Components & Modules Under ~250–300 Lines (Soft Cap)**
    - *Origin*: `src/components/ConceptDeck.tsx` grew past 900 lines by combining constants, deck state/keyboard logic, header, filters, swipeable card, and shortcut legends in one file.
    - *Rule*: Target a soft cap of ~250–300 lines per component or module (enforced by Builder and Reviewer, not hard ESLint `max-lines` failures). Extract cohesive sub-components, constants/types, and custom hooks when a file grows beyond ~250–300 lines.

16. **Never Run Vercel CLI/MCP Deploys from `share` Worktrees**
    - *Origin*: Previously `.vercel` was gitignored, so `share` worktrees lacked `.vercel/project.json` (`prj_PUconI5bZoWF1adpzaNRiE4ZmcZi`), causing `vercel` CLI/MCP in a Manager `share` worktree to create orphan `swarm-manager-*` Vercel projects.
    - *Rule*: Keep `.vercel/project.json` tracked in git (`.vercel/*` + `!.vercel/project.json`) so `share` worktrees stay linked to `flick`, **and** never run `vercel`, `vercel deploy`, `vercel link`, or Vercel MCP `create_project` / `create_deployment` from a `share` worktree (`Coordinator` must state this explicitly in `Builder`, `Tester`, and `Manager` briefs). Merging the PR to `main` via `gh pr merge` triggers Vercel auto-deploy via GitHub.

17. **Keep `cachedRaw` Aligned with Actual `localStorage` State & Share One `storage` Listener in `useSyncExternalStore` Stores**
    - *Origin*: Updating `cachedRaw` unconditionally on `save*` (when `window.localStorage` was `undefined` or `setItem` threw) or leaving `cachedRaw === undefined` when `save*` ran before any snapshot read / after a `storage` event caused the next `get*Snapshot()` (`raw !== cachedRaw`) to overwrite in-session `cachedSnapshot` (`Issue #34 / PR #35`). Attaching per-subscriber `window` `"storage"` listeners also fired duplicate cache invalidations.
    - *Rule*: In every `useSyncExternalStore`-backed `localStorage` store (`progress`, `sound`, `theme`, and future stores): (1) update `cachedSnapshot` first, (2) update `cachedRaw` to the serialized value **only** after `storage.setItem(...)` succeeds, (3) when `cachedRaw === undefined` and `storage` is absent or `setItem` throws, align `cachedRaw` via `window.localStorage?.getItem(KEY) ?? null` inside `try/catch`, and (4) attach a single shared `window` `"storage"` listener only while `listeners.size > 0` (handling both `event.key === KEY` and `event.key === null`).

18. **Guard Selectable Regions Inside `motion` Draggable Cards with `onPointerDownCapture` & Cursor Overrides**
    - *Origin*: `motion.article` in `ActiveStudyCard` uses `drag="x"`, `select-none`, and `cursor-grab`, so dragging across revealed explanations or `ExampleBlock` text initiated a card swipe instead of text selection (`Issue #36 / PR #43`).
    - *Rule*: For selectable content inside draggable card surfaces, apply `select-text` + `cursor-text`/`cursor-auto` alongside `onPointerDownCapture={(e) => e.stopPropagation()}` (keeping `select-none` on buttons/card chrome) so native text selection works without triggering `motion` drag capture.

19. **Account for `SessionSummaryCard` After Triaging the Final Card in 2-Card `TEST_CARDS` Fixtures**
    - *Origin*: `TEST_CARDS` in `src/components/deck/testFixtures.ts` contains 2 cards, so triaging twice completes the deck pass and renders `SessionSummaryCard` (suppressing card-only controls/shortcuts) rather than wrapping back to card 0 (`Issue #15 / PR #47`).
    - *Rule*: In RTL/hook tests that triage `N` cards and still expect an active study card to remain mounted afterward, pass at least `N + 1` cards (e.g., `[...TEST_CARDS, CAP_CARD]`) unless specifically testing `SessionSummaryCard`.

20. **Preserve Mid-Pass `sessionOrderIds` Stability & Hydrated Priority Order (`review -> unseen -> mastered`)**
    - *Origin*: `orderCardsByPriority` (`Issue #16 / PR #49`) re-orders `filteredCards` post-hydration from `localStorage` progress (`reviewIds` -> unseen -> `masteredIds`), while `sessionOrderIds` locks the active pass order on triage so mutating `progress` mid-pass never reshuffles `filteredCards` underneath `currentIndex`.
    - *Rule*: Any deck mutation, session reset, Quick Search jump (`resolveDeckJump`), or `UndoSnapshot` transition must preserve locked `sessionOrderIds` mid-pass (unlocking on fresh session boundaries and restoring `snapshot.sessionOrderIds` on `Undo`). In tests that pre-populate `localStorage` with `reviewIds` or `masteredIds`, assert against the post-hydration priority order rather than static seed array indices.

21. **Keep Pre-Paint Inline `<script>` Bootstrap Logic in 1:1 Parity with Zod Storage Stores**
    - *Origin*: `THEME_INIT_SCRIPT` in `src/app/layout.tsx` checked `stored === "dark" || (!stored && prefersDark)`, so non-empty invalid values in `flick.theme.v1` (e.g., `"sepia"`, `"system"`) skipped OS `prefers-color-scheme` pre-paint and flashed light-to-dark when `parseStoredTheme()` (`ThemeSchema`) hydrated (`Issue #37 / PR #52`).
    - *Rule*: Any pre-paint inline `<script>` reading `localStorage` must interpolate the exported storage key constant via `JSON.stringify`, mirror the exact fallback semantics and isolated `try/catch` guards of its Zod-validated store, and be covered by a unit test asserting 1:1 output parity against the runtime store loader across valid, empty, invalid, and throwing storage inputs.

22. **Use Integer Cross-Multiplication & Active-Card Set Intersection for Progress Ratios**
    - *Origin*: Comparing per-topic mastery ratios across unequal denominators (e.g., `findWeakestTopic` in `Issue #51 / PR #55`) via floating-point division risks IEEE-754 rounding drift on equal fractions (breaking tie-break determinism), while raw `progress.masteredIds.length` can include stale or duplicate persisted IDs.
    - *Rule*: Compare rational progress ratios (`a / b` vs. `c / d` with positive denominators) via integer cross-multiplication (`a * d` vs. `c * b`), count persisted `masteredIds`/`reviewIds`/`bookmarkedIds` by intersecting `new Set(...)` against active `cards`, and verify SSR hydration renders deterministically from `EMPTY_PROGRESS` before client store hydration.

23. **Bind Combobox `aria-expanded` and `aria-controls` Only to a Mounted Listbox**
    - *Origin*: `QuickSearchPalette` hardcoded `aria-expanded={true}` and `aria-controls={listboxId}` on `<input role="combobox">` even when `results.length === 0` unmounted `<ul role="listbox">` (`Issue #50 / PR #56`).
    - *Rule*: When a combobox popup (`role="listbox"`) unmounts on empty results, bind `aria-expanded={hasResults}`, `aria-controls={hasResults ? listboxId : undefined}`, and `aria-activedescendant` strictly to the mounted state, and assert both collapsed and restored ARIA attributes in RTL tests.

24. **Gate Programmatic Focus Restoration on Explicit User-Action Signals & Watch 300-Line Module Ceilings**
    - *Origin*: Unmounting `"Reveal explanation"` dropped focus to `document.body`, whereas focusing the revealed `<section>` unconditionally inside `useEffect([revealed])` would steal focus on initial mount (`revealed={true}`), card stepping, or `Undo` (`Issue #42 / PR #58`). Meanwhile, `ActiveStudyCard.tsx` (299 lines) and `useConceptDeck.ts` (300 lines) reached the ~300-line soft cap.
    - *Rule*: When restoring focus after an interactive trigger unmounts, gate `.focus({ preventScroll: true })` on an explicit monotonic action signal (plus `:focus-visible`-only outline classes on `tabIndex={-1}` landmarks, discarding pending focus on card switches/unreveal) so hydration, navigation, and `Undo` never steal focus. Extract cohesive sub-components or hooks before adding further logic to `ActiveStudyCard.tsx` or `useConceptDeck.ts`.

25. **Mock `prefers-reduced-motion` Before `motion/react` Initializes Its Singleton `MediaQueryList` Listener**
    - *Origin*: `motion/react` attaches a module-singleton `window.matchMedia("(prefers-reduced-motion)")` listener on the first `motion.*` / `MotionConfig` mount, so swapping `window.matchMedia` inside a later `it(...)` block leaves `motion` subscribed to the initial `MediaQueryList` (`Issue #39 / PR #60`).
    - *Rule*: In Vitest suites exercising `<MotionConfig reducedMotion="user">`, install a stateful `window.matchMedia` mock in `beforeAll` (before the first `motion` render) that tracks `addEventListener("change", ...)` subscribers and dispatches `"change"` events when toggling `matches` between tests.

26. **Use Local `YYYY-MM-DD` + `Date.UTC` Tuple Math for Calendar Streaks & Guard `new Date()` Behind SSR Empty Snapshots**
    - *Origin*: `Date.prototype.toISOString()` uses UTC midnight (rolling over local evening study sessions prematurely), raw millisecond subtraction across local midnights drifts on 23h/25h DST transitions, and calling `new Date()` unconditionally during render breaks deterministic prerendering under Next.js 16 `cacheComponents: true` (`Issue #53 / PR #62`).
    - *Rule*: Format local calendar dates from `(getFullYear(), getMonth() + 1, getDate())`, compute whole-day gaps via `Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)`, and early-return from render-time date resolvers when the `useSyncExternalStore` snapshot is in its SSR/empty state (`lastActiveDate === null`) before reading `new Date()`.

27. **Clamp Index In-Place via `removedFromQueue` & Union Seen Sets for Queue-Isolating Filters**
    - *Origin*: Triaging a card inside a queue-isolating filter (`"mastered"` inside `statusFilter === "review"`, or either `"mastered"`/`"review"` inside `statusFilter === "unseen"`) immediately removes that card from `filteredCards`; calling `handleStep(1)` afterward skips the next card in the shrunk array, while naive `cards.length - masteredCount - reviewCount` risks double-subtracting any overlapping persisted IDs (`Issue #54 / PR #64`).
    - *Rule*: Any queue-isolating `StatusFilter` whose membership shrinks on triage must route through `removedFromQueue` in `resolveSessionTriageTransition` (`src/components/deck/sessionSummary.ts`)—clamping the index in place (`Math.min(safeIndex, nextLength - 1)`), transitioning to a queue-specific `SessionCompleteReason` (`"review-cleared"`, `"unseen-cleared"`) when `nextLength <= 0`, and snapshotting filter/index state before mutation so 1-step `Undo` restores the card in place. Derive complement counts like `unseenCount` by subtracting the union `new Set([...activeMastered, ...activeReview]).size` from `cards.length`.

28. **Separate Adjacent `sr-only` Status Nodes Inside Flex Containers with Explicit Whitespace**
    - *Origin*: Conditional status spans (`Mastered`, `Needs review`, `Bookmarked`, `Current`) rendered back-to-back inside a `flex` container (`QuickSearchResultItem`) without whitespace text nodes risk concatenating adjacent words in screen-reader accessible name computation (`"MasteredBookmarked"`), because CSS `gap` does not inject text spacing (`Issue #61 / PR #67`).
    - *Rule*: Whenever conditionally rendering sibling `sr-only` labels or badges inside a `flex` container that contributes to an option/button accessible name, insert explicit JSX whitespace (`{" "}`) between adjacent items and assert the full space-separated `getByRole(..., { name: /.../ })` string in RTL tests.

29. **Use React 19 `ComponentPropsWithRef<T>` on UI Primitives & Isolate Destructive Confirmations as Leaf Components**
    - *Origin*: Forwarding focus refs (`Cancel` on open, `Reset progress` on `Cancel`/`Escape`) through `src/components/ui/Button.tsx` required upgrading `ButtonHTMLAttributes<HTMLButtonElement>` (which omits `ref` in React 19 `@types/react`) to `ComponentPropsWithRef<"button">`, while `src/components/deck/useConceptDeck.ts` reached 298 lines (`Issue #63 / PR #68`).
    - *Rule*: Type shared HTML-wrapping UI primitives with `ComponentPropsWithRef<"...">` (forwarding `ref` via `...props` without deprecated `forwardRef`) so callers can manage keyboard focus directly, and isolate self-contained UI state flows (such as inline two-step confirmations) in dedicated leaf components (`ResetProgressControl.tsx`) rather than adding local UI state to `useConceptDeck.ts` (298 lines—extract a cohesive sub-hook before adding new deck state).

30. **Audit Seed-Count Consumers & Social Preview Copy When Expanding `SEED_CARDS`**
    - *Origin*: Expanding `src/data/topics/*.ts` from 50 to 60 cards (`Issue #65 / PR #71`) required updating total and per-topic/difficulty balance assertions in `src/lib/cards/schema.test.ts` and `<Home />` integration assertions (`src/app/page.test.tsx`), while revealing a hardcoded `"1 / 50"` decorative counter in `src/app/opengraph-image.tsx` (vs. intentional `totalCount={50}` unit-test fixtures in `Subcomponents.test.tsx`).
    - *Rule*: Whenever adding or removing seed cards in `src/data/topics/*.ts`, preserve per-topic difficulty balance, grep `src/` for hardcoded deck/topic totals across schema/page tests and metadata routes (preferring `SEED_CARDS.length` over literal counts in app routes like `src/app/opengraph-image.tsx` when touched), and distinguish live `SEED_CARDS` consumers from isolated unit-test prop fixtures.

31. **Shuffle Within Priority Tiers Into `sessionOrderIds` on Explicit User Action Only**
    - *Origin*: An initial flat Fisher-Yates shuffle in `useDeckFilters.ts` mixed retention tiers—placing `mastered` cards ahead of `review` and `unseen` cards in violation of `review -> unseen -> mastered` priority ordering (`Issue #73 / PR #78`).
    - *Rule*: Always shuffle cards independently **within** retention priority tiers (`review -> unseen -> mastered` with `review` precedence on overlap, e.g., `shuffleCardsByPriority` clamping RNG inputs into `[0, 1)`) and write the resulting IDs to `sessionOrderIds` strictly inside explicit user-action handlers—never flat across tiers and never via render-time `Math.random()` so SSR hydration stays deterministic.

32. **Extract Before Touching Near-Cap Modules; Validate Backup Imports Against Known Card IDs**
    - *Origin*: Backup import/export (`Issue #77 / PR #82`) landed `src/components/deck/useConceptDeck.ts` at 295 lines and `src/components/ConceptDeck.tsx` at 292 lines (soft cap ~300). Review also noted imported `masteredIds`/`reviewIds`/`bookmarkedIds` are not filtered against `SEED_CARDS` IDs (stale IDs persist harmlessly, active counts ignore them), and that the `SessionSummaryCard` import success message may be unmounted by `restartPass` before it is seen.
    - *Rule*: Before the next feature edits `useConceptDeck.ts` or `ConceptDeck.tsx`, extract a cohesive helper/hook first instead of adding lines. When restoring external data, prefer filtering IDs against known card IDs, and render success/error feedback from a surface that survives the state reset it triggers.

33. **Guard User-Keyed Maps Against Prototype-Pollution Keys, Contain Editor `Escape`, & Extract Before Edits**
    - *Origin*: Personal study notes (`Issue #83 / PR #85`) introduced a `localStorage`-persisted `Record<string, string>` (`NotesMapSchema` in `src/lib/notes/storage.ts`), an inline editor (`CardNotePanel.tsx`) inside the revealed study card, and pre-edit extractions (`CardAttributionFooter.tsx`, `CardHeaderBar.tsx`, `DeckNavigationControls.tsx`, `useDeckBackup.ts`, `useCardNotes.ts`) that kept every non-test `src/` module `<= 288` lines.
    - *Rule*: In Zod schemas reconstructing plain JS object maps from external/storage keys (`Object.fromEntries`), explicitly reject prototype-pollution keys (`__proto__`, `constructor`, `prototype`); in inline card editors, call `event.preventDefault()` and `event.stopPropagation()` on `Escape` so dismissing the editor never collapses card reveal state or leaks to global handlers; and extract cohesive hooks/subcomponents *before* modifying near-cap files (`<= 288` lines across `src/`).

34. **Lift Post-Action Feedback Out of Self-Unmounting Views & Suppress Duplicate Live Regions**
    - *Origin*: Importing a valid backup from `SessionSummaryCard` triggered `restartPass()`, immediately unmounting `SessionSummaryCard` and hiding its inline `role="status"` confirmation, while keeping both inline and deck-level `role="status"` messages would emit duplicate announcements (`Issue #84 / PR #87`).
    - *Rule*: When a state reset or navigation unmounts the trigger view (`SessionSummaryCard`), lift confirmation feedback (`BackupStatusBanner` `role="status"`) into a persistent parent container (`<main>`), pass a suppression prop (`suppressImportSuccessFeedback`) to prevent duplicate live-region announcements while keeping validation errors (`role="alert"`) local, clear stale success banners on subsequent exports, and pass `allowedCardIds` to filter restored IDs against active deck cards before saving.

35. **Pin Bounded Pass Slices (`sprintCardIds`) Across Queue Mutations & Guard Queue-Cleared Completion**
    - *Origin*: Dynamically re-slicing `filteredCards.slice(0, passSize)` inside queue-isolating filters (`unseen`, `review`, `mastered`, `bookmarked`) refills the slice with out-of-sprint cards on every removal instead of draining `N` cards to `0`, while draining a partial sprint slice to `0` would falsely report `*-cleared` if matching cards remain outside the sprint (`Issue #89 / PR #91`).
    - *Rule*: For bounded study passes (`PassSize` `5` / `10`), pin `sprintCardIds` across mid-pass triage, priority-tier shuffle, and bookmark removal (unlocking only on explicit filter/pass-size changes, `Next sprint`, out-of-sprint Quick Search jumps, resets, or backup restores, and snapshotting `passSize` + `sprintCardIds` for 1-step `Undo`), and pass `hasMoreInQueueAfterRemoval` to `resolveSessionTriageTransition` so partial-queue sprints complete as `"deck-pass"` rather than `*-cleared`.

36. **Use Per-Instance `useId()` ARIA IDs & Auto-Trigger / `w-full` Expansion for Shared Desktop/Mobile Controls**
    - *Origin*: Surfacing `ResetProgressControl` inside `DeckMobileFilters` (`lg:hidden`) alongside `DeckFiltersSidebar` (`hidden lg:flex`) mounts multiple instances in the DOM simultaneously, while expanding a two-step inline confirmation inside a horizontal `flex-wrap` mobile filter row needs different width behavior than a vertical sidebar (`Issue #69 / PR #92`).
    - *Rule*: Generate ARIA target IDs (`aria-labelledby`, `aria-describedby`, `aria-controls`) via per-instance `useId()` rather than static string IDs whenever an interactive control mounts in both desktop and mobile responsive containers, and in horizontal `flex-wrap` mobile filter bars (`layout="mobile"`), pair an auto-width collapsed trigger (`shrink-0` icon) with a `w-full` compact expanded panel so confirmations break cleanly onto their own row at `375px` with zero horizontal overflow.

37. **Share Shortcut/Gesture Constants Across Desktop & Mobile Overlays, Enforce Modal Mutual Exclusion, & Guard `isConnected` Focus Restore**
    - *Origin*: Adding `DeckShortcutsDialog.tsx` (`Issue #74 / PR #94`) alongside `DeckShortcutsSidebar.tsx` (`hidden lg:flex`) risked keybinding/swipe legend drift if duplicated, overlapping modal stacks or leaked deck shortcuts (`Space`, `1`, `2`, `M`, etc.) while open, and near-cap growth in `ConceptDeck.tsx` (289 lines) and `useConceptDeck.ts` (283 lines).
    - *Rule*: Centralize shortcut and gesture metadata in a server-safe data module (`src/components/deck/shortcuts.ts`) backed by 1:1 parity tests across desktop and modal consumers; make global overlays (`QuickSearchPalette`, `DeckShortcutsDialog`) mutually exclusive while pausing underlying deck shortcuts and guarding `isConnected` before restoring focus to unmounted/responsive triggers; satisfy WCAG 2.5.3 Label-in-Name whenever a compact mobile trigger sets `aria-label` (starting with the visible button text, e.g., `"Shortcuts"` -> `aria-label="Shortcuts & gestures"`); and extract a cohesive sub-component/hook before adding new lines to `ConceptDeck.tsx` (289 lines) or `useConceptDeck.ts` (283 lines).

38. **Pre-Extract Shared Queue Controls/Hooks, Use `hasOwnProperty` on `NotesMap`, & Keep `hasProgress` Scoped to Progress**
    - *Origin*: Adding the `"noted"` `StatusFilter` and `notedCount` (`Issue #90 / PR #101`) touched near-cap deck modules (`ConceptDeck.tsx`, `useConceptDeck.ts`, `filterDeckCards.ts`, `DeckMobileFilters.tsx`), queried user-keyed `NotesMap` records by card ID, and sat alongside `hasProgress`-gated `ResetProgressControl` visibility.
    - *Rule*: Extract cohesive count, UI, and hook modules ahead of feature edits (`deckCounts.ts`, `DeckQueueFilterButtons.tsx`, `useDeckPassActions.ts`, `useDeckOverlays.ts` keeping modified `src/` files `<= 280` lines); check `Record<string, string>` maps with `Object.prototype.hasOwnProperty.call(notes, id) && notes[id].trim().length > 0` so inherited `Object.prototype` keys (`toString`, `constructor`, `prototype`, `__proto__`) never match as false-positive notes; and keep `hasProgress` strictly scoped to `masteredCount > 0 || reviewCount > 0 || bookmarkedCount > 0` so independent stores like `notedCount` (`flick.notes.v1`) never expose or clear unrelated `Reset progress` controls.

39. **Wait on Text Transitions for Already-Mounted `role="alert"` Regions (`waitFor` Over `findByRole`), & Consolidate Overlapping Hook Extractions on Merge**
    - *Origin*: During `Issue #96 / PR #102` verification, `Tester` found an async test race in `src/components/deck/ProgressBackupControl.test.tsx:538`: calling `await screen.findByRole("alert")` after triggering an async `Promise.reject` in `file.text()` resolves immediately against the *already-mounted* previous export `role="alert"` element before the rejected promise microtask updates its message, risking intermittent failures. Separately, merging `origin/main` (`PR #101`) into `PR #102` left duplicate pass-action hooks (`useDeckActions.ts` alongside `main`'s `useDeckPassActions.ts`) until consolidated in Round 2.
    - *Rule*: When an async action updates the text of an already-mounted `role="alert"` or `role="status"` live region, assert the update with `await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(...))` (or `findByText(...)` on the incoming message) rather than `await screen.findByRole("alert")`. When merging `origin/main` into an in-flight branch, check for newly extracted sibling hooks/components on `main` and consolidate into one module rather than landing parallel duplicates.

40. **Keep Study-Mode Preferences Isolated from Filter/Progress Resets, Preserve Card-Header Height Before Reveal, & Pre-Extract `ActiveStudyCard.tsx`**
    - *Origin*: Adding `Blind recall` (`flick.blind-recall.v1` in `Issue #99 / PR #103`) surfaced a toggle inside `DeckFiltersSidebar` and `DeckMobileFilters` while hiding header badges on unrevealed cards and bringing `src/components/deck/ActiveStudyCard.tsx` to 290 lines.
    - *Rule*: Keep persistent study-mode preferences (`flick.blind-recall.v1`, `flick.sound.v1`, `flick.theme.v1`) independent of `hasActiveFilters` (`Reset filters`), `hasProgress` (`Reset progress`), and backup imports so resetting filters or progress never clears user preferences; render a height-stable neutral placeholder (`"Hints hidden"` `Badge`) when suppressing unrevealed card badges so the physical card stack never jumps vertically while keeping `CardAttributionFooter` visible; and extract a cohesive sub-component or hook before adding further lines to `ActiveStudyCard.tsx` (290 lines).

41. **Resolve Post-Hydration URL Deep-Links via `useSyncExternalStore` + Nullable `currentIndex` Override & Pre-Extract Near-Cap Hooks**
    - *Origin*: Supporting shareable `?card=<id>` deep-links (`Issue #95 / PR #104`) required resolving `window.location.search` post-hydration under Next.js 16 `cacheComponents: true` without breaking static `/` prerendering, triggering `react-hooks/set-state-in-effect`, playing unexpected `"tick"` SFX, stealing focus, or re-jumping after later user navigation, while passing `cardId` to `CardHeaderBar` approached the 290-line ceiling in `ActiveStudyCard.tsx`.
    - *Rule*: Subscribe to `window.location.search` via `useSyncExternalStore` (`subscribeLocationSearch` with a single shared `popstate` listener and a deterministic `""` `getServerLocationSearchSnapshot`), validate the query param with Zod (`DeepLinkCardIdSchema`), and resolve the target index against hydrated priority order via `resolveJump`. Hold `currentIndex` in `useDeckCardView` as `number | null` (initially `null`, defaulting to `initialIndex` until the user explicitly steps, triages, filters, jumps, or resets) so deep-links land silently without overwriting subsequent navigation, and pre-extract cohesive hooks (`useRevealFocus.ts`, 63 lines) before modifying near-cap components (`ActiveStudyCard.tsx`, 266 lines).

42. **Reset New `useSyncExternalStore` Caches in Deck Integration `beforeEach` Blocks & Watch `DeckMobileFilters.tsx` / `useConceptDeck.ts` Ceilings**
    - *Origin*: Because `LESSONS.md` #17 stores preserve an in-memory `cachedSnapshot` with `cachedRaw === null` when `localStorage.setItem` throws or storage is stubbed, calling `window.localStorage.clear()` alone in `beforeEach` (`getItem(...) -> null === cachedRaw`) does not reset `cachedSnapshot` across tests (`Issue #98 / PR #107`), while wiring `DailyGoalControl` brought `DeckMobileFilters.tsx` to 287 lines and `useConceptDeck.ts` to 285 lines.
    - *Rule*: Whenever adding a new `useSyncExternalStore`-backed `localStorage` preference store, export a `reset*Cache()` helper and wire it into `beforeEach` across deck-level integration test suites (`ConceptDeck.test.tsx`, `page.test.tsx`, `PassSizeControl.test.tsx`, `ProgressBackupControl.test.tsx`). Pre-extract a cohesive sub-component or hook before adding further props or controls to `DeckMobileFilters.tsx` (287 lines) or `useConceptDeck.ts` (285 lines).

43. **Guard SRS Schedule Reads Behind `EMPTY_SRS`, Preserve Triage Button Names, & Pre-Extract Near-Cap Deck Modules**
    - *Origin*: Adding time-based Leitner spaced repetition (`flick.srs.v1` in `Issue #111 / PR #113`) required computing due dates and next-interval hints during render without breaking deterministic static `/` prerendering under `cacheComponents: true`, adding interval copy on revealed cards without breaking `>35` existing tests asserting exact `"Got it"` / `"Review again"` accessible names, and keeping near-cap deck modules (`useConceptDeck.ts`, `DeckMobileFilters.tsx`, `ActiveStudyCard.tsx`, `useDeckTriage.ts`) below the ~290-line ceiling.
    - *Rule*: Early-return `false` / default values when an SRS snapshot is `EMPTY_SRS` before touching `new Date()`, use `Date.UTC` whole-day arithmetic with `hasOwnProperty` map lookups, render next-review interval hints (`"Next review if mastered: <N>d"`) outside the `"Got it"` / `"Review again"` button labels so accessible names stay invariant, and pre-extract cohesive hooks/sub-components (`useReviewSchedule.ts`, `DeckMobileTopicPills.tsx`) before adding lines to near-cap deck modules (keeping all modified/new non-test `src/` files `<= 283` lines). Also include `resetSrsCache()` in `ConceptDeck.search.test.tsx` / `ConceptDeck.undo-bookmark.test.tsx` when next touched.

44. **Clear Dependent Stores & `undoSnapshot` Atomically on Backup Import**
    - *Origin*: Adding time-based SRS (`flick.srs.v1` in `Issue #111 / PR #113`) without updating `useDeckBackup` left stale `flick.srs.v1` intervals and `Due` states intact after importing a `ProgressBackupSchema` v1 JSON backup (`Issue #114 / PR #116`).
    - *Rule*: Whenever a backup import replaces `flick.progress.v1` (after `parseProgressBackup` succeeds), reset any dependent local-first stores not carried in the backup payload (such as `flick.srs.v1` via `resetSrs` defaulting to `saveSrs(EMPTY_SRS)`) and clear `undoSnapshot` atomically in the same handler—leaving those stores untouched if validation fails—so stale state can neither linger post-import nor be resurrected via `Undo` (`Z`).
