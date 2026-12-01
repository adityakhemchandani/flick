---
name: flick-content-pipeline
description: Generate, fact-check, and validate open-licensed software engineering concept cards for flick using the 4-stage pipeline (extractor -> writer -> fact-checker -> editor). Use when adding, updating, or reviewing concept cards in src/data/.
---

# flick Content Pipeline

Every card in `flick` is produced by a four-stage pipeline from open-licensed technical sources (e.g., MDN `CC-BY-SA-2.5` / `CC0-1.0`, Wikipedia `CC-BY-SA-4.0`, PostgreSQL Documentation `PostgreSQL`, The Rust Programming Language `MIT OR Apache-2.0`, React Docs / web.dev `CC-BY-4.0`).

## Stages

1. **Extractor**: Read the open-licensed source and extract atomic, self-contained engineering concepts, key invariants, and exact `sourceUrl`, `sourceTitle`, and `license`.
2. **Writer**: Draft a concise, plain-English card matching `CardSchema` in `src/lib/cards/schema.ts`:
   - `title`: Short, specific concept name.
   - `prompt`: A 1–2 sentence hook or mental-model question that makes the learner pause before revealing.
   - `explanation`: Clear, jargon-free 2–3 sentence explanation of the mechanism and trade-offs.
   - `example` (**required**): Either `{ kind: "code", label, language, body }` or `{ kind: "scenario", label, body }` so every card has a concrete illustration.
   - `topic`: One of `backend-apis`, `data-storage`, `distributed-systems`, `frontend-web`, `concurrency-runtime`.
   - `difficulty`: One of `beginner`, `intermediate`, `advanced`.
3. **Fact-Checker**: Verify every technical claim, code snippet, and complexity/behavior statement against the cited `sourceUrl`. Reject or revise anything unsupported.
4. **Editor**: Tighten prose for clarity, ensure no duplicate card `id`, and verify attribution fields are non-empty and accurate.

## Non-Negotiable Invariants

- **Attribution**: `sourceUrl` (valid `https://` URL), `sourceTitle`, and `license` are required on every card and must never be omitted or fabricated.
- **Schema Validation**: All cards must pass `parseCards()` from `src/lib/cards/schema.ts`.
- **Verification**: After editing `src/data/`, run:
  ```bash
  npm run typecheck && npm run lint && npm run test
  ```
