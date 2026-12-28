import { ImageResponse } from "next/og";

// Generated, not a file in public/: the production image only copies
// .next/standalone and .next/static, so public/ would 404.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#047857",
        color: "#ffffff",
        fontSize: 92,
        fontWeight: 700,
      }}
    >
      Ý Â
    </div>,
    size
  );
}
