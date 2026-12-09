import { commandResult, ghJson } from "./github-release-remote-reads.mjs";

const createTag = (options) => {
  const tagObject = ghJson([
    "api",
    "--method",
    "POST",
    `repos/${options.repository}/git/tags`,
    "-f",
    `tag=${options.tag}`,
    "-f",
    `message=${options.tag}`,
    "-f",
    `object=${options.releaseSha}`,
    "-f",
    "type=commit",
    "-f",
    "tagger[name]=github-actions[bot]",
    "-f",
    "tagger[email]=41898282+github-actions[bot]@users.noreply.github.com",
  ]);

  if (!/^[0-9a-f]{40}$/u.test(tagObject?.sha ?? "")) {
    throw new Error("GitHub did not return an annotated tag object SHA");
  }

  commandResult("gh", [
    "api",
    "--method",
    "POST",
    `repos/${options.repository}/git/refs`,
    "-f",
    `ref=refs/tags/${options.tag}`,
    "-f",
    `sha=${tagObject.sha}`,
  ]);
};

const createDraft = (options, localSubjects) => {
  commandResult("gh", [
    "release",
    "create",
    options.tag,
    "--repo",
    options.repository,
    "--verify-tag",
    "--draft",
    "--title",
    localSubjects.expectedRelease.title,
    "--notes-file",
    options.notesFile,
  ]);
};

const updateDraftMetadata = (observation, options, localSubjects) => {
  if (!observation.release?.id || observation.release.draft !== true) {
    throw new Error("Cannot repair metadata without the currently observed draft release");
  }

  commandResult("gh", [
    "api",
    "--method",
    "PATCH",
    `repos/${options.repository}/releases/${observation.release.id}`,
    "-f",
    `name=${localSubjects.expectedRelease.title}`,
    "-f",
    `body=${localSubjects.expectedRelease.body}`,
    "-F",
    "prerelease=false",
  ]);
};

const uploadAsset = (operation, options, localSubjects) => {
  commandResult("gh", [
    "release",
    "upload",
    options.tag,
    localSubjects.subjectPaths[operation.name],
    "--repo",
    options.repository,
  ]);
};

const publishDraft = (observation, options) => {
  if (!observation.release?.id || observation.release.draft !== true) {
    throw new Error("Cannot publish without the currently observed draft release");
  }

  commandResult("gh", [
    "api",
    "--method",
    "PATCH",
    `repos/${options.repository}/releases/${observation.release.id}`,
    "-F",
    "draft=false",
    "-f",
    "make_latest=true",
  ]);
};

export const executeOperation = (operation, observation, options, localSubjects) => {
  switch (operation.type) {
    case "create_tag": {
      return createTag(options);
    }

    case "create_draft": {
      return createDraft(options, localSubjects);
    }

    case "update_draft_metadata": {
      return updateDraftMetadata(observation, options, localSubjects);
    }

    case "upload_asset": {
      return uploadAsset(operation, options, localSubjects);
    }

    case "publish_draft": {
      return publishDraft(observation, options);
    }

    default: {
      throw new Error(`Unknown reconciliation operation: ${operation.type}`);
    }
  }
};
