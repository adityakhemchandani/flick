import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptDeck } from "@/components/ConceptDeck";
import {
  CAP_CARD,
  getCardArticle,
  TEST_CARDS,
} from "@/components/deck/testFixtures";
import {
  SOUND_STORAGE_KEY,
  resetAudioContext,
  resetSoundPreferenceCache,
} from "@/lib/sound";
import * as sfxModule from "@/lib/sound/sfx";

describe("ConceptDeck tactile SFX & SoundToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetSoundPreferenceCache();
    resetAudioContext();
  });

  it("renders SoundToggle beside ThemeToggle in header, documents M in legend, and persists mute state", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={TEST_CARDS} />);

    const header = screen.getByRole("banner");
    const soundBtn = within(header).getByRole("button", {
      name: "Mute sound effects",
    });
    const themeBtn = within(header).getByRole("button", {
      name: /Switch to (dark|light) mode/i,
    });
    expect(soundBtn).toBeInTheDocument();
    expect(themeBtn).toBeInTheDocument();
    expect(soundBtn).toHaveAttribute("aria-pressed", "false");

    // Verify 'Mute sound' -> 'M' entry in Shortcuts legend
    const shortcutsAside = screen.getByRole("complementary", {
      name: "Shortcuts and gestures",
    });
    const muteLegendItem = within(shortcutsAside)
      .getByText("Mute sound")
      .closest("li");
    expect(muteLegendItem).not.toBeNull();
    if (muteLegendItem) {
      expect(within(muteLegendItem).getByText("M")).toBeInTheDocument();
    }

    // Clicking SoundToggle mutes sound and persists to localStorage without playing tick
    fireEvent.click(soundBtn);
    const unmuteBtn = within(header).getByRole("button", {
      name: "Unmute sound effects",
    });
    expect(unmuteBtn).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(playSoundSpy).not.toHaveBeenCalled();

    // Clicking again unmutes sound, persists 'enabled', and plays 'tick'
    fireEvent.click(unmuteBtn);
    expect(
      within(header).getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });

  it("toggles mute with M shortcut and ignores M inside inputs or with modifier keys", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={TEST_CARDS} />);
    const header = screen.getByRole("banner");

    // Press 'm' -> mutes
    fireEvent.keyDown(window, { key: "m" });
    expect(
      within(header).getByRole("button", { name: "Unmute sound effects" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    expect(playSoundSpy).not.toHaveBeenCalled();

    // Modifier keys with M must be ignored
    fireEvent.keyDown(window, { key: "m", ctrlKey: true });
    fireEvent.keyDown(window, { key: "m", metaKey: true });
    fireEvent.keyDown(window, { key: "m", altKey: true });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");

    // Input/textarea targets must ignore M
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "M" });
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("muted");
    document.body.removeChild(input);

    // Uppercase 'M' outside inputs -> unmutes and plays 'tick'
    fireEvent.keyDown(window, { key: "M" });
    expect(
      within(header).getByRole("button", { name: "Mute sound effects" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe("enabled");
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });

  it("plays tactile sound effects on reveal, master, review, bookmark, and undo", () => {
    const playSoundSpy = vi.spyOn(sfxModule, "playSound");

    render(<ConceptDeck cards={[...TEST_CARDS, CAP_CARD]} />);

    // 1. Reveal via Space -> 'flip'
    fireEvent.keyDown(window, { code: "Space", key: " " });
    expect(playSoundSpy).toHaveBeenLastCalledWith("flip");

    // 2. Master via Got it button -> 'master'
    fireEvent.click(screen.getByRole("button", { name: "Got it" }));
    expect(playSoundSpy).toHaveBeenLastCalledWith("master");

    // 3. Reveal card 2 via button -> 'flip', then Review via '1' -> 'review'
    const mvccCard = getCardArticle("PostgreSQL MVCC");
    fireEvent.click(
      within(mvccCard).getByRole("button", { name: "Reveal explanation" }),
    );
    expect(playSoundSpy).toHaveBeenLastCalledWith("flip");

    fireEvent.keyDown(window, { key: "1" });
    expect(playSoundSpy).toHaveBeenLastCalledWith("review");

    // 4. Bookmark active card via button -> 'tick'
    const capCard = getCardArticle("CAP Theorem");
    fireEvent.click(
      within(capCard).getByRole("button", { name: "Bookmark card" }),
    );
    expect(playSoundSpy).toHaveBeenLastCalledWith("tick");

    // 5. Undo via button -> 'tick'
    playSoundSpy.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(playSoundSpy).toHaveBeenCalledWith("tick");

    playSoundSpy.mockRestore();
  });
});
