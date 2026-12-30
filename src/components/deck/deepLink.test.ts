import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildCardShareUrl,
  copyCardShareUrl,
  getLocationSearchSnapshot,
  getServerLocationSearchSnapshot,
  parseDeepLinkCardId,
  resolveDeepLinkCardId,
  subscribeLocationSearch,
} from "@/components/deck/deepLink";
import { CAP_CARD, TEST_CARDS } from "@/components/deck/testFixtures";

describe("deepLink helpers", () => {
  const originalClipboard = navigator.clipboard;

  afterEach(() => {
    window.history.replaceState({}, "", "/");
    Object.defineProperty(navigator, "clipboard", {
      value: originalClipboard,
      configurable: true,
      writable: true,
    });
  });

  it("parses and trims valid ?card=<id> values while ignoring absent or blank params", () => {
    expect(parseDeepLinkCardId("")).toBeNull();
    expect(parseDeepLinkCardId("?utm_source=slack")).toBeNull();
    expect(parseDeepLinkCardId("?card=")).toBeNull();
    expect(parseDeepLinkCardId("?card=%20%20%20")).toBeNull();
    expect(parseDeepLinkCardId("?card=card-db")).toBe("card-db");
    expect(parseDeepLinkCardId("?utm=docs&card=%20card-db%20&ref=1")).toBe(
      "card-db",
    );
    expect(parseDeepLinkCardId("?card=foo%2Fbar%3Fbaz")).toBe("foo/bar?baz");
  });

  it("resolves only active card IDs and ignores unknown or empty-deck IDs", () => {
    const cards = [...TEST_CARDS, CAP_CARD];
    expect(resolveDeepLinkCardId(cards, "?card=card-cap")).toBe("card-cap");
    expect(resolveDeepLinkCardId(cards, "?card=unknown-card")).toBeNull();
    expect(resolveDeepLinkCardId(cards, "?card=")).toBeNull();
    expect(resolveDeepLinkCardId([], "?card=card-web")).toBeNull();
  });

  it("builds canonical share URLs omitting stale query params and hashes", () => {
    expect(
      buildCardShareUrl("consistent-hashing", {
        origin: "https://flick.example.com",
        pathname: "/",
      }),
    ).toBe("https://flick.example.com/?card=consistent-hashing");

    expect(
      buildCardShareUrl("foo/bar?baz&x=1", {
        origin: "https://flick.example.com",
        pathname: "/study",
      }),
    ).toBe("https://flick.example.com/study?card=foo%2Fbar%3Fbaz%26x%3D1");

    // Reads window.location.origin + pathname and drops existing query/hash fragments.
    window.history.replaceState(
      {},
      "",
      "/?utm_source=slack&card=old-card#section",
    );
    expect(buildCardShareUrl("card-cap")).toBe(
      `${window.location.origin}/?card=card-cap`,
    );

    expect(
      buildCardShareUrl("   ", {
        origin: "https://flick.example.com",
        pathname: "/",
      }),
    ).toBeNull();
    expect(
      buildCardShareUrl("card-web", {
        origin: "null",
        pathname: "/",
      }),
    ).toBeNull();
  });

  it("copies canonical share URLs safely and returns false when clipboard is unavailable or rejects", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
      writable: true,
    });

    window.history.replaceState({}, "", "/?stale=1#top");
    await expect(copyCardShareUrl("card-db")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith(
      `${window.location.origin}/?card=card-db`,
    );

    // Rejecting writeText fails gracefully without throwing.
    writeText.mockRejectedValueOnce(new Error("NotAllowedError"));
    await expect(copyCardShareUrl("card-db")).resolves.toBe(false);

    // Missing clipboard API fails gracefully without throwing.
    Object.defineProperty(navigator, "clipboard", {
      value: undefined,
      configurable: true,
      writable: true,
    });
    await expect(copyCardShareUrl("card-db")).resolves.toBe(false);
  });

  it("exposes deterministic SSR snapshots and shares a single popstate listener across subscribers", () => {
    window.history.replaceState({}, "", "/?card=card-db");
    expect(getServerLocationSearchSnapshot()).toBe("");
    expect(getLocationSearchSnapshot()).toBe("?card=card-db");

    const addSpy = vi.spyOn(window, "addEventListener");
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const listenerA = vi.fn();
    const listenerB = vi.fn();

    const unsubA = subscribeLocationSearch(listenerA);
    const unsubB = subscribeLocationSearch(listenerB);
    expect(
      addSpy.mock.calls.filter(([event]) => event === "popstate"),
    ).toHaveLength(1);

    window.dispatchEvent(new PopStateEvent("popstate"));
    expect(listenerA).toHaveBeenCalledTimes(1);
    expect(listenerB).toHaveBeenCalledTimes(1);

    unsubA();
    expect(
      removeSpy.mock.calls.filter(([event]) => event === "popstate"),
    ).toHaveLength(0);

    unsubB();
    expect(
      removeSpy.mock.calls.filter(([event]) => event === "popstate"),
    ).toHaveLength(1);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});
