import type { Card } from "@/lib/cards/schema";

/**
 * Curated open-licensed concept cards covering relational databases, indexing, transactions, and storage engines.
 */
export const DATA_STORAGE_CARDS: Card[] = [
  {
    id: "btree-database-indexes",
    title: "Why Database Indexes Speed Up Reads",
    topic: "data-storage",
    difficulty: "beginner",
    prompt:
      "How does adding an index on `users.email` turn a slow table scan into a near-instant lookup—and what does it cost?",
    explanation:
      "Without an index, the database reads every row one by one to find a match. A B-Tree index keeps sorted keys in a balanced tree so lookups take a handful of hops, at the cost of extra disk space and slightly slower writes.",
    example: {
      kind: "code",
      label: "Creating an index",
      language: "sql",
      body: "CREATE INDEX idx_users_email ON users (email);\n\n-- Now uses Index Scan instead of Seq Scan:\nSELECT id, name FROM users WHERE email = 'ada@example.com';",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/indexes-intro.html",
    sourceTitle: "PostgreSQL Documentation — Indexes Introduction",
    license: "PostgreSQL",
  },
  {
    id: "acid-transactions",
    title: "ACID Transactions",
    topic: "data-storage",
    difficulty: "beginner",
    prompt:
      "When transferring \$50 between two bank accounts, what does wrapping both updates in an ACID transaction guarantee?",
    explanation:
      "Atomicity ensures either both the debit and credit succeed or neither does (no half-finished transfer). Consistency, Isolation, and Durability guarantee valid state, safe concurrent execution, and survival even if power fails right after commit.",
    example: {
      kind: "code",
      label: "Atomic transfer",
      language: "sql",
      body: "BEGIN;\nUPDATE accounts SET balance = balance - 50 WHERE id = 1;\nUPDATE accounts SET balance = balance + 50 WHERE id = 2;\nCOMMIT;",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/ACID",
    sourceTitle: "Wikipedia — ACID",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "normalization-vs-denormalization",
    title: "Normalization vs. Denormalization",
    topic: "data-storage",
    difficulty: "beginner",
    prompt:
      "Why do relational schemas store a user's email in one table instead of copying it onto every order row?",
    explanation:
      "Normalization stores each fact in one place so updating a user's email never leaves stale copies behind. Denormalization intentionally duplicates some fields (like caching `author_name` on a post) when read speed matters more than update simplicity.",
    example: {
      kind: "scenario",
      label: "Order receipt",
      body: "Normalize `users.email` so changing an email updates one row; denormalize `order_items.price_at_purchase` so later price hikes don't alter past receipts.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Database_normalization",
    sourceTitle: "Wikipedia — Database normalization",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "composite-indexes-leftmost-prefix",
    title: "Composite Indexes & Leading Column Order",
    topic: "data-storage",
    difficulty: "beginner",
    prompt:
      "If a table has a B-Tree index on `(tenant_id, created_at)`, why does filtering only by `created_at` usually miss that index?",
    explanation:
      "A multicolumn B-Tree index sorts entries by the first column, then breaks ties by the second. Queries that constrain the leading column (`tenant_id`) jump straight to a narrow slice of the tree, whereas queries skipping it cannot narrow the initial range efficiently.",
    example: {
      kind: "code",
      label: "Leading column efficiency",
      language: "sql",
      body: "CREATE INDEX idx_events_tenant_created ON events (tenant_id, created_at);\n\n-- Fast: constrains leading column\nSELECT * FROM events WHERE tenant_id = 7 AND created_at > '2026-01-01';\n\n-- Usually scans: skips tenant_id\nSELECT * FROM events WHERE created_at > '2026-01-01';",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/indexes-multicolumn.html",
    sourceTitle: "PostgreSQL Documentation — Multicolumn Indexes",
    license: "PostgreSQL",
  },
  {
    id: "n-plus-one-query-problem",
    title: "The N+1 Query Problem",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt:
      "Why can fetching 50 blog posts and rendering each author's name accidentally trigger 51 database queries?",
    explanation:
      "ORMs often load the list of 50 posts in 1 query, then lazily run 1 separate query per post inside a loop to fetch its author. Batching with a `JOIN` or `WHERE id IN (...)` collapses 51 round-trips into 1 or 2.",
    example: {
      kind: "code",
      label: "Fixing N+1 with a batch query",
      language: "sql",
      body: "-- Instead of 50 separate SELECT * FROM authors WHERE id = ?\nSELECT p.id, p.title, a.name\nFROM posts p\nJOIN authors a ON a.id = p.author_id\nLIMIT 50;",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Object%E2%80%93relational_mapping",
    sourceTitle: "Wikipedia — Object-relational mapping",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "postgres-mvcc",
    title: "Multi-Version Concurrency Control (MVCC)",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt:
      "How does PostgreSQL let readers query a table while writers are updating rows—without blocking each other?",
    explanation:
      "Instead of overwriting rows in place, MVCC writes a new version of the row stamped with transaction IDs. Each reader sees a consistent snapshot as of when its query started, so readers never block writers and writers never block readers.",
    example: {
      kind: "scenario",
      label: "Concurrent report",
      body: "A 10-second analytics query starts at 12:00:00 and sees the exact 12:00:00 snapshot, even while checkout transactions update inventory rows at 12:00:03.",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/mvcc-intro.html",
    sourceTitle: "PostgreSQL Documentation — Introduction to MVCC",
    license: "PostgreSQL",
  },
  {
    id: "connection-pooling",
    title: "Database Connection Pooling",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt:
      "Why does opening a fresh Postgres connection on every serverless API request quickly crash the database?",
    explanation:
      "Each Postgres connection spawns a backend process and consumes memory, so thousands of concurrent connections exhaust RAM and CPU. A connection pooler (like PgBouncer) keeps a small set of warm DB connections and multiplexes many app requests across them.",
    example: {
      kind: "scenario",
      label: "Traffic spike",
      body: "500 serverless functions share 20 pooled database connections via PgBouncer instead of opening 500 separate TCP + TLS handshakes against Postgres.",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/runtime-config-connection.html",
    sourceTitle: "PostgreSQL Documentation — Connections and Authentication",
    license: "PostgreSQL",
  },
  {
    id: "write-ahead-log",
    title: "Write-Ahead Logging (WAL)",
    topic: "data-storage",
    difficulty: "intermediate",
    prompt:
      "How does a database guarantee a committed write isn't lost if the server crashes before flushing table pages to disk?",
    explanation:
      "Before modifying data pages in memory, the database appends the change sequentially to a durable Write-Ahead Log on disk. On restart after a crash, it replays the WAL to recover every committed transaction without slow random disk writes on every commit.",
    example: {
      kind: "scenario",
      label: "Crash recovery",
      body: "1. Append 'set balance=90' to WAL on disk.\n2. Reply 'COMMIT OK' to client.\n3. Power fails before data file updates -> DB replays WAL on boot.",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/wal-intro.html",
    sourceTitle: "PostgreSQL Documentation — Write-Ahead Logging (WAL)",
    license: "PostgreSQL",
  },
  {
    id: "read-replicas-replication-lag",
    title: "Read Replicas & Replication Lag",
    topic: "data-storage",
    difficulty: "advanced",
    prompt:
      "A user updates their profile and refreshes the page, but still sees their old bio—why does that happen with read replicas?",
    explanation:
      "Writes go to the primary database and stream asynchronously to read replicas a few milliseconds (or seconds) later. If the refresh hits a replica before the change arrives, the user sees stale data—solved by reading your own writes from the primary.",
    example: {
      kind: "scenario",
      label: "Read-your-writes",
      body: "After `POST /profile`, route that user's reads to the primary DB for 5 seconds (or pass the primary's WAL position) so they always see their own edit.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Replication_(computing)",
    sourceTitle: "Wikipedia — Replication (computing)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "lsm-trees-vs-btrees",
    title: "LSM-Trees vs. B-Trees",
    topic: "data-storage",
    difficulty: "advanced",
    prompt:
      "Why do write-heavy databases like RocksDB and Cassandra use LSM-Trees instead of traditional B-Trees?",
    explanation:
      "B-Trees update fixed-size pages in place, causing random disk writes under heavy inserts. LSM-Trees buffer writes in memory and flush them sequentially as immutable sorted files (SSTables), trading slightly slower point reads for much faster write throughput.",
    example: {
      kind: "scenario",
      label: "Time-series ingestion",
      body: "Ingesting 200k metrics/sec: an LSM-Tree appends sequentially in memory + WAL, then compacts sorted files in the background.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Log-structured_merge-tree",
    sourceTitle: "Wikipedia — Log-structured merge-tree",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "database-sharding",
    title: "Horizontal Sharding Trade-offs",
    topic: "data-storage",
    difficulty: "advanced",
    prompt:
      "When a single database server runs out of disk and write capacity, what breaks when you split tables across multiple shards?",
    explanation:
      "Sharding partitions rows across independent servers by a shard key (like `tenant_id`). It scales writes horizontally, but cross-shard `JOIN`s, global uniqueness constraints, and distributed transactions become slow and complex.",
    example: {
      kind: "scenario",
      label: "Choosing a shard key",
      body: "Sharding by `tenant_id` keeps all of one customer's data on one shard, whereas sharding by random `order_id` forces 'get all orders for customer' to scatter-gather every shard.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Shard_(database_architecture)",
    sourceTitle: "Wikipedia — Shard (database architecture)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "transaction-isolation-levels",
    title: "Transaction Isolation Levels & Serialization",
    topic: "data-storage",
    difficulty: "advanced",
    prompt:
      "PostgreSQL defaults to `READ COMMITTED`, not `SERIALIZABLE`—what anomaly can slip through, and what must your app do if you turn `SERIALIZABLE` on?",
    explanation:
      "Under `READ COMMITTED`, each statement sees a fresh snapshot of committed data, allowing non-repeatable reads and concurrent write skew across checks. `SERIALIZABLE` guarantees results match some one-at-a-time order, but your app must catch serialization failures and retry the transaction.",
    example: {
      kind: "code",
      label: "Strict transaction isolation",
      language: "sql",
      body: "BEGIN ISOLATION LEVEL SERIALIZABLE;\nSELECT count(*) FROM on_call WHERE shift = 'night';\n-- App checks count > 1, then removes a doctor:\nDELETE FROM on_call WHERE doctor_id = 42 AND shift = 'night';\nCOMMIT; -- Fails with SQLSTATE 40001 if a peer raced -> retry",
    },
    sourceUrl: "https://www.postgresql.org/docs/current/transaction-iso.html",
    sourceTitle: "PostgreSQL Documentation — Transaction Isolation",
    license: "PostgreSQL",
  },
];
