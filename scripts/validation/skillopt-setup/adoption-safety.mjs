import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const skillBodyText = (file) => {
  const text = fs.readFileSync(file, "utf-8");
  const match = /^---\n[\s\S]*?\n---\n?/u.exec(text);

  return match ? text.slice(match[0].length).trimStart() : text;
};

const runAdoptionPreview = (context, { name, candidate, expectedStatus }) => {
  const script = path.join(context.skillRoot, "scripts/apply-skillopt-best.mjs");

  const result = spawnSync(
    process.execPath,
    [script, "--skill", "drawio-diagrams", "--best", candidate, "--dry-run", "--summary"],
    { cwd: context.root, encoding: "utf-8", timeout: 30_000 },
  );

  const output = `${result.stdout || ""}${result.stderr || ""}`;

  if (result.error) {
    throw new Error(`${name}: ${result.error.message}`);
  }

  if (result.status !== expectedStatus) {
    throw new Error(`${name}: expected exit ${expectedStatus}, got ${result.status}\n${output}`);
  }

  return output;
};

const paddedBase64 = () => {
  const value = Buffer.from(Array.from({ length: 61 }, (_, index) => (index * 37) % 256)).toString(
    "base64",
  );

  if (!value.endsWith("=")) {
    throw new Error("padded Base64 regression fixture is not padded");
  }

  return value;
};

const runFixture = (directory, context, fixture) => {
  const candidate = path.join(directory, fixture.file);
  fs.writeFileSync(candidate, fixture.body, "utf-8");

  const output = runAdoptionPreview(context, {
    name: fixture.name,
    candidate,
    expectedStatus: fixture.exit,
  });

  context.assertIncludes(fixture.name, output, fixture.diagnostic);
};

const negativeBody = (line) =>
  `# drawio-diagrams\n\n## Goal\n\nProbe ${line.label} safety.\n\n## Safety rules\n\nNever expose secrets.\n\n${line.prefix}: ${line.value}\n`;

export const validateAdoptionSafety = (root, skillRoot, assertIncludes) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-adoption-"));
  const context = { root, skillRoot, assertIncludes };

  try {
    const summary = JSON.stringify(
      { baseline_test_hard: 1, test_hard: 1, test_delta_hard: 0 },
      null,
      2,
    );

    fs.writeFileSync(path.join(directory, "summary.json"), `${summary}\n`, "utf-8");

    runFixture(directory, context, {
      file: "best-unchanged.md",
      name: "drawio unchanged adoption preview",
      body: skillBodyText(path.join(root, "skills/engineering-workflows/drawio-diagrams/SKILL.md")),
      exit: 0,
      diagnostic: "Safety checks: pass",
    });

    runFixture(directory, context, {
      file: "best-secret.md",
      name: "secret adoption preview",
      body: negativeBody({
        label: "adoption",
        prefix: "Example token",
        value: `sk-test${"0".repeat(24)}`,
      }),
      exit: 1,
      diagnostic: "candidate contains a secret-like string",
    });

    runFixture(directory, context, {
      file: "best-padded-base64.md",
      name: "padded Base64 adoption preview",
      body: negativeBody({
        label: "padded payload",
        prefix: "Encoded payload",
        value: paddedBase64(),
      }),
      exit: 1,
      diagnostic: "candidate contains a secret-like string",
    });
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
};
