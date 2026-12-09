import { drawioCapabilities } from "./render-command.mjs";
import { capabilityRedaction } from "./render-command-diagnostics.mjs";

const { formats: DRAWIO_FORMATS } = drawioCapabilities;
const { redactDiagnostic } = capabilityRedaction;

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
