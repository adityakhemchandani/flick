// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { isValidElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppleIcon, {
  contentType as appleIconContentType,
  size as appleIconSize,
} from "@/app/apple-icon";
import manifest from "@/app/manifest";
import OpenGraphImage, {
  alt as ogAlt,
  contentType as ogContentType,
  size as ogSize,
} from "@/app/opengraph-image";
import { TOPIC_LABELS } from "@/components/deck/constants";
import { SEED_CARDS } from "@/data/cards";
import { TopicSchema } from "@/lib/cards/schema";

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-geist-sans" }),
  Geist_Mono: () => ({ variable: "--font-geist-mono" }),
  Capriola: () => ({ variable: "--font-display" }),
}));

const REPO_ROOT = path.resolve(__dirname, "../..");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function collectTextNodes(node: unknown, out: string[] = []): string[] {
  if (typeof node === "string") {
    const trimmed = node.trim();
    if (trimmed.length > 0) {
      out.push(trimmed);
    }
    return out;
  }

  if (typeof node === "number") {
    out.push(String(node));
    return out;
  }

  if (Array.isArray(node)) {
    for (const child of node) {
      collectTextNodes(child, out);
    }
    return out;
  }

  if (isValidElement(node) && isRecord(node.props)) {
    collectTextNodes(node.props.children, out);
  }

  return out;
}

describe("App metadata, viewport, manifest, and brand icons", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it("exports expected title, description, openGraph, twitter, and adaptive viewport in layout.tsx", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("VERCEL_URL", "");
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;

    const { metadata, viewport } = await import("@/app/layout");

    expect(metadata.title).toEqual({
      default: "flick — Engineering Flashcards",
      template: "%s — flick",
    });
    expect(metadata.applicationName).toBe("flick");
    expect(metadata.description).toEqual(expect.stringContaining("flashcards"));
    expect(metadata.metadataBase).toEqual(new URL("http://localhost:3000/"));

    expect(metadata.openGraph).toMatchObject({
      type: "website",
      siteName: "flick",
      title: "flick — Engineering Flashcards",
      description: metadata.description,
      url: "/",
    });

    expect(metadata.twitter).toMatchObject({
      card: "summary_large_image",
      title: "flick — Engineering Flashcards",
      description: metadata.description,
    });

    expect(viewport.themeColor).toEqual([
      { media: "(prefers-color-scheme: light)", color: "#fafafa" },
      { media: "(prefers-color-scheme: dark)", color: "#09090b" },
    ]);
  });

  it("resolves metadataBase across env var priority and falls back safely on invalid URLs", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://flick.example.com");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "prod.vercel.app");
    const fromExplicit = await import("@/app/layout");
    expect(fromExplicit.metadata.metadataBase).toEqual(
      new URL("https://flick.example.com/")
    );

    vi.resetModules();
    delete process.env.NEXT_PUBLIC_SITE_URL;
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "flick-prod.vercel.app");
    vi.stubEnv("VERCEL_URL", "flick-preview.vercel.app");
    const fromVercelProd = await import("@/app/layout");
    expect(fromVercelProd.metadata.metadataBase).toEqual(
      new URL("https://flick-prod.vercel.app/")
    );

    vi.resetModules();
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    vi.stubEnv("VERCEL_URL", "flick-preview.vercel.app");
    const fromVercelPreview = await import("@/app/layout");
    expect(fromVercelPreview.metadata.metadataBase).toEqual(
      new URL("https://flick-preview.vercel.app/")
    );

    vi.resetModules();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "ftp://invalid-scheme.example.com");
    const fromInvalid = await import("@/app/layout");
    expect(fromInvalid.metadata.metadataBase).toEqual(
      new URL("http://localhost:3000/")
    );
    expect(warnSpy).toHaveBeenCalledOnce();
  });

  it("returns standalone web app manifest with brand icons", () => {
    const data = manifest();

    expect(data).toMatchObject({
      name: "flick — Engineering Flashcards",
      short_name: "flick",
      start_url: "/",
      display: "standalone",
      background_color: "#09090b",
      theme_color: "#09090b",
    });
    expect(data.icons).toEqual([
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
      {
        src: "/apple-icon",
        sizes: "180x180",
        type: "image/png",
      },
    ]);
  });

  it("replaces default favicon.ico and unused public starter SVGs with stacked-card icon.svg", () => {
    expect(
      fs.existsSync(path.join(REPO_ROOT, "src/app/favicon.ico"))
    ).toBe(false);

    for (const starterSvg of [
      "file.svg",
      "globe.svg",
      "next.svg",
      "vercel.svg",
      "window.svg",
    ]) {
      expect(
        fs.existsSync(path.join(REPO_ROOT, "public", starterSvg))
      ).toBe(false);
    }

    const iconSvgPath = path.join(REPO_ROOT, "src/app/icon.svg");
    expect(fs.existsSync(iconSvgPath)).toBe(true);

    const svg = fs.readFileSync(iconSvgPath, "utf8");
    expect(svg).toContain('viewBox="0 0 38 38"');
    expect(svg).toContain('fill="#18181b"');
    expect(svg).toContain('stroke="#52525b"');
    expect(svg).toContain('stroke="#fafafa"');
    expect(svg).toContain('fill="#34d399"');
  });

  it("renders valid PNG responses for apple-icon (180x180) and opengraph-image (1200x630)", async () => {
    expect(appleIconSize).toEqual({ width: 180, height: 180 });
    expect(appleIconContentType).toBe("image/png");

    const appleRes = AppleIcon();
    expect(appleRes.status).toBe(200);
    expect(appleRes.headers.get("content-type")).toContain("image/png");
    const appleBuffer = await appleRes.arrayBuffer();
    const appleBytes = new Uint8Array(appleBuffer);
    const appleView = new DataView(appleBuffer);
    // PNG magic bytes: 89 50 4E 47, followed by IHDR width/height at offsets 16 and 20
    expect(Array.from(appleBytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(appleView.getUint32(16)).toBe(180);
    expect(appleView.getUint32(20)).toBe(180);

    expect(ogAlt).toBe("flick — Engineering Flashcards");
    expect(ogSize).toEqual({ width: 1200, height: 630 });
    expect(ogContentType).toBe("image/png");

    const ogRes = OpenGraphImage();
    expect(ogRes.status).toBe(200);
    expect(ogRes.headers.get("content-type")).toContain("image/png");
    const ogBuffer = await ogRes.arrayBuffer();
    const ogBytes = new Uint8Array(ogBuffer);
    const ogView = new DataView(ogBuffer);
    expect(Array.from(ogBytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(ogView.getUint32(16)).toBe(1200);
    expect(ogView.getUint32(20)).toBe(630);
  });

  it("renders dynamic SEED_CARDS.length counter and canonical TOPIC_LABELS in opengraph-image", async () => {
    let capturedElement: unknown = null;
    let capturedOptions: unknown = null;

    vi.resetModules();
    vi.doMock("next/og", () => ({
      ImageResponse: class MockImageResponse {
        constructor(element: unknown, options?: unknown) {
          capturedElement = element;
          capturedOptions = options;
        }
      },
    }));

    try {
      const { default: DynamicOpenGraphImage } = await import(
        "@/app/opengraph-image"
      );
      DynamicOpenGraphImage();

      expect(capturedOptions).toEqual({ width: 1200, height: 630 });

      const texts = collectTextNodes(capturedElement);
      const expectedTopics = TopicSchema.options.map(
        (topic) => TOPIC_LABELS[topic]
      );

      expect(texts).toContain(`1 / ${SEED_CARDS.length}`);
      expect(texts).not.toContain("1 / 50");

      const firstTopicIndex = texts.indexOf(expectedTopics[0]);
      expect(firstTopicIndex).toBeGreaterThanOrEqual(0);
      expect(
        texts.slice(firstTopicIndex, firstTopicIndex + expectedTopics.length)
      ).toEqual(expectedTopics);

      for (const staleLabel of ["Data Storage", "Frontend", "Concurrency"]) {
        expect(texts).not.toContain(staleLabel);
      }
    } finally {
      vi.doUnmock("next/og");
    }
  });

  it("derives the opengraph card counter dynamically when SEED_CARDS length changes", async () => {
    let capturedElement: unknown = null;

    vi.resetModules();
    vi.doMock("next/og", () => ({
      ImageResponse: class MockImageResponse {
        constructor(element: unknown) {
          capturedElement = element;
        }
      },
    }));
    vi.doMock("@/data/cards", () => ({
      SEED_CARDS: Array.from({ length: 72 }, () => SEED_CARDS[0]),
    }));

    try {
      const { default: DynamicOpenGraphImage } = await import(
        "@/app/opengraph-image"
      );
      DynamicOpenGraphImage();

      const texts = collectTextNodes(capturedElement);
      expect(texts).toContain("1 / 72");
      expect(texts).not.toContain(`1 / ${SEED_CARDS.length}`);
    } finally {
      vi.doUnmock("@/data/cards");
      vi.doUnmock("next/og");
    }
  });
});
