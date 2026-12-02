import { BACKEND_API_CARDS } from "@/data/topics/backend-apis";
import { CONCURRENCY_RUNTIME_CARDS } from "@/data/topics/concurrency-runtime";
import { DATA_STORAGE_CARDS } from "@/data/topics/data-storage";
import { DISTRIBUTED_SYSTEMS_CARDS } from "@/data/topics/distributed-systems";
import { FRONTEND_WEB_CARDS } from "@/data/topics/frontend-web";
import { parseCards, type Card } from "@/lib/cards/schema";

/**
 * Complete validated seed deck combining all topic modules and enforcing schema & unique-ID invariants.
 */
export const SEED_CARDS: readonly Card[] = parseCards([
  ...BACKEND_API_CARDS,
  ...DATA_STORAGE_CARDS,
  ...DISTRIBUTED_SYSTEMS_CARDS,
  ...FRONTEND_WEB_CARDS,
  ...CONCURRENCY_RUNTIME_CARDS,
]);
