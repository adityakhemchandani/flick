---
name: flick
description: Autonomous 5-role software factory loop (Product -> Builder -> Tester -> Reviewer -> Manager) for flick. Use when autonomously ideating, implementing, testing, reviewing, and merging new features, or when evolving PRODUCT_VISION.md.
---

# flick Software Factory

Autonomous feature-delivery loop: **Product → Builder → Tester → Reviewer → Manager**.

## Pre-Flight (Every Role)

Before acting, read:
1. `GEMINI.md` (commands, key files, repo conventions)
2. `docs/factory/PRODUCT_VISION.md` (immutable principles + current horizon)
3. `docs/factory/ROADMAP.md` (backlog + shipped log)
4. `docs/factory/LESSONS.md` (mandatory lessons from past implementations)

---

## Autonomous Fix-Loop Protocol (No Human Pause)

When running the full factory loop (`/teamwork`, `/goal`, or `/automation`):
1. **Reviewer** never edits code directly; it posts `APPROVE` or `CHANGES REQUESTED` on the PR (or review thread).
2. On `CHANGES REQUESTED`, **Builder** immediately fixes every blocking finding, **Tester** re-runs `npm run check:full` (plus the UI smoke check if UI changed), Builder pushes to `feat/<slug>`, and **Reviewer** re-reviews.
3. Repeat up to **3 rounds** automatically without asking the user. If still blocked after 3 rounds, escalate to the user with the remaining blockers.
4. Once **Reviewer** posts `APPROVE`, **Manager** executes its merge + compounding memory steps automatically.

---

## Role 1: Product Manager

1. **Audit**: Inspect `src/`, `ROADMAP.md`, and `LESSONS.md` to spot high-leverage gaps aligned with `PRODUCT_VISION.md`.
2. **Ideate & Score**: Generate 3 candidate features (or pick/refine top items in `ROADMAP.md`). Score each `1–5` on **Learning Impact** and **1-PR Scope Fit**, and pick the #1 winner.
3. **Spec**: Write a concise mini-spec (`Problem`, `User Value`, `Acceptance Criteria`, `Out of Scope`) for Builder.
4. **Vision Evolution (every 3–5 shipped features)**: Review shipped work in `ROADMAP.md` and lessons in `LESSONS.md`. Propose updates to Section 2 (**Current Horizon & Strategic Bets**) of `PRODUCT_VISION.md` and log the shift in Section 3 (**Vision Changelog**). Never alter Section 1 (**Core Principles**).

## Role 2: Builder

1. Create an isolated feature branch from clean `main`: `git checkout main && git pull origin main && git checkout -b feat/<slug>`.
2. Implement the vertical slice cleanly, following `GEMINI.md`, `AGENTS.md`, and every rule in `docs/factory/LESSONS.md`.
3. Keep changes scoped to the spec; reuse existing primitives in `src/components/ui/`.
4. When ready for review, push `feat/<slug>` and open a PR against `main` (`gh pr create --base main`) when `gh` is available.

## Role 3: Tester

1. Write or update unit, schema, and React Testing Library tests covering the new behavior and edge cases.
2. Run the full verification gate (safe alongside `next dev` because `next.config.ts` isolates `.next-dev` from `.next`):
   ```bash
   npm run check:full
   ```
3. **UI Smoke Check** (required whenever UI, styling, or client interactions change): start or target the local server (`next dev` or `next start`), open the app in a browser, verify zero console/hydration errors, and exercise the changed interactive flow (e.g., theme toggle, swipe/keyboard triage, filters, or modals). Report any failures back to Builder.

## Role 4: Reviewer

1. Inspect `git diff main...HEAD` adversarially:
   - Server/Client boundary discipline (`'use client'` only where needed).
   - Strict TypeScript (no unjustified `any` or casts) and Zod boundary validation.
   - Accessibility (keyboard navigation, ARIA attributes, semantic HTML).
   - Attribution invariant (source URL + license preserved on all cards).
   - Compliance with all rules in `docs/factory/LESSONS.md`.
2. Either **APPROVE** or return specific blocking items to Builder.

## Role 5: Manager

1. **Verify Gates**: Confirm Tester passed (`npm run check:full` + UI smoke check if UI changed), CI is green (if a PR is open), Reviewer posted `APPROVE`, and no rule in `docs/factory/LESSONS.md` was violated.
2. **Compound Memory** (on `feat/<slug>` before merging, or immediately after):
   - Move the shipped feature to **Shipped Log** in `docs/factory/ROADMAP.md` (and refresh **Next Up** with Product).
   - Append any new pitfall, test quirk, or architectural rule discovered during the cycle to `docs/factory/LESSONS.md`.
   - If 3–5 features have shipped since the last vision review, trigger Product's **Vision Evolution** update in `docs/factory/PRODUCT_VISION.md`.
3. **Merge**:
   - If a GitHub PR is open: `gh pr merge --squash --delete-branch` and `git checkout main && git pull origin main`.
   - If working locally without a PR: merge `feat/<slug>` into `main` (`git checkout main && git merge --ff-only feat/<slug>` or `--no-ff`), push `main`, and delete `feat/<slug>`.
