import { LISTING_PATH } from "./openai-listing.mjs";
import { descriptorSchemaPath, developerDescriptorPath } from "./plugin-source-reader.mjs";

const sharedInputs = [
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "packages/skill-metadata-mcp/src",
  "packages/skill-metadata-mcp/rules",
  "packages/skill-metadata-mcp/package.json",
  "packages/skill-metadata-mcp/build.mjs",
  "scripts/lib/metadata-mcp-build.mjs",
  "scripts/lib/ssh-runtime-artifact.mjs",
  "vendor/ssh-manager/runtime",
  "skills",
  "scripts/vendor",
  LISTING_PATH,
  "LICENSE",
  "site/public/logo.png",
  "site/public/logo-dark.png",
  "plugin-sources/stark-ai-developer/assets/chatgpt-composer-icon-light.png",
  "plugin-sources/stark-ai-developer/assets/chatgpt-composer-icon-dark.png",
];

export const sourceTreeInputs = (root) => {
  const descriptor = developerDescriptorPath(root);

  return [
    "plugin-sources/registry.json",
    descriptor,
    descriptorSchemaPath(descriptor),
    ...sharedInputs,
  ];
};

export const SOURCE_TREE_HASH_RECIPE = `For each Git-tracked blob under the registry, selected Developer descriptor and schema, and ${sharedInputs.join(", ")} in bytewise lexicographic path order: relative path, NUL, Git-normalized mode 0644 or 0755, NUL, file SHA-256, NUL; then SHA-256. Untracked and ignored files under those roots are rejected.`;
