import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import Ajv2020 from "ajv/dist/2020.js";

import { loadValidatedRelease } from "./release-descriptor.mjs";
import { PINNED_AGENT_PLUGINS_SCHEMA_PATH } from "./release-descriptor-paths.mjs";

import { checkPluginPins } from "./contract-snapshot-pins.mjs";

const moduleRoot = path.resolve(import.meta.dirname, "../..");
const SNAPSHOT_SCHEMA_PATH = "scripts/vendor/snapshots/snapshot.schema.json";
const SNAPSHOT_DIR = "scripts/vendor/snapshots";
const ajv = new Ajv2020();
const hasFacts = ajv.compile({ anyOf: [{ type: "object" }, { type: "array" }] });
const hasContractId = ajv.compile({ type: "string", minLength: 1 });

const formatAjvErrors = function formatAjvErrors(errors = []) {
  return errors.map((error) => `${error.instancePath || "/"} ${error.message}`);
};

const factsChecksum = function factsChecksum(facts) {
  return crypto.createHash("sha256").update(JSON.stringify(facts)).digest("hex");
};

const snapshotPath = (contractId) => `${SNAPSHOT_DIR}/${contractId}.json`;

export const loadSnapshotFacts = function loadSnapshotFacts(root, contractId) {
  const relative = snapshotPath(contractId);
  const absolute = path.join(path.resolve(root ?? moduleRoot), relative);
  const snapshot = JSON.parse(fs.readFileSync(absolute, "utf-8"));

  if (!hasFacts(snapshot.facts)) {
    throw new Error(`[FOUND-001] ${relative} is missing facts`);
  }

  return snapshot.facts;
};

export const loadActiveSnapshotFacts = function loadActiveSnapshotFacts(root, snapshotKey) {
  const release = loadValidatedRelease(root);
  const contractId = release.contractSnapshots?.[snapshotKey];

  if (!hasContractId(contractId)) {
    throw new Error(`[FOUND-001] release descriptor is missing contractSnapshots.${snapshotKey}`);
  }

  return loadSnapshotFacts(root, contractId);
};

const checkSnapshotChecksum = (
  snapshot,
  relative,
  { resolvedRoot, pinnedSchema, contractId },
  errors,
) => {
  if (contractId === "agent-plugins-1.0.0" && fs.existsSync(pinnedSchema)) {
    checkPluginPins(snapshot, relative, { resolvedRoot, pinnedSchema }, errors);
  } else if (factsChecksum(snapshot.facts) !== snapshot.source.checksum.value) {
    errors.push(`[FOUND-001] ${relative} checksum must match the encoded facts pin`);
  }
};

const checkSnapshot = (contractId, validate, { resolvedRoot, pinnedSchema }, errors) => {
  const relative = snapshotPath(contractId);
  const absolute = path.join(resolvedRoot, relative);

  if (!fs.lstatSync(absolute, { throwIfNoEntry: false })?.isFile()) {
    errors.push(`[FOUND-001] missing contract snapshot ${relative}`);

    return;
  }

  let snapshot;

  try {
    snapshot = JSON.parse(fs.readFileSync(absolute, "utf-8"));
  } catch (error) {
    errors.push(`[FOUND-001] ${relative}: ${error.message}`);

    return;
  }

  if (!validate(snapshot)) {
    errors.push(
      ...formatAjvErrors(validate.errors).map((error) => `[FOUND-001] ${relative}${error}`),
    );

    return;
  }

  if (snapshot.contractId !== contractId) {
    errors.push(`[FOUND-001] ${relative} contractId must equal ${contractId}`);
  }

  checkSnapshotChecksum(snapshot, relative, { resolvedRoot, pinnedSchema, contractId }, errors);
};

export const validateContractSnapshots = function validateContractSnapshots(root = moduleRoot) {
  const resolvedRoot = path.resolve(root ?? moduleRoot);
  const errors = [];
  const schemaPath = path.join(resolvedRoot, SNAPSHOT_SCHEMA_PATH);

  if (!fs.existsSync(schemaPath)) {
    return [`[FOUND-001] ${SNAPSHOT_SCHEMA_PATH} is missing`];
  }

  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf-8"));
  const validate = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

  let release;

  try {
    release = loadValidatedRelease(resolvedRoot);
  } catch (error) {
    return [`[FOUND-001] ${error.message}`];
  }

  const pinnedSchema = path.join(resolvedRoot, PINNED_AGENT_PLUGINS_SCHEMA_PATH);

  if (!fs.existsSync(pinnedSchema)) {
    errors.push(`[PORT-001] ${PINNED_AGENT_PLUGINS_SCHEMA_PATH} is missing`);
  }

  for (const contractId of Object.values(release.contractSnapshots)) {
    checkSnapshot(contractId, validate, { resolvedRoot, pinnedSchema }, errors);
  }

  return errors;
};
