import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const drawioDirectory = "skills/engineering-workflows/drawio-diagrams";
const hash = (value) => createHash("sha256").update(value).digest("hex");

const runValidator = (argumentsList, failureMessage) => {
  const { error, status, stderr, stdout } = spawnSync(
    "python3",
    [path.join(process.cwd(), drawioDirectory, "scripts/validate_drawio.py"), ...argumentsList],
    { encoding: "utf-8" },
  );

  if (error) {
    throw error;
  }

  if (status !== 0) {
    throw new Error(`${failureMessage}: ${(stderr || stdout).trim()}`);
  }
};

const readReport = (fixturePath, reportPath, failureMessage) => {
  runValidator([fixturePath, "--json", reportPath], failureMessage);

  return JSON.parse(fs.readFileSync(reportPath, "utf-8"));
};

const hasExpectedProfileHashes = (report, page) => {
  const expected = [
    "profile-neon-hub\0designProfile\0neon-hub",
    "profile-neon-hub\0strokeColor\0light-dark(#4D7C0F,#D7FF00)",
  ].map(hash);

  return (
    expected.every(
      (digest) =>
        report.profile_style_sha256s?.includes(digest) &&
        page?.profile_style_sha256s?.includes(digest),
    ) && !report.profile_style_sha256s?.includes(hash("client\0strokeColor\0#123456"))
  );
};

const checkProfileReport = (temp, outside) => {
  const report = readReport(
    path.join(temp, "stable-graph.drawio"),
    path.join(outside, "profile-report.json"),
    "profile-style report fixture failed validation",
  );

  const page = report.pages?.[0];

  const componentsMatch = ["client", "api", "cache"]
    .map(hash)
    .every((digest) => page?.component_cell_id_sha256s?.includes(digest));

  if (
    report.adaptive_colors !== true ||
    page?.adaptive_colors !== true ||
    !hasExpectedProfileHashes(report, page) ||
    !componentsMatch
  ) {
    throw new Error("draw.io validator emitted incorrect bounded profile-style hashes");
  }
};

const checkPartialAdaptiveReport = (temp, outside) => {
  const report = readReport(
    path.join(temp, "partially-adaptive.drawio"),
    path.join(outside, "partial-adaptive-report.json"),
    "partial adaptive-color fixture failed validation",
  );

  if (
    report.adaptive_colors !== false ||
    report.pages?.length !== 2 ||
    report.pages[0]?.adaptive_colors !== true ||
    report.pages[1]?.adaptive_colors !== false
  ) {
    throw new Error("draw.io validator emitted incorrect per-page adaptive-color metadata");
  }
};

export const checkDrawioReports = (temp, outside) => {
  checkProfileReport(temp, outside);
  checkPartialAdaptiveReport(temp, outside);
};

export const checkPublicStaticDependency = () => {
  runValidator(
    [
      path.join(
        process.cwd(),
        drawioDirectory,
        "references/examples/animation-static-dependency.drawio",
      ),
      "--animation",
      "on",
    ],
    "public draw.io validator rejected a static dependency with --animation on",
  );
};
