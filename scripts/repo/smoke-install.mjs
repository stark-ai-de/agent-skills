import { piSkillRoutes } from "../lib/agent-memory.mjs";
import { walkFiles } from "../lib/source-walk.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertExactPublicSkillSet } from "../validation/smoke-skill-list.mjs";
import { createSkillsCliRunner } from "./smoke-cli-runner.mjs";

import { architectureManifest } from "./smoke-architecture-payload.mjs";
import { assertInstalledSkillPayload } from "./smoke-skill-payload.mjs";

import { copyGitCandidateRepository } from "../validation/smoke-install-contract.mjs";

import {
  legacyEvidenceHashSet,
  repoOnlyDecisionLineageHash,
} from "./smoke-architecture-evidence.mjs";

const root = process.cwd();

const runSkills = createSkillsCliRunner(["dlx", "skills@1.5.23"]);

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "skills-smoke-"));
const copyRoot = path.join(tmpRoot, "repo");
const installRoot = path.join(tmpRoot, "installs");

const installCases = [
  {
    agent: "codex",
    destination: path.join(".agents", "skills", "hindsight-project-memory"),
    skill: "hindsight-project-memory",
  },
  {
    agent: "cursor",
    destination: path.join(".agents", "skills", "hindsight-project-memory"),
    skill: "hindsight-project-memory",
  },
  ...piSkillRoutes.map(({ skill }) => ({
    agent: "pi",
    destination: path.join(".pi", "skills", skill),
    skill,
  })),
  {
    agent: "claude-code",
    destination: path.join(".claude", "skills", "hindsight-project-memory"),
    skill: "hindsight-project-memory",
  },
  {
    agent: "codex",
    destination: path.join(".agents", "skills", "telegram-serverless"),
    skill: "telegram-serverless",
  },
  {
    agent: "cursor",
    destination: path.join(".agents", "skills", "telegram-serverless"),
    skill: "telegram-serverless",
  },
  {
    agent: "claude-code",
    destination: path.join(".claude", "skills", "telegram-serverless"),
    skill: "telegram-serverless",
  },
  {
    agent: "codex",
    destination: path.join(".agents", "skills", "jev-capability-advisor"),
    skill: "jev-capability-advisor",
  },
  {
    agent: "codex",
    destination: path.join(".agents", "skills", "codex-spec-interviewer"),
    skill: "codex-spec-interviewer",
  },
  {
    agent: "cursor",
    destination: path.join(".agents", "skills", "cursor-spec-interviewer"),
    skill: "cursor-spec-interviewer",
  },
  {
    agent: "claude-code",
    destination: path.join(".claude", "skills", "claude-spec-interviewer"),
    skill: "claude-spec-interviewer",
  },
  {
    agent: "codex",
    destination: path.join(".agents", "skills", "architecture-compass"),
    skill: "architecture-compass",
  },
  {
    agent: "cursor",
    destination: path.join(".agents", "skills", "architecture-compass"),
    skill: "architecture-compass",
  },
  {
    agent: "claude-code",
    destination: path.join(".claude", "skills", "architecture-compass"),
    skill: "architecture-compass",
  },
];

const architectureManifests = new Map();
let legacyEvidenceHashes = new Set();
let decisionLineageHash;

const parseSkillName = function parseSkillName(file) {
  const text = fs.readFileSync(file, "utf-8");

  return text.match(/^name:\s*(?<name>[a-z0-9-]+)$/mu)?.groups.name ?? null;
};

const assertNoAlternativeDestination = function assertNoAlternativeDestination({
  agent,
  destination,
  skill,
  projectRoot,
}) {
  const alternativeDestinations = [
    path.join(".agents", "skills", skill),
    path.join(".claude", "skills", skill),
    path.join(".cursor", "skills", skill),
    path.join(".pi", "skills", skill),
  ].filter((candidate) => candidate !== destination);

  const unexpected = alternativeDestinations.find((candidate) =>
    fs.existsSync(path.join(projectRoot, candidate)),
  );

  if (unexpected) {
    throw new Error(
      `Smoke install unexpectedly placed ${skill} at ${unexpected} for --agent ${agent}.`,
    );
  }
};

const installAndAssertDestination = function installAndAssertDestination({
  agent,
  destination,
  skill,
}) {
  const projectRoot = path.join(installRoot, agent, agent === "pi" ? skill : "");
  fs.mkdirSync(projectRoot, { recursive: true });
  fs.writeFileSync(
    path.join(projectRoot, "package.json"),
    `${JSON.stringify({ name: `smoke-${agent}`, private: true }, null, 2)}\n`,
  );

  const result = runSkills(
    ["add", copyRoot, "--skill", skill, "--agent", agent, "--yes", "--copy"],
    projectRoot,
  );

  if (result.status !== 0) {
    const output = `${result.stdout}\n${result.stderr}`.trim();
    throw new Error(
      [`Smoke install failed for ${skill} with --agent ${agent}.`, output]
        .filter(Boolean)
        .join("\n"),
    );
  }

  assertInstallation({ agent, destination, skill, projectRoot });
};

const assertInstallation = function assertInstallation({ agent, destination, skill, projectRoot }) {
  const installedSkillFile = path.join(projectRoot, destination, "SKILL.md");

  if (!fs.existsSync(installedSkillFile)) {
    throw new Error(
      `Smoke install placed ${skill} outside the expected ${path.relative(projectRoot, path.dirname(installedSkillFile))} destination for --agent ${agent}.`,
    );
  }

  if (parseSkillName(installedSkillFile) !== skill) {
    throw new Error(`Smoke install destination for --agent ${agent} does not contain ${skill}.`);
  }

  assertNoAlternativeDestination({ agent, destination, skill, projectRoot });

  if (agent === "pi" || skill === "hindsight-project-memory") {
    assertInstalledSkillPayload(
      path.join(copyRoot, "skills", "engineering-workflows", skill),
      path.dirname(installedSkillFile),
    );
    console.log(`${skill} payload matches the source for ${agent}.`);
  }

  console.log(`Smoke installed ${skill} for ${agent} at ${destination}.`);

  if (skill === "architecture-compass") {
    architectureManifests.set(
      agent,
      architectureManifest(path.dirname(installedSkillFile), {
        legacyEvidenceHashes,
        decisionLineageHash,
      }),
    );
  }
};

const assertPiCollection = function assertPiCollection() {
  const projectRoot = path.join(installRoot, "pi-collection");

  fs.mkdirSync(projectRoot);

  const skills = piSkillRoutes.map(({ skill }) => skill);

  const result = runSkills(
    ["add", copyRoot, "--skill", ...skills, "-a", "pi", "--copy", "--yes"],
    projectRoot,
  );

  if (result.status !== 0) {
    throw new Error(`Pi collection install failed: ${result.stdout}\n${result.stderr}`);
  }

  const installed = fs.readdirSync(path.join(projectRoot, ".pi", "skills")).toSorted();

  if (JSON.stringify(installed) !== JSON.stringify(skills.toSorted())) {
    throw new Error(`Unexpected Pi collection contents: ${installed.join(", ")}`);
  }

  for (const skill of skills) {
    assertInstallation({
      agent: "pi",
      destination: path.join(".pi", "skills", skill),
      skill,
      projectRoot,
    });
  }
};

try {
  const copiedCandidate = copyGitCandidateRepository(root, copyRoot);
  console.log(`Smoke install copied ${copiedCandidate.fileCount} Git candidate file(s).`);
  console.log(`Git candidate fingerprint: ${copiedCandidate.algorithm}:${copiedCandidate.digest}`);

  const names = walkFiles(
    path.join(copyRoot, "skills"),
    (file) => path.basename(file) === "SKILL.md",
  )
    .map(parseSkillName)
    .filter(Boolean)
    .toSorted();

  legacyEvidenceHashes = legacyEvidenceHashSet(copyRoot);
  decisionLineageHash = repoOnlyDecisionLineageHash(copyRoot);

  const sourceArchitectureManifest = architectureManifest(
    path.join(copyRoot, "skills", "engineering-workflows", "architecture-compass"),
    { legacyEvidenceHashes, decisionLineageHash },
  );

  const result = runSkills(["add", ".", "--list"], copyRoot);

  const output = `${result.stdout}\n${result.stderr}`;

  const noPublicSkills = names.length === 0;
  const noSkillsFound = /no skills found/iu.test(output);

  if (result.status !== 0 && !(noPublicSkills && noSkillsFound)) {
    throw new Error(output.trim() || "Smoke install list command failed without output.");
  }

  assertExactPublicSkillSet(names, output);

  if (noPublicSkills) {
    console.log("Smoke install found no public skills and no incubator/helper skill leaks.");
  } else {
    console.log(`Smoke install listed ${names.length} public skill(s) from a clean copy.`);
  }

  for (const installCase of installCases) {
    installAndAssertDestination(installCase);
  }

  assertPiCollection();

  const manifestValues = [...architectureManifests.values()];

  if (manifestValues.some((manifest) => manifest !== sourceArchitectureManifest)) {
    throw new Error(
      "Installed architecture-compass payload differs from the clean-copy source payload.",
    );
  }

  console.log("Architecture Compass installed payload matches the clean-copy source payload.");

  if (
    architectureManifests.size !== 3 ||
    manifestValues.some((manifest) => manifest !== manifestValues[0])
  ) {
    throw new Error(
      "Installed architecture-compass payload differs across Codex, Cursor, and Claude Code.",
    );
  }

  console.log("Architecture Compass payload parity passed for Codex, Cursor, and Claude Code.");
} finally {
  fs.rmSync(tmpRoot, { force: true, recursive: true });
}
