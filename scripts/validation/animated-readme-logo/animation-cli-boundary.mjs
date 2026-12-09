import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

const verifyInspectorInputBoundary = ({ check, expectRun, animatedCli, temp, formats }) => {
  if (process.platform !== "win32") {
    const fifo = path.join(temp, "animated-input.fifo");
    check("create FIFO fixture", () => {
      const result = spawnSync("mkfifo", [fifo], {
        encoding: "utf-8",
        timeout: 5000,
      });

      assert.equal(result.status, 0, `${result.stdout || ""}${result.stderr || ""}`);
    });
    expectRun(
      "animated inspector rejects FIFO without blocking",
      process.execPath,
      [animatedCli, fifo],
      [2, /\[NOT_REGULAR_FILE\]/u],
    );
  }

  expectRun(
    "animated file-size limit",
    process.execPath,
    [animatedCli, "--max-file-bytes", "10", formats[0].animatedFile],
    [1, /\[FILE_LIMIT\]/u],
  );
  expectRun(
    "animated CLI usage",
    process.execPath,
    [animatedCli, "--max-frames", "0"],
    [2, /INVALID_OPTION/u],
  );
};

export const checkAnimationCliBoundary = (context) => {
  verifyInspectorInputBoundary(context);
};
