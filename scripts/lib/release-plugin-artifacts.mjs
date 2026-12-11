import { pluginIdentity } from "./release-descriptor.mjs";
import { listingArtifactPaths } from "./listing-identity.mjs";

export const pluginArtifactPaths = function pluginArtifactPaths(root) {
  const identity = pluginIdentity(root);
  const evalRoot = `skill-evals/${identity.name}`;

  return {
    ...listingArtifactPaths({
      pluginId: identity.name,
      displayName: identity.displayName,
      listingId: identity.listingId,
      outputs: { portableProjection: identity.portableProjection },
    }),
    evalRoot,
    postReleaseReceiptSchema: `${evalRoot}/evidence/post-release-receipt.schema.json`,
    manualClientLifecycleTemplate: `${evalRoot}/evidence/manual-client-lifecycle-receipt.template.json`,
  };
};
