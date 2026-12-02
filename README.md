# flick

**flick** is a local-first learning app for software engineering concepts. Swipe through bite-sized, open-licensed concept cards across backend APIs, data storage, distributed systems, frontend web, and concurrency—every card backed by a verified `https://` source and explicit license attribution.

flick is also an autonomous multi-agent showcase: its cards are produced by a **4-stage content pipeline**, and the application itself is evolved and maintained by a **5-role software factory**.

---

## Features

- **50+ Open-Licensed Concept Cards** across 5 core topics (`backend-apis`, `data-storage`, `distributed-systems`, `frontend-web`, `concurrency-runtime`) and 3 difficulty levels (`beginner`, `intermediate`, `advanced`).
- **Tactile Card Stack & Swipe Triage**: 3-card physical stack powered by `motion/react`—swipe right to mark **Mastered**, swipe left for **Needs review**, or use buttons and keyboard shortcuts.
- **Multi-Axis Filtering**: Filter by topic, difficulty, and study status (`All`, `Unseen`, `Needs review`, `Mastered`, `Bookmarked`).
- **Context-Preserving Undo**: One-step undo (`Z`) restores your previous card, progress state, and active filters.
- **Local-First Progress**: Study state (`masteredIds`, `reviewIds`, `bookmarkedIds`) persists in `localStorage` (`flick.progress.v1`) via `useSyncExternalStore` with Zod schema validation.
- **Light & Dark Mode**: Accessible UI with semantic HTML, keyboard navigation, and theme switching.
- **Strict Source Attribution**: Every card links directly to its original `sourceUrl`, `sourceTitle`, and `license`.

---

## Keyboard Shortcuts

| Key | Action |
| :--- | :--- |
| `Space` | Reveal card explanation & example |
| `←` / `→` | Previous / next card |
| `1` | Mark as **Needs review** *(when revealed)* |
| `2` | Mark as **Mastered** *(when revealed)* |
| `B` | Toggle bookmark |
| `Z` | Undo last triage action |

---

## Tech Stack

- **Framework**: [Next.js 16](https://nextjs.org/) (App Router, `cacheComponents`, Turbopack)
- **UI & Animation**: React 19, Tailwind CSS v4, [Motion](https://motion.dev/), Lucide Icons
- **Validation**: [Zod v4](https://zod.dev/) (card schemas & `localStorage` state)
- **Testing & Quality**: Vitest, React Testing Library, TypeScript (`strict`), ESLint

---

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Local Development

```bash
# Install dependencies (also configures .githooks)
npm install

# Start the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Verification Commands

| Command | Description |
| :--- | :--- |
| `npm run typecheck` | Run Next.js typegen and `tsc --noEmit` |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest unit & RTL tests |
| `npm run check` | Run `typecheck`, `lint`, and `test` |
| `npm run check:full` | Run `check` followed by production `next build` |

---

## Multi-Agent Architecture

flick is powered by two distinct multi-agent workflows:

### 1. 4-Stage Content Pipeline

Concept cards in [`src/data/topics/`](src/data/topics) are generated and verified from open-licensed documentation using a 4-stage pipeline, then validated at runtime by `parseCards` in [`src/lib/cards/schema.ts`](src/lib/cards/schema.ts):

```mermaid
flowchart LR
    E[Extractor<br/>Source & license] --> W[Writer<br/>Prompt, explanation & example]
    W --> F[Fact-Checker<br/>Verify against source]
    F --> Ed[Editor<br/>Tone, brevity & schema]
    Ed --> Z[(Zod parseCards<br/>Unique IDs & HTTPS URL)]
```

See [`.agents/skills/flick-content-pipeline/SKILL.md`](.agents/skills/flick-content-pipeline/SKILL.md) for the full content pipeline specification.

### 2. 5-Role Software Factory

Code, configuration, and content changes flow through an autonomous 5-role `swarm` loop with isolated workspaces (`share` for authors/testers/managers, `inherit` read-only for Product & Reviewer) and an automated fix-loop (up to 3 rounds):

```mermaid
flowchart LR
    P[Product<br/>Audit & spec issue] --> B[Builder<br/>Branch, code & PR]
    B --> T[Tester<br/>Tests & check:full]
    T -->|Fail| B
    T -->|Pass| R[Reviewer<br/>Read-only PR review]
    R -->|Changes requested| B
    R -->|Approve| M[Manager<br/>ROADMAP, LESSONS & merge]
```

For full factory rules, model pinning, and backlog management, see:
- [`GEMINI.md`](GEMINI.md) — Mandatory factory dev loop & repo conventions
- [`docs/factory/PRODUCT_VISION.md`](docs/factory/PRODUCT_VISION.md) — Core principles & strategic horizon
- [`docs/factory/ROADMAP.md`](docs/factory/ROADMAP.md) — Prioritized backlog & shipped log
- [`docs/factory/LESSONS.md`](docs/factory/LESSONS.md) — Compounded engineering lessons
- [`.agents/skills/flick/SKILL.md`](.agents/skills/flick/SKILL.md) — Factory skill definition

---

## Project Structure

```text
flick/
├── .agents/skills/        # Multi-agent factory & content pipeline skills
├── .githooks/             # Pre-commit hook (blocks direct commits to main)
├── docs/factory/          # PRODUCT_VISION.md, ROADMAP.md, LESSONS.md
├── src/
│   ├── app/               # Next.js App Router pages & layouts
│   ├── components/        # ConceptDeck, card stack, UI primitives
│   ├── data/topics/       # 50+ open-licensed cards across 5 topic modules
│   └── lib/
│       ├── cards/         # Zod schemas & parseCards validator
│       └── progress/      # localStorage persistence & useSyncExternalStore hook
├── GEMINI.md              # Factory orchestration & repo guide
└── package.json
```

---

## Contributing & Attribution

- **Branch Discipline**: Direct commits to `main` are blocked by `.githooks/pre-commit`. Always work on a feature/docs branch and open a Pull Request against `main`.
- **Card Attribution**: Any new or updated concept card must reference an open-licensed source with an `https://` `sourceUrl`, `sourceTitle`, and `license`, and pass `npm run check:full`.
