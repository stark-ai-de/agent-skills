import { isMemorySkill, memoryPath } from "./agent-memory";

export const skillCollections = [
  { id: "agent-memory", label: "Agent Memory", includes: isMemorySkill, diagram: memoryPath },
  {
    id: "architecture",
    label: "Architecture",
    includes: (name: string) =>
      ["architecture-compass", "architecture-zoom", "drawio-diagrams"].includes(name),
  },
];

export const collectionFor = (name: string) =>
  skillCollections.find((collection) => collection.includes(name))?.id;
