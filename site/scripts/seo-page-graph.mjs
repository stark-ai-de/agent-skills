import { SITE_ORIGIN, SITE_BASE_PATH } from "../src/lib/site-build.mjs";
import { assert } from "./seo-validation-context.mjs";

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;

const validateSpecializedGraph = function validateSpecializedGraph(graph, relativePath) {
  if (relativePath === "plugins/stark-ai-developer/index.html") {
    assert(
      graph.some((node) => node["@type"] === "SoftwareApplication"),
      `${relativePath}: missing SoftwareApplication schema`,
    );
    assert(
      graph.some((node) => node["@type"] === "HowTo"),
      `${relativePath}: missing HowTo schema`,
    );
  }

  if (relativePath === "support/index.html") {
    assert(
      graph.some((node) => node["@type"] === "FAQPage"),
      `${relativePath}: missing FAQPage schema`,
    );
  }

  if (/^skills\/[^/]+\/index\.html$/u.test(relativePath)) {
    const article = graph.find((node) => node["@type"] === "TechArticle");
    assert(article?.datePublished, `${relativePath}: missing TechArticle datePublished`);
    assert(article?.dateModified, `${relativePath}: missing TechArticle dateModified`);
  }
};

export const validatePageGraph = function validatePageGraph(jsonLdBlocks, relativePath) {
  assert(jsonLdBlocks.length > 0, `${relativePath}: missing JSON-LD`);

  const graph = jsonLdBlocks.flatMap((block) =>
    Array.isArray(block["@graph"]) ? block["@graph"] : [],
  );

  for (const block of jsonLdBlocks) {
    assert(block["@context"] === "https://schema.org", `${relativePath}: invalid JSON-LD context`);
    assert(Array.isArray(block["@graph"]), `${relativePath}: JSON-LD graph must be an array`);
    assert(
      block["@graph"].some((node) => node["@type"] === "Organization"),
      `${relativePath}: missing Organization schema`,
    );
    assert(
      block["@graph"].some((node) => node["@type"] === "WebSite"),
      `${relativePath}: missing WebSite schema`,
    );
    assert(
      block["@graph"].some(
        (node) => node["@type"] === "WebPage" || node["@type"] === "CollectionPage",
      ),
      `${relativePath}: missing page schema`,
    );
  }

  const organization = graph.find((node) => node["@type"] === "Organization");
  assert(
    organization?.logo?.url?.startsWith(SITE_URL_PREFIX),
    `${relativePath}: Organization logo must be hosted on this catalog`,
  );

  validateSpecializedGraph(graph, relativePath);
};
