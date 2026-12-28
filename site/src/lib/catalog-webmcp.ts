import { z } from "astro/zod";
import type { DiscoveryEntry } from "./discovery-catalog";

type CatalogResult =
  | { results: DiscoveryEntry[]; total: number }
  | { entry: DiscoveryEntry | null };

type CatalogInput = { query: string } | { id: string };

interface CatalogTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations: { readOnlyHint: true };
  execute: (input: CatalogInput) => Promise<CatalogResult>;
}

export interface CatalogModelContext {
  registerTool: (tool: CatalogTool) => Promise<object> | undefined;
}

const searchInput = z.strictObject({ query: z.string().max(120).trim().min(1) });
const installationInput = z.strictObject({ id: z.string().max(80).trim().min(1) });

const searchCatalog = function searchCatalog(entries: readonly DiscoveryEntry[], query: string) {
  const terms = query.split(/\s+/u);

  const matches = entries.filter(({ id, name, summary }) => {
    const searchable = `${id} ${name} ${summary}`.toLowerCase();

    return terms.every((term) => searchable.includes(term));
  });

  const directMatch = matches.find(({ id }) => id === query);

  const ordered = directMatch
    ? [directMatch, ...matches.filter((entry) => entry !== directMatch)]
    : matches;

  return { results: ordered.slice(0, 10), total: matches.length };
};

export const registerCatalogTools = async function registerCatalogTools(
  modelContext: CatalogModelContext | undefined,
  loadCatalog: () => Promise<readonly DiscoveryEntry[]>,
) {
  if (!modelContext?.registerTool) {
    return;
  }

  await modelContext.registerTool({
    name: "search_agent_skills",
    description:
      "Search the public Agent Skills and plugin catalog by name or purpose. Returns up to 10 matches with IDs, descriptions and supported installations.",
    inputSchema: z.toJSONSchema(searchInput, { io: "input" }),
    annotations: { readOnlyHint: true },
    async execute(input) {
      const { query } = searchInput.parse(input);

      return searchCatalog(await loadCatalog(), query.toLowerCase());
    },
  });

  await modelContext.registerTool({
    name: "get_agent_skill_installation",
    description:
      "Find the supported hosts and installation links for a public skill or plugin by its catalog ID from search_agent_skills.",
    inputSchema: z.toJSONSchema(installationInput, { io: "input" }),
    annotations: { readOnlyHint: true },
    async execute(input) {
      const { id } = installationInput.parse(input);
      const entries = await loadCatalog();

      return { entry: entries.find((entry) => entry.id === id.toLowerCase()) ?? null };
    },
  });
};
