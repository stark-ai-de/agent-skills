import type { APIRoute } from "astro";
import { renderMermaidSVG } from "beautiful-mermaid";
import { readEcosystem } from "../../../../scripts/catalog/ecosystem.mjs";
import { renderGraph } from "../../../../scripts/catalog/ecosystem-docs.mjs";
import { findRepoRoot } from "../../lib/repo-root";

export const GET: APIRoute = () => {
  const graph = renderGraph(readEcosystem(findRepoRoot())).join("\n");

  const svg = renderMermaidSVG(graph, {
    bg: "#f6f8ff",
    fg: "#08192a",
    accent: "#0021c7",
    font: "system-ui",
  });

  // The renderer includes a Google Fonts import even for system fonts.
  const standalone = svg.replaceAll(/^\s*@import url\([^\n]+$/gmu, "");

  return new Response(standalone, { headers: { "Content-Type": "image/svg+xml" } });
};
