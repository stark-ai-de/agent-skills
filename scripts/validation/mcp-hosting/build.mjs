import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const stale = "dist/mcp-hosting/previous-build-only.txt";

fs.mkdirSync("dist/mcp-hosting", { recursive: true });

fs.writeFileSync(stale, "An old deployment must not contribute new public files.\n");

execFileSync(process.execPath, ["scripts/build-mcp-hosting.mjs"], {
  stdio: "inherit",
  env: {
    ...process.env,
    OPENAI_APPS_CHALLENGE: "review_fixture_generic_challenge",
    FOCUS_OPENAI_APPS_CHALLENGE: "review_fixture_focus_challenge",
    DEVELOPER_OPENAI_APPS_CHALLENGE: "review_fixture_developer_challenge",
  },
});

assert.equal(
  fs.existsSync(stale),
  false,
  "the deployable output must contain only current public inputs",
);
