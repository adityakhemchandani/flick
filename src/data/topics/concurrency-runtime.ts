import type { Card } from "@/lib/cards/schema";

/**
 * Curated open-licensed concept cards covering concurrency, synchronization, memory management, and language runtimes.
 */
export const CONCURRENCY_RUNTIME_CARDS: Card[] = [
  {
    id: "processes-vs-threads",
    title: "Processes vs. Threads",
    topic: "concurrency-runtime",
    difficulty: "beginner",
    prompt:
      "What is the main difference in memory sharing between two OS processes and two threads in the same process?",
    explanation:
      "Each process has its own isolated memory space—if one crashes, others stay safe, though sharing data requires IPC. Threads inside one process share the same heap memory, making communication fast but requiring synchronization to avoid data races.",
    example: {
      kind: "scenario",
      label: "Browser tabs vs workers",
      body: "Chrome runs separate tabs as isolated processes so one crashing tab doesn't take down the browser, while background threads inside a tab share memory.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Thread_(computing)",
    sourceTitle: "Wikipedia — Thread (computing)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "concurrency-vs-parallelism",
    title: "Concurrency vs. Parallelism",
    topic: "concurrency-runtime",
    difficulty: "beginner",
    prompt:
      "Can a single-core CPU run code concurrently without running it in parallel?",
    explanation:
      "Yes! Concurrency is about structuring a program to juggle multiple tasks (switching between them while waiting on I/O). Parallelism is executing multiple tasks at the exact same instant across multiple CPU cores.",
    example: {
      kind: "scenario",
      label: "One chef vs two chefs",
      body: "Concurrency: 1 chef chops onions while pasta boils (interleaving). Parallelism: 2 chefs chopping on 2 cutting boards at the exact same moment.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Concurrency_(computer_science)",
    sourceTitle: "Wikipedia — Concurrency (computer science)",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "js-event-loop-blocking",
    title: "The Event Loop & Blocking the Main Thread",
    topic: "concurrency-runtime",
    difficulty: "beginner",
    prompt:
      "Why does a single synchronous `while` loop freeze every other user request on a Node.js server?",
    explanation:
      "JavaScript runs application code on a single event-loop thread. Async I/O (network, disk) yields control back to the loop while waiting, but heavy synchronous CPU work hogs the thread so no other callbacks can run until it finishes.",
    example: {
      kind: "code",
      label: "Non-blocking vs blocking",
      language: "ts",
      body: "// Good: yields to event loop while hashing\nconst hash = await crypto.scryptAsync(password, salt, 64);\n\n// Bad: freezes all incoming HTTP requests during sync loop\nconst hashSync = crypto.scryptSync(password, salt, 64);",
    },
    sourceUrl: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop",
    sourceTitle: "MDN Web Docs — The event loop",
    license: "CC-BY-SA-2.5",
  },
  {
    id: "thread-pools-bounded-concurrency",
    title: "Thread Pools & Bounded Concurrency",
    topic: "concurrency-runtime",
    difficulty: "beginner",
    prompt:
      "Why do backend servers reuse a fixed thread pool instead of spawning a brand-new OS thread for every incoming request?",
    explanation:
      "Creating and destroying OS threads allocates stack memory and kernel state on every task, and thousands of active threads waste CPU thrashing on context switches. A thread pool keeps a bounded set of pre-warmed worker threads pulling jobs from a queue, capping memory and keeping throughput predictable.",
    example: {
      kind: "scenario",
      label: "Traffic burst handling",
      body: "A 4-core server runs a pool of 16 worker threads with a bounded task queue: 500 burst requests wait briefly in line instead of spawning 500 threads and exhausting RAM.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Thread_pool",
    sourceTitle: "Wikipedia — Thread pool",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "race-conditions-mutexes",
    title: "Race Conditions & Mutual Exclusion",
    topic: "concurrency-runtime",
    difficulty: "intermediate",
    prompt:
      "Why can two threads each running `count = count + 1` 1,000 times end up with `count` less than 2,000?",
    explanation:
      "`count + 1` is three steps: read, add, write. Without a lock (mutex) or atomic instruction, both threads can read `10`, both compute `11`, and both write `11`—losing an increment.",
    example: {
      kind: "scenario",
      label: "Lost update",
      body: "Thread A reads 10. Thread B reads 10. Thread A writes 11. Thread B writes 11. Result is 11 instead of 12 unless protected by a mutex or atomic `fetch_add`.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Race_condition",
    sourceTitle: "Wikipedia — Race condition",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "deadlocks-lock-ordering",
    title: "Deadlocks & Lock Ordering",
    topic: "concurrency-runtime",
    difficulty: "intermediate",
    prompt:
      "How do two threads freeze forever waiting on each other, and what simple rule prevents it?",
    explanation:
      "A deadlock occurs when Thread A holds Lock 1 and waits for Lock 2, while Thread B holds Lock 2 and waits for Lock 1. Always acquiring locks in a consistent global order (e.g., lower account ID first) breaks the cycle.",
    example: {
      kind: "code",
      label: "Ordered locking",
      language: "ts",
      body: "// Always lock the smaller ID first so A->B and B->A never deadlock\nconst [first, second] = fromId < toId ? [fromId, toId] : [toId, fromId];",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Deadlock",
    sourceTitle: "Wikipedia — Deadlock",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "rust-ownership-borrowing",
    title: "Ownership & Exclusive Mutable Borrows",
    topic: "concurrency-runtime",
    difficulty: "intermediate",
    prompt:
      "Why does Rust allow either many read-only references (`&T`) or one mutable reference (`&mut T`), never both?",
    explanation:
      "Enforcing 'aliasing XOR mutability' at compile time rules out data races and use-after-free bugs without a garbage collector. If a mutable reference exists, no other code can read or mutate that value concurrently.",
    example: {
      kind: "code",
      label: "Borrow checker guard",
      language: "rust",
      body: "let mut count = 1;\nlet r1 = &count;\n// let r2 = &mut count; // compile error while r1 is still used\nprintln!(\"{r1}\");",
    },
    sourceUrl: "https://doc.rust-lang.org/book/ch04-02-references-and-borrowing.html",
    sourceTitle: "The Rust Programming Language — References and Borrowing",
    license: "MIT OR Apache-2.0",
  },
  {
    id: "backpressure-streams",
    title: "Backpressure in Streams",
    topic: "concurrency-runtime",
    difficulty: "intermediate",
    prompt:
      "What happens when a fast producer emits 100 MB/s to a slow consumer that can only write 10 MB/s—and how does backpressure stop an OOM crash?",
    explanation:
      "Without flow control, the consumer buffers unread data in RAM until it crashes with Out-Of-Memory. Backpressure lets the consumer signal 'slow down' upstream so the producer pauses reading until buffer space frees up.",
    example: {
      kind: "code",
      label: "Node.js stream.pipeline",
      language: "ts",
      body: "import { pipeline } from \"node:stream/promises\";\n// Automatically pauses readable stream when writable buffer is full\nawait pipeline(fastReadable, slowGzip, diskWritable);",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Backpressure_routing",
    sourceTitle: "Wikipedia — Backpressure",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "garbage-collection-stop-the-world",
    title: "Garbage Collection & Tail Latency",
    topic: "concurrency-runtime",
    difficulty: "advanced",
    prompt:
      "Why can a garbage-collected service have a 5ms median latency (p50) but sudden 200ms p99 spikes?",
    explanation:
      "When heap memory fills up, tracing garbage collectors occasionally pause application threads ('stop-the-world') to mark and sweep unreachable objects. Reducing short-lived allocations or tuning generational GC keeps tail latency predictable.",
    example: {
      kind: "scenario",
      label: "Allocation churn",
      body: "Creating 10,000 temporary objects per request triggers frequent GC cycles; reusing buffers or streaming JSON cuts p99 latency spikes dramatically.",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Tracing_garbage_collection",
    sourceTitle: "Wikipedia — Tracing garbage collection",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "memory-leaks-retained-closures",
    title: "Memory Leaks via Retained Listeners",
    topic: "concurrency-runtime",
    difficulty: "advanced",
    prompt:
      "In a garbage-collected language like JavaScript, how can memory still leak and grow until the process crashes?",
    explanation:
      "A garbage collector only frees objects that are unreachable. If you register event listeners, timers, or cache entries without cleaning them up, those references keep their closures and huge parent objects alive forever.",
    example: {
      kind: "code",
      label: "Cleaning up listeners",
      language: "ts",
      body: "useEffect(() => {\n  window.addEventListener(\"resize\", onResize);\n  return () => window.removeEventListener(\"resize\", onResize);\n}, []);",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Memory_leak",
    sourceTitle: "Wikipedia — Memory leak",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "structured-concurrency-cancellation",
    title: "Structured Concurrency & Cancellation",
    topic: "concurrency-runtime",
    difficulty: "advanced",
    prompt:
      "If a user cancels a request halfway through, how do you prevent orphaned background tasks from wasting DB and CPU work?",
    explanation:
      "Structured concurrency ties child tasks' lifetimes to their parent scope using an `AbortSignal` or context. When the parent request aborts or times out, cancellation propagates down so all child fetches and queries stop cleanly.",
    example: {
      kind: "code",
      label: "Propagating AbortSignal",
      language: "ts",
      body: "const controller = new AbortController();\nsetTimeout(() => controller.abort(), 2000);\n\nawait fetch(\"https://api.example.com/slow\", { signal: controller.signal });",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Structured_concurrency",
    sourceTitle: "Wikipedia — Structured concurrency",
    license: "CC-BY-SA-4.0",
  },
  {
    id: "compare-and-swap-atomics",
    title: "Compare-and-Swap (CAS) & Lock-Free Atomics",
    topic: "concurrency-runtime",
    difficulty: "advanced",
    prompt:
      "How can multiple threads safely update a shared counter without acquiring a mutex—and what subtle bug is the ABA problem?",
    explanation:
      "Compare-and-swap (CAS) is a single atomic CPU instruction that writes a new value only if the memory location still holds the expected value; if another thread changed it first, CAS fails and the caller retries. In lock-free structures, this can still hit the ABA problem when a value changes from A to B and back to A undetected.",
    example: {
      kind: "code",
      label: "Lock-free CAS retry loop",
      language: "ts",
      body: "// Atomically increment SharedArrayBuffer slot without a mutex\nlet expected = Atomics.load(counter, 0);\nwhile (true) {\n  const actual = Atomics.compareExchange(counter, 0, expected, expected + 1);\n  if (actual === expected) break;\n  expected = actual; // another thread won; retry with its value\n}",
    },
    sourceUrl: "https://en.wikipedia.org/wiki/Compare-and-swap",
    sourceTitle: "Wikipedia — Compare-and-swap",
    license: "CC-BY-SA-4.0",
  },
];
