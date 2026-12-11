import fs from "node:fs";
import path from "node:path";

const validateCaptureProvenance = (manifest, manifestPath, errors) => {
  const { capture } = manifest;

  const expected = {
    captured_at: "2026-09-30",
    model: "gpt-6.1-sol",
    model_selection: "explicit -m argument",
    mode: "fresh-codex-exec-final-message",
    sandbox: "read-only",
    ephemeral: true,
    ignore_user_config: true,
    ignore_rules: true,
    entrypoint: "CLI-composed default_prompt plus user addition; not a native Codex UI run",
    output_normalization:
      "Final agent message normalized only by repository Markdown formatting and trailing newline; no words or claims edited.",
    command_template:
      "HOME=<isolated-home> CODEX_HOME=<auth-home> codex exec --ephemeral --ignore-user-config --ignore-rules -m gpt-6.1-sol -s read-only --json -C <candidate-worktree> - < <prompt.md>",
  };

  if (
    Object.entries(expected).some(([key, value]) => capture?.[key] !== value) ||
    !/^codex-cli \d+\.\d+\.\d+$/u.test(capture?.runtime ?? "")
  ) {
    errors.push(`${manifestPath}: capture provenance is incomplete`);
  }
};

export const validateCaptureManifest = (
  { manifest, manifestPath, expectedHash, skill },
  errors,
) => {
  const candidate = manifest.candidate ?? {};

  const identity = [
    [manifest.schema_version, 1],
    [manifest.suite_id, "codegraph-ast-grep-v0.3.4-routing-2026-09-30"],
    [candidate.skill_path, skill],
    [candidate.skill_version, "0.3.4"],
    [candidate.sha256, expectedHash],
    [
      candidate.hash_recipe,
      "For each canonical skill file in bytewise lexicographic path order, excluding assets/openai-icon.png: relative path, NUL, file bytes, NUL; then SHA-256. Includes SKILL.md and agents/openai.yaml.",
    ],
  ];

  if (identity.some(([actual, expected]) => actual !== expected)) {
    errors.push(`${manifestPath}: historical candidate identity or snapshot hash does not match`);
  }

  validateCaptureProvenance(manifest, manifestPath, errors);
};

export const validateCaptureInventory = (
  { root, suite, ids, manifest, manifestPath, passed, total },
  errors,
) => {
  const expected = { cases: ids.length, passed: total, failed: 0, total };

  if (
    passed !== total ||
    Object.entries(expected).some(([key, value]) => manifest.summary?.[key] !== value)
  ) {
    errors.push(`${manifestPath}: aggregate routing grade mismatch`);
  }

  const expectedEntries = new Set(["README.md", "manifest.json", ...ids]);
  const actualEntries = fs.readdirSync(path.join(root, suite));

  if (actualEntries.some((entry) => !expectedEntries.has(entry))) {
    errors.push(`${suite}: unmanifested routing evidence`);
  }

  const caseFiles = ["captured-output.md", "events.json", "grading.json", "prompt.md"];

  for (const id of ids) {
    const directory = path.join(root, suite, id);

    if (!fs.existsSync(directory) || !fs.lstatSync(directory).isDirectory()) {
      errors.push(`${suite}/${id}: missing case directory`);
      continue;
    }

    if (JSON.stringify(fs.readdirSync(directory).toSorted()) !== JSON.stringify(caseFiles)) {
      errors.push(`${suite}/${id}: unmanifested or missing case artifact`);
    }
  }
};
