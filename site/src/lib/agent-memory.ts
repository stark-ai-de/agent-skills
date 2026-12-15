import { memoryTools, piSkillRoutes } from "../../../scripts/lib/agent-memory.mjs";
import { getPublicSkills } from "./skills";

export const getMemorySkills = async function getMemorySkills() {
  const skills = await getPublicSkills();

  return memoryTools.map((tool) => {
    const skill = skills.find((item) => item.name === tool.slug);
    const route = piSkillRoutes.find((item) => item.skill === tool.slug);

    if (!skill || !route || !skill.supportedInstallHosts.includes("pi")) {
      throw new Error(`Missing public Pi skill: ${tool.slug}`);
    }

    return { ...tool, skill, command: route.command };
  });
};
