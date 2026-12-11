import type { JSX } from "react";

const chapters = [
  ["CONNECT", "Connection"],
  ["TOOLS", "Tool discovery"],
  ["P1", "Minimal metadata"],
  ["P2", "Optional fields"],
  ["P3", "Portable manifest"],
  ["P4", "OpenAI manifest"],
  ["P5", "Correct & revalidate"],
  ["N1", "Missing / mismatch"],
  ["N2", "Parse / schema errors"],
  ["N3", "Unsupported actions"],
];

const Chapter = ({
  id,
  title,
  active,
}: {
  id: string;
  title: string;
  active: boolean;
}): JSX.Element => (
  <div
    style={{
      padding: "12px 15px",
      minHeight: 56,
      display: "flex",
      alignItems: "center",
      gap: 8,
      fontSize: 19,
      background: active ? "#0021c7" : "transparent",
      color: active ? "white" : "#677182",
      borderRadius: 5,
      marginBottom: 4,
    }}
  >
    <span
      style={{
        fontFamily: "monospace",
        fontSize: 14,
        display: "inline-block",
        minWidth: 68,
      }}
    >
      {id}
    </span>
    {title}
  </div>
);

export const EvidenceChapters = ({ activeId }: { activeId: string }): JSX.Element => (
  <div style={{ position: "absolute", top: 155, left: 70, width: 310 }}>
    <div style={{ fontSize: 18, letterSpacing: 3, color: "#626e81", marginBottom: 30 }}>
      REVIEW CHAPTERS
    </div>
    {chapters.map(([id, title]) => (
      <Chapter key={id} id={id} title={title} active={activeId === id} />
    ))}
    <div style={{ fontSize: 21, lineHeight: 1.5, marginTop: 35, color: "#626e81" }}>
      Input-only computation.
      <br />
      No file, URL or shell actions.
    </div>
  </div>
);

export const EvidenceHeader = ({ index, total }: { index: number; total: number }): JSX.Element => (
  <div
    style={{
      padding: "48px 70px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      borderBottom: "1px solid #bac0ca",
    }}
  >
    <div style={{ fontSize: 28, fontWeight: 700 }}>
      stark AI Developer Tools{" "}
      <span style={{ fontWeight: 400, color: "#646e80" }}> / MCP review</span>
    </div>
    <div style={{ fontSize: 22, color: "#526076" }}>
      RECORDED PRODUCTION RESPONSES · {index + 1} / {total}
    </div>
  </div>
);
