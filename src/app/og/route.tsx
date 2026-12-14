import { ImageResponse } from "next/og";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg,#efebe2 0%,#e2dafc 100%)", color: "#1d1530" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 40, fontWeight: 700 }}>
        <svg width="56" height="56" viewBox="0 0 22 22"><rect width="22" height="22" rx="7" fill="#1d1530" /><path d="M11 5.5v5.5l3.6 2.2" fill="none" stroke="#c9b8ff" strokeWidth="2" strokeLinecap="round" /></svg>
        pactia
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 84, fontWeight: 700, lineHeight: 1.1 }}>
        <span>Every deal has a clock.</span>
        <span style={{ color: "#7b5cff" }}>Get paid for the extra time.</span>
      </div>
      <div style={{ fontSize: 30, color: "#6f6a60" }}>Usage rights tracking and renewals for UGC creators</div>
    </div>,
    { width: 1200, height: 630 },
  );
}
