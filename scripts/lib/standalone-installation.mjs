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
