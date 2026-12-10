import { writeGithubOutput } from "../lib/cli-output.mjs";

import path from "node:path";

export const appendGithubOutput = (filePath, result) => {
  if (!filePath) {
    return;
  }

  writeGithubOutput(path.resolve(filePath), {
    status: result.status,
    reason: result.reason,
    plugin_version_changed: result.pluginVersionChanged === true ? "true" : "false",
    marker: result.marker,
    issue_url: result.issue?.url ?? "",
    issue_state: result.issue?.state ?? "",
  });
};
