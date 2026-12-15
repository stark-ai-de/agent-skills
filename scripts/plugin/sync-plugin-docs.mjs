import { piCollectionCommand } from "../lib/agent-memory.mjs";
import fs from "node:fs";
import path from "node:path";
import { publicPortableSkills } from "../catalog/public-portable-skills.mjs";
import {
  developerBundleCommand,
  fullCatalogInstallCommand,
} from "../lib/standalone-installation.mjs";
import { loadPluginCatalog } from "../lib/plugin-catalog.mjs";
import { developerLocalRoutes, installHosts } from "../lib/plugin-installation.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const check = process.argv.includes("--check");
const catalog = loadPluginCatalog(root);
const fence = (commands) => `\`\`\`bash\n${commands.join("\n")}\n\`\`\``;
const row = (cells) => `| ${cells.join(" | ")} |`;

const table = (header, rows) =>
  [row(header), row(header.map(() => "---")), ...rows.map(row)].join("\n");

const normalizeTable = (text) =>
  text
    .split("\n")
    .map((line) =>
      line
        .split("|")
        .map((cell) => cell.trim().replace(/^-{3,}$/u, "---"))
        .join("|"),
    )
    .join("\n");

const replaceBlock = (text, name, value) => {
  const start = `<!-- plugin-facts:${name} -->`;
  const end = `<!-- /plugin-facts:${name} -->`;
  const opening = text.indexOf(start);
  const closing = text.indexOf(end);

  if (opening === -1 || closing < opening || text.slice(opening + start.length).includes(start)) {
    throw new Error(`Invalid generated block ${name}`);
  }

  const current = text.slice(opening + start.length, closing).trim();

  if (value.startsWith("|") && normalizeTable(current) === normalizeTable(value)) {
    return text;
  }

  return `${text.slice(0, opening)}${start}\n\n${value}\n\n${text.slice(closing)}`;
};

const sync = (file, blocks) => {
  const absolute = path.join(root, file);
  const previous = fs.readFileSync(absolute, "utf-8");
  let next = previous;

  for (const [name, value] of Object.entries(blocks)) {
    next = replaceBlock(next, name, value);
  }

  if (next === previous) {
    return;
  }

  if (check) {
    throw new Error(`${file} generated facts are stale. Run pnpm run sync:plugin-docs.`);
  }

  fs.writeFileSync(absolute, next);
};

sync("README.md", {
  "pi-collection": fence([piCollectionCommand]),
  products: table(
    ["Plugin", "Choose"],
    [
      ...catalog.map(({ family, identities }) => [
        `[${identities[0].displayName}](plugin-sources/${family}/README.md)`,
        identities
          .map(({ displayName, shortDescription }) => `${displayName} · ${shortDescription}`)
          .join("<br>"),
      ]),
      [
        "[Individual skills](skills/README.md)",
        "One workflow with explicit host and installation scope",
      ],
    ],
  ),
});

for (const { family, identities } of catalog) {
  sync(`plugin-sources/${family}/README.md`, {
    distributions: table(
      ["Distribution", "Host", "Installation"],
      identities.flatMap((identity) =>
        identity.routes.map(({ guide, host, installationKind }) => [
          identity.displayName,
          installHosts[host],
          `[${installationKind.replaceAll("-", " ")}](docs/guide.md#${guide.sectionId})`,
        ]),
      ),
    ),
  });
}

const [developerFamily] = catalog;
const [developer, tools] = developerFamily.identities;
const skills = developer.skillRefs.map(({ name }) => name);
const portable = publicPortableSkills(path.join(root, "skills"));

sync(developerFamily.guidePath, {
  "pi-collection": fence([piCollectionCommand]),
  "developer-directory": `[View the Developer listing](${developer.listingUrl})`,
  "tools-directory": `[View the Developer Tools listing](${tools.listingUrl})`,
  "codex-marketplace": fence(developerLocalRoutes[0].commands),
  "claude-package": fence(developerLocalRoutes[1].commands),
  "codex-bundle": fence([developerBundleCommand("codex", skills)]),
  "cursor-bundle": fence([developerBundleCommand("cursor", skills)]),
  "claude-bundle": fence([developerBundleCommand("claude-code", skills)]),
  "full-catalog": fence(
    ["codex", "cursor", "claude-code"].map((host) => fullCatalogInstallCommand(host, portable)),
  ),
});
