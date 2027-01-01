import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { listSkills, parseOptions, renderSkills } from "./list-skills.mjs";

const writeSkill = async (root, relativePath, frontmatter) => {
  const file = path.join(root, relativePath);

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `---\n${frontmatter}\n---\n\n# Example\n`, "utf-8");
};

const makeRoot = async (t, prefix) => {
  const root = await mkdtemp(path.join(tmpdir(), prefix));

  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  return root;
};

const writeExampleCatalog = async (root) => {
  await writeSkill(
    root,
    "skills/alpha/example-skill/SKILL.md",
    [
      "name: example-skill",
      "description: >-",
      "  Review generated artifacts and",
      "  report exact evidence.",
      "metadata:",
      "  category: alpha",
      '  version: "1.2.3"',
    ].join("\n"),
  );
  await writeSkill(
    root,
    "skills/beta/other-skill/SKILL.md",
    [
      "name: other-skill",
      "description: Audit release evidence with stable receipts. Use when auditing.",
      "metadata:",
      "  category: beta",
      '  version: "2.0.0"',
    ].join("\n"),
  );
  await writeSkill(
    root,
    "incubator/skills/alpha/internal-skill/SKILL.md",
    [
      "name: internal-skill",
      "description: Review internal artifacts with bounded evidence.",
      "metadata:",
      "  category: alpha",
      "  internal: true",
      '  version: "0.2.0"',
    ].join("\n"),
  );
};

test("JSON listing parses real YAML frontmatter", async (t) => {
  const root = await makeRoot(t, "list-skills-");

  await writeExampleCatalog(root);

  const listed = listSkills({ root });

  assert.deepEqual(listed, [
    {
      catalog: "public",
      category: "alpha",
      description: "Review generated artifacts and report exact evidence.",
      name: "example-skill",
      path: "skills/alpha/example-skill/SKILL.md",
      version: "1.2.3",
    },
    {
      catalog: "public",
      category: "beta",
      description: "Audit release evidence with stable receipts. Use when auditing.",
      name: "other-skill",
      path: "skills/beta/other-skill/SKILL.md",
      version: "2.0.0",
    },
  ]);
  assert.equal(JSON.parse(renderSkills(listed, true)).length, 2);
});

test("listing filters by category and query and includes incubator skills", async (t) => {
  const root = await makeRoot(t, "list-skills-filters-");

  await writeExampleCatalog(root);

  assert.deepEqual(
    listSkills({ root, category: "alpha", query: "EXACT evidence" }).map(({ name }) => name),
    ["example-skill"],
  );

  const incubator = listSkills({ root, incubator: true });

  assert.deepEqual(
    incubator.map(({ catalog, category, name, version }) => ({
      catalog,
      category,
      name,
      version,
    })),
    [{ catalog: "incubator", category: "alpha", name: "internal-skill", version: "0.2.0" }],
  );
});

test("default TSV output stays stable and unknown options fail", async (t) => {
  const root = await makeRoot(t, "list-skills-tsv-");

  await writeSkill(
    root,
    "skills/alpha/example-skill/SKILL.md",
    "name: example-skill\ndescription: Review generated artifacts.",
  );

  const listed = listSkills({ root });
  const output = renderSkills(listed, false);

  assert.equal(
    output,
    "example-skill\tskills/alpha/example-skill/SKILL.md\tReview generated artifacts.",
  );
  assert.deepEqual(parseOptions(["--json", "--category", "alpha", "--query", "review"]), {
    category: "alpha",
    incubator: false,
    json: true,
    query: "review",
  });
  assert.throws(() => parseOptions(["--unknown"]));
});
