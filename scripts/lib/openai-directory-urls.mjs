import { asString } from "./openai-directory-skill-records.mjs";

export const CHATGPT_PLUGIN_URL_PATTERN =
  /^https:\/\/chatgpt\.com\/plugins\/(?<pluginId>plugins_[0-9a-f]+)$/u;

export const CHATGPT_DIRECTORY_DOCUMENT_PREFIX = "https://chatgpt.com/backend-api/ps/plugins/";

export const chatgptPluginIdFromUrl = function chatgptPluginIdFromUrl(url) {
  const match = CHATGPT_PLUGIN_URL_PATTERN.exec(asString(url) ?? "");

  if (!match) {
    throw new Error(
      "[DIR-001] listing.plugin.urls.chatgptPlugin must be https://chatgpt.com/plugins/plugins_<hex>",
    );
  }

  return match.groups.pluginId;
};

export const directoryDocumentUrl = function directoryDocumentUrl(pluginId) {
  if (!asString(pluginId)?.startsWith("plugins_")) {
    throw new Error("[DIR-001] ChatGPT plugin id is missing");
  }

  return `${CHATGPT_DIRECTORY_DOCUMENT_PREFIX}${pluginId}`;
};
