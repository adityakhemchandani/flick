import { ImageResponse } from "next/og";

/**
 * Dimensions (px) for the generated Apple touch icon.
 */
export const size = {
  width: 180,
  height: 180,
};

/**
 * MIME type for the generated Apple touch icon response.
 */
export const contentType = "image/png";

/**
 * Generates the 180x180 PNG Apple touch icon via `next/og`.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#09090b",
        }}
      >
        <svg
          width="148"
          height="148"
          viewBox="0 0 38 38"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="8"
            y="2.5"
            width="22"
            height="22"
            rx="6"
            fill="#27272a"
            stroke="#52525b"
            strokeWidth="1.25"
          />
          <rect
            x="6"
            y="5.5"
            width="26"
            height="24"
            rx="6.5"
            fill="#3f3f46"
            stroke="#71717a"
            strokeWidth="1.25"
          />
          <rect
            x="4"
            y="9"
            width="30"
            height="26"
            rx="7.5"
            fill="#18181b"
            stroke="#52525b"
            strokeWidth="1.5"
          />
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
      </div>
    ),
    {
      ...size,
    }
  );
}
