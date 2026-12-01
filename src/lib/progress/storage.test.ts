import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  EMPTY_PROGRESS,
  PROGRESS_STORAGE_KEY,
  loadProgress,
  markCardStatus,
  saveProgress,
  toggleBookmark,
} from "@/lib/progress/storage";

describe("progress storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns EMPTY_PROGRESS when nothing is stored", () => {
    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
  });

  it("persists and reloads valid progress", () => {
    let state = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    state = toggleBookmark(state, "card-1");
    saveProgress(state);

    expect(loadProgress()).toEqual({
      masteredIds: ["card-1"],
      reviewIds: [],
      bookmarkedIds: ["card-1"],
    });
  });

  it("keeps mastered and review statuses mutually exclusive", () => {
    const mastered = markCardStatus(EMPTY_PROGRESS, "card-1", "mastered");
    expect(mastered.masteredIds).toEqual(["card-1"]);
    expect(mastered.reviewIds).toEqual([]);

    const review = markCardStatus(mastered, "card-1", "review");
    expect(review.masteredIds).toEqual([]);
    expect(review.reviewIds).toEqual(["card-1"]);
  });

  it("resets safely on corrupt localStorage JSON", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, "{not-valid-json");

    expect(loadProgress()).toEqual(EMPTY_PROGRESS);
    expect(warnSpy).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });
});
