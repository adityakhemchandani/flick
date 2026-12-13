import type { Card } from "@/lib/cards/schema";

/**
 * Curated open-licensed concept cards covering distributed systems, caching, resilience, and consensus.
 */
export const DISTRIBUTED_SYSTEMS_CARDS: Card[] = [
  {
    id: "load-balancer-health-checks",
    title: "Load Balancers & Health Checks",
    topic: "distributed-systems",
    difficulty: "beginner",
    prompt:
      "How does a load balancer stop sending users to a crashed app server before anyone notices?",
    explanation:
      "A load balancer distributes incoming traffic across a pool of servers and periodically probes each server's `/health` endpoint. If a server fails consecutive checks, it is removed from rotation until it recovers.",
    example: {
      kind: "code",
      label: "Health check endpoint",
      language: "http",
      body: "GET /healthz HTTP/1.1\n\nHTTP/1.1 200 OK\n{ \"status\": \"ok\", \"db\": \"connected\" }",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Load_balancing_(computing)",
    sourceTitle: "Wikipedia — Load balancing (computing)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "cache-aside-pattern",
    title: "Cache-Aside (Lazy Loading)",
    topic: "distributed-systems",
    difficulty: "beginner",
    prompt:
      "In the most common Redis caching pattern, what happens on a cache miss vs. a cache hit?",
    explanation:
      "The app checks the cache first. On a hit, it returns the cached value immediately; on a miss, it queries the database, writes the result into the cache with a TTL (expiration time), and returns it.",
    example: {
      kind: "code",
      label: "Cache-aside pseudocode",
      language: "ts",
      body: "const cached = await redis.get(`user:${id}`);\nif (cached) return JSON.parse(cached);\n\nconst user = await db.users.findById(id);\nawait redis.set(`user:${id}`, JSON.stringify(user), { EX: 300 });\nreturn user;",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Cache_(computing)",
    sourceTitle: "Wikipedia — Cache (computing)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "message-queues-decoupling",
    title: "Message Queues for Background Work",
    topic: "distributed-systems",
    difficulty: "beginner",
    prompt:
      "Why shouldn't a `POST /signup` endpoint wait for a welcome email and PDF invoice to finish before responding?",
    explanation:
      "Slow or flaky third-party email APIs would make user signups hang or fail. Enqueueing a lightweight job lets `/signup` return `201 Created` in 30ms while background workers process and retry the email independently.",
    example: {
      kind: "scenario",
      label: "Signup pipeline",
      body: "API saves user -> pushes `{ type: 'send_welcome', userId: 42 }` to queue -> returns 201 immediately. Worker picks up job and retries 3x if SMTP blips.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Message_queue",
    sourceTitle: "Wikipedia — Message queue",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "cdn-edge-caching",
    title: "CDNs & Edge Caching",
    topic: "distributed-systems",
    difficulty: "beginner",
    prompt:
      "How does a Content Delivery Network (CDN) cut latency for a user in Tokyo requesting assets hosted in Virginia?",
    explanation:
      "A CDN places geographically distributed proxy servers ('edge' Points of Presence) close to end users. On a cache hit, the nearby edge returns the file directly without crossing the ocean; on a miss, it fetches once from the origin and caches it according to `Cache-Control` headers.",
    example: {
      kind: "code",
      label: "Edge cache directive",
      language: "http",
      body: "HTTP/1.1 200 OK\nCache-Control: public, max-age=31536000, immutable\n// Content-hashed asset cached at Tokyo edge PoP after first fetch",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Content_delivery_network",
    sourceTitle: "Wikipedia — Content delivery network",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "circuit-breaker-pattern",
    title: "Circuit Breaker Pattern",
    topic: "distributed-systems",
    difficulty: "intermediate",
    prompt:
      "When a downstream service starts timing out, why can simple retries make the outage worse—and how does a circuit breaker help?",
    explanation:
      "Blindly retrying hammers an overloaded service with 3x–5x more traffic and ties up your own threads waiting on timeouts. A circuit breaker trips open after repeated failures, failing fast for a cooldown before letting one probe request test recovery.",
    example: {
      kind: "scenario",
      label: "Breaker states",
      body: "Closed (normal) -> 50% errors in 10s -> Open (fail fast in 1ms for 30s) -> Half-Open (allow 1 test request; if 200 OK, close again).",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Circuit_breaker_design_pattern",
    sourceTitle: "Wikipedia — Circuit breaker design pattern",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "exponential-backoff-jitter",
    title: "Exponential Backoff with Jitter",
    topic: "distributed-systems",
    difficulty: "intermediate",
    prompt:
      "If 10,000 clients all retry a failed server at 1s, 2s, and 4s, why do they still crash it—and what fixes it?",
    explanation:
      "Synchronized retries create repeating thundering-herd spikes every 1s, 2s, and 4s. Adding random jitter spreads each client's retry across a time window, smoothing traffic so the recovering server isn't flattened again.",
    example: {
      kind: "code",
      label: "Full jitter formula",
      language: "ts",
      body: "const baseMs = 200;\nconst maxMs = 10_000;\nconst cap = Math.min(maxMs, baseMs * 2 ** attempt);\nconst delayMs = Math.random() * cap; // spreads clients evenly",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Exponential_backoff",
    sourceTitle: "Wikipedia — Exponential backoff",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "consistent-hashing",
    title: "Consistent Hashing",
    topic: "distributed-systems",
    difficulty: "intermediate",
    prompt:
      "In a distributed cache, why does `hash(key) % N` cause a cache stampede when a node is added or removed?",
    explanation:
      "Changing `N` in modulo hashing remaps almost every key to a different server at once. Consistent hashing places nodes and keys on a circular ring so adding or removing a node only moves roughly `1/N` of the keys to its neighbor.",
    example: {
      kind: "scenario",
      label: "Adding a 4th Redis node",
      body: "With `hash % 3 -> hash % 4`, ~75% of cached keys miss at once. With consistent hashing, only ~25% of keys move to the new node.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Consistent_hashing",
    sourceTitle: "Wikipedia — Consistent hashing",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "dead-letter-queue",
    title: "Dead-Letter Queues (DLQ)",
    topic: "distributed-systems",
    difficulty: "intermediate",
    prompt:
      "What happens if a single malformed message keeps crashing your queue worker in an infinite retry loop?",
    explanation:
      "A 'poison pill' message can block healthy jobs forever if retried endlessly. After N failed attempts, the queue moves that message to a Dead-Letter Queue so healthy traffic keeps flowing and engineers can inspect and replay it later.",
    example: {
      kind: "scenario",
      label: "Poison pill isolation",
      body: "Job #882 has invalid UTF-8 and crashes the parser 5 times -> moved to `orders-dlq` with error metadata -> worker moves on to Job #883.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Dead_letter_queue",
    sourceTitle: "Wikipedia — Dead letter queue",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "cap-theorem",
    title: "CAP Theorem in Practice",
    topic: "distributed-systems",
    difficulty: "advanced",
    prompt:
      "During a network partition between two data centers, what real choice does CAP force a distributed database to make?",
    explanation:
      "Since network partitions (P) inevitably happen, a distributed store must choose between Consistency (rejecting writes/reads on the isolated side so no stale data is served) or Availability (accepting requests on both sides and reconciling conflicts later).",
    example: {
      kind: "scenario",
      label: "CP vs AP",
      body: "Bank ledger (CP): refuse transfers on the isolated node rather than double-spend. Shopping cart (AP): accept items on both sides and merge carts when the link heals.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/CAP_theorem",
    sourceTitle: "Wikipedia — CAP theorem",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "distributed-tracing-context",
    title: "Distributed Tracing & Trace Context",
    topic: "distributed-systems",
    difficulty: "advanced",
    prompt:
      "When a single user request touches 6 microservices, how do observability tools stitch all the logs and timings into one timeline?",
    explanation:
      "The entry service generates a unique `traceparent` ID and passes it in HTTP/queue headers to every downstream call. Each service records spans tagged with that `traceId` and its `parentSpanId`, reconstructing the full waterfall.",
    example: {
      kind: "code",
      label: "W3C traceparent header",
      language: "http",
      body: "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01\n//           ^  ^trace-id (32 hex)                ^parent-span-id",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Tracing_(software)",
    sourceTitle: "Wikipedia — Tracing (software)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "raft-consensus-leader-election",
    title: "Consensus & Raft Leader Election",
    topic: "distributed-systems",
    difficulty: "advanced",
    prompt:
      "How do 3 or 5 replicated nodes agree on who the single leader is without a human picking one?",
    explanation:
      "In Raft, if followers stop hearing heartbeats from the leader, one starts an election with a randomized timeout and asks peers for votes. Whichever candidate gets a majority (quorum, e.g. 2 of 3) becomes leader and replicates log entries.",
    example: {
      kind: "scenario",
      label: "5-node cluster",
      body: "If 1 node crashes, the remaining 4 can still form a 3-node majority and elect a new leader. If 3 crash, the remaining 2 pause writes to prevent split-brain.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Raft_(algorithm)",
    sourceTitle: "Wikipedia — Raft (algorithm)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "two-phase-commit-blocking",
    title: "Two-Phase Commit (2PC) & Coordinator Blocking",
    topic: "distributed-systems",
    difficulty: "advanced",
    prompt:
      "Why do distributed microservices rarely use Two-Phase Commit (2PC) across independent databases despite its all-or-nothing guarantee?",
    explanation:
      "In 2PC, a coordinator asks every participant to prepare and lock resources (phase 1), then broadcasts commit or abort (phase 2). If the coordinator crashes after participants vote 'yes', they stay stuck holding locks indefinitely—unable to safely commit or roll back until the coordinator recovers.",
    example: {
      kind: "scenario",
      label: "Uncertain participant state",
      body: "Phase 1: Inventory DB and Billing DB both vote YES and hold row locks. Coordinator crashes before sending COMMIT -> both DBs block other writes to those rows until recovery.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Two-phase_commit_protocol",
    sourceTitle: "Wikipedia — Two-phase commit protocol",
    license: "CC-BY-SA-4.0",
  },
];
