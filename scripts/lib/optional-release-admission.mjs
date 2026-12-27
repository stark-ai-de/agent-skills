import { selectAvailability } from "./plugin-availability.mjs";
import { compareReleaseVersions } from "./release-version-policy.mjs";

// A dated public listing observation admits only a newer Ads GitHub package.
// OpenAI submission, review materials and publication remain separate gates.
export const publishedAdsUpdateEligible = (source, observations) => {
  if (source.name !== "stark-ai-ads" || !source.chatgptPlugin || !Array.isArray(observations)) {
    return false;
  }

  const observation = selectAvailability(observations, {
    distributionId: source.name,
    kind: "directory",
    host: "chatgpt",
  });

  return (
    observation.outcome === "available" &&
    Boolean(observation.observedVersion) &&
    observation.evidenceRefs.length === 1 &&
    observation.evidenceRef === source.chatgptPlugin &&
    compareReleaseVersions(source.version, observation.observedVersion) > 0
  );
};
