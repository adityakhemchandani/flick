# flick

Learning app for software engineering concepts. Cards are generated from open-licensed sources by a multi-agent content pipeline (`extractor -> writer -> fact-checker -> editor`); every card must link back to its source and license.

## Mandatory Factory Dev Loop

- **Default workflow**: Every code, config, or content change in `flick` MUST go through the factory loop in @[.agents/skills/flick/SKILL.md](.agents/skills/flick/SKILL.md) (**[Product →] Builder → Tester → Reviewer → Manager**).
- **Exceptions**: Skip only for read-only Q&A or when the user explicitly says `skip factory`.
- **Backlog & Roadmap**: Active backlog lives in GitHub Issues (`ready-for-builder` label); @[docs/factory/ROADMAP.md](docs/factory/ROADMAP.md) is the high-level horizon & shipped summary.
- **Orchestration & Isolation**: `swarm` is the sole orchestration mechanism (`swarm_pane` overview, no `swarm_monitor`). Discover models via `swarm` (`action: "models", all: true`) and pin per-role models (`Coordinator: Flash`, `Product: Hydrogen`, `Builder: Neon`, `Tester: Flash`, `Reviewer: Hydrogen` for `feat/` or `Flash` for small `fix/` PRs, `Manager: Flash`), using `swarm` `action: "model"` to switch a `waiting` worker on quota/capacity limits.
- **Token-Efficient Execution**:
  - **Queue-first `Product` skip**: `Coordinator` (`Flash`) checks `gh issue list --label ready-for-builder --author adityakhemchandani` first; if an issue is already queued, skip `Product` and start directly at `Builder` (spawn `Product` only when the queue is empty or every 3–5 shipped features for Vision Evolution).
  - **Just-in-time (JIT) spawning**: Spawn workers by stage rather than all 5 upfront; keep only `Builder`, `Tester`, and `Reviewer` `waiting` across the 3-round fix-loop, and spawn `Manager` only after `APPROVE`.
  - **`fix/` fast-path**: Small scoped `fix/` issues skip `Product` and use `Flash` for `Reviewer` (reserving `Hydrogen` for `feat/` PRs and multi-file/architectural changes).
- **Workspaces & Cleanup**: Use `workspace: "share"` for write/test roles (`Builder`, `Tester`, `Manager`) and `workspace: "inherit"` for read-only roles (`Product`, `Reviewer`). **MUST** commit, push to `origin`, and land/merge the PR before `swarm` `action: "kill"` deletes `share` workspaces.
- **Branch discipline**: Never commit directly to `main` (enforced by `.githooks/pre-commit`).
- **No Vercel CLI/MCP deploys from worktrees**: `.vercel/project.json` is tracked in git so `share` worktrees stay linked to `flick` and cannot spawn orphan `swarm-*` Vercel projects. Even so, never run `vercel`, `vercel link`, `vercel deploy`, or Vercel MCP `create_project` / `create_deployment` from a worktree—`Coordinator` must explicitly include `"Do NOT run vercel CLI or Vercel MCP"` in `Builder`, `Tester`, and `Manager` swarm briefs. Merging to `main` via `gh pr merge` triggers Vercel auto-deploy via GitHub.

## Commands

- **Package manager**: `npm` (`package-lock.json`)
- **Dev**: `npm run dev` (`next dev`)
- **Build**: `npm run build` (`next build`)
- **Start**: `npm run start` (`next start`)
- **Typecheck**: `npm run typecheck` (`tsc --noEmit`)
- **Lint**: `npm run lint` (`eslint`)
- **Tests**: `npm run test` (`vitest run`), `npm run test:watch` (`vitest`)

## Key Files

- Manifest & scripts: @[package.json](package.json)
- TypeScript config: @[tsconfig.json](tsconfig.json)
- Next.js & Turbopack config: @[next.config.ts](next.config.ts)
- Vitest config & setup: @[vitest.config.ts](vitest.config.ts), @[vitest.setup.ts](vitest.setup.ts)
- ESLint flat config: @[eslint.config.mjs](eslint.config.mjs)
- Next.js agent rules: @[AGENTS.md](AGENTS.md)
- Card schema & validator: @[src/lib/cards/schema.ts](src/lib/cards/schema.ts)
- Seed cards & topic modules: @[src/data/cards.ts](src/data/cards.ts), `src/data/topics/*.ts`
- Local progress storage: @[src/lib/progress/storage.ts](src/lib/progress/storage.ts)
- Tactile Web Audio SFX & preference storage: `src/lib/sound/*` (`sfx.ts`, `storage.ts`, `index.ts`)
- Design system primitives: `src/components/ui/` (`Button`, `Badge`, `Kbd`, `ProgressBar`, `ExampleBlock`, `SoundToggle`, `ThemeToggle`), @[src/lib/utils.ts](src/lib/utils.ts)
- Stacked swipeable deck UI: @[src/components/ConceptDeck.tsx](src/components/ConceptDeck.tsx), `src/components/deck/*` (`useConceptDeck`, `ActiveStudyCard`, `DeckHeader`, `DeckFiltersSidebar`, `DeckMobileFilters`, `DeckShortcutsSidebar`, `constants`)
- Root layout & home page: @[src/app/layout.tsx](src/app/layout.tsx), @[src/app/page.tsx](src/app/page.tsx)
- Tailwind v4 theme & tokens: @[src/app/globals.css](src/app/globals.css)
- Content pipeline skill: @[.agents/skills/flick-content-pipeline/SKILL.md](.agents/skills/flick-content-pipeline/SKILL.md)
- flick software factory: @[.agents/skills/flick/SKILL.md](.agents/skills/flick/SKILL.md), @[docs/factory/PRODUCT_VISION.md](docs/factory/PRODUCT_VISION.md), @[docs/factory/ROADMAP.md](docs/factory/ROADMAP.md), @[docs/factory/LESSONS.md](docs/factory/LESSONS.md)
- Database / ORM schema & API routes: *Not used in v1 (checked-in seed data + localStorage progress)*

## Repo Conventions & Boundaries

- **Next.js 16 (`16.4.6`)**: `cacheComponents: true` and `partialPrefetching: true` are enabled in @[next.config.ts](next.config.ts). Consult `node_modules/next/dist/docs/` before writing Next.js APIs, and keep the `<!-- BEGIN:nextjs-agent-rules -->` block in @[AGENTS.md](AGENTS.md) intact (`next dev` regenerates it).
- **Styling & Icons**: Tailwind CSS v4 (`4.3.3`) via `@tailwindcss/turbopack` with semantic Light/Dark tokens and `@custom-variant dark` in @[src/app/globals.css](src/app/globals.css); icons via `lucide-react`; animations via `motion/react`.
- **TypeScript & Imports**: `strict: true` with `@/*` mapped to `./src/*` in @[tsconfig.json](tsconfig.json).
- **Attribution & Example invariant**: Every card in @[src/data/cards.ts](src/data/cards.ts) must pass `parseCards()` in @[src/lib/cards/schema.ts](src/lib/cards/schema.ts), include a concrete `example`, and preserve `sourceUrl`, `sourceTitle`, and `license` in UI rendering.
- **Maintainability & Commenting**: Add concise JSDoc comments on exported components, custom hooks, functions, and public types/interfaces in `src/`, plus concise `"why"` inline comments for non-obvious invariants, state transitions, and browser/SSR workarounds (never narrate obvious syntax). Keep components and modules within a ~250–300 line soft cap by extracting cohesive sub-components, constants, and custom hooks.
