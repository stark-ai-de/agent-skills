#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import Ajv2020 from "ajv/dist/2020.js";

import { POST_RELEASE_RECEIPT_SCHEMA_PATH } from "./post-release-contract.mjs";
import { validateReceiptInvariants } from "./post-release-receipt-invariants.mjs";

const parseArgs = function parseArgs(argv) {
  const fileIndex = argv.indexOf("--file");
  const schemaIndex = argv.indexOf("--schema");

  return {
    file: fileIndex === -1 ? null : path.resolve(argv[fileIndex + 1]),
    schema:
      schemaIndex === -1
        ? path.join(repositoryRoot, schemaRelativePath)
        : path.resolve(argv[schemaIndex + 1]),
  };
};

const formatAjvErrors = function formatAjvErrors(errors = []) {
  return errors.map((error) => `${error.instancePath || "/"} ${error.message}`);
};

const sensitiveTextPattern =
  /\b(?:api[_ -]?key|access[_ -]?token|authorization|cookie|session(?:[_ -]?id)?|password|secret)\s*[:=]\s*\S+/u;

const rawContentLabelPattern = /\b(?:raw\s+)?(?:prompt|transcript)\s*[:=]/u;

const privateHostPattern =
  /\b(?:localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})\b|\b(?:[a-z0-9-]+\.)*(?:internal|private|corp|intranet|local|lan|test|invalid)(?:\.[a-z0-9-]+)*\b/u;

const sensitiveKeyPattern =
  /(?:api[_-]?key|access[_-]?token|authorization|cookie|credential|password|private|secret|session|token|transcript|prompt|endpoint|base[_-]?url)/u;

// These receipt patterns use ASCII case matching. Preserve that comparison in Unicode mode.
const asciiLower = (value) => value.replaceAll(/[A-Z]/gu, (character) => character.toLowerCase());

const checkSensitiveText = (value, location, findings) => {
  const normalized = asciiLower(value);

  const allowPublicPredicate =
    location.endsWith(".predicateType") && value === "https://slsa.dev/provenance/v1";

  const sensitivePatterns = [
    /\b(?:sk|pk|rk|ghp|gho|ghu|ghs|ghr|github_pat)(?:[-_])[a-z0-9_-]{10,}\b/u,
    /\bbearer\s+\S+/u,
    sensitiveTextPattern,
    rawContentLabelPattern,
    privateHostPattern,
  ];

  if (
    (/https?:\/\//u.test(normalized) && !allowPublicPredicate) ||
    sensitivePatterns.some((pattern) => pattern.test(normalized))
  ) {
    findings.push(`${location} contains a secret-like or endpoint value`);
  }
};

const receiptEntries = (value, kind) => (kind === "[object Object]" ? Object.entries(value) : []);

const findSensitiveFields = function findSensitiveFields(value, location = "$", findings = []) {
  if (Array.isArray(value)) {
    for (const [index, child] of value.entries()) {
      findSensitiveFields(child, `${location}[${index}]`, findings);
    }

    return findings;
  }

  const kind = Object.prototype.toString.call(value);

  if (kind === "[object String]") {
    checkSensitiveText(value, location, findings);
  }

  for (const [key, child] of receiptEntries(value, kind)) {
    if (sensitiveKeyPattern.test(asciiLower(key))) {
      findings.push(`${location}.${key} is not permitted in a sanitized receipt`);
    }

    findSensitiveFields(child, `${location}.${key}`, findings);
  }

  return findings;
};

const readJson = function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (error) {
    throw new Error(`${filePath}: ${error.message}`, { cause: error });
  }
};

const writeStderr = function writeStderr(lines) {
  fs.writeSync(process.stderr.fd, `${lines.join("\n")}\n`);
};

const repositoryRoot = path.resolve(import.meta.dirname, "../..");
const schemaRelativePath = POST_RELEASE_RECEIPT_SCHEMA_PATH;

const rfc3339DateTime = {
  type: "string",
  validate: (value) =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value) &&
    !Number.isNaN(Date.parse(value)),
};

const { file, schema: schemaPath } = parseArgs(process.argv.slice(2));

if (file) {
  try {
    const schema = readJson(schemaPath);
    const receipt = readJson(file);
    const ajv = new Ajv2020({ allErrors: true, strict: true });
    ajv.addFormat("date-time", rfc3339DateTime);
    const validate = ajv.compile(schema);
    const errors = [];

    if (!validate(receipt)) {
      errors.push(...formatAjvErrors(validate.errors));
    }

    errors.push(...findSensitiveFields(receipt), ...validateReceiptInvariants(receipt));

    if (errors.length > 0) {
      writeStderr([
        "Post-release receipt validation errors:",
        ...[...new Set(errors)].map((error) => `- ${error}`),
      ]);
      process.exitCode = 1;
    } else {
      console.log(`Post-release receipt is valid: ${file}`);
    }
  } catch (error) {
    writeStderr([`Post-release receipt validation failed: ${error.message}`]);
    process.exitCode = 1;
  }
} else {
  writeStderr([
    "Usage: pnpm run validate:post-release-receipt -- --file <receipt.json> [--schema <schema.json>]",
  ]);
  process.exitCode = 1;
}
