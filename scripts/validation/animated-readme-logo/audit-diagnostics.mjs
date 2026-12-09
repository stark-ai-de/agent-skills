import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const doesNotLeakCanonicalRoot = ({ auditCli, temp, auditRoot, auditReadme }) => {
  writeFileSync(auditReadme, `![Logo](assets/logo.svg)`);

  const result = spawnSync(
    process.execPath,
    [auditCli, "--root", auditRoot, "--readme", "README.md"],
    { cwd: tmpdir(), encoding: "utf-8" },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.includes(auditRoot), false, result.stdout);
  assert.equal(result.stdout.includes(temp), false, result.stdout);
  assert.match(result.stdout, /Root boundary: declared repository root/u);
};

const pythonUnavailableIsUnverifiedWithoutPathLeakage = ({
  auditCli,
  temp,
  auditRoot,
  auditReadme,
}) => {
  writeFileSync(auditReadme, `![Logo](assets/logo.svg)`);
  const unavailableRuntimePath = path.join(temp, "unavailable-runtime-path");
  mkdirSync(unavailableRuntimePath);

  const result = spawnSync(
    process.execPath,
    [auditCli, "--root", auditRoot, "--readme", "README.md"],
    {
      cwd: tmpdir(),
      encoding: "utf-8",
      env: { ...process.env, PATH: unavailableRuntimePath },
    },
  );

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /strict SVG validator is unavailable/u);
  assert.equal(result.stdout.includes(auditRoot), false, result.stdout);
  assert.equal(result.stdout.includes(temp), false, result.stdout);
};

const missingAssetDoesNotLeakCanonicalRoot = ({ auditCli, temp, auditRoot, auditReadme }) => {
  writeFileSync(auditReadme, `![Logo](assets/disappeared.png)`);

  const result = spawnSync(
    process.execPath,
    [auditCli, "--root", auditRoot, "--readme", "README.md"],
    { cwd: tmpdir(), encoding: "utf-8" },
  );

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stdout, /missing local asset/u);
  assert.equal(result.stdout.includes(auditRoot), false, result.stdout);
  assert.equal(result.stdout.includes(temp), false, result.stdout);
};

const checkAuditHelp = ({ expectRun, auditCli }) => {
  expectRun(
    "README audit help documents exit statuses",
    process.execPath,
    [auditCli, "--help"],
    [0, /0 clean; 1 compatibility\/readiness findings; 2 unsafe input or path/u],
  );
};

export const checkAuditDiagnostics = (context) => {
  context.check("README audit does not leak canonical root", () =>
    doesNotLeakCanonicalRoot(context),
  );
  context.check("README audit Python unavailable is unverified without path leakage", () =>
    pythonUnavailableIsUnverifiedWithoutPathLeakage(context),
  );
  context.check("README audit missing asset does not leak canonical root", () =>
    missingAssetDoesNotLeakCanonicalRoot(context),
  );
  checkAuditHelp(context);
};
