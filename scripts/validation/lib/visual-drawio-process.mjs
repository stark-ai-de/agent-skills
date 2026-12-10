import { spawnSync } from "node:child_process";
import path from "node:path";

const DRAWIO_VALIDATION_TIMEOUT_MS = 5000;

export const runDrawioValidator = (args) => {
  const result = spawnSync(
    "python3",
    [
      path.join(
        process.cwd(),
        "skills/engineering-workflows/drawio-diagrams/scripts/validate_drawio.py",
      ),
      ...args,
    ],
    {
      encoding: "utf-8",
      maxBuffer: 1024 * 1024,
      timeout: DRAWIO_VALIDATION_TIMEOUT_MS,
    },
  );

  if (result.error?.code === "ETIMEDOUT") {
    throw new Error(`draw.io validation exceeded ${DRAWIO_VALIDATION_TIMEOUT_MS}ms timeout`);
  }

  if (result.error) {
    throw new Error(`python3 draw.io validator failed: ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new Error((result.stderr || result.stdout || "invalid draw.io artifact").trim());
  }
};
