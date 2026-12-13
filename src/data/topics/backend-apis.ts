import type { Card } from "@/lib/cards/schema";

/**
 * Curated open-licensed concept cards covering backend APIs, HTTP semantics, and web protocols.
 */
export const BACKEND_API_CARDS: Card[] = [
  {
    id: "http-status-codes",
    title: "HTTP Status Code Families",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt:
      "What is the quick difference between 4xx and 5xx HTTP status codes when debugging an API failure?",
    explanation:
      "4xx means the client sent something invalid (bad input, missing auth, or wrong URL), so retrying the exact same request won't help. 5xx means the server failed while trying to handle a valid request, so the client may safely retry later.",
    example: {
      kind: "code",
      label: "Common status codes",
      language: "http",
      body: "200 OK                  -> Request succeeded\n400 Bad Request         -> Client sent invalid JSON\n401 Unauthorized        -> Missing or expired token\n429 Too Many Requests   -> Rate limit hit; back off\n503 Service Unavailable -> Server overloaded; retry",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Status",
    sourceTitle: "MDN Web Docs — HTTP response status codes",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "http-idempotent-methods",
    title: "Idempotent HTTP Methods",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt:
      "Why is PUT safe to retry on a flaky network, while retrying POST can create duplicates?",
    explanation:
      "An operation is idempotent if running it once or ten times leaves the server in the exact same state. PUT replaces a known resource at a specific URL, whereas POST usually creates a brand-new record every time it arrives.",
    example: {
      kind: "code",
      label: "PUT vs POST on retry",
      language: "http",
      body: "// Safe to retry: sets user 42's email to the same value\nPUT /users/42/email  { \"email\": \"ada@example.com\" }\n\n// Unsafe to retry: may charge the card twice!\nPOST /orders         { \"item\": \"book\", \"qty\": 1 }",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Glossary/Idempotent",
    sourceTitle: "MDN Web Docs — Idempotent",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "rest-vs-rpc",
    title: "REST Resources vs. RPC Actions",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt:
      "How does a REST API model endpoints differently from an RPC-style API?",
    explanation:
      "REST organizes URLs around nouns (resources like `/orders`) and uses HTTP verbs (`GET`, `POST`, `DELETE`) to express what to do. RPC organizes endpoints around verb-like action names (like `/createOrder` or `/cancelSubscription`).",
    example: {
      kind: "code",
      label: "Same feature in REST vs RPC",
      language: "http",
      body: "// REST (noun + HTTP verb)\nDELETE /subscriptions/sub_123\n\n// RPC (action name)\nPOST /rpc/cancelSubscription { \"id\": \"sub_123\" }",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/REST",
    sourceTitle: "Wikipedia — Representational state transfer",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "http-compression-content-encoding",
    title: "HTTP Compression & Content Negotiation",
    topic: "backend-apis",
    difficulty: "beginner",
    prompt:
      "How do browsers and APIs shrink large JSON or HTML responses in transit without forcing every client to support the same compression format?",
    explanation:
      "The client advertises supported algorithms in its `Accept-Encoding` request header (such as `br` or `gzip`). The server picks a matching format, compresses the body, and declares it in `Content-Encoding`—plus `Vary: Accept-Encoding` so caches keep compressed variants separate.",
    example: {
      kind: "code",
      label: "Compression negotiation",
      language: "http",
      body: "// Request\nGET /api/catalog HTTP/1.1\nAccept-Encoding: br, gzip\n\n// Response\nHTTP/1.1 200 OK\nContent-Encoding: br\nVary: Accept-Encoding",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Compression",
    sourceTitle: "MDN Web Docs — Compression in HTTP",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "http-caching-etag",
    title: "Conditional Requests & ETags",
    topic: "backend-apis",
    difficulty: "intermediate",
    prompt:
      "How does an API tell a client 'nothing changed since last time' without re-sending a huge JSON payload?",
    explanation:
      "The server attaches an `ETag` (a fingerprint of the response) to a reply. On the next request, the client sends `If-None-Match` with that ETag; if the data hasn't changed, the server replies `304 Not Modified` with an empty body.",
    example: {
      kind: "code",
      label: "ETag round-trip",
      language: "http",
      body: "// 1. Client sends cached fingerprint\nGET /feed HTTP/1.1\nIf-None-Match: \"v4-9a8b7c\"\n\n// 2. Server saves bandwidth\nHTTP/1.1 304 Not Modified",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/ETag",
    sourceTitle: "MDN Web Docs — ETag",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "cursor-vs-offset-pagination",
    title: "Cursor vs. Offset Pagination",
    topic: "backend-apis",
    difficulty: "intermediate",
    prompt:
      "Why does `OFFSET 10000` slow down and skip items on live feeds, and how does cursor pagination fix it?",
    explanation:
      "Offset pagination forces the database to count and discard 10,000 rows, and new inserts shift page boundaries. Cursor pagination passes an opaque pointer to the last seen item (like `after=id_99`), letting the database jump straight to that index.",
    example: {
      kind: "code",
      label: "Cursor query",
      language: "sql",
      body: "-- Slow on deep pages:\nSELECT * FROM posts ORDER BY id DESC LIMIT 20 OFFSET 10000;\n\n-- Fast & stable with cursor:\nSELECT * FROM posts WHERE id < 9500 ORDER BY id DESC LIMIT 20;",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Pagination",
    sourceTitle: "Wikipedia — Pagination",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "token-bucket-rate-limiting",
    title: "Token Bucket Rate Limiting",
    topic: "backend-apis",
    difficulty: "intermediate",
    prompt:
      "How do APIs allow short bursts of traffic while still enforcing an average requests-per-second limit?",
    explanation:
      "Each user gets a virtual bucket that refills with tokens at a steady rate up to a max capacity. Every request spends one token: bursts succeed as long as tokens remain, and once empty, requests get `429 Too Many Requests` until new tokens arrive.",
    example: {
      kind: "scenario",
      label: "Bucket in action",
      body: "A bucket holds max 10 tokens and refills at 2 tokens/sec. A client can fire 10 requests instantly (burst), then must wait 0.5s per request once the bucket hits 0.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Token_bucket",
    sourceTitle: "Wikipedia — Token bucket",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "webhooks-vs-polling",
    title: "Webhooks vs. Polling",
    topic: "backend-apis",
    difficulty: "intermediate",
    prompt:
      "Why do payment providers like Stripe push events to your server via webhooks instead of making you poll every second?",
    explanation:
      "Polling wastes bandwidth and server CPU asking 'is it done yet?' when nothing happened. With a webhook, you register a callback URL and the provider sends an HTTP POST only when an event (like `payment.succeeded`) actually occurs.",
    example: {
      kind: "scenario",
      label: "Checkout flow",
      body: "Instead of your app calling GET /payments/123 every 2 seconds, the payment provider POSTs `{ event: 'payment.succeeded' }` to `/api/webhooks/payments` with a cryptographic signature header.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Webhook",
    sourceTitle: "Wikipedia — Webhook",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "jwt-vs-opaque-sessions",
    title: "Stateless JWTs vs. Opaque Session Tokens",
    topic: "backend-apis",
    difficulty: "advanced",
    prompt:
      "If a JWT can be verified without a database lookup, what is the biggest trade-off when a user logs out or gets banned?",
    explanation:
      "Because a signed JWT is self-contained and valid until its `exp` timestamp, the server cannot immediately revoke it without checking a blocklist or short-lived token store. Opaque session IDs require a fast Redis/DB lookup per request, making instant revocation trivial.",
    example: {
      kind: "scenario",
      label: "Compromised token",
      body: "If a 7-day JWT is stolen, rotating a single DB row won't stop it—you need short 5–15 min access tokens paired with revocable refresh tokens.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/JSON_Web_Token",
    sourceTitle: "Wikipedia — JSON Web Token",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "idempotency-keys",
    title: "Idempotency Keys for Payments",
    topic: "backend-apis",
    difficulty: "advanced",
    prompt:
      "How do you make a naturally non-idempotent `POST /charges` endpoint safe to retry when a mobile client loses connection?",
    explanation:
      "The client generates a unique UUID (`Idempotency-Key`) for the checkout attempt and sends it in the header. The server stores the key alongside the charge result so any retry with the same key returns the original response instead of charging twice.",
    example: {
      kind: "code",
      label: "Idempotency-Key header",
      language: "http",
      body: "POST /v1/charges HTTP/1.1\nIdempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d\n\n{ \"amount\": 2500, \"currency\": \"usd\" }",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Idempotence",
    sourceTitle: "Wikipedia — Idempotence",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "api-gateway-bff",
    title: "Backend for Frontend (BFF)",
    topic: "backend-apis",
    difficulty: "advanced",
    prompt:
      "Why do teams build a thin BFF layer instead of having mobile and web apps call 12 microservices directly?",
    explanation:
      "Mobile apps need compact payloads over slow networks, while web dashboards may need richer data. A BFF aggregates multiple downstream service calls into one tailored endpoint per client type, keeping auth, retries, and response shaping in one place.",
    example: {
      kind: "scenario",
      label: "Product screen",
      body: "Instead of the mobile app making 3 round-trips (user, cart, recommendations), it calls `GET /bff/mobile/home`, and the BFF fetches all three in parallel over fast internal networking.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Microservices",
    sourceTitle: "Wikipedia — Microservices",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "http2-multiplexing-hol-blocking",
    title: "HTTP/2 Multiplexing & TCP Head-of-Line Blocking",
    topic: "backend-apis",
    difficulty: "advanced",
    prompt:
      "HTTP/2 multiplexes many parallel requests over a single TCP connection—so why can losing just one packet still stall every stream on that connection?",
    explanation:
      "HTTP/2 fixes HTTP/1.1's application-layer head-of-line blocking by interleaving frames from independent streams on one connection. However, because TCP guarantees strict in-order byte delivery, a single lost packet pauses every multiplexed stream until it is retransmitted—which HTTP/3 solves using QUIC over UDP.",
    example: {
      kind: "scenario",
      label: "Single packet loss",
      body: "Streams #1 (HTML), #3 (CSS), and #5 (JSON) share one HTTP/2 TCP socket. Packet #42 drops on mobile Wi-Fi -> TCP buffers #43+ and stalls all three streams until #42 is retransmitted.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/HTTP/2",
    sourceTitle: "Wikipedia — HTTP/2",
    license: "CC-BY-SA-4.0",
  },
];
