import assert from "node:assert/strict";
import fs from "node:fs";
import {
  componentIdentity,
  readAttestedReceipt,
} from "../../packages/focus-mcp/scripts/component-receipt.mjs";
import { packageFocus, validateQualificationRecord } from "./package-focus-plugin.mjs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

export const validateFocusReleaseInputs = ({
  root = process.cwd(),
  tag,
  evidence,
  expectedDigest,
  output,
}) => {
  const resolvedRoot = path.resolve(root);

  const resolveInside = (candidate, label) => {
    const target = path.resolve(resolvedRoot, candidate);
    const rel = path.relative(resolvedRoot, target);

    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      throw new Error(`${label} must stay inside repository`);
    }

    return target;
  };

  if (
    !/^stark-ai-focus-v\d+\.\d+\.\d+$/u.test(tag ?? "") ||
    !/^[a-f0-9]{64}$/u.test(expectedDigest ?? "")
  ) {
    throw new Error("Expected approved Focus tag and ZIP digest");
  }

  return {
    root: resolvedRoot,
    tag,
    evidence: resolveInside(evidence, "Evidence"),
    expectedDigest,
    output: resolveInside(output, "Output"),
  };
};

const isDate = (date) =>
  /^\d{4}-\d{2}-\d{2}$/u.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;

const checkedTime = (date) => {
  assert.match(date, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u);
  assert.ok(isDate(date.slice(0, 10)));
  const time = Date.parse(date);
  assert.ok(Number.isFinite(time) && time <= Date.now(), "Invalid observation time");

  return time;
};

export const validateHandoff = ({ component, native, rollback, version, zipSha256 }) => {
  validateQualificationRecord(component);
  const identity = componentIdentity(component);
  const since = checkedTime(component.observedAt);
  assert.equal(native.pluginVersion, version);

  for (const host of ["Chat", "Work"]) {
    const observations = native.nativeObservations.filter((item) => item.host === host);
    assert.ok(observations.length, `Missing ${host} Reader observation`);

    for (const item of observations) {
      assert.equal(item.reader, true);
      assert.match(item.hostVersion, /\S/u, "Missing host version");
      assert.ok(isDate(item.protocolVersion));
      assert.ok(checkedTime(item.observedAt) >= since);
      assert.equal(item.zipSha256, zipSha256);
      assert.deepEqual(componentIdentity(item), identity, `Wrong ${host} Reader deployment`);
    }
  }

  assert.equal(rollback.kind, "rollback");
  assert.equal(rollback.zipSha256, zipSha256);
  assert.ok(checkedTime(rollback.observedAt) >= since);
  assert.deepEqual(rollback.candidate, identity, "Rollback exercised a different candidate");
  assert.equal(rollback.target.endpoint, identity.endpoint);
  assert.notEqual(rollback.target.deploymentId, identity.deploymentId);
};

const taggedCommit = (root, tag) => {
  const revision = (ref) =>
    execFileSync("git", ["rev-parse", ref], { cwd: root, encoding: "utf-8" }).trim();

  const commit = revision("HEAD");

  if (revision(`refs/tags/${tag}^{commit}`) !== commit) {
    throw new Error("Focus tag differs from checkout");
  }

  return commit;
};

export const prepareFocusRelease = async (options) => {
  const { root, tag, evidence, expectedDigest, output } = validateFocusReleaseInputs(options);

  const source = JSON.parse(
    fs.readFileSync(path.join(root, "plugins/stark-ai-focus.source.json"), "utf-8"),
  );

  if (tag !== `stark-ai-focus-v${source.version}`) {
    throw new Error("Focus tag differs from descriptor version");
  }

  const commit = taggedCommit(root, tag);

  const directory = path.dirname(evidence);
  const componentFile = path.join(directory, "focus-mcp-qualification.json");
  const rollback = readAttestedReceipt(path.join(directory, "focus-mcp-rollback.json"), "rollback");
  const native = JSON.parse(fs.readFileSync(evidence, "utf-8"));
  const component = JSON.parse(fs.readFileSync(componentFile, "utf-8"));
  validateHandoff({
    component,
    native,
    rollback,
    version: source.version,
    zipSha256: expectedDigest,
  });

  const result = await packageFocus({
    root,
    channel: "public",
    target: "openai",
    evidence: componentFile,
    output,
    expectedDigest,
  });

  return {
    ...result,
    commit,
    tag,
    component,
    rollback,
    nativeObservations: native.nativeObservations,
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { values } = parseArgs({
    options: Object.fromEntries(
      ["tag", "evidence", "expectedDigest", "output"].map((key) => [key, { type: "string" }]),
    ),
  });

  console.log(JSON.stringify(await prepareFocusRelease(values), null, 2));
}
