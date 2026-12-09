import path from "node:path";
import { directoryDocumentUrl } from "./openai-directory-urls.mjs";
import { DIRECTORY_FETCH_TIMEOUT_MS, DIRECTORY_USER_AGENT } from "./openai-directory-policy.mjs";
import {
  packageIdentityFromDirectoryDocument,
  sanitizeDirectoryDocument,
} from "./openai-directory-identities.mjs";
import { expectedDirectoryIdentity } from "./openai-directory-expected.mjs";
import { compareDirectoryIdentity } from "./openai-directory-comparison.mjs";
import { verifyListingAgainstCategoryCatalog } from "./openai-directory-catalog.mjs";
import { fetchJsonDocument } from "./openai-directory-fetch.mjs";

export const fetchDirectoryDocument = async function fetchDirectoryDocument(
  url,
  { fetchImpl = fetch, timeoutMs } = {},
) {
  return fetchJsonDocument(url, {
    fetchImpl,
    timeoutMs: timeoutMs ?? DIRECTORY_FETCH_TIMEOUT_MS,
    userAgent: DIRECTORY_USER_AGENT,
    requirement: "DIR-001",
    label: "ChatGPT directory document",
  });
};

export const verifyListingAgainstDirectory = async function verifyListingAgainstDirectory({
  root,
  fetchImpl = fetch,
  timeoutMs,
} = {}) {
  const resolvedRoot = path.resolve(root);
  const expectedIdentity = expectedDirectoryIdentity(resolvedRoot);
  const documentUrl = directoryDocumentUrl(expectedIdentity.pluginId);
  const document = await fetchDirectoryDocument(documentUrl, { fetchImpl, timeoutMs });
  const directoryIdentity = packageIdentityFromDirectoryDocument(document);

  const errors = compareDirectoryIdentity({
    expectedPluginId: expectedIdentity.pluginId,
    expectedIdentity,
    directoryIdentity,
  });

  return {
    pluginId: expectedIdentity.pluginId,
    documentUrl,
    expectedIdentity,
    directory: sanitizeDirectoryDocument(document),
    errors,
  };
};

export const verifyOpenAiDirectory = async function verifyOpenAiDirectory({
  root,
  fetchImpl = fetch,
  timeoutMs,
} = {}) {
  const [directoryResult, catalogResult] = await Promise.all([
    verifyListingAgainstDirectory({ root, fetchImpl, timeoutMs }),
    verifyListingAgainstCategoryCatalog({ root, fetchImpl, timeoutMs }),
  ]);

  return {
    pluginId: directoryResult.pluginId,
    documentUrl: directoryResult.documentUrl,
    expectedIdentity: directoryResult.expectedIdentity,
    directory: directoryResult.directory,
    catalogUrl: catalogResult.catalogUrl,
    categorySlug: catalogResult.categorySlug,
    pagesScanned: catalogResult.pagesScanned,
    catalog: catalogResult.catalog,
    errors: [...directoryResult.errors, ...catalogResult.errors],
  };
};
