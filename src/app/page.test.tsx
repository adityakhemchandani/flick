import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import Home from "@/app/page";
import { TOPIC_LABELS } from "@/components/deck/constants";
import { getCardArticle } from "@/components/deck/testFixtures";
import { TopicSchema } from "@/lib/cards/schema";
import { resetProgressCache } from "@/lib/progress/storage";
import { resetSoundPreferenceCache } from "@/lib/sound/storage";
import { resetSrsCache } from "@/lib/srs/schedule";
import {
  resetDailyGoalCache,
  resetStreakCache,
} from "@/lib/streak/storage";
import { resetThemeCache } from "@/lib/theme/storage";

describe("Home page seed deck integration", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetProgressCache();
    resetSrsCache();
    resetStreakCache();
    resetDailyGoalCache();
    resetSoundPreferenceCache();
    resetThemeCache();
  });

  it("renders the 60-card seed deck with 12 cards per topic and finds newly added cards via Quick Search", () => {
    render(<Home />);

    expect(screen.getByLabelText("Mastery: 0 of 60 cards")).toHaveTextContent(
      "0/60",
    );

    // Scope to the desktop filter sidebar to avoid responsive mobile duplicate matches.
    const sidebar = screen.getByRole("complementary", {
      name: "Topics and filters",
    });
    expect(
      within(sidebar).getByRole("button", { name: /All topics\s*0\/60/i }),
    ).toHaveAttribute("aria-pressed", "true");

    for (const topic of TopicSchema.options) {
      const label = TOPIC_LABELS[topic];
      expect(
        within(sidebar).getByRole("button", {
          name: new RegExp(`${label}\\s*0/12`, "i"),
        }),
      ).toBeInTheDocument();
    }

    expect(
      within(sidebar).getByRole("button", { name: /Unseen\s*60/i }),
    ).toBeInTheDocument();

    // Jump to one of the newly added cards via Quick Search and verify full example + attribution rendering.
    fireEvent.click(screen.getByRole("button", { name: "Search concepts" }));
    const searchInput = screen.getByRole("combobox", {
      name: "Search concepts",
    });
    fireEvent.change(searchInput, { target: { value: "Compare-and-Swap" } });

    const option = screen.getByRole("option", {
      name: /Compare-and-Swap \(CAS\) & Lock-Free Atomics/i,
    });
    fireEvent.click(option);

    // Scope inside the target card article because AnimatePresence briefly retains the exiting card in jsdom.
    const activeArticle = getCardArticle(
      "Compare-and-Swap (CAS) & Lock-Free Atomics",
    );

    fireEvent.click(
      within(activeArticle).getByRole("button", {
        name: /Reveal explanation/i,
      }),
    );
    expect(
      within(activeArticle).getByText(
        /Atomics\.compareExchange\(counter, 0, expected/,
      ),
    ).toBeInTheDocument();

    const sourceLink = within(activeArticle).getByRole("link", {
      name: /Wikipedia — Compare-and-swap/i,
    });
    expect(sourceLink).toHaveAttribute(
      "href",
      "https://en.wikipedia.org/wiki/Compare-and-swap",
    );
    expect(
      within(activeArticle).getByText("License: CC-BY-SA-4.0"),
    ).toBeInTheDocument();
  });
});
