import { ImageResponse } from "next/og";

export const alt = "Prompt+ — Free AI Prompt Architect & Extension";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          backgroundColor: "#09090b",
          backgroundImage:
            "radial-gradient(circle at 85% 15%, rgba(6, 182, 212, 0.18), transparent 45%), radial-gradient(circle at 15% 85%, rgba(14, 116, 144, 0.14), transparent 45%)",
          color: "#f4f4f5",
          fontFamily: "sans-serif",
        }}
      >
        {/* Top bar: Brand + badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                backgroundColor: "#121215",
                border: "1px solid #1e1e24",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "26px",
                fontWeight: 800,
                color: "#06b6d4",
              }}
            >
              P+
            </div>
            <div style={{ display: "flex", alignItems: "baseline", fontSize: "28px", fontWeight: 800 }}>
              <span style={{ color: "#22d3ee" }}>P</span>
              <span style={{ color: "#f4f4f5" }}>rompt</span>
              <span style={{ color: "#06b6d4", marginLeft: "2px" }}>+</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "8px 16px",
              borderRadius: "9999px",
              backgroundColor: "rgba(6, 182, 212, 0.12)",
              border: "1px solid rgba(6, 182, 212, 0.35)",
              color: "#22d3ee",
              fontSize: "16px",
              fontWeight: 600,
            }}
          >
            Web App &amp; Browser Extension
          </div>
        </div>

        {/* Center: Headline + Subhead */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "20px",
            maxWidth: "960px",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "58px",
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.03em",
              color: "#f4f4f5",
            }}
          >
            <span>Turn a rough request into</span>
            <span style={{ color: "#06b6d4" }}>clearer instructions</span>
          </div>
          <div
            style={{
              fontSize: "25px",
              fontWeight: 400,
              lineHeight: 1.45,
              color: "#a1a1aa",
            }}
          >
            Review, edit, and reuse structured prompts across ChatGPT, Claude, and Gemini.
          </div>
        </div>

        {/* Bottom: Honest capability pills + domain */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            paddingTop: "24px",
            borderTop: "1px solid #1e1e24",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            {["Free to Use", "On-Device & Built-In Processing", "Prompt Vault"].map((label) => (
              <div
                key={label}
                style={{
                  padding: "8px 16px",
                  borderRadius: "10px",
                  backgroundColor: "#121215",
                  border: "1px solid #1e1e24",
                  color: "#e4e4e7",
                  fontSize: "16px",
                  fontWeight: 500,
                }}
              >
                {label}
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: "18px",
              fontWeight: 600,
              color: "#0e7490",
            }}
          >
            prompt-plus-three.vercel.app
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
