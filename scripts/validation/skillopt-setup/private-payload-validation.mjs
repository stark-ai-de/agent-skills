import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

export const walk = function walk(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }

  return files;
};

export const validateNoPrivatePayload = function validateNoPrivatePayload({
  root,
  skillRoot,
}) {
  const forbidden = ["sk-tek", "codex-oauth", "agent-system.svc", "refresh_token"];

  const forbiddenPatterns = [
    {
      label: "private Unix home path",
      pattern: /\/home\/[A-Za-z0-9._-]+(?:\/|$)/u,
    },
  ];

  const roots = [skillRoot, path.join(root, "skill-evals/skillopt-setup")];
  const files = [];

  for (const dir of roots) {
    files.push(...walk(dir));
  }

  for (const file of files) {
    const rel = path.relative(root, file);
    const text = fs.readFileSync(file, "utf-8");

    for (const needle of forbidden) {
      assertNotIncludes(rel, text, needle);
    }

    for (const { pattern, label } of forbiddenPatterns) {
      assert.doesNotMatch(text, pattern, `${rel}: unexpected ${label}`);
    }
  }
};

export const assertNotIncludes = function assertNotIncludes(name, text, needle) {
  if (text.includes(needle)) {
    assert.fail(`${name}: unexpected content ${JSON.stringify(needle)}`);
  }
};
