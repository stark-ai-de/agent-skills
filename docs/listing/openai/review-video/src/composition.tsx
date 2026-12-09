import type { JSX } from "react";
import {
  AbsoluteFill,
  Composition,
  Sequence,
  Track,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import rows from "./evidence.json";
import { EvidenceChapters, EvidenceHeader } from "./evidence-chapters";
import { EvidenceContent } from "./evidence-content";

const ink = "#10151f";
const paper = "#f0f2f4";
const blue = "#0021c7";
const mint = "#b8f2d0";
const font = "Arial, Helvetica, sans-serif";

const OpeningHeading = ({ frame, fps }: { frame: number; fps: number }): JSX.Element => (
  <>
    <div
      style={{
        fontSize: 27,
        letterSpacing: 5,
        opacity: interpolate(frame, [0, 0.7 * fps], [0, 1], { extrapolateRight: "clamp" }),
      }}
    >
      STARK AI / DEVELOPER TOOLS
    </div>
    <div
      style={{
        fontSize: 120,
        fontWeight: 800,
        lineHeight: 1.03,
        letterSpacing: -6,
        margin: "40px 0",
        translate: interpolate(frame, [0, 1.2 * fps], ["0px 70px", "0px 0px"], {
          extrapolateRight: "clamp",
        }),
      }}
    >
      Your metadata.
      <br />
      Every result, visible.
    </div>
  </>
);

export const Opening = (): JSX.Element => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill
      style={{
        background: blue,
        color: "white",
        fontFamily: font,
        padding: 100,
        justifyContent: "center",
      }}
    >
      <OpeningHeading frame={f} fps={fps} />
      <div style={{ fontSize: 36, maxWidth: 1200, lineHeight: 1.4 }}>
        Two validation tools. Eight review scenarios.
        <br />
        Actual recorded responses from the production MCP.
      </div>
      <div style={{ position: "absolute", bottom: 90, fontSize: 25 }}>
        PLUGIN 1.0.0 · NO AUTH · SYNTHETIC INPUTS ONLY
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          height: 12,
          width: interpolate(f, [0, 8 * fps], [0, 1920]),
          background: mint,
        }}
      />
    </AbsoluteFill>
  );
};

export const Evidence = (): JSX.Element => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const index = Math.min(rows.length - 1, Math.floor(f / (6 * fps)));
  const row = rows[index];
  const local = f - index * 6 * fps;
  const valid = "valid" in row.response ? row.response.valid : undefined;
  let verdict = "CONNECTED";

  if (row.id === "N3") {
    verdict = "ARGUMENTS REJECTED";
  } else if (valid === true) {
    verdict = "VALID";
  } else if (valid === false) {
    verdict = "ISSUES REPORTED";
  }

  return (
    <AbsoluteFill style={{ background: paper, color: ink, fontFamily: font }}>
      <div
        style={{ position: "absolute", top: 0, left: 0, width: 1920, height: 12, background: blue }}
      />
      <EvidenceHeader index={index} total={rows.length} />
      <EvidenceChapters activeId={row.id} />
      <EvidenceContent row={row} verdict={verdict} local={local} fps={fps} />
      <div
        style={{
          position: "absolute",
          bottom: 55,
          left: 430,
          right: 70,
          fontSize: 20,
          color: "#687488",
        }}
      >
        skills-mcp.stark-ai.de/mcp · Read-only review of supplied metadata · No ChatGPT or portal UI
        is simulated
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          height: 8,
          left: 0,
          width: (f / (90 * fps)) * 1920,
          background: blue,
        }}
      />
    </AbsoluteFill>
  );
};

export const Closing = (): JSX.Element => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill
      style={{
        background: ink,
        color: paper,
        fontFamily: font,
        padding: 100,
        justifyContent: "center",
      }}
    >
      <div style={{ color: mint, fontSize: 28, letterSpacing: 4 }}>REVIEW COMPLETE</div>
      <h1 style={{ fontSize: 100, lineHeight: 1.05, letterSpacing: -4, margin: "35px 0" }}>
        8 scenarios.
        <br />
        13 actual tool calls.
      </h1>
      <div style={{ fontSize: 34, lineHeight: 1.6 }}>
        Five positive cases. Three negative cases.
        <br />
        Deterministic results. No account or payment flow.
      </div>
      <div
        style={{
          width: interpolate(f, [0, 1.5 * fps], [0, 1600], { extrapolateRight: "clamp" }),
          height: 2,
          background: "#526076",
          margin: "40px 0",
        }}
      />
      <div style={{ fontSize: 26, lineHeight: 1.5, color: "#b3bdcc", maxWidth: 1480 }}>
        Metadata validation does not establish ZIP safety or publication eligibility.
        <br />
        This evidence replay is based on the real standalone-client recording.
        <br />
        Native installation and ChatGPT model refusal require separate verification.
      </div>
      <div style={{ position: "absolute", bottom: 70, fontSize: 23, color: mint }}>
        stark-ai-de.github.io/agent-skills/privacy/ · servrox solutions UG
      </div>
    </AbsoluteFill>
  );
};

export const Walkthrough = (): JSX.Element => {
  const { fps } = useVideoConfig();

  return (
    <Track name="Review walkthrough">
      <Sequence name="Opening" durationInFrames={8 * fps}>
        <Opening />
      </Sequence>
      <Sequence name="Actual MCP evidence" from={8 * fps} durationInFrames={90 * fps}>
        <Evidence />
      </Sequence>
      <Sequence name="Results and boundaries" from={98 * fps} durationInFrames={10 * fps}>
        <Closing />
      </Sequence>
    </Track>
  );
};

export const MyComposition = (): JSX.Element => (
  <>
    <Composition
      id="Walkthrough"
      component={Walkthrough}
      durationInFrames={3240}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="Opening"
      component={Opening}
      durationInFrames={240}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="Evidence"
      component={Evidence}
      durationInFrames={2700}
      fps={30}
      width={1920}
      height={1080}
    />
    <Composition
      id="Closing"
      component={Closing}
      durationInFrames={300}
      fps={30}
      width={1920}
      height={1080}
    />
  </>
);
