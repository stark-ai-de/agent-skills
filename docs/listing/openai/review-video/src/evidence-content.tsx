import type { JSX } from "react";
import { interpolate } from "remotion";
import type rows from "./evidence.json";

type EvidenceRow = (typeof rows)[number];

const PayloadPane = ({ value, response }: { value: unknown; response: boolean }): JSX.Element => (
  <div
    style={{
      width: response ? "49%" : "51%",
      height: 520,
      background: response ? "#10151f" : "white",
      ...(response ? { color: "#f0f2f4" } : { border: "1px solid #c3cad4" }),
      padding: 24,
      borderRadius: 10,
    }}
  >
    <div style={{ fontSize: 17, letterSpacing: 2, color: response ? "#b8f2d0" : "#687488" }}>
      {response ? "ACTUAL SERVER RESPONSE" : "SUPPLIED REQUEST"}
    </div>
    <pre
      style={{
        fontSize: 21,
        lineHeight: 1.36,
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        maxHeight: 445,
        overflow: "hidden",
      }}
    >
      {JSON.stringify(value, null, 2)}
    </pre>
  </div>
);

const EvidenceTitle = ({ row, verdict }: { row: EvidenceRow; verdict: string }): JSX.Element => (
  <>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div style={{ fontSize: 19, color: "#0021c7", fontWeight: 700, letterSpacing: 2 }}>
        {row.id} {"step" in row ? row.step : ""}
      </div>
      <div
        style={{
          background: "#b8f2d0",
          padding: "10px 20px",
          borderRadius: 4,
          fontSize: 20,
          fontWeight: 700,
        }}
      >
        {verdict}
      </div>
    </div>
    <h1 style={{ fontSize: 51, letterSpacing: -1.7, margin: "18px 0" }}>{row.title}</h1>
    <p style={{ fontSize: 24, lineHeight: 1.4, color: "#526076", height: 83, margin: "0 0 25px" }}>
      {row.detail}
    </p>
  </>
);

export const EvidenceContent = ({
  row,
  verdict,
  local,
  fps,
}: {
  row: EvidenceRow;
  verdict: string;
  local: number;
  fps: number;
}): JSX.Element => (
  <div
    style={{
      position: "absolute",
      top: 155,
      left: 430,
      right: 70,
      opacity: interpolate(local, [0, 0.25 * fps], [0.15, 1], { extrapolateRight: "clamp" }),
    }}
  >
    <EvidenceTitle row={row} verdict={verdict} />
    <div style={{ display: "flex", gap: 20 }}>
      <PayloadPane value={row.request} response={false} />
      <PayloadPane value={row.response} response />
    </div>
  </div>
);
