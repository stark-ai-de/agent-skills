#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import {
  evidenceRunCoversRelease,
  POST_RELEASE_EVIDENCE_WORKFLOW,
  postReleaseEvidenceTitle,
  releaseStateChangedAt,
  selectPostReleaseEvidenceRun,
} from "../lib/post-release-evidence.mjs";
import { resolveTagCommit } from "../lib/github-release-reconciliation.mjs";
import { isMultiProfileReleaseTag, releaseAssetNamesForTag } from "../lib/release-assets.mjs";
import {
  approvalRunErrors,
  missingReleasePleaseLifecycleLabels,
} from "../lib/release-management.mjs";
import { githubRepositorySlug, readRepoPackage } from "../lib/release-descriptor.mjs";
import { selectOpenAiReleaseRoute } from "../lib/openai-release-handoff.mjs";
import { validateReleaseEnvironment } from "./check-release-environment.mjs";

const root = process.cwd();
const MUTATING_COMMANDS = new Set([
  "release-pr",
  "publish-plan",
  "publish",
  "approve",
  "post-release",
]);

function argument(argv, name) {
  const index = argv.indexOf(name);
  const value = index === -1 ? null : (argv[index + 1] ?? null);
  return value && !value.startsWith("--") ? value : null;
}

function commandResult(command, args, { input, allowFailure = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
  });
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result;
}

function ghJson(args) {
  const result = commandResult("gh", args);
  try {
    return JSON.parse(result.stdout);
  } catch (error) {
    throw new Error(`GitHub returned invalid JSON: ${error.message}`);
  }
}

function repositorySlug() {
  const slug = githubRepositorySlug(readRepoPackage(root));
  if (!slug) throw new Error("package.json must declare a GitHub repository URL");
  return slug;
}

function requireConfirmation(command, argv) {
  if (MUTATING_COMMANDS.has(command) && !argv.includes("--confirm")) {
    throw new Error(`${command} dispatches or approves hosted state; rerun with --confirm`);
  }
}

function validateTag(tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "")) {
    throw new Error("--tag must use vX.Y.Z");
  }
  return tag;
}

function recoveryReleaseSha(argv) {
  const present = argv.includes("--recovery-release-sha");
  const value = argument(argv, "--recovery-release-sha");
  if (present && !/^[0-9a-f]{40}$/.test(value ?? "")) {
    throw new Error("--recovery-release-sha must be one full lowercase 40-hex commit SHA");
  }
  return value;
}

function runWorkflow(repository, workflow, fields = []) {
  const args = ["workflow", "run", workflow, "--repo", repository, "--ref", "main"];
  for (const [name, value] of fields) args.push("-f", `${name}=${value}`);
  commandResult("gh", args);
  console.log(`Dispatched ${workflow} with ref main.`);
}

function status(repository) {
  const release = ghJson([
    "release",
    "list",
    "--repo",
    repository,
    "--limit",
    "5",
    "--json",
    "tagName,isLatest,isDraft,publishedAt",
  ]);
  const workflows = {};
  for (const workflow of [
    "release-please.yml",
    "publish-release.yml",
    "post-release-evidence.yml",
  ]) {
    workflows[workflow] = ghJson([
      "run",
      "list",
      "--repo",
      repository,
      "--workflow",
      workflow,
      "--limit",
      "3",
      "--json",
      "databaseId,status,conclusion,headSha,event,createdAt,url",
    ]);
  }
  console.log(JSON.stringify({ repository, release, workflows }, null, 2));
}

function setupCheck(repository) {
  for (const workflow of [
    ".github/workflows/release-please.yml",
    ".github/workflows/publish-release.yml",
    ".github/workflows/post-release-evidence.yml",
  ]) {
    if (!fs.existsSync(path.join(root, workflow))) throw new Error(`${workflow} is missing`);
  }
  for (const [name, purpose] of [
    ["RELEASE_PLEASE_APP_CLIENT_ID", "token creation"],
    ["RELEASE_PLEASE_APP_ID", "release provenance"],
  ]) {
    const variable = ghJson(["api", `repos/${repository}/actions/variables/${name}`]);
    if (variable.name !== name || !String(variable.value ?? "").trim()) {
      throw new Error(`${name} repository variable for ${purpose} is missing`);
    }
  }
  const secrets = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/actions/secrets?per_page=100`,
  ]).flatMap((page) => page?.secrets ?? []);
  if (!secrets.some((secret) => secret.name === "RELEASE_PLEASE_APP_PRIVATE_KEY")) {
    throw new Error("RELEASE_PLEASE_APP_PRIVATE_KEY repository secret is missing");
  }
  const labels = ghJson([
    "api",
    "--paginate",
    "--slurp",
    `repos/${repository}/labels?per_page=100`,
  ]).flatMap((page) => (Array.isArray(page) ? page : []));
  const missingLabels = missingReleasePleaseLifecycleLabels(labels);
  if (missingLabels.length > 0) {
    throw new Error(`Release Please lifecycle labels are missing: ${missingLabels.join(", ")}`);
  }
  const environment = ghJson(["api", `repos/${repository}/environments/release`]);
  const branch = ghJson(["api", `repos/${repository}/branches/main`]);
  const branchPolicies = ghJson([
    "api",
    `repos/${repository}/environments/release/deployment-branch-policies?per_page=100`,
  ]);
  const environmentErrors = validateReleaseEnvironment(environment, branch, branchPolicies);
  if (environmentErrors.length > 0) {
    throw new Error(`Release environment preflight failed: ${environmentErrors.join("; ")}`);
  }
  console.log(
    "Release setup is present: GitHub App client ID for token creation, numeric App ID for release provenance, private-key secret, Release Please lifecycle labels, required reviewer, a single custom main branch policy, protected main, and disabled admin bypass. Confirm the App installation still grants only Contents, Pull requests, and Issues write with no webhooks.",
  );
}

function nextVersion(version, kind) {
  const [major, minor, patch] = version.split(".").map(Number);
  if (kind === "patch") return `${major}.${minor}.${patch + 1}`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  if (major === 0) return `0.${minor + 1}.0`;
  return `${major + 1}.0.0`;
}

function impact(argv) {
  const kind = argument(argv, "--kind");
  if (!new Set(["patch", "minor", "breaking"]).has(kind)) {
    throw new Error("impact requires --kind patch|minor|breaking");
  }
  const skill = argument(argv, "--skill");
  if (!skill) {
    console.log(
      `Catalog impact: ${kind}. Use a Conventional Commit that reflects this impact; Release Please will compute the root version without changing it in the feature PR.`,
    );
    return;
  }
  const candidates = [
    ...fs.globSync(`skills/*/${skill}/SKILL.md`, { cwd: root }),
    ...fs.globSync(`incubator/skills/*/${skill}/SKILL.md`, { cwd: root }),
  ];
  if (candidates.length !== 1) throw new Error(`--skill must identify exactly one skill: ${skill}`);
  const text = fs.readFileSync(path.join(root, candidates[0]), "utf8");
  const version = text.match(/^\s+version:\s*["']?(\d+\.\d+\.\d+)["']?$/m)?.[1];
  if (!version) throw new Error(`${candidates[0]} has no valid metadata.version`);
  console.log(`${skill}: ${version} -> ${nextVersion(version, kind)} (${kind}); no files changed.`);
}

function approve(repository, argv) {
  const runId = argument(argv, "--run-id");
  const recoverySha = recoveryReleaseSha(argv);
  if (!/^\d+$/.test(runId ?? "")) throw new Error("approve requires numeric --run-id");
  const run = ghJson(["api", `repos/${repository}/actions/runs/${runId}`]);
  if (!/^[0-9a-f]{40}$/.test(run?.head_sha ?? "")) {
    throw new Error("Refusing deployment approval: run SHA is invalid");
  }
  const main = ghJson(["api", `repos/${repository}/branches/main`]);
  const mainSha = main?.commit?.sha;
  if (!/^[0-9a-f]{40}$/.test(mainSha ?? "")) {
    throw new Error("Refusing deployment approval: main SHA is invalid");
  }
  const comparison = ghJson(["api", `repos/${repository}/compare/${run.head_sha}...${mainSha}`]);
  const containment = { branch: main, comparison };
  const runErrors = approvalRunErrors(run, containment);
  if (runErrors.length > 0) {
    throw new Error(`Refusing deployment approval: ${runErrors.join("; ")}`);
  }
  const variable = ghJson(["api", `repos/${repository}/actions/variables/RELEASE_PLEASE_APP_ID`]);
  const provenance = commandResult(process.execPath, [
    path.join(root, "scripts/release/verify-release-please-merge.mjs"),
    "--repository",
    repository,
    "--commit",
    run.head_sha,
    "--expected-app-id",
    String(variable.value ?? ""),
    "--allow-unmatched",
    "--json",
  ]);
  let candidate;
  try {
    candidate = JSON.parse(provenance.stdout);
  } catch {
    throw new Error("Refusing deployment approval: release candidate provenance is invalid");
  }
  let recovery = false;
  if (candidate.authorized === true) {
    if (recoverySha) {
      throw new Error(
        "Refusing deployment approval: --recovery-release-sha is not valid for an ordinary generated release candidate",
      );
    }
  } else {
    if (!recoverySha || run?.event !== "workflow_dispatch") {
      throw new Error(
        "Refusing deployment approval: run SHA is neither an App-owned release candidate nor an explicitly identified recovery candidate",
      );
    }
    if (run?.display_title !== `Publish Release · recovery ${recoverySha}`) {
      throw new Error(
        "Refusing deployment approval: recovery SHA does not match the workflow run title",
      );
    }
    const recoveryProof = commandResult(process.execPath, [
      path.join(root, "scripts/release/verify-prepublication-release-recovery.mjs"),
      "--repository",
      repository,
      "--release-origin",
      recoverySha,
      "--candidate",
      run.head_sha,
      "--expected-app-id",
      String(variable.value ?? ""),
      "--allow-contained-candidate",
      "--json",
    ]);
    try {
      candidate = JSON.parse(recoveryProof.stdout);
    } catch {
      throw new Error("Refusing deployment approval: recovery candidate provenance is invalid");
    }
    recovery = true;
  }
  if (candidate.authorized !== true || !/^\d+$/.test(String(candidate.pullRequest ?? ""))) {
    throw new Error("Refusing deployment approval: release candidate provenance is invalid");
  }
  const pending = ghJson([
    "api",
    `repos/${repository}/actions/runs/${runId}/pending_deployments`,
  ]).filter((deployment) => deployment?.environment?.name === "release");
  if (pending.length !== 1) {
    throw new Error(`run ${runId} must have exactly one pending release deployment`);
  }
  const payload = JSON.stringify({
    environment_ids: [pending[0].environment.id],
    state: "approved",
    comment: "Approved through the repository release:manage surface.",
  });
  commandResult(
    "gh",
    [
      "api",
      "--method",
      "POST",
      `repos/${repository}/actions/runs/${runId}/pending_deployments`,
      "--input",
      "-",
    ],
    { input: payload },
  );
  console.log(
    `Approved Publish Release run ${runId} for ${recovery ? "recovery of " : ""}PR #${candidate.pullRequest} at ${run.head_sha} on main.`,
  );
}

function remoteTagIdentity(repository, tag) {
  const reference = ghJson(["api", `repos/${repository}/git/ref/tags/${encodeURIComponent(tag)}`]);
  const annotated = reference?.object?.type === "tag";
  const commit = resolveTagCommit(
    reference?.object,
    (tagObjectSha) => ghJson(["api", `repos/${repository}/git/tags/${tagObjectSha}`]).object,
  );
  return { annotated, commit };
}

function releaseSubjectAsset(repository, asset) {
  const result = commandResult("gh", [
    "api",
    "-H",
    "Accept: application/octet-stream",
    `repos/${repository}/releases/assets/${asset.id}`,
  ]);
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error("release-subject.json is not valid JSON");
  }
}

function openAiHandoff(repository, tag) {
  const release = ghJson(["api", `repos/${repository}/releases/latest`]);
  const assetPages = Number.isInteger(release.id)
    ? ghJson([
        "api",
        "--paginate",
        "--slurp",
        `repos/${repository}/releases/${release.id}/assets?per_page=100`,
      ])
    : [];
  const releaseAssets = assetPages.flatMap((page) => (Array.isArray(page) ? page : []));
  const assetNames = releaseAssets
    .map((asset) => asset?.name)
    .filter(Boolean)
    .sort();
  const tagIdentity = remoteTagIdentity(repository, tag);
  const subjectAsset = releaseAssets.find((asset) => asset?.name === "release-subject.json");
  const subject = subjectAsset ? releaseSubjectAsset(repository, subjectAsset) : null;
  const required = releaseAssetNamesForTag(tag, subject).sort();
  const stateChangedAt = releaseStateChangedAt({ ...release, assets: releaseAssets }, required);
  if (
    release.tag_name !== tag ||
    release.draft !== false ||
    release.prerelease !== false ||
    !stateChangedAt ||
    JSON.stringify(assetNames) !== JSON.stringify(required) ||
    tagIdentity.annotated !== true ||
    subject?.sourceRevision?.commit !== tagIdentity.commit ||
    subject?.sourceRevision?.state !== "clean" ||
    subject?.releaseVersion !== tag.slice(1) ||
    subject?.status !== "pass"
  ) {
    throw new Error(
      `${tag} is not an annotated, revision-bound latest release with its exact direct assets`,
    );
  }
  const evidenceRuns = ghJson([
    "run",
    "list",
    "--repo",
    repository,
    "--workflow",
    POST_RELEASE_EVIDENCE_WORKFLOW,
    "--event",
    "workflow_dispatch",
    "--limit",
    "100",
    "--json",
    "displayTitle,status,conclusion,headBranch,event,createdAt,url",
  ]);
  const evidence = selectPostReleaseEvidenceRun(evidenceRuns, tag, { requireSuccess: true });
  if (!evidenceRunCoversRelease(evidence, stateChangedAt, { requireSuccess: true })) {
    throw new Error(
      `${tag} requires a successful exact-tag Post-release Evidence run after the latest release update`,
    );
  }
  const handoffs = isMultiProfileReleaseTag(tag)
    ? [
        [subject.openaiSkillsOnlyProfile, subject.subjects?.openaiSkillsOnly],
        [subject.openaiProfile, subject.subjects?.openai],
      ]
    : [[subject.openaiProfile, subject.subjects?.openai]];
  const handoffLines = [];
  for (const [profile, archive] of handoffs) {
    const matches = releaseAssets.filter((asset) => asset.name === archive?.name);
    const asset = matches.length === 1 ? matches[0] : null;
    if (!asset || !/^[a-f0-9]{64}$/.test(archive?.sha256 ?? "") || asset.size !== archive.bytes) {
      throw new Error("OpenAI handoff archive is missing or has the wrong size");
    }
    let digest = /^sha256:([a-f0-9]{64})$/.exec(asset.digest ?? "")?.[1];
    if (!digest) {
      const downloaded = spawnSync(
        "gh",
        [
          "api",
          "-H",
          "Accept: application/octet-stream",
          `repos/${repository}/releases/assets/${asset.id}`,
        ],
        { cwd: root, encoding: null, maxBuffer: 128 * 1024 * 1024 },
      );
      if (downloaded.error || downloaded.status !== 0)
        throw new Error("Could not verify the OpenAI release archive bytes");
      digest = crypto.createHash("sha256").update(downloaded.stdout).digest("hex");
    }
    if (digest !== archive.sha256)
      throw new Error(`OpenAI handoff digest mismatch for ${archive.name}`);
    if (
      isMultiProfileReleaseTag(tag) &&
      (!profile?.listingUrl || !profile?.pluginId || !profile?.version)
    ) {
      throw new Error("OpenAI handoff profile identity or portal target is missing");
    }
    handoffLines.push(
      `- ${profile?.pluginId ?? "OpenAI plugin"} ${profile?.version ?? subject.pluginVersion}: ${archive.name} · SHA-256 ${archive.sha256}${profile?.listingUrl ? ` · ${profile.listingUrl}` : ""}`,
    );
    handoffLines.push(
      `  Download: gh release download ${tag} --repo ${repository} --pattern ${archive.name}`,
    );
  }
  console.log(
    [
      `${postReleaseEvidenceTitle(tag)} passed at ${evidence.url}.`,
      `${tag} is ready for the manual OpenAI handoff: ${release.html_url}`,
      ...handoffLines,
      "Portal checks: complete the generated Release OpenAI Plugin issue after successful post-release evidence; verify every packaged skill, restore reviewed glyphs when needed, preserve both Plugin Info logos, follow docs/listing/openai/stark-ai-developer-first-publication.md#composer-icon-handoff for separate light/dark Composer PNGs, and verify light/dark rendering plus directory identity after propagation.",
    ].join("\n"),
  );
}

function usage() {
  return [
    "Usage: pnpm run release:manage -- <command>",
    "Commands: status | setup-check | impact --kind patch|minor|breaking [--skill name] | release-pr --confirm | publish-plan [--recovery-release-sha sha] --confirm | publish [--recovery-release-sha sha] --confirm | approve --run-id id [--recovery-release-sha sha] --confirm | post-release --tag vX.Y.Z --confirm | openai-route [--evidence-file private.json] | openai-handoff --tag vX.Y.Z",
  ].join("\n");
}

try {
  const argv = process.argv.slice(2);
  const command = argv[0];
  if (!command) throw new Error(usage());
  requireConfirmation(command, argv);
  const repository = repositorySlug();
  switch (command) {
    case "status":
      status(repository);
      break;
    case "setup-check":
      setupCheck(repository);
      break;
    case "impact":
      impact(argv.slice(1));
      break;
    case "release-pr":
      runWorkflow(repository, "release-please.yml");
      break;
    case "publish-plan":
      runWorkflow(repository, "publish-release.yml", [
        ["dry_run", "true"],
        ...(recoveryReleaseSha(argv) ? [["recovery_release_sha", recoveryReleaseSha(argv)]] : []),
      ]);
      break;
    case "publish":
      runWorkflow(repository, "publish-release.yml", [
        ["dry_run", "false"],
        ...(recoveryReleaseSha(argv) ? [["recovery_release_sha", recoveryReleaseSha(argv)]] : []),
      ]);
      break;
    case "approve":
      approve(repository, argv.slice(1));
      break;
    case "post-release":
      runWorkflow(repository, "post-release-evidence.yml", [
        ["tag", validateTag(argument(argv, "--tag"))],
      ]);
      break;
    case "openai-route": {
      const file = argument(argv, "--evidence-file");
      const evidence = file ? JSON.parse(fs.readFileSync(path.resolve(file), "utf8")) : {};
      if (!evidence || typeof evidence !== "object" || Array.isArray(evidence))
        throw new Error("Route evidence must be a JSON object");
      console.log(JSON.stringify(selectOpenAiReleaseRoute(evidence), null, 2));
      break;
    }
    case "openai-handoff":
      openAiHandoff(repository, validateTag(argument(argv, "--tag")));
      break;
    default:
      throw new Error(`Unknown release management command: ${command}\n${usage()}`);
  }
} catch (error) {
  console.error(`Release management failed: ${error.message}`);
  process.exitCode = 1;
}
