import { ImageResponse } from "next/og";
import { TOPIC_LABELS } from "@/components/deck/constants";
import { SEED_CARDS } from "@/data/cards";
import { TopicSchema } from "@/lib/cards/schema";

/**
 * Accessible alt text for the OpenGraph social preview image.
 */
export const alt = "flick — Engineering Flashcards";

/**
 * Dimensions (px) for the generated OpenGraph image.
 */
export const size = {
  width: 1200,
  height: 630,
};

/**
 * MIME type for the generated OpenGraph image response.
 */
export const contentType = "image/png";

// Derive topic pills in canonical schema order so labels stay in sync with
// `TOPIC_LABELS`; all 5 pills wrap cleanly into two balanced rows (3 + 2)
// inside the 620px left column of the 1200x630 canvas without clipping.
const TOPICS: readonly string[] = TopicSchema.options.map(
  (topic) => TOPIC_LABELS[topic]
);

/**
 * Generates the 1200x630 PNG OpenGraph social preview card via `next/og`.
 */
export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "#09090b",
          color: "#fafafa",
          position: "relative",
        }}
      >
        {/* Left column: Brand + Value Prop */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "620px",
            height: "100%",
          }}
        >
          {/* Brand lockup */}
          <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
            <svg
              width="58"
              height="58"
              viewBox="0 0 38 38"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="8" y="2.5" width="22" height="22" rx="6" fill="#27272a" stroke="#52525b" strokeWidth="1.25" />
              <rect x="6" y="5.5" width="26" height="24" rx="6.5" fill="#3f3f46" stroke="#71717a" strokeWidth="1.25" />
              <rect x="4" y="9" width="30" height="26" rx="7.5" fill="#18181b" stroke="#52525b" strokeWidth="1.5" />
              <path
                d="M21.5 14.5C18.5 14.2 16.5 15.6 16.5 18.5V29.5"
                stroke="#fafafa"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M13.5 21H20.5"
                stroke="#fafafa"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
              <circle cx="24.5" cy="28" r="2.2" fill="#34d399" />
            </svg>
            <span
              style={{
                fontSize: "44px",
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: "#fafafa",
              }}
            >
              flick
            </span>
          </div>

          {/* Main headline & subtitle */}
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div
              style={{
                fontSize: "58px",
                fontWeight: 700,
                lineHeight: 1.08,
                letterSpacing: "-0.03em",
                color: "#fafafa",
              }}
            >
              Engineering Flashcards
            </div>
            <div style={{ fontSize: "24px", lineHeight: 1.45, color: "#a1a1aa" }}>
              Tactile, open-licensed concept cards for fast daily refreshers and
              architecture prep.
            </div>
          </div>

          {/* Topic pills */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
            {TOPICS.map((topic) => (
              <div
                key={topic}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "8px 14px",
                  borderRadius: "9999px",
                  background: "#18181b",
                  border: "1px solid #27272a",
                  color: "#d4d4d8",
                  fontSize: "16px",
                }}
              >
                {topic}
              </div>
            ))}
          </div>
        </div>

        {/* Right column: Stylized 3-card deck stack */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "390px",
            height: "460px",
            position: "relative",
          }}
        >
          <div
            style={{
              position: "absolute",
              top: "12px",
              width: "310px",
              height: "390px",
              borderRadius: "24px",
              background: "#18181b",
              border: "1px solid #27272a",
              opacity: 0.55,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "34px",
              width: "340px",
              height: "400px",
              borderRadius: "24px",
              background: "#111113",
              border: "1px solid #3f3f46",
              opacity: 0.8,
            }}
          />
          <div
            style={{
              position: "absolute",
              top: "58px",
              width: "370px",
              height: "400px",
              borderRadius: "26px",
              background: "#18181b",
              border: "1.5px solid #52525b",
              padding: "30px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "6px 12px",
                  borderRadius: "9999px",
                  background: "rgba(52, 211, 153, 0.12)",
                  border: "1px solid rgba(52, 211, 153, 0.35)",
                  color: "#34d399",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                {TOPIC_LABELS["distributed-systems"]}
              </div>
              <span style={{ fontSize: "14px", color: "#71717a" }}>
                {`1 / ${SEED_CARDS.length}`}
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              <div style={{ fontSize: "30px", fontWeight: 700, lineHeight: 1.2, color: "#fafafa" }}>
                Idempotency Keys
              </div>
              <div style={{ fontSize: "18px", lineHeight: 1.5, color: "#a1a1aa" }}>
                How do APIs guarantee safe retries without duplicating side
                effects?
              </div>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "18px",
                borderTop: "1px solid #27272a",
                fontSize: "14px",
                color: "#71717a",
              }}
            >
              <span>Swipe or press Space</span>
              <span style={{ color: "#34d399", fontWeight: 600 }}>
                Open-licensed
              </span>
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
