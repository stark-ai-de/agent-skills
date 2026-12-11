import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { unique } from "./audit-utils.mjs";

const MAX_VALIDATOR_OUTPUT_BYTES = 1024 * 1024;
const SVG_VALIDATOR_TIMEOUT_MS = 5000;
const SVG_VALIDATOR = fileURLToPath(new URL("../validate_logo_svg.py", import.meta.url));

const TOOL_ERROR_REASONS = new Map([
  ["ETIMEDOUT", "strict SVG validator timed out"],
  ["ENOENT", "strict SVG validator is unavailable"],
]);

const validationCodes = function validationCodes(stdout) {
  try {
    const parsed = JSON.parse(stdout);

    return unique(
      (parsed.errors || [])
        .map(({ code }) => String(code || ""))
        .filter((code) => /^[a-z0-9-]+$/u.test(code)),
    );
  } catch {
    return [];
  }
};

const inspectSuccessfulResult = function inspectSuccessfulResult(stdout) {
  try {
    const parsed = JSON.parse(stdout);

    if (parsed.valid === true) {
      return { status: "static", format: "svg", frameCount: 1 };
    }
  } catch {
    // The validator contract is JSON; malformed output is unverified.
  }

  return { status: "unverified", reason: "strict SVG validator returned invalid output" };
};

export const inspectSvgReadiness = function inspectSvgReadiness(file) {
  const result = spawnSync("python3", [SVG_VALIDATOR, "--json", file], {
    encoding: "utf-8",
    timeout: SVG_VALIDATOR_TIMEOUT_MS,
    maxBuffer: MAX_VALIDATOR_OUTPUT_BYTES,
  });

  if (result.error) {
    const reason =
      TOOL_ERROR_REASONS.get(result.error.code) || "strict SVG validator could not run";

    return { status: "unverified", reason };
  }

  if (result.status === 0) {
    return inspectSuccessfulResult(result.stdout);
  }

  const codes = validationCodes(result.stdout);

  if (result.status === 1) {
    return {
      status: "invalid",
      reason: codes.length
        ? `strict SVG validation failed: ${codes.join(", ")}`
        : "strict SVG validation failed",
    };
  }

  return {
    status: "unverified",
    reason: codes.length
      ? `strict SVG validation is unverified: ${codes.join(", ")}`
      : "strict SVG validation is unverified",
  };
};
