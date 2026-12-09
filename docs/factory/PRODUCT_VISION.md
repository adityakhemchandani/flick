# flick Product Vision (Living Document)

> **How this document evolves**: Section 1 (**Core Principles**) is immutable. Section 2 (**Current Horizon & Strategic Bets**) is reviewed and evolved autonomously by **Product + Manager** every 3–5 shipped features (or when all bets in the current horizon are complete), with every shift recorded in Section 3 (**Vision Changelog**).

---

## 1. Core Principles (Immutable)

1. **Open-Licensed & Attributed**: Every concept card must link back to a real, open-licensed source (`sourceUrl`, `sourceTitle`, `license`).
2. **Clarity Over Jargon**: Concepts are taught in plain English with a concrete code snippet or real-world scenario—never walls of textbook text.
3. **Tactile & Fast**: Zero-friction study flow (swipe, keyboard shortcuts, instant feedback) that respects the learner's time.
4. **Verified Craft**: Every shipped change passes `typecheck`, `lint`, `test`, and `Reviewer` sign-off.

---

## 2. Current Horizon: `v1.6 — Habit Loop, Targeted Discovery & Accessibility Craft`

**Target Learner**: Software engineers (junior to senior) doing 5–10 minute daily concept refreshers or interview/architecture prep.

### Active Strategic Bets
- **Bet A — Daily Habit & Retention**: Pair review-priority ordering with a local-first daily study streak/goal counter (`#53`) and `Unseen` queue isolation (`#54`).
- **Bet B — Targeted Discovery**: Complete weak-topic jumping (`#51`, shipped in PR `#55`) and mobile/desktop topic mastery parity (`#41`).
- **Bet C — Accessible, Tactile Craft**: Close remaining a11y/reduced-motion gaps (`#39`, `#42`, `#50`) and expand open-licensed deck coverage via `flick-content-pipeline`.

### Current Horizon Non-Goals
- No mandatory login/auth walls while local-first study still has high-leverage UX gaps.
- No social leaderboards or noisy gamification that distracts from understanding.

---

## 3. Vision Changelog

- **`v1.5 -> v1.6` (7 features shipped: PRs #21, #23, #33, #45, #47, #49, #55)**: Graduated Quick Search, Session Summary, Review-Priority ordering, and Study Weakest Topic (`#51` / PR `#55`); shifted horizon to daily habit loop (streak & `Unseen` queue: `#53`, `#54`), mobile/desktop topic mastery parity (`#41`), and accessibility craft (`#39`, `#42`, `#50`).
- **Initial (`v1.0 -> v1.5`)**: Established immutable principles (attribution, clarity, tactile UX, verified craft) and set the first autonomous horizon around retention, discovery, and study-loop polish.
