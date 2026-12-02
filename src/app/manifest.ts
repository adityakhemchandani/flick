import type { MetadataRoute } from "next";

/**
 * Generates the Web App Manifest (`/manifest.webmanifest`) for installable PWA metadata.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "flick — Engineering Flashcards",
    short_name: "flick",
    description:
      "Master core software engineering concepts in minutes with tactile, open-licensed flashcards.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#09090b",
    icons: [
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
    ],
  };
}
