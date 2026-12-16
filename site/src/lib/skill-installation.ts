import {
  piSkillRoutes,
  standaloneSkillInstallCommand,
} from "../../../scripts/lib/standalone-installation.mjs";
import type { CatalogSkill, SkillKind } from "./skill-catalog-types";
import type {
  SkillInstallCommand,
  SkillInstallHost,
  SkillTargetRuntime,
} from "./skill-installation-types";

const ALL_INSTALL_HOSTS: readonly SkillInstallHost[] = ["codex", "cursor", "claude-code"];

// Runtime-targeted skills need an explicit cross-host contract; portable categories use every host.
const CROSS_HOST_INSTALL_HOSTS_BY_SKILL = new Map<string, readonly SkillInstallHost[]>([
  ["claude-memory-curator", ALL_INSTALL_HOSTS],
  ["claude-spec-interviewer", ALL_INSTALL_HOSTS],
  ["codex-memory-curator", ["codex", "cursor"]],
  ["cursor-memory-curator", ALL_INSTALL_HOSTS],
  ["cursor-spec-interviewer", ALL_INSTALL_HOSTS],
]);

const TARGET_RUNTIME_BY_CATEGORY = new Map<string, SkillTargetRuntime>([
  ["claude-operations", "claude-code"],
  ["codex-operations", "codex"],
  ["cursor-operations", "cursor"],
]);

export const installHostLabel = function installHostLabel(host: SkillInstallHost): string {
  switch (host) {
    case "claude-code": {
      return "Claude Code";
    }

    case "codex": {
      return "Codex";
    }

    case "pi": {
      return "Pi";
    }

    case "cursor": {
      return "Cursor";
    }

    default: {
      throw new Error(`Unknown install host: ${String(host)}`);
    }
  }
};

export const targetRuntimeForCategory = function targetRuntimeForCategory(
  category: string,
): SkillTargetRuntime | undefined {
  const targetRuntime = TARGET_RUNTIME_BY_CATEGORY.get(category);

  if (!targetRuntime && category.endsWith("-operations")) {
    throw new Error(`Unknown target runtime category: ${category}`);
  }

  return targetRuntime;
};

export const supportedInstallHostsFor = function supportedInstallHostsFor(
  name: string,
  kind: SkillKind,
  targetRuntime: SkillTargetRuntime | undefined,
): SkillInstallHost[] {
  if (!targetRuntime) {
    if (kind === "public" && piSkillRoutes.some((route) => route.skill === name)) {
      return [...ALL_INSTALL_HOSTS, "pi"];
    }

    return [...ALL_INSTALL_HOSTS];
  }

  const explicitHosts = CROSS_HOST_INSTALL_HOSTS_BY_SKILL.get(name);

  if (!explicitHosts) {
    return [targetRuntime];
  }

  if (!explicitHosts.includes(targetRuntime)) {
    throw new Error(`Cross-host install matrix for ${name} omits its target runtime.`);
  }

  return [...explicitHosts];
};

const orderInstallHosts = function orderInstallHosts(
  defaultInstallHost: SkillInstallHost,
  supportedInstallHosts: readonly SkillInstallHost[],
): SkillInstallHost[] {
  return [
    defaultInstallHost,
    ...supportedInstallHosts.filter((host) => host !== defaultInstallHost),
  ];
};

export const installCommandsFor = function installCommandsFor(
  kind: SkillKind,
  name: string,
  defaultInstallHost: SkillInstallHost,
  supportedInstallHosts: readonly SkillInstallHost[],
): SkillInstallCommand[] {
  return orderInstallHosts(defaultInstallHost, supportedInstallHosts).map(
    (host): SkillInstallCommand => {
      if (host === "pi") {
        const route = piSkillRoutes.find((entry) => entry.skill === name);

        if (!route || kind !== "public") {
          throw new Error(`Missing Pi route for ${name}`);
        }

        return { command: route.commands[0], host };
      }

      return {
        command:
          kind === "public"
            ? standaloneSkillInstallCommand(host, name)
            : `INSTALL_INTERNAL_SKILLS=1 npx skills add ./incubator/skills --skill ${name} -a ${host} --copy -y`,
        host,
        ...(kind === "public" && {
          globalCommand: standaloneSkillInstallCommand(host, name, "global"),
        }),
      };
    },
  );
};

const validatedHosts = function validatedHosts(
  name: string,
  hosts: readonly SkillInstallHost[],
  knownHosts: ReadonlySet<SkillInstallHost>,
): Set<SkillInstallHost> {
  const seenHosts = new Set<SkillInstallHost>();

  for (const host of hosts) {
    if (!knownHosts.has(host)) {
      throw new Error(`Cross-host install matrix for ${name} contains unknown host: ${host}`);
    }

    if (seenHosts.has(host)) {
      throw new Error(`Cross-host install matrix for ${name} contains duplicate host: ${host}`);
    }

    seenHosts.add(host);
  }

  return seenHosts;
};

export const assertCrossHostInstallMatrix = function assertCrossHostInstallMatrix(
  publicSkills: CatalogSkill[],
): void {
  const knownHosts = new Set(ALL_INSTALL_HOSTS);
  const skillsByName = new Map(publicSkills.map((skill) => [skill.name, skill]));

  for (const [name, hosts] of CROSS_HOST_INSTALL_HOSTS_BY_SKILL) {
    const skill = skillsByName.get(name);

    if (!skill || skill.kind !== "public" || !skill.targetRuntime) {
      throw new Error(
        `Cross-host install matrix key ${name} must resolve to a runtime-targeted public skill.`,
      );
    }

    const seenHosts = validatedHosts(name, hosts, knownHosts);

    if (!seenHosts.has(skill.targetRuntime)) {
      throw new Error(`Cross-host install matrix for ${name} omits its target runtime.`);
    }

    if (seenHosts.size < 2) {
      throw new Error(`Cross-host install matrix for ${name} must include a non-target host.`);
    }
  }
};
