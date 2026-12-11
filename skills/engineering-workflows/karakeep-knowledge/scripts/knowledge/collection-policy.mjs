import { validateCodeGrant } from "./code-grant.mjs";
import os from "node:os";
import path from "node:path";
import {
  POLICY_FIELDS,
  REQUIRED_POLICY_FIELDS,
  validatePolicyConstraints,
} from "./policy-constraints.mjs";
import { object, requireThat, string } from "./knowledge-input.mjs";
import { hash } from "./content-identity.mjs";
import { noLinks, readJson } from "./state.mjs";

export const defaultConfig = function defaultConfig() {
  return path.join(
    process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"),
    "karakeep",
    "knowledge",
    "config.json",
  );
};

export const loadPolicy = async function loadPolicy(file) {
  const p = object(await readJson(file), POLICY_FIELDS, REQUIRED_POLICY_FIELDS);

  validatePolicyConstraints(p, { object, requireThat, string });

  if (p.codeRecords) {
    validateCodeGrant(p, { object, string, requireThat });
  }

  await noLinks(p.stateRoot);

  return { policy: p, digest: hash(p), file: path.resolve(file) };
};
