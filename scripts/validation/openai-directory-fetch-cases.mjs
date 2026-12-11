import assert from "node:assert/strict";
import path from "node:path";
import { verifyListingAgainstDirectory, verifyOpenAiDirectory } from "../lib/openai-directory.mjs";
import {
  CHATGPT_DIRECTORY_DOCUMENT_PREFIX,
  chatgptPluginIdFromUrl,
  directoryDocumentUrl,
} from "../lib/openai-directory-urls.mjs";
import { expectedDirectoryIdentity } from "../lib/openai-directory-expected.mjs";
import { verifyListingAgainstCategoryCatalog } from "../lib/openai-directory-catalog.mjs";
import {
  categoryCatalogUrl,
  categorySlugFromName,
  publicCategoryCatalogUrl,
} from "../lib/openai-category-catalog-url.mjs";
import {
  compareCategoryCatalog,
  sanitizeCatalogCard,
} from "../lib/openai-category-catalog-card.mjs";
import { readOpenAiListing } from "../lib/openai-listing.mjs";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

const directoryDocumentFromExpected = function directoryDocumentFromExpected(expected) {
  return {
    id: expected.pluginId,
    name: expected.name,
    status: "ENABLED",
    creator_account_user_id: "user-should-never-be-logged",
    release: {
      version: expected.version,
      display_name: expected.displayName,
      mcp_servers: [],
      app_manifest: null,
      interface: {
        developer_name: expected.developerName,
        category: expected.category,
        capabilities: expected.capabilities,
        default_prompts: expected.starterPrompts,
        website_url: expected.websiteURL,
        privacy_policy_url: expected.privacyPolicyURL,
        terms_of_service_url: expected.termsOfServiceURL,
        brand_color: expected.brandColor,
        short_description: "portal-rewritten-short",
        long_description: "portal-rewritten-long",
      },
      skills: expected.skillRecords.map((skill) => ({
        name: skill.name,
        description: skill.description,
        interface: {
          display_name: skill.displayName,
          short_description: skill.shortDescription,
          default_prompt: skill.defaultPrompt,
          iconography: skill.portalGlyph,
        },
      })),
    },
  };
};

const liveListing = readOpenAiListing(repositoryRoot);
const livePluginUrl = liveListing.plugin.urls.chatgptPlugin;
const livePluginId = chatgptPluginIdFromUrl(livePluginUrl);

assert.equal(chatgptPluginIdFromUrl(livePluginUrl), livePluginId);

assert.throws(() => chatgptPluginIdFromUrl("https://example.com/plugins/x"), /DIR-001/u);

assert.equal(
  directoryDocumentUrl(livePluginId),
  `${CHATGPT_DIRECTORY_DOCUMENT_PREFIX}${livePluginId}`,
);

const expectedFromRepo = expectedDirectoryIdentity(repositoryRoot);
const liveDocument = directoryDocumentFromExpected(expectedFromRepo);

const result = await verifyListingAgainstDirectory({
  root: repositoryRoot,
  fetchImpl: (url) =>
    Promise.resolve().then(() => {
      assert.equal(
        url,
        "https://chatgpt.com/backend-api/ps/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
      );

      return Response.json(liveDocument, { status: 200 });
    }),
});

assert.deepEqual(result.errors, []);

assert.equal(JSON.stringify(result.directory).includes("user-should-never-be-logged"), false);

assert.equal(result.expectedIdentity.skillRecords.length, liveListing.skills.length);

assert.equal(
  result.expectedIdentity.skillRecords.find((skill) => skill.name === "codex-spec-interviewer")
    ?.portalGlyph,
  "chat",
);

await assert.rejects(
  () =>
    verifyListingAgainstDirectory({
      root: repositoryRoot,
      fetchImpl: () =>
        Promise.resolve().then(
          () =>
            new Response("nope", {
              status: 404,
              headers: { "content-type": "text/plain" },
            }),
        ),
    }),
  /HTTP 404/u,
);

assert.equal(categorySlugFromName("Developer Tools"), "developer-tools");

assert.equal(categorySlugFromName("Business & Operations"), "business-and-operations");

assert.throws(() => categorySlugFromName("   "), /DIR-002/u);

assert.equal(
  publicCategoryCatalogUrl("developer-tools"),
  "https://chatgpt.com/backend-api/ps/plugin-categories/developer-tools/plugins?scope=GLOBAL&limit=50",
);

assert.equal(publicCategoryCatalogUrl("developer-tools").includes("pageToken"), false);

assert.notEqual(
  categoryCatalogUrl("developer-tools", { pageToken: "secret-user-token" }),
  publicCategoryCatalogUrl("developer-tools"),
);

assert.match(
  categoryCatalogUrl("developer-tools", { pageToken: "secret-user-token" }),
  /pageToken=secret-user-token/u,
);

const matchingCatalogCard = {
  id: "plugins_6a85d98a7bc48191879aedd91610271e",
  displayName: "stark AI Developer",
  status: "ENABLED",
  installationPolicy: "AVAILABLE",
};

assert.deepEqual(
  compareCategoryCatalog({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedDisplayName: "stark AI Developer",
    catalogCard: matchingCatalogCard,
    categorySlug: "developer-tools",
    pagesScanned: 4,
  }),
  [],
);

assert.match(
  compareCategoryCatalog({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedDisplayName: "stark AI Developer",
    catalogCard: undefined,
    categorySlug: "developer-tools",
    pagesScanned: 5,
  }).join("\n"),
  /was not found in category "developer-tools" after 5 catalog page/u,
);

assert.match(
  compareCategoryCatalog({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedDisplayName: "stark AI Developer",
    catalogCard: { ...matchingCatalogCard, status: "DISABLED" },
    categorySlug: "developer-tools",
    pagesScanned: 1,
  }).join("\n"),
  /catalog status is "DISABLED"/u,
);

assert.match(
  compareCategoryCatalog({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedDisplayName: "stark AI Developer",
    catalogCard: { ...matchingCatalogCard, displayName: "other" },
    categorySlug: "developer-tools",
    pagesScanned: 1,
  }).join("\n"),
  /displayName mismatch/u,
);

assert.match(
  compareCategoryCatalog({
    expectedPluginId: "plugins_6a85d98a7bc48191879aedd91610271e",
    expectedDisplayName: "stark AI Developer",
    catalogCard: { ...matchingCatalogCard, installationPolicy: "UNAVAILABLE" },
    categorySlug: "developer-tools",
    pagesScanned: 1,
  }).join("\n"),
  /installationPolicy mismatch/u,
);

const secretPageToken = "secret-page-token-user-should-never-be-logged";

const catalogPageOne = {
  plugins: [
    {
      id: "plugin_other",
      display_name: "Other",
      status: "ENABLED",
      installation_policy: "AVAILABLE",
    },
  ],
  pagination: { limit: 50, next_page_token: secretPageToken },
};

const catalogPageTwo = {
  plugins: [
    {
      id: "plugins_6a85d98a7bc48191879aedd91610271e",
      display_name: "stark AI Developer",
      short_description: "Developer workflow toolkit",
      icon_url: "https://files.openai.com/content?id=secret",
      status: "ENABLED",
      installation_policy: "AVAILABLE",
      creator_account_user_id: "user-should-never-be-logged",
    },
  ],
  pagination: { limit: 50, next_page_token: null },
};

const catalogResult = await verifyListingAgainstCategoryCatalog({
  root: repositoryRoot,
  fetchImpl: (url) =>
    Promise.resolve().then(() => {
      assert.match(url, /\/plugin-categories\/developer-tools\/plugins/u);
      assert.doesNotMatch(url, /featured/u);

      if (url.includes("pageToken=")) {
        assert.match(url, /pageToken=/u);

        return Response.json(catalogPageTwo, { status: 200 });
      }

      return Response.json(catalogPageOne, { status: 200 });
    }),
});

assert.deepEqual(catalogResult.errors, []);

assert.equal(catalogResult.pagesScanned, 2);

assert.deepEqual(catalogResult.catalog, sanitizeCatalogCard(matchingCatalogCard));

assert.equal(JSON.stringify(catalogResult).includes("user-should-never-be-logged"), false);

assert.equal(JSON.stringify(catalogResult).includes(secretPageToken), false);

assert.equal(JSON.stringify(catalogResult).includes("files.openai.com"), false);

assert.equal(JSON.stringify(catalogResult).includes("Developer workflow toolkit"), false);

await assert.rejects(
  () =>
    verifyListingAgainstCategoryCatalog({
      root: repositoryRoot,
      fetchImpl: () =>
        Promise.resolve().then(() =>
          Response.json({ message: "no_biscuit_no_service" }, { status: 451 }),
        ),
    }),
  /\[DIR-002\].*HTTP 451/u,
);

const combined = await verifyOpenAiDirectory({
  root: repositoryRoot,
  fetchImpl: (url) =>
    Promise.resolve().then(() => {
      if (url.includes("/plugin-categories/")) {
        return Response.json(catalogPageTwo, { status: 200 });
      }

      assert.equal(
        url,
        "https://chatgpt.com/backend-api/ps/plugins/plugins_6a85d98a7bc48191879aedd91610271e",
      );

      return Response.json(liveDocument, { status: 200 });
    }),
});

assert.deepEqual(combined.errors, []);

assert.equal(combined.categorySlug, "developer-tools");

assert.equal(combined.catalog.status, "ENABLED");
