import manifest from "../../package.json" with { type: "json" };
import { githubRepositorySlug } from "./listing-identity.mjs";

const repository = githubRepositorySlug(manifest.repository);

if (!repository) {
  throw new Error("Missing GitHub repository for Agent Memory installs");
}

export const memoryTools = [
  {
    slug: "grepai-repo-setup",
    purpose: "Find code by meaning",
    prepare: "Choose an indexed repository or its exact registration in a shared GrepAI workspace.",
    verify:
      "Use an approved standalone test or a verified read-only shared search. Compare a result with its source.",
  },
  {
    slug: "codegraph-ast-grep",
    purpose: "Trace callers and match syntax",
    prepare: "Check the approved root, the CodeGraph index and the ast-grep executable.",
    verify: "Trace a known caller with an explicit projectPath and confirm the call with ast-grep.",
  },
  {
    slug: "hindsight-project-memory",
    purpose: "Recall project decisions",
    prepare:
      "Select an approved project bank. Local setup uses Python 3.11+, Docker Compose and Ollama.",
    verify: "Recall a known decision from that bank. Session capture requires a separate opt-in.",
  },
  {
    slug: "karakeep-knowledge",
    purpose: "Read original sources",
    prepare: "Connect the official Karakeep MCP server with a private read credential.",
    verify: "Find a saved bookmark, read its content by ID and confirm the source URL.",
  },
];

// The same installer as smoke:install keeps project copies in .pi/skills.
const piCommand = (names) =>
  `npx skills@1.5.23 add ${repository} --skill ${names.join(" ")} -a pi --copy`;

export const piSkillRoutes = memoryTools.map(({ slug }) => ({
  skill: slug,
  command: piCommand([slug]),
}));

export const piCollectionCommand = piCommand(memoryTools.map(({ slug }) => slug));
