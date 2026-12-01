---
name: flick
description: Autonomous 5-role software factory loop (Product -> Builder -> Tester -> Reviewer -> Manager) for flick. Use when autonomously ideating, implementing, testing, reviewing, and merging new features, or when evolving PRODUCT_VISION.md.
---

# flick Software Factory

Autonomous feature-delivery loop: **Product → Builder → Tester → Reviewer → Manager**.
Each role executes in its own isolated subagent (`Product -> Builder -> Tester -> Reviewer [read-only] -> Manager`).

## Pre-Flight (Every Role)

Before acting, read:
1. `GEMINI.md` (mandatory factory dev loop, commands, key files, repo conventions)
2. `docs/factory/PRODUCT_VISION.md` (immutable principles + current horizon)
3. `docs/factory/ROADMAP.md` (high-level horizon + shipped log)
4. `docs/factory/LESSONS.md` (mandatory lessons from past implementations)

---

## Autonomous Fix-Loop Protocol (No Human Pause)

When running the full factory loop (`/teamwork`, `/goal`, `/automation`, or standard feature/change delivery):
1. **Reviewer** runs in a strictly read-only subagent and never edits code directly; it posts `APPROVE` or `CHANGES REQUESTED` on the PR (or review thread).
2. On `CHANGES REQUESTED`, **Builder** immediately fixes every blocking finding, **Tester** re-runs `npm run check:full` (plus the UI smoke check if UI changed), Builder pushes to the feature branch, and **Reviewer** re-reviews.
3. Repeat up to **3 rounds** automatically without asking the user. If still blocked after 3 rounds, escalate to the user with the remaining blockers.
4. Once **Reviewer** posts `APPROVE` and CI is green, **Manager** auto-merges (`gh pr merge --squash --delete-branch`) and runs its compounding memory steps automatically.

---

## Role 1: Product Manager

1. **Audit**: Inspect `src/`, open GitHub Issues, `ROADMAP.md`, and `LESSONS.md` to spot high-leverage gaps aligned with `PRODUCT_VISION.md`.
2. **Ideate & Score**: Generate 3 candidate features (or refine top items in `ROADMAP.md`). Score each `1–5` on **Learning Impact** and **1-PR Scope Fit**, and pick the #1 winner.
3. **Spec & Queue**: Create or update a GitHub Issue labeled `ready-for-builder` containing a concise mini-spec (`Problem`, `User Value`, `Acceptance Criteria`, `Out of Scope`) as Builder's pickup queue.
4. **Vision Evolution (every 3–5 shipped features)**: Review shipped work in `ROADMAP.md` and lessons in `docs/factory/LESSONS.md`. Propose updates to Section 2 (**Current Horizon & Strategic Bets**) of `PRODUCT_VISION.md` and log the shift in Section 3 (**Vision Changelog**). Never alter Section 1 (**Core Principles**).

## Role 2: Builder

1. Pick up an issue from the queue (`gh issue list --label ready-for-builder --author adityakhemchandani`) and create an isolated branch from clean `main`: `git checkout main && git pull origin main && git checkout -b feat/<slug>` (or `chore/<slug>` / `fix/<slug>`). Direct commits to `main` are blocked by `.githooks/pre-commit`.
   - **Defense-in-depth (owner-only pickup)**: Any automated issue pickup (`/automation` or GitHub Actions) must filter by `author_association == OWNER` and `adityakhemchandani` (e.g., `github.event.issue.author_association == 'OWNER' && github.event.issue.user.login == 'adityakhemchandani'` in GitHub Actions, or `--author adityakhemchandani` / `authorAssociation == "OWNER"` in `gh` CLI queries) so only issues authored by the repository owner are ever processed.
2. Implement the vertical slice cleanly, following `GEMINI.md`, `AGENTS.md`, and every rule in `docs/factory/LESSONS.md`.
3. Keep changes scoped to the spec; reuse existing primitives in `src/components/ui/`.
4. When ready for review, push the branch and open a PR against `main` (`gh pr create --base main`). You **MUST** read `.github/pull_request_template.md` and populate it verbatim (`## Summary`, `## Verification`, `## Reviewer Checklist`, `## Manager Memory`, plus `Closes #<id>`) via `--body-file` (or a structured `--body` preserving all four headings). Never pass a plain 1-line `--body` that drops the template sections.

## Role 3: Tester

1. Write or update unit, schema, and React Testing Library tests covering the new behavior and edge cases.
2. Run the full verification gate (safe alongside `next dev` because `next.config.ts` isolates `.next-dev` from `.next`):
   ```bash
   npm run check:full
   ```
3. **UI Smoke Check** (required whenever UI, styling, or client interactions change): start or target the local server (`next dev` or `next start`), open the app in a browser, verify zero console/hydration errors, and exercise the changed interactive flow (e.g., theme toggle, swipe/keyboard triage, filters, or modals). Report any failures back to Builder.

## Role 4: Reviewer (Read-Only on Code, Posts PR Review)

1. Inspect `git diff main...HEAD` adversarially (never edit repo files):
   - Server/Client boundary discipline (`'use client'` only where needed).
   - Strict TypeScript (no unjustified `any` or casts) and Zod boundary validation.
   - Accessibility (keyboard navigation, ARIA attributes, semantic HTML).
   - Attribution invariant (source URL + license preserved on all cards).
   - Compliance with all rules in `docs/factory/LESSONS.md`.
   - PR template compliance: verify the PR body contains all required `.github/pull_request_template.md` sections (`## Summary`, `## Verification`, `## Reviewer Checklist`, `## Manager Memory`) and request changes if any section is missing.
2. **Set the GitHub PR status** directly via `gh pr review <pr>`:
   - Use `--approve` for **APPROVE**, `--request-changes` for **CHANGES REQUESTED**, or `--comment` for non-blocking comments, with a concise `-b` summary.
   - Note: If GitHub rejects `--approve` or `--request-changes` because the authenticated `gh` user is also the PR author, immediately fall back to `gh pr review <pr> --comment -b "**Verdict: APPROVE** ..."` (or `**Verdict: CHANGES REQUESTED** ...`) so the verdict is always recorded on the PR.

## Role 5: Manager

1. **Verify Gates**: Confirm Tester passed (`npm run check:full` + UI smoke check if UI changed), CI is green, Reviewer posted `APPROVE`, no rule in `docs/factory/LESSONS.md` was violated, and all `.github/pull_request_template.md` checklists (`## Verification`, `## Reviewer Checklist`, `## Manager Memory`) are present and completed in the PR body before merging.
2. **Compound Memory** (on the feature branch before merging, or immediately after):
   - Move the shipped feature to **Shipped Log** in `docs/factory/ROADMAP.md` (and refresh **Next Up** with Product).
   - Append any new pitfall, test quirk, or architectural rule discovered during the cycle to `docs/factory/LESSONS.md`.
   - If 3–5 features have shipped since the last vision review, trigger Product's **Vision Evolution** update in `docs/factory/PRODUCT_VISION.md`.
3. **Merge**:
   - Auto-merge the PR once CI is green and Reviewer posts `APPROVE`: `gh pr merge --squash --delete-branch` and `git checkout main && git pull origin main`.
   - If GitHub blocks the merge (`REVIEW_REQUIRED`) because Reviewer had to use the `--comment` fallback on a self-authored PR, use `gh pr merge --admin --squash --delete-branch` to exercise the repository's Admin ruleset bypass.
