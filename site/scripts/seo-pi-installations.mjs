import path from "node:path";
import { SITE_BUILD } from "../src/lib/site-build.mjs";
import { assert, distRoot } from "./seo-validation-context.mjs";
import { getTags, readCached } from "./seo-html.mjs";
import { piSkillRoutes } from "../../scripts/lib/agent-memory.mjs";
import { githubRepositorySlug } from "../../scripts/lib/listing-identity.mjs";
import rootManifest from "../../package.json" with { type: "json" };

const buttons = (route) => getTags(readCached(path.join(distRoot, route, "index.html")), "button");

const validateSkillAnchors = (names) => {
  const piPage = readCached(path.join(distRoot, "install/pi/index.html"));

  const anchors = getTags(piPage, "section")
    .filter((section) => section.class?.split(/\s+/u).includes("install-route"))
    .map((section) => section.id);

  assert(
    anchors.length === names.length &&
      names.every(
        (name) =>
          anchors.filter((anchor) => anchor === name).length === 1 &&
          getTags(piPage, "a").some(({ href }) => href === `#${name}`),
      ),
    "install/pi/: each Pi skill needs one installation section and an in-page navigation link",
  );
};

const validatePiMarkdown = (route, command) => {
  const body = readCached(path.join(distRoot, "markdown", `${route}.md`));
  const instructions = command ? body.split(command)[0] : body;
  assert(
    (!command || body.includes(command)) &&
      instructions.includes("Linux or WSL") &&
      instructions.includes("**Project**") &&
      instructions.includes("`.pi/skills/`"),
    `${route}: Markdown must explain the Pi project destination before installation`,
  );
};

export const validatePiInstallations = () => {
  const names = piSkillRoutes.map(({ skill }) => skill);
  const repository = githubRepositorySlug(rootManifest.repository);
  const expected = (skills) => `npx skills@1.5.23 add ${repository} --skill ${skills} -a pi --copy`;

  const checkCommands = (route, skills) => {
    const commands = buttons(route)
      .map((button) => button["data-copy-command"])
      .filter((command) => /(?:^|\s)(?:-a|--agent)\s+pi(?:\s|$)/u.test(command ?? ""));

    assert(commands.length === skills.length, `${route}/: incorrect number of Pi copy actions`);

    for (const skill of skills) {
      assert(commands.includes(expected(skill)), `${route}/: missing Pi copy action for ${skill}`);
    }
  };

  assert(names.length === 4 && new Set(names).size === 4, "Expected four distinct Pi skills");

  validateSkillAnchors(names);

  for (const route of ["", "skills"]) {
    assert(
      buttons(route).some((item) => item["data-filter"] === "host" && item.value === "pi"),
      `${route}/: missing Pi host filter`,
    );
    const rows = getTags(readCached(path.join(distRoot, route, "index.html")), "article");
    const matches = rows.filter((row) => row["data-hosts"]?.split(" ").includes("pi"));
    assert(
      matches.length === names.length &&
        names.every((name) =>
          matches.some(
            (row) => row["data-skill"] === name && row["data-collection"] === "agent-memory",
          ),
        ),
      `${route}/: Pi filter must match the four Agent Memory skills`,
    );
    checkCommands(route, names);
  }

  checkCommands("install/pi", names);
  checkCommands("collections/agent-memory", [names.join(" ")]);

  if (!SITE_BUILD.isPreview) {
    validatePiMarkdown("install/pi");

    for (const name of names) {
      validatePiMarkdown(`skills/${name}`, expected(name));
    }
  }

  for (const name of names) {
    checkCommands(`skills/${name}`, [name]);
  }
};
