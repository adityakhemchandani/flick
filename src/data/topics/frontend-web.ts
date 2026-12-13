import type { Card } from "@/lib/cards/schema";

/**
 * Curated open-licensed concept cards covering frontend architecture, browser mechanics, accessibility, and web performance.
 */
export const FRONTEND_WEB_CARDS: Card[] = [
  {
    id: "semantic-html-accessibility",
    title: "Semantic HTML & Native Controls",
    topic: "frontend-web",
    difficulty: "beginner",
    prompt:
      "Why is `<button>` almost always better than `<div onClick={...}>` for clickable actions?",
    explanation:
      "A native `<button>` automatically gives you keyboard focus (`Tab`), `Enter`/`Space` activation, `disabled` handling, and screen-reader role announcements for free. A `<div>` requires re-implementing all of that manually.",
    example: {
      kind: "code",
      label: "Accessible action",
      language: "tsx",
      body: "// Accessible by mouse, keyboard, and screen readers:\n<button type=\"button\" onClick={handleSave}>\n  Save changes\n</button>",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility/HTML",
    sourceTitle: "MDN Web Docs — HTML: A good basis for accessibility",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "cors-preflight-basics",
    title: "CORS & Browser Same-Origin Policy",
    topic: "frontend-web",
    difficulty: "beginner",
    prompt:
      "Why does `curl https://api.example.com/data` work in your terminal, while `fetch()` to the same URL fails in the browser?",
    explanation:
      "Browsers enforce the Same-Origin Policy to stop malicious websites from reading your private data on other domains. For cross-origin requests, the API must explicitly opt in via `Access-Control-Allow-Origin` response headers.",
    example: {
      kind: "code",
      label: "Server CORS header",
      language: "http",
      body: "HTTP/1.1 200 OK\nAccess-Control-Allow-Origin: https://app.flick.dev\nAccess-Control-Allow-Methods: GET, POST",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS",
    sourceTitle: "MDN Web Docs — Cross-Origin Resource Sharing (CORS)",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "httponly-cookies-vs-localstorage",
    title: "HttpOnly Cookies vs. localStorage for Auth",
    topic: "frontend-web",
    difficulty: "beginner",
    prompt:
      "Why do security guides recommend storing session tokens in `HttpOnly` cookies rather than `localStorage`?",
    explanation:
      "Any JavaScript running on your page (including a compromised third-party script via XSS) can read `localStorage`. An `HttpOnly` cookie is invisible to `document.cookie` and JavaScript, while still being sent automatically on same-site requests.",
    example: {
      kind: "code",
      label: "Secure session cookie",
      language: "http",
      body: "Set-Cookie: sid=abc123; HttpOnly; Secure; SameSite=Lax; Path=/",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Cookies",
    sourceTitle: "MDN Web Docs — Using HTTP cookies",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "dom-event-delegation",
    title: "Event Bubbling & Event Delegation",
    topic: "frontend-web",
    difficulty: "beginner",
    prompt:
      "Instead of attaching 500 individual click listeners to rows in a dynamic list, how does event delegation handle them with just one?",
    explanation:
      "DOM events bubble upward from the clicked child (`event.target`) through its ancestors. By attaching one listener to a shared parent container (`event.currentTarget`), you can inspect `event.target.closest(...)` to handle clicks—even for items added to the DOM later.",
    example: {
      kind: "code",
      label: "Single parent listener",
      language: "ts",
      body: "listEl.addEventListener(\"click\", (event) => {\n  if (!(event.target instanceof Element)) return;\n  const button = event.target.closest(\"button[data-id]\");\n  if (button) handleSelect(button.getAttribute(\"data-id\"));\n});",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting/Event_bubbling",
    sourceTitle: "MDN Web Docs — Event bubbling",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "debouncing-vs-throttling",
    title: "Debouncing vs. Throttling",
    topic: "frontend-web",
    difficulty: "intermediate",
    prompt:
      "When building a live search box vs. a scroll listener, which one should use debounce and which should use throttle?",
    explanation:
      "Debouncing waits until the user pauses typing (e.g., 300ms of silence) before firing one search request. Throttling limits a continuous stream (like scroll or resize) to run at most once every N milliseconds.",
    example: {
      kind: "scenario",
      label: "Choosing between them",
      body: "Search input: user types 'react' -> debounce waits 300ms after 't' and sends 1 API call. Scroll progress bar: throttle updates smoothly every 50ms while scrolling.",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/API/Document/scroll_event",
    sourceTitle: "MDN Web Docs — Document: scroll event",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "react-server-vs-client-components",
    title: "Server vs. Client Component Boundaries",
    topic: "frontend-web",
    difficulty: "intermediate",
    prompt:
      "In Next.js App Router, why should `'use client'` be pushed as far down the component tree as possible?",
    explanation:
      "Server Components render on the server and ship zero component JavaScript to the browser. Marking a root layout `'use client'` pulls its entire subtree into the client bundle, whereas keeping interactivity in small leaf components keeps bundles tiny.",
    example: {
      kind: "code",
      label: "Leaf client boundary",
      language: "tsx",
      body: "// page.tsx (Server Component — reads data, ships 0 JS)\nexport default function Page() {\n  return <ConceptDeck cards={SEED_CARDS} />; // 'use client' leaf\n}",
    },
    sourceUrl: "https://react.dev/reference/rsc/server-components",
    sourceTitle: "React Documentation — Server Components",
    license: "CC-BY-4.0",
  },
  {
    id: "core-web-vitals-lcp-cls",
    title: "Core Web Vitals: LCP & CLS",
    topic: "frontend-web",
    difficulty: "intermediate",
    prompt:
      "What causes a page to jump around while loading (CLS), and how do explicit image dimensions prevent it?",
    explanation:
      "Largest Contentful Paint (LCP) measures how fast the main content appears, while Cumulative Layout Shift (CLS) measures unexpected movement. Setting `width` and `height` on `<img>` lets the browser reserve the exact box before the image downloads.",
    example: {
      kind: "code",
      label: "Preventing layout shift",
      language: "html",
      body: "<!-- Reserves 800x400 space immediately so text below never jumps -->\n<img src=\"/hero.png\" width=\"800\" height=\"400\" alt=\"Diagram\" />",
    },
    sourceUrl: "https://web.dev/articles/cls",
    sourceTitle: "web.dev — Cumulative Layout Shift (CLS)",
    license: "CC-BY-4.0",
  },
  {
    id: "content-security-policy",
    title: "Content Security Policy (CSP)",
    topic: "frontend-web",
    difficulty: "intermediate",
    prompt:
      "If an attacker manages to inject an inline `<script>` tag into your page, how does a CSP header stop it from running?",
    explanation:
      "CSP is an allowlist sent by the server telling the browser which script origins (or cryptographic nonces) are trusted. Even if an XSS payload reaches the DOM, the browser refuses to execute inline scripts or load scripts from unknown domains.",
    example: {
      kind: "code",
      label: "Restrictive CSP header",
      language: "http",
      body: "Content-Security-Policy: default-src 'self'; script-src 'self' 'nonce-r4nd0m';",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP",
    sourceTitle: "MDN Web Docs — Content Security Policy (CSP)",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "hydration-mismatches",
    title: "SSR Hydration Mismatches",
    topic: "frontend-web",
    difficulty: "advanced",
    prompt:
      "Why does rendering `Date.now()` or `window.localStorage` directly inside a React SSR component trigger a hydration error?",
    explanation:
      "The server renders initial HTML without `window` and at an earlier timestamp than the browser. When React hydrates and sees different DOM text on the client, it logs a mismatch warning—solved by reading client-only stores via `useSyncExternalStore`.",
    example: {
      kind: "code",
      label: "Hydration-safe store read",
      language: "tsx",
      body: "const progress = useSyncExternalStore(\n  subscribeProgress,\n  getProgressSnapshot,       // client localStorage\n  getServerProgressSnapshot, // deterministic SSR fallback\n);",
    },
    sourceUrl: "https://react.dev/reference/react/useSyncExternalStore",
    sourceTitle: "React Documentation — useSyncExternalStore",
    license: "CC-BY-4.0",
  },
  {
    id: "optimistic-ui-updates",
    title: "Optimistic UI Updates",
    topic: "frontend-web",
    difficulty: "advanced",
    prompt:
      "How do apps make clicking 'Like' or 'Bookmark' feel instantaneous even on a 300ms mobile connection?",
    explanation:
      "Optimistic UI updates the screen immediately assuming the API call will succeed, while sending the request in the background. If the server returns an error, the UI rolls back to the previous state and notifies the user.",
    example: {
      kind: "scenario",
      label: "Bookmark toggle",
      body: "1. User clicks Bookmark -> icon fills in 0ms.\n2. `POST /bookmarks` runs in background.\n3. If 500 error -> revert icon & show 'Could not save'.",
    },
    sourceUrl: "https://react.dev/reference/react/useOptimistic",
    sourceTitle: "React Documentation — useOptimistic",
    license: "CC-BY-4.0",
  },
  {
    id: "browser-critical-rendering-path",
    title: "Critical Rendering Path & Render-Blocking CSS",
    topic: "frontend-web",
    difficulty: "advanced",
    prompt:
      "Why does a large `<link rel=\"stylesheet\">` in `<head>` delay first paint, and how does `<script defer>` behave differently?",
    explanation:
      "Browsers wait for CSS in `<head>` before painting so users don't see unstyled HTML flash. By contrast, `<script defer>` downloads in parallel with HTML parsing and runs only after the document is parsed.",
    example: {
      kind: "code",
      label: "Non-blocking script",
      language: "html",
      body: "<head>\n  <link rel=\"stylesheet\" href=\"/app.css\" />\n  <script src=\"/analytics.js\" defer></script>\n</head>",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/Performance/Critical_rendering_path",
    sourceTitle: "MDN Web Docs — Critical rendering path",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "core-web-vitals-inp",
    title: "Interaction to Next Paint (INP) & Long Tasks",
    topic: "frontend-web",
    difficulty: "advanced",
    prompt:
      "A page loads quickly, yet clicking a filter button freezes for 400ms before updating—what Core Web Vital catches this, and what causes it?",
    explanation:
      "Interaction to Next Paint (INP) measures the latency from a user's click, tap, or keypress until the browser paints the next visual frame (aim for <= 200ms). Long JavaScript tasks (> 50ms) block the single main thread, delaying event handlers and rendering until you break up or yield heavy work.",
    example: {
      kind: "scenario",
      label: "Breaking up main-thread work",
      body: "Filtering 20,000 rows synchronously blocks the main thread for 320ms (poor INP). Updating the pressed button state first and chunking or offloading the work keeps visual feedback under 200ms.",
    },
    sourceUrl: "https://web.dev/articles/inp",
    sourceTitle: "web.dev — Interaction to Next Paint (INP)",
    license: "CC-BY-4.0",
  },
];
