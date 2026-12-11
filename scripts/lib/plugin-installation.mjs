export const installHosts = {
  chatgpt: "ChatGPT",
  codex: "Codex",
  "claude-code": "Claude Code",
  cursor: "Cursor",
  pi: "pi",
};

const developer = "stark-ai-developer";
const guide = (family, sectionId) => ({
  guidePath: `plugin-sources/${family}/docs/guide.md`,
  sectionId,
});

export const directoryRoute = (family, id, sectionId) => ({
  id,
  family,
  host: "chatgpt",
  installationKind: "directory",
  scopes: ["account"],
  prerequisiteRefs: [],
  guide: guide(family, sectionId),
});

export const developerLocalRoutes = [
  {
    id: developer,
    family: developer,
    host: "codex",
    installationKind: "portable-marketplace",
    scopes: ["user"],
    minimumVersion: "0.147.0",
    prerequisiteRefs: ["plugin-sources/stark-ai-developer/docs/local-ssh.md"],
    guide: guide(developer, "install-with-codex"),
    commands: [
      "codex plugin marketplace add stark-ai-de/agent-skills",
      "codex plugin add stark-ai-developer@stark-ai-developer-local",
    ],
  },
  {
    id: developer,
    family: developer,
    host: "claude-code",
    installationKind: "native-archive",
    scopes: ["session"],
    prerequisiteRefs: ["package.json", "CONTRIBUTING.md#validation"],
    guide: guide(developer, "install-with-claude-code"),
    commands: ["pnpm run package:claude-plugin", "pnpm run validate:claude-plugin"],
  },
];

export const piSkillRoutes = [
  {
    id: "hindsight-project-memory",
    skill: "hindsight-project-memory",
    installationKind: "standalone-skill",
    host: "pi",
    scopes: ["project"],
    platforms: ["Linux", "WSL"],
    prerequisiteRefs: ["skills/engineering-workflows/hindsight-project-memory/SKILL.md"],
    commands: [
      "npx skills@latest add stark-ai-de/agent-skills --skill hindsight-project-memory -a pi --copy",
    ],
  },
];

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

  return `npx skills@latest add stark-ai-de/agent-skills --skill ${skills.join(" ")} -g -a ${host} -y`;
};

export const standaloneSkillInstallCommand = (host, skill, scope = "project") => {
  if (
    !["codex", "claude-code", "cursor"].includes(host) ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(skill) ||
    !["project", "global"].includes(scope)
  ) {
    throw new Error("Invalid standalone skill installation route");
  }

  return `npx skills add https://github.com/stark-ai-de/agent-skills --skill ${skill} -a ${host}${scope === "global" ? " -g" : ""}`;
};
