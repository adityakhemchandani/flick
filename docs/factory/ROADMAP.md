# flick Factory Roadmap

Managed autonomously by the **Product** and **Manager** agents.

## Next Up (Prioritized by Product)

1. **Quick Search / Command Palette (`Cmd+K` / `/`)**
   - *Why*: With 50+ cards across 5 topics, learners need a fast way to jump to a specific concept (e.g., "MVCC", "CORS", "Deadlocks") without stepping card-by-card.
   - *Scope*: 1 PR, local-first, keyboard-accessible modal/popover.

2. **Session Complete & Review Summary Card**
   - *Why*: When a learner finishes a filtered deck or review queue, show a crisp summary (mastered vs. review count, one-click "Study review queue" or "Reset filter").
   - *Scope*: 1 PR inside `ConceptDeck`.

3. **Lightweight Spaced Repetition (Review Priority)**
   - *Why*: Prioritize `Needs review` and unseen cards ahead of already-mastered cards in the default deck order.
   - *Scope*: 1 PR in `src/lib/progress/` + deck ordering.

## Shipped Log

- **Swarm-Based 5-Role Factory Orchestration (Issue #9 / PR #10)**: Adopted `swarm` as the sole orchestration mechanism for the 5-role factory loop with per-role model pinning, `share` vs. `inherit` workspace isolation, lean 5-worker + `swarm_pane` lifecycle, and mandatory pre-`kill` branch-landing invariants across `GEMINI.md`, `.agents/skills/flick/SKILL.md`, and `docs/factory/LESSONS.md`.
- **v1.0 Initial Build**: 50 open-licensed cards (5 topics × 10), Zod schema + `parseCards`, `localStorage` progress via `useSyncExternalStore`, `FlickLogo`, 3-column floating legends, 3-card physical stack, `motion/react` swipe triage, Light/Dark theme, Vitest + RTL suite.
