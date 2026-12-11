import fs from "node:fs";
import { tmpRoot } from "./smoke-install-fixture-cases.mjs";

try {
  await import("./smoke-install-candidate-cases.mjs");
  await import("./smoke-install-copy-modes-cases.mjs");
  await import("./smoke-install-ambient-cases.mjs");
  await import("./smoke-install-publication-cases.mjs");
  await import("./smoke-install-publication-failures-cases.mjs");
  await import("./smoke-install-replacement-cases.mjs");
  await import("./smoke-install-open-races-cases.mjs");
  await import("./smoke-install-parent-races-cases.mjs");
  await import("./smoke-install-seal-races-cases.mjs");
  await import("./smoke-install-seal-mutations-cases.mjs");
  await import("./smoke-install-path-and-fifo-cases.mjs");
  await import("./smoke-install-payload-cases.mjs");
} finally {
  fs.rmSync(tmpRoot, { force: true, recursive: true });
}
