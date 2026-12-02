import { ConceptDeck } from "@/components/ConceptDeck";
import { SEED_CARDS } from "@/data/cards";

/**
 * Home route rendering the interactive concept deck from validated seed cards.
 */
export default function Home() {
  return <ConceptDeck cards={SEED_CARDS} />;
}
