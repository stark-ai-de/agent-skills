import { expect, test } from "bun:test";
import { registerCatalogTools } from "../src/lib/catalog-webmcp";

const developer = {
  id: "stark-ai-developer",
  kind: "plugin",
  name: "stark AI Developer",
  summary: "Plan and review code.",
  url: "https://example.test/plugins/stark-ai-developer/",
  installations: [{ host: "Codex", url: "https://example.test/install/codex/#stark-ai-developer" }],
};

test("registers searchable read-only tools with bounded, validated inputs and results", async () => {
  const tools = new Map();
  const catalog = Array.from({ length: 14 }, (_, i) => ({ ...developer, id: `test-${i}` }));
  catalog.push(developer);
  await registerCatalogTools(
    {
      registerTool: (tool) => {
        tools.set(tool.name, tool);
      },
    },
    () => Promise.resolve(catalog),
  );

  const search = tools.get("search_agent_skills");
  const installation = tools.get("get_agent_skill_installation");
  expect(search.annotations.readOnlyHint && installation.annotations.readOnlyHint).toBe(true);
  expect(await search.execute({ query: " STARK-AI-DEVELOPER " })).toEqual({
    results: [developer],
    total: 1,
  });
  const result = await search.execute({ query: "review code" });
  expect(result.results).toHaveLength(10);
  expect(result.total).toBe(15);
  expect(await installation.execute({ id: developer.id })).toEqual({ entry: developer });
  expect(await installation.execute({ id: "unknown" })).toEqual({ entry: null });
  await expect(search.execute({ query: " " })).rejects.toThrow();
  await expect(search.execute({ query: "x".repeat(121) })).rejects.toThrow();
  await expect(
    installation.execute({ id: developer.id, url: "https://example.test/" }),
  ).rejects.toThrow();
});

test("does not load the catalog without WebMCP", async () => {
  await registerCatalogTools(undefined, () => {
    throw new Error("Catalog must be loaded on demand");
  });
});
