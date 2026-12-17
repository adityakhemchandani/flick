# flick Product Vision (Living Document)

> **How this document evolves**: Section 1 (**Core Principles**) is immutable. Section 2 (**Current Horizon & Strategic Bets**) is reviewed and evolved autonomously by **Product + Manager** every 3–5 shipped features (or when all bets in the current horizon are complete), with every shift recorded in Section 3 (**Vision Changelog**).

---

## 1. Core Principles (Immutable)

1. **Open-Licensed & Attributed**: Every concept card must link back to a real, open-licensed source (`sourceUrl`, `sourceTitle`, `license`).
2. **Clarity Over Jargon**: Concepts are taught in plain English with a concrete code snippet or real-world scenario—never walls of textbook text.
3. **Tactile & Fast**: Zero-friction study flow (swipe, keyboard shortcuts, instant feedback) that respects the learner's time.
4. **Verified Craft**: Every shipped change passes `typecheck`, `lint`, `test`, and `Reviewer` sign-off.

---

## 2. Current Horizon: `v1.9 — Annotated Concept Study, Complete Local Backup & Mobile Parity`

**Target Learner**: Software engineers (junior to senior) doing 5–10 minute daily concept refreshers or interview/architecture prep.

### Active Strategic Bets
- **Bet A — Personal Notes Backup & Annotated Review Loop**: Include personal study notes (`flick.notes.v1`) in Zod-validated JSON backup export/import with active-card ID filtering and backwards compatibility (`#86`), and add an accessible `Noted` queue filter (`#90`) so learners can isolate, revisit, and safely transfer their personal concept annotations alongside progress and streak history.
- **Bet B — Complete Mobile Filter & Backup Parity**: Surface mid-deck JSON backup export/import (`ProgressBackupControl`) inside `DeckMobileFilters` (`#93`) so `< lg` learners can restore or export local study state immediately without completing a full pass first.
- **Bet C — Screen-Reader Polish & Accessible Craft**: Complete decorative Lucide SVG `aria-hidden="true"` coverage across remaining deck and UI primitives (`#81`) while maintaining WCAG Label-in-Name discipline, deterministic SSR hydration, and `<= 300`-line modular hygiene.

### Current Horizon Non-Goals
- No mandatory login/auth walls while local-first study still has high-leverage UX gaps.
- No social leaderboards or noisy gamification that distracts from understanding.

---

## 3. Vision Changelog

- **`v1.8 -> v1.9` (7 PRs shipped: PRs #82, #85, #87, #88, #91, #92, #94)**: Completed all v1.8 bets—local JSON progress/streak backup with active-card ID filtering and persistent import feedback (`#77` / PR `#82`, `#84` / PR `#87`), dynamic `SEED_CARDS.length` and canonical `TOPIC_LABELS` in `opengraph-image.tsx` (`#72` / PR `#88`), and `< lg` mobile reset + shortcuts/gestures help dialog parity (`#69` / PR `#92`, `#74` / PR `#94`)—while shipping local-first per-card study notes (`#83` / PR `#85`) and focused 5/10-card study sprints (`#89` / PR `#91`); shifted horizon to personal notes backup portability (`#86`), `Noted` queue review (`#90`), mobile mid-deck backup parity (`#93`), and decorative icon accessibility polish (`#81`).
- **`v1.7 -> v1.8` (5 PRs shipped: PRs #68, #71, #75, #79, #78)**: Completed all v1.7 bets and expanded retention/recall depth with confirmed progress reset (`#63` / PR `#68`), 10 new open-licensed concept cards (`#65` / PR `#71`, 60 total), explanation/example search in `QuickSearchPalette` (`#70` / PR `#75`), `Mastered` queue isolation for retention checks (`#76` / PR `#79`), and priority-preserving Shuffle Pass (`#73` / PR `#78`); shifted horizon to mobile lifecycle & shortcut parity (`#69`, `#74`), local JSON progress/streak backup (`#77`), and live OpenGraph metadata (`#72`).
- **`v1.6 -> v1.7` (8 PRs shipped: PRs #56, #58, #59, #60, #62, #64, #66, #67)**: Completed the v1.6 daily habit loop (daily study streak `#53` / PR `#62`, `Unseen` queue isolation `#54` / PR `#64`), mobile/desktop discovery parity (`#57` / PR `#59`, `#41` / PR `#66`), and accessibility/reduced-motion polish (`#50` / PR `#56`, `#42` / PR `#58`, `#39` / PR `#60`, `#61` / PR `#67`); shifted horizon to full study lifecycle reset (`#63`) and expanding open-licensed deck coverage (`#65`).
- **`v1.5 -> v1.6` (7 features shipped: PRs #21, #23, #33, #45, #47, #49, #55)**: Graduated Quick Search, Session Summary, Review-Priority ordering, and Study Weakest Topic (`#51` / PR `#55`); shifted horizon to daily habit loop (streak & `Unseen` queue: `#53`, `#54`), mobile/desktop topic mastery parity (`#41`), and accessibility craft (`#39`, `#42`, `#50`).
- **Initial (`v1.0 -> v1.5`)**: Established immutable principles (attribution, clarity, tactile UX, verified craft) and set the first autonomous horizon around retention, discovery, and study-loop polish.
