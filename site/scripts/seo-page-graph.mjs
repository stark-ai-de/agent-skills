import { SITE_ORIGIN, SITE_BASE_PATH } from "../src/lib/site-build.mjs";
import { assert } from "./seo-validation-context.mjs";

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;

const validateSpecializedGraph = function validateSpecializedGraph(graph, relativePath, html) {
  const product = /^plugins\/stark-ai-(?:developer(?:-tools)?|focus|ads)\/index\.html$/u.test(
    relativePath,
  );

  if (product) {
    assert(
      graph.some(
        (node) => node["@type"] === "SoftwareApplication" && node.softwareVersion && node.name,
      ),
      `${relativePath}: missing product SoftwareApplication schema`,
    );
  }

  const howTo = graph.find((node) => node["@type"] === "HowTo");
  if (relativePath === "install/codex/index.html") {
    assert(howTo?.step?.length, `${relativePath}: missing HowTo schema`);
  }

  if (howTo) {
    for (const step of howTo.step) {
      assert(
        html.includes(step.text),
        `${relativePath}: HowTo step is absent from the rendered page`,
      );
    }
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

export const validatePageGraph = function validatePageGraph(jsonLdBlocks, relativePath, html) {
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

  validateSpecializedGraph(graph, relativePath, html);
};
