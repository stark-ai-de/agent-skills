import { z } from "astro/zod";
import { registerCatalogTools } from "./catalog-webmcp";
import type { CatalogModelContext } from "./catalog-webmcp";

const catalogSchema = z.array(
  z.object({
    id: z.string(),
    kind: z.enum(["plugin", "skill"]),
    name: z.string(),
    summary: z.string(),
    url: z.string(),
    installations: z.array(z.object({ host: z.string(), url: z.string() })),
  }),
);

const fetchCatalog = async function fetchCatalog(path: string) {
  const response = await fetch(path, {
    redirect: "error",
    mode: "same-origin",
    credentials: "omit",
  });

  if (!response.ok) {
    throw new Error("The public catalog could not be loaded.");
  }

  return catalogSchema.parse(await response.json());
};

export const registerSiteCatalog = async function registerSiteCatalog(
  modelContext: CatalogModelContext,
  catalogPath: string,
) {
  let catalog: ReturnType<typeof fetchCatalog> | undefined;

  try {
    await registerCatalogTools(modelContext, async () => {
      catalog ??= fetchCatalog(catalogPath);

      try {
        return await catalog;
      } catch (error) {
        catalog = undefined;
        throw error;
      }
    });
  } catch (error) {
    console.warn("Agent Skills WebMCP registration failed.", error);
  }
};
