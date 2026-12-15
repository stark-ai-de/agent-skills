import process from "node:process";
import {
  buildAdsPluginEntries,
  parseAdsPluginArgs,
  validateAdsPluginArchive,
} from "./package-ads-plugin.mjs";
import { validateAdsPluginSource } from "./ads-plugin-source.mjs";

try {
  const args = parseAdsPluginArgs(process.argv.slice(2), { validation: true });

  if (args.help) {
    console.log(
      "Usage: node scripts/plugin/validate-ads-plugin.mjs [--root PATH] [--server-url HTTPS_MCP_URL] [--oauth-client-id ID | --oauth-client-mode dcr] [--archive PATH.zip]\nWithout a server URL, validates source and canonical skill metadata offline. With a URL, validates a deployment-specific package; --archive also checks its bytes. Does not verify the remote service or publication.",
    );
  } else {
    let result;

    if (args.archive) {
      result = validateAdsPluginArchive(args);
    } else if (args.serverUrl) {
      buildAdsPluginEntries(args);
      result = { errors: [] };
    } else if (args.oauthClientId || args.oauthClientMode) {
      throw new Error("OAuth client configuration requires --server-url");
    } else {
      result = validateAdsPluginSource(args.root);
    }

    if (result.errors.length) {
      throw new Error(result.errors.join("\n"));
    }

    let message =
      "Independent Ads plugin source and canonical metadata are valid; no deployment was checked.";

    if (args.archive) {
      message = "Ads plugin archive matches canonical inputs and deployment configuration.";
    } else if (args.serverUrl) {
      message = "Ads plugin package configuration is valid; remote deployment remains unverified.";
    }

    console.log(message);
  }
} catch (error) {
  console.error(`Ads plugin validation failed: ${error.message}`);
  process.exitCode = 1;
}
