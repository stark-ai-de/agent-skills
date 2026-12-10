export const showReleaseStatus = function showReleaseStatus(repository, ghJson) {
  const release = ghJson([
    "release",
    "list",
    "--repo",
    repository,
    "--limit",
    "5",
    "--json",
    "tagName,isLatest,isDraft,publishedAt",
  ]);

  const workflows = {};

  for (const workflow of [
    "release-please.yml",
    "publish-release.yml",
    "post-release-evidence.yml",
  ]) {
    workflows[workflow] = ghJson([
      "run",
      "list",
      "--repo",
      repository,
      "--workflow",
      workflow,
      "--limit",
      "3",
      "--json",
      "databaseId,status,conclusion,headSha,event,createdAt,url",
    ]);
  }

  console.log(JSON.stringify({ repository, release, workflows }, null, 2));
};
