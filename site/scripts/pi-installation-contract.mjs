import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import rootManifest from "../../package.json" with { type: "json" };
import { githubRepositorySlug } from "../../scripts/lib/listing-identity.mjs";
import { getTags } from "./seo-html.mjs";

// Keep the acceptance contract independent of the catalog's command generator.
const skillNames = [
  "grepai-repo-setup",
  "codegraph-ast-grep",
  "hindsight-project-memory",
  "karakeep-knowledge",
];

const repository = githubRepositorySlug(rootManifest.repository);

const commandFor = (names) =>
  `npx skills@1.5.23 add ${repository} --skill ${names.join(" ")} -a pi --copy`;

const individualCommands = skillNames.map((name) => commandFor([name])).toSorted();

const piCommands = (html) =>
  getTags(html, "button")
    .map((button) => button["data-copy-command"])
    .filter((command) => /(?:^|\s)(?:-a|--agent)\s+pi(?:\s|$)/u.test(command ?? ""))
    .toSorted();

const assertDynamicPiRoute = (siteRoot) => {
  const installSources = path.join(siteRoot, "src", "pages", "install");
  assert.ok(
    existsSync(path.join(installSources, "[host].astro")),
    "Pi must use the dynamic /install/[host] route shared with the host navigation.",
  );

  for (const staticRoute of ["pi.astro", "pi/index.astro"]) {
    assert.ok(
      !existsSync(path.join(installSources, staticRoute)),
      `Static /install/${staticRoute} would shadow the dynamic Pi host page.`,
    );
  }
};

export const validatePiInstallations = function validatePiInstallations({
  siteRoot = path.resolve(import.meta.dirname, ".."),
  outputRoot = path.join(siteRoot, "dist"),
} = {}) {
  assertDynamicPiRoute(siteRoot);

  const readPage = (route) => readFileSync(path.join(outputRoot, route, "index.html"), "utf-8");
  const setup = readPage("install/pi");
  assert.deepEqual(
    piCommands(readPage("skills")),
    individualCommands,
    "The catalog must offer exactly the four pinned project Pi commands.",
  );
  assert.deepEqual(
    piCommands(readPage("collections/agent-memory")),
    [commandFor(skillNames)],
    "The Agent Memory collection must install exactly the four Pi skills together.",
  );
  assert.deepEqual(
    piCommands(setup),
    individualCommands,
    "The Pi host page must offer exactly the four pinned project Pi commands.",
  );

  const sections = getTags(setup, "section");
  const links = getTags(setup, "a");

  for (const name of skillNames) {
    assert.equal(
      sections.filter(({ id }) => id === name).length,
      1,
      `Expected one Pi setup section anchored at #${name}.`,
    );
    assert.ok(
      links.some(({ href }) => href === `#${name}`),
      `Missing Pi navigation to #${name}.`,
    );
    assert.deepEqual(
      piCommands(readPage(`skills/${name}`)),
      [commandFor([name])],
      `The ${name} detail page must offer its pinned project Pi command once.`,
    );
  }
};
