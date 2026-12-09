import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { load } from "js-yaml";
import { validateCaptureInventory, validateCaptureManifest } from "./routing-capture-manifest.mjs";
import { validateCase } from "./routing-capture-cases.mjs";

const suite = "skill-evals/codegraph-ast-grep/behavioral/v0.3.4-routing";
const skill = "skills/engineering-workflows/codegraph-ast-grep";
const historicalRuntime = "skill-evals/codegraph-ast-grep/behavioral-baseline/v0.3.4/runtime";

const ids = [
  "direct-setup",
  "direct-update",
  "starter-setup",
  "starter-update",
  "starter-bare",
  "starter-options",
];

const sha256 = function sha256(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
};

const read = function read(root, relative, errors) {
  const full = path.join(root, relative);
  let current = root;

  for (const part of relative.split("/")) {
    current = path.join(current, part);

    if (fs.existsSync(current) && fs.lstatSync(current).isSymbolicLink()) {
      errors.push(`${relative}: symlinked artifact is forbidden`);

      return { bytes: Buffer.alloc(0), text: "" };
    }
  }

  if (!fs.existsSync(full) || !fs.lstatSync(full).isFile()) {
    errors.push(`${relative}: missing regular artifact`);

    return { bytes: Buffer.alloc(0), text: "" };
  }

  const bytes = fs.readFileSync(full);

  return { bytes, text: bytes.toString("utf-8") };
};

const json = function json(root, relative, errors) {
  const artifact = read(root, relative, errors);

  try {
    return { ...artifact, value: JSON.parse(artifact.text) };
  } catch {
    errors.push(`${relative}: invalid JSON`);

    return { ...artifact, value: null };
  }
};

const candidateHash = function candidateHash(root, errors) {
  const directory = path.join(root, historicalRuntime);

  if (!fs.existsSync(directory) || !fs.lstatSync(directory).isDirectory()) {
    errors.push(`${historicalRuntime}: missing candidate directory`);

    return "";
  }

  const files = [];

  const visit = function visit(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);

      if (entry.isSymbolicLink()) {
        errors.push(`${path.relative(root, full)}: candidate symlink is forbidden`);
      } else if (entry.isDirectory()) {
        visit(full);
      } else if (entry.isFile()) {
        const relative = path.relative(directory, full).split(path.sep).join("/");

        if (relative !== "assets/openai-icon.png") {
          files.push({ full, relative });
        }
      }
    }
  };

  visit(directory);
  files.sort((a, b) => Buffer.from(a.relative).compare(Buffer.from(b.relative)));
  const hash = crypto.createHash("sha256");

  for (const file of files) {
    hash.update(file.relative).update(Buffer.from([0]));
    hash.update(fs.readFileSync(file.full)).update(Buffer.from([0]));
  }

  return hash.digest("hex");
};

const readStarter = (root, manifestPath, errors) => {
  const starterPath = `${historicalRuntime}/agents/openai.yaml`;
  let starter = "";

  try {
    starter = load(read(root, starterPath, errors).text)?.interface?.default_prompt;
  } catch {
    errors.push(`${starterPath}: invalid YAML for capture binding`);
  }

  if (!starter || Object(starter) === starter || String(starter) !== starter) {
    errors.push(`${manifestPath}: starter text unavailable`);
  }

  return starter;
};

const countCases = ({ root, cases, starter, manifestPath }, errors) => {
  let passed = 0;
  let total = 0;

  for (const id of ids) {
    const entry = cases?.find((item) => item.id === id);

    if (!entry) {
      continue;
    }

    const counts = validateCase(
      { root, id, entry, starter, manifestPath, read, json, sha256 },
      errors,
    );

    passed += counts.passed;
    total += counts.total;
  }

  return { passed, total };
};

export const validateRoutingCapture = function validateRoutingCapture(root) {
  const errors = [];
  const manifestPath = `${suite}/manifest.json`;
  const manifest = json(root, manifestPath, errors).value;

  if (!manifest) {
    return { errors, cases: 0, passed: 0, total: 0 };
  }

  const expectedHash = candidateHash(root, errors);

  validateCaptureManifest({ manifest, manifestPath, expectedHash, skill }, errors);

  const starter = readStarter(root, manifestPath, errors);

  if (JSON.stringify(manifest.cases?.map((entry) => entry.id)) !== JSON.stringify(ids)) {
    errors.push(`${manifestPath}: expected the six routing cases in order`);
  }

  const { passed, total } = countCases(
    { root, cases: manifest.cases, starter, manifestPath },
    errors,
  );

  validateCaptureInventory({ root, suite, ids, manifest, manifestPath, passed, total }, errors);

  return { errors, cases: ids.length, passed, total };
};
