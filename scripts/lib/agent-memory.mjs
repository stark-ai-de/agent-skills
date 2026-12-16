import { githubRepositorySlug } from "./listing-identity.mjs";
import manifest from "../../package.json" with { type: "json" };

const repository = githubRepositorySlug(manifest.repository);

if (!repository) {
  throw new Error("Missing GitHub repository for Agent Memory installs");
}

const guidePath = "plugin-sources/stark-ai-developer/docs/guide.md";

// This installer copies Pi skills to the project-local .pi/skills directory.
const piCommand = (names) =>
  `npx skills@1.5.23 add ${repository} --skill ${names.join(" ")} -a pi --copy`;

export const piSkillRoutes = [
  ["grepai-repo-setup", "grepai"],
  ["codegraph-ast-grep", "codegraph"],
  ["hindsight-project-memory", "hindsight"],
  ["karakeep-knowledge", "karakeep"],
].map(([skill, tool]) => ({
  id: skill,
  skill,
  installationKind: "standalone-skill",
  host: "pi",
  scopes: ["project"],
  platforms: ["Linux", "WSL"],
  guide: { guidePath, sectionId: `prepare-${tool}-for-pi` },
  verification: { guidePath, sectionId: `check-${tool}-in-pi` },
  prerequisiteRefs: [`skills/engineering-workflows/${skill}/SKILL.md`],
  commands: [piCommand([skill])],
}));

export const piCollectionCommand = piCommand(piSkillRoutes.map(({ skill }) => skill));
