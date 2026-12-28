import { SITE_ORIGIN, SITE_BASE_PATH } from "../src/lib/site-build.mjs";
import { assert } from "./seo-validation-context.mjs";
import { socialCardForPath } from "../src/lib/social-cards.mjs";

const SITE_URL_PREFIX = `${SITE_ORIGIN}${SITE_BASE_PATH}/`;

const validateHowTo = (graph, relativePath, html) => {
  const howTo = graph.find((node) => node["@type"] === "HowTo");

  if (relativePath === "install/codex/index.html") {
    assert(howTo?.step?.length, `${relativePath}: missing HowTo schema`);
  }

  if (howTo) {
    const visible = html.replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/giu, "");

    for (const step of howTo.step) {
      assert(
        visible.includes(step.text),
        `${relativePath}: HowTo step is absent from the rendered page`,
      );
    }
  }
};

const validateSpecializedGraph = function validateSpecializedGraph(graph, relativePath) {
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

const validateTrail = (graph, relativePath, expected) => {
  if (relativePath !== "index.html" && relativePath !== "404.html") {
    const trail = graph.find((node) => node["@type"] === "BreadcrumbList")?.itemListElement;
    assert(trail?.at(-1)?.item === expected, `${relativePath}: breadcrumb must end at this page`);
  }
};

const validatePageIdentity = (graph, relativePath) => {
  const page = graph.find((node) => ["CollectionPage", "WebPage"].includes(node["@type"]));
  const locale = "en-US";
  const expected = `${SITE_URL_PREFIX}${relativePath.replace(/index\.html$/u, "")}`;

  assert(
    page?.url === expected && page.inLanguage === locale,
    `${relativePath}: page URL or locale mismatch`,
  );

  const card = socialCardForPath(new URL(expected).pathname);
  assert(
    page.image === new URL(card.path.slice(1), SITE_URL_PREFIX).href,
    `${relativePath}: page image must match its social card`,
  );

  if (page.mainEntity) {
    assert(
      graph.some((node) => node["@id"] === page.mainEntity["@id"]),
      `${relativePath}: missing main entity`,
    );
  }

  validateTrail(graph, relativePath, expected);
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

  validatePageIdentity(graph, relativePath);
  validateHowTo(graph, relativePath, html);
  validateSpecializedGraph(graph, relativePath);
};
