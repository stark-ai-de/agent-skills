import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const configuration = JSON.parse(fs.readFileSync("vercel.json", "utf-8"));

const filesWithin = (directory) =>
  fs
    .readdirSync(directory, { recursive: true })
    .filter((name) => fs.statSync(`${directory}/${name}`).isFile())
    .toSorted();

test("shared hosting declares legacy aliases and distinct product paths", () => {
  for (const [source, destination] of [
    ["/focus/mcp", "/api/focus/mcp"],
    ["/focus/readyz", "/api/focus/readyz"],
    ["/developer/mcp", "/api/developer/mcp"],
    ["/developer/health", "/api/developer/health"],
  ]) {
    assert.ok(
      configuration.rewrites.some(
        (route) => route.source === source && route.destination === destination && !route.has,
      ),
    );
  }

  for (const [host, destination] of [
    ["focus-mcp.stark-ai.de", "/api/focus/mcp"],
    ["skills-mcp.stark-ai.de", "/api/developer/mcp"],
  ]) {
    assert.ok(
      configuration.rewrites.some(
        (route) =>
          route.source === "/mcp" &&
          route.destination === destination &&
          route.has?.some((condition) => condition.type === "host" && condition.value === host),
      ),
    );
  }
});

test("shared hosting publishes both Explorer entrypoints and every built asset unchanged", () => {
  const source = "packages/focus-explorer/dist";
  const destination = "dist/mcp-hosting/explorer";
  const files = filesWithin(source);

  for (const entrypoint of ["index.html", "workbench.html"]) {
    assert.ok(files.includes(entrypoint), `Explorer entrypoint missing: ${entrypoint}`);
  }

  assert.deepEqual(filesWithin(destination), files);

  for (const name of files) {
    assert.deepEqual(
      fs.readFileSync(`${destination}/${name}`),
      fs.readFileSync(`${source}/${name}`),
      `Explorer asset differs: ${name}`,
    );
  }
});

test("the shared build copies reviewed media byte-for-byte and no challenge values", () => {
  for (const name of [
    "walkthrough.mp4",
    "walkthrough-remotion.mp4",
    "captions.vtt",
    "transcript.txt",
  ]) {
    assert.deepEqual(
      fs.readFileSync(`dist/mcp-hosting/review/developer-tools/v1/${name}`),
      fs.readFileSync(`docs/listing/openai/review-video/site/${name}`),
    );
  }

  for (const name of ["walkthrough.mp4", "captions-en.vtt", "transcript-en.txt"]) {
    assert.deepEqual(
      fs.readFileSync(`dist/mcp-hosting/review/focus/0.1.5/${name}`),
      fs.readFileSync(`docs/listing/openai/review-video/site/focus/0.1.5/${name}`),
    );
  }

  assert.equal(fs.existsSync("dist/mcp-hosting/.well-known/openai-apps-challenge"), false);
  assert.equal(
    fs.existsSync("packages/skill-metadata-mcp/public/.well-known/openai-apps-challenge"),
    false,
  );
  const built = fs.readFileSync("packages/skill-metadata-mcp/dist/http.mjs", "utf-8");

  for (const marker of [
    "review_fixture_generic_challenge",
    "review_fixture_focus_challenge",
    "review_fixture_developer_challenge",
  ]) {
    assert.equal(built.includes(marker), false);
  }
});
