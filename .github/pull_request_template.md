## Summary

<!-- Concise description of the vertical slice and user value. -->

## Verification

- [ ] `npm run check:full` passes (`typecheck`, `lint`, `test`, `build`)
- [ ] UI smoke check completed in browser (zero console/hydration errors, interactive flow tested) — *if UI changed*

## Reviewer Checklist

- [ ] **Server/Client boundary**: `'use client'` pushed as far down as possible; no server-only imports in Client Components
- [ ] **TypeScript & Zod**: Strict types (no unjustified `any` or casts); external/storage inputs validated with Zod
- [ ] **Accessibility**: Keyboard navigation, ARIA attributes, and semantic HTML preserved
- [ ] **Card attribution**: Every card includes valid `sourceUrl`, `sourceTitle`, `license`, and a concrete `example`
- [ ] **Commenting standard**: Exported symbols have JSDoc; non-obvious invariants/workarounds have concise `"why"` inline comments
- [ ] **Modularity**: Modified/new components and modules stay within the ~250–300 line soft cap
- [ ] **Factory lessons**: Complies with all rules in `docs/factory/LESSONS.md`

## Manager Memory

- [ ] `docs/factory/ROADMAP.md` updated (if shipping a roadmap item)
- [ ] `docs/factory/LESSONS.md` updated (if a new pitfall or rule was discovered)
