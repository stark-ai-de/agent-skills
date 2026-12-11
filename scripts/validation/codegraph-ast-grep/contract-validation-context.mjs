import path from "node:path";
import { createArtifactReaders } from "./artifact-readers.mjs";
import { hashRuntimeCandidate } from "./evidence-hashes.mjs";
import { createContractChecks } from "./contract-checks.mjs";

const root = process.cwd();
const skillDir = path.join(root, "skills", "engineering-workflows", "codegraph-ast-grep");
const errors = [];

const { requireFile, requireJson, readUtf8Artifact, readJsonArtifact } = createArtifactReaders(
  root,
  errors,
);

const fail = (message) => {
  errors.push(message);
};

const { validateRepoPath, requirePattern, forbidPattern, requireNear } =
  createContractChecks(errors);

const behavioralRoot = "skill-evals/codegraph-ast-grep/behavioral";

const currentRuntimeCandidateHash = hashRuntimeCandidate(skillDir, {
  excludedRelativePaths: ["agents/openai.yaml", "assets/openai-icon.png"],
});

export const contractContext = {
  root,
  skillDir,
  errors,
  fail,
  requireFile,
  requireJson,
  readUtf8Artifact,
  readJsonArtifact,
  validateRepoPath,
  requirePattern,
  forbidPattern,
  requireNear,
  behavioralRoot,
  currentRuntimeCandidateHash,
};
