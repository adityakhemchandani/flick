import { ConceptDeck } from "@/components/ConceptDeck";
import { SEED_CARDS } from "@/data/cards";

export default function Home() {
  return <ConceptDeck cards={SEED_CARDS} />;
}
