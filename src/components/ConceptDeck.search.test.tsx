import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";
import { resetProgressCache } from "@/lib/progress/storage";

const THREE_CARDS = [...TEST_CARDS, CAP_CARD];

describe("ConceptDeck Quick Search", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
  });

  it("opens via Cmd+K, Ctrl+K, /, and header Search button, and closes on Escape without changing active card", () => {
    render(<ConceptDeck cards={THREE_CARDS} />);

    // Open with Cmd+K
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(
      screen.getByRole("dialog", { name: "Quick search concepts" }),
    ).toBeInTheDocument();

    // Toggle closed with Ctrl+K
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();

    // Reveal first card, then open with / and close with Escape -> card and reveal state stay intact
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "/" });
    expect(
      screen.getByRole("dialog", { name: "Quick search concepts" }),
    ).toBeInTheDocument();

    // Deck shortcuts are suppressed while Quick Search is open
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "1" });
    fireEvent.keyDown(window, { key: "Escape" });

    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();
    expect(
      screen.getByText("Repeating PUT yields the same server state."),
    ).toBeInTheDocument();

    // Open via header Search button and verify focus returns on Escape
    const searchBtn = screen.getByRole("button", { name: "Search concepts" });
    searchBtn.focus();
    fireEvent.click(searchBtn);
    expect(
      screen.getByRole("dialog", { name: "Quick search concepts" }),
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(document.activeElement).toBe(searchBtn);
  });

  it("filters concepts, navigates via keyboard, jumps to a filtered-out card, and resets filters and reveal state", () => {
    render(<ConceptDeck cards={THREE_CARDS} />);

    // Narrow to Backend & APIs (only card-web is visible) and reveal it
    fireEvent.click(
      screen.getAllByRole("button", { name: /Backend & APIs/i })[0],
    );
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    // Open Quick Search via / and search for a concept outside Backend & APIs ("CAP")
    fireEvent.keyDown(window, { key: "/" });
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    fireEvent.change(input, { target: { value: "CAP" } });

    const options = screen.getAllByRole("option");
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent("CAP Theorem");

    fireEvent.keyDown(input, { key: "Enter" });

    // Palette closes, filters reset so CAP Theorem is active, and explanation is collapsed
    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("CAP Theorem")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(desktop).getByRole("button", { name: /All topics/i }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("preserves active filters when jumping to an already-visible card via pointer click", () => {
    const fourCards = [
      ...THREE_CARDS,
      {
        ...TEST_CARDS[0],
        id: "card-web-2",
        title: "CORS Preflight Requests",
        prompt: "When does a browser send an OPTIONS preflight request?",
      },
    ];
    render(<ConceptDeck cards={fourCards} />);

    // Filter to Backend & APIs (2 cards visible: card-web and card-web-2) and reveal card-web
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    const backendButton = within(desktop).getByRole("button", {
      name: /Backend & APIs/i,
    });
    fireEvent.click(backendButton);
    fireEvent.click(screen.getByRole("button", { name: "Reveal explanation" }));

    // Open Quick Search via header Search button, filter to CORS, and click the option
    fireEvent.click(screen.getByRole("button", { name: "Search concepts" }));
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    fireEvent.change(input, { target: { value: "CORS" } });
    fireEvent.click(screen.getByRole("option", { name: /CORS Preflight/i }));

    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("CORS Preflight Requests")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal explanation" }),
    ).toBeInTheDocument();
    expect(backendButton).toHaveAttribute("aria-pressed", "true");
  });

  it("jumps to a filtered-out card when searching by explanation or example keywords", () => {
    render(<ConceptDeck cards={THREE_CARDS} />);

    // Narrow to Backend & APIs so PostgreSQL MVCC is filtered out
    const desktop = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    fireEvent.click(
      within(desktop).getByRole("button", { name: /Backend & APIs/i }),
    );
    expect(screen.getByText("Idempotent HTTP Methods")).toBeInTheDocument();

    // Open Quick Search and query an example-only timestamp ("12:03") from PostgreSQL MVCC
    fireEvent.keyDown(window, { key: "/" });
    const input = screen.getByRole("combobox", { name: "Search concepts" });
    fireEvent.change(input, { target: { value: "12:03" } });

    const option = screen.getByRole("option", {
      name: /PostgreSQL MVCC.*Matched in example/i,
    });
    expect(option).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Enter" });

    // Palette closes, topic filter resets to All topics, and PostgreSQL MVCC is now active
    expect(
      screen.queryByRole("dialog", { name: "Quick search concepts" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("PostgreSQL MVCC")).toBeInTheDocument();
    expect(
      within(desktop).getByRole("button", { name: /All topics/i }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});
