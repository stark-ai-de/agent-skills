import { githubRepositorySlug } from "./listing-identity.mjs";
import manifest from "../../package.json" with { type: "json" };

const repository = githubRepositorySlug(manifest.repository);

if (!repository) {
  throw new Error("Standalone installation requires a GitHub repository");
}

const guidePath = "plugin-sources/stark-ai-developer/docs/guide.md";

export const piSkillRoutes = [
  {
    id: "hindsight-project-memory",
    skill: "hindsight-project-memory",
    installationKind: "standalone-skill",
    host: "pi",
    scopes: ["project"],
    platforms: ["Linux", "WSL"],
    guide: { guidePath, sectionId: "prepare-hindsight-for-pi" },
    verification: { guidePath, sectionId: "check-hindsight-in-pi" },
    prerequisiteRefs: ["skills/engineering-workflows/hindsight-project-memory/SKILL.md"],
    commands: [`npx skills@latest add ${repository} --skill hindsight-project-memory -a pi --copy`],
  },
];

const globalBundle = (host, names) =>
  `npx skills@latest add ${repository} --skill ${names.join(" ")} -g -a ${host} -y`;

export const fullCatalogInstallCommand = (host, portableNames) => {
  const runtime = { codex: "codex", cursor: "cursor", "claude-code": "claude" }[host];

  if (!runtime) {
    throw new Error(`Unsupported full catalog host: ${host}`);
  }

  return globalBundle(host, [
    `${runtime}-memory-curator`,
    `${runtime}-spec-interviewer`,
    ...portableNames,
  ]);
};

export const developerBundleCommand = (host, canonicalNames) => {
  if (!["codex", "cursor", "claude-code"].includes(host)) {
    throw new Error(`Unsupported Developer standalone host: ${host}`);
  }

  const skills =
    host === "codex"
      ? canonicalNames
      : [
          `${host === "claude-code" ? "claude" : host}-memory-curator`,
          ...canonicalNames.filter((name) => !name.startsWith("codex-")),
        ];

  return globalBundle(host, skills);
};

export const standaloneSkillInstallCommand = (host, skill, scope = "project") => {
  if (
    !["codex", "claude-code", "cursor"].includes(host) ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(skill) ||
    !["project", "global"].includes(scope)
  ) {
    throw new Error("Invalid standalone skill installation route");
  }

  return `npx skills add https://github.com/${repository} --skill ${skill} -a ${host}${scope === "global" ? " -g" : ""}`;
};

export const standaloneRoutes = [
  ...["codex", "cursor", "claude-code"].map((host) => ({
    id: "standalone",
    host,
    skill: "architecture-compass",
    installationKind: "standalone-skill",
    scopes: ["project", "global"],
    prerequisiteRefs: ["skills/engineering-workflows/architecture-compass/SKILL.md"],
    guide: { guidePath, sectionId: "choose-an-installation-scope" },
    verification: { guidePath, sectionId: "check-architecture-compass" },
  })),
  ...piSkillRoutes,
];
