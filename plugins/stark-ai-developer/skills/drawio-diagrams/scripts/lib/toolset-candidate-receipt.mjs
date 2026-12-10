import { truncateDiagnostic } from "./diagnostics.mjs";
import { drawioCapabilities } from "./render-command.mjs";
import {
  capabilityRedaction,
  commandOutput,
  MAX_COMMAND_OUTPUT_CHARS,
} from "./render-command-diagnostics.mjs";

const { formats: DRAWIO_FORMATS } = drawioCapabilities;
const { redactDiagnostic, redactCommand, redactPath } = capabilityRedaction;

export const candidateDiagnostics = (candidate, version, help, smoke) =>
  [
    ...(candidate.diagnostics || []),
    ...(version.diagnostics || []),
    ...help.diagnostics,
    ...smoke.diagnostics,
  ]
    .map((item) => redactDiagnostic(item))
    .slice(0, 8);

export const candidateCapabilities = (capabilities, smoke, { available, nativeEligible }) => {
  const formats = { ...capabilities.formats };

  for (const format of ["png", "svg"]) {
    if (smoke.formats[format] !== null) {
      formats[format] = smoke.formats[format];
    }
  }

  const transactional = Boolean(available && nativeEligible && smoke.status === "available");

  return {
    ...capabilities,
    formats,
    formatList: DRAWIO_FORMATS.filter((format) => formats[format]),
    rawCli: available,
    transactional,
    smoke: { png: smoke.formats.png, svg: smoke.formats.svg },
  };
};

export const rendererSelectionReason = (preferred, candidates) => {
  if (preferred) {
    return "Linux-native executable passed temporary PNG/SVG smoke checks and supports descriptor-anchored staging";
  }

  if (candidates.some(({ smoke }) => smoke.attempted && smoke.status === "rejected")) {
    return "A draw.io candidate was found, but temporary PNG/SVG smoke checks did not pass";
  }

  return "No Linux-native direct executable was found";
};

export const smokeFailureDiagnostics = (format, smoke) => {
  let detail = smoke.error ? "failed" : `exited ${smoke.status}`;

  if (smoke.error?.code === "ETIMEDOUT") {
    detail = "timed out";
  }

  return [
    `${format} smoke probe ${detail}`,
    commandOutput(smoke, MAX_COMMAND_OUTPUT_CHARS, { stdoutFirst: true }),
  ];
};

export const candidateIdentity = (candidate, available) => ({
  command: redactCommand(candidate.command),
  source: candidate.source,
  path: redactPath(candidate.resolvedPath),
  terminalPath: redactPath(candidate.terminalPath),
  chainLength: Array.isArray(candidate.chain) ? candidate.chain.length : 0,
  executable: Boolean(candidate.executable),
  available,
  stale: Boolean(candidate.stale),
  wrapper: Boolean(candidate.wrapper),
  windows: Boolean(candidate.windows),
  fileKind: candidate.fileKind || "unknown",
  shebang: candidate.shebang ? redactDiagnostic(candidate.shebang) : null,
  wrapperReasons:
    candidate.wrapperReasons?.map((reason) => truncateDiagnostic(reason)).slice(0, 6) || [],
  platform: process.platform,
});
