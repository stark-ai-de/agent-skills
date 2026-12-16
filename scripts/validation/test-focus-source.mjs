import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { unzipSync } from "fflate";
import { pluginSkillErrors, validatePluginSkills } from "../catalog/plugin-skills.mjs";
import { buildFocusEntries } from "../plugin/package-focus-plugin.mjs";
import { focusSkillSource } from "../lib/focus-skill-source.mjs";
import { focusSourceFixture, publicSkillRecords } from "./focus-source-fixture.mjs";
import { assertPayload } from "./focus-listing-assertions.mjs";
import { encodeZipStoreV1 } from "../lib/reproducible-archive.mjs";

const endpoint = "https://fixture.focus.invalidhost.dev/mcp";
const bionicSource = "skills/productivity/bionic-reading";
const descriptorPath = "plugin-sources/stark-ai-focus/source.json";
const asFiles = (entries) => new Map(entries.map(({ path: name, data }) => [name, data]));
const targets = ["portable", "openai"];
const publicCatalog = publicSkillRecords();

const packageCases = targets.flatMap((target) =>
  ["candidate", "public"].map((channel) => ({ target, channel })),
);

const updateDescriptor = (root, change) => {
  const file = path.join(root, descriptorPath);
  const descriptor = JSON.parse(readFileSync(file, "utf-8"));
  change(descriptor);
  writeFileSync(file, JSON.stringify(descriptor));
};

const addFixtureDemo = (root) =>
  updateDescriptor(root, (descriptor) => {
    descriptor.review.demo_recording_url =
      "https://stark-ai-developer-review.vercel.app/focus/synthetic/demo.mp4";
  });

const internalCopy = (root, name) => {
  const source = `skills/productivity/${name}`;
  const candidate = path.join(root, "incubator", source);
  cpSync(path.join(root, source), candidate, { recursive: true });
  const skill = path.join(candidate, "SKILL.md");
  writeFileSync(
    skill,
    readFileSync(skill, "utf-8").replace("metadata:\n", "metadata:\n  internal: true\n"),
  );
};

test("malformed admission flags are rejected without coercion or lost diagnostics", (t) => {
  const name = "bionic-reading";
  const member = { name, source: bionicSource };

  for (const internal of [null, [], {}, ["true"], { toString: null }, 1, "yes"]) {
    const record = { name, metadata: { internal } };
    assert.ok(pluginSkillErrors({ skill: member }, new Map([[bionicSource, record]])).length > 0);
  }

  const root = focusSourceFixture(t, (directory) => {
    writeFileSync(path.join(directory, "plugin-sources/stark-ai-developer/source.json"), "{");
  });

  const errors = validatePluginSkills(
    root,
    publicCatalog.map((record) =>
      record.name === name ? { ...record, metadata: { internal: { toString: null } } } : record,
    ),
  );

  assert.equal(errors.length, 2);
  assert.ok(
    errors.some((error) => error.startsWith("plugin-sources/stark-ai-developer/source.json:")),
  );
  assert.ok(errors.some((error) => error.startsWith(`${descriptorPath}:`)));
});

test("public metadata flags remain explicit and duplicate entry points are rejected", () => {
  const member = { name: "bionic-reading", source: bionicSource };

  for (const internal of [undefined, false, "false", true, "true"]) {
    const catalog = new Map([[bionicSource, { name: member.name, metadata: { internal } }]]);
    const errors = pluginSkillErrors({ skill: member }, catalog);
    assert.equal(errors.length === 0, [undefined, false, "false"].includes(internal));
  }

  const catalog = new Map([[bionicSource, member]]);

  for (const descriptor of [
    { skills: [member, member] },
    { name: "stark-ai-focus", skills: [member.name, member.name] },
  ]) {
    assert.match(pluginSkillErrors(descriptor, catalog).join("\n"), /Duplicate skill entry/u);
  }
});

test("catalog accepts the canonical registry and public skill inventory", (t) => {
  const root = focusSourceFixture(t);
  assert.deepEqual(validatePluginSkills(root, publicCatalog), []);
});

test("catalog validates descriptor schema before interpreting valid membership", (t) => {
  for (const change of [
    (descriptor) => {
      descriptor.version = "invalid";
    },
    (descriptor) => {
      descriptor.publisher = null;
    },
    (descriptor) => {
      descriptor.$schema = "./different.schema.json";
    },
  ]) {
    const root = focusSourceFixture(t, (directory) => updateDescriptor(directory, change));
    const errors = validatePluginSkills(root, publicCatalog);
    assert.ok(errors.length > 0);
    assert.ok(errors.every((error) => error.startsWith(`${descriptorPath}:`)));
  }
});

test("candidate fallback cannot conceal an incomplete public source", async (t) => {
  const root = focusSourceFixture(t, (directory) => {
    internalCopy(directory, "bionic-reading");
    rmSync(path.join(directory, bionicSource, "SKILL.md"));
  });

  assert.equal(focusSkillSource(root, "candidate", "bionic-reading"), bionicSource);
  await Promise.all(
    targets.map((target) =>
      assert.rejects(buildFocusEntries({ root, endpoint, target }), /SKILL.md/u),
    ),
  );
});

test("only absent public trees permit candidate fallback, and public builds never use it", async (t) => {
  const root = focusSourceFixture(t, (directory) => {
    addFixtureDemo(directory);

    for (const name of ["bionic-reading", "focus-mode"]) {
      internalCopy(directory, name);
      rmSync(path.join(directory, "skills/productivity", name), { recursive: true });
    }
  });

  await Promise.all(
    targets.map(async (target) => {
      const entries = await buildFocusEntries({ root, endpoint, target });
      assert.equal(entries.filter((entry) => entry.path.startsWith("skills/")).length, 20);
      assertPayload(asFiles(entries), target === "openai", root);
      await assert.rejects(buildFocusEntries({ root, endpoint, target, channel: "public" }));
    }),
  );
});

test("both targets and channels preserve the complete public canonical payload", async (t) => {
  const root = focusSourceFixture(t, (directory) => {
    addFixtureDemo(directory);
    internalCopy(directory, "bionic-reading");
    internalCopy(directory, "focus-mode");
  });

  await Promise.all(
    packageCases.map(async ({ target, channel }) => {
      const entries = await buildFocusEntries({ root, endpoint, target, channel });
      assert.equal(entries.filter((entry) => entry.path.startsWith("skills/")).length, 20);

      const archive = unzipSync(encodeZipStoreV1(entries));

      const files = new Map(
        Object.entries(archive).map(([name, data]) => [name, Buffer.from(data)]),
      );

      assertPayload(files, target === "openai", root);
    }),
  );
});

test("both targets and channels reject every missing required Bionic dependency", async (t) => {
  const missingFiles = [
    "assets/fallback-prompt.md",
    "references/workflows.md",
    "references/supported-agents.md",
  ];

  await Promise.all(
    missingFiles.map(async (missing) => {
      const root = focusSourceFixture(t, (directory) => {
        addFixtureDemo(directory);
        rmSync(path.join(directory, bionicSource, missing));
      });

      await Promise.all(
        packageCases.map(({ target, channel }) =>
          assert.rejects(
            buildFocusEntries({ root, endpoint, target, channel }),
            /Missing required skill payload/u,
            `${target}/${channel}: ${missing}`,
          ),
        ),
      );
    }),
  );
});

test("direct builds reject invalid skill metadata at the packaging boundary", async (t) => {
  const headers = [
    "name: bionic-reading",
    'name: bionic-reading\ndescription: " "\nmetadata: { category: productivity, version: "0.1.6" }',
    'name: bionic-reading\ndescription: Reading\nmetadata: { category: other, version: "0.1.6" }',
    "name: bionic-reading\ndescription: Reading\nmetadata: { category: productivity, version: invalid }",
    'name: bionic-reading\ndescription: Reading\nmetadata: { category: productivity, version: "0.1.6", internal: { toString: null } }',
  ];

  await Promise.all(
    headers.map(async (header) => {
      const root = focusSourceFixture(t, (directory) => {
        addFixtureDemo(directory);
        writeFileSync(
          path.join(directory, bionicSource, "SKILL.md"),
          `---\n${header}\n---\n# Reading\n`,
        );
      });

      await Promise.all(
        packageCases.map(({ target, channel }) =>
          assert.rejects(
            buildFocusEntries({ root, endpoint, target, channel }),
            /skill metadata|admission channel/u,
          ),
        ),
      );
    }),
  );
});

test("payload verification rejects omitted files and stale provenance for each target", async () => {
  await Promise.all(
    targets.map(async (target) => {
      const entries = await buildFocusEntries({ endpoint, target });

      for (const mutation of ["missing", "changed", "stale-provenance"]) {
        const files = asFiles(entries);
        const name = "skills/bionic-reading/assets/fallback-prompt.md";
        const provenance = JSON.parse(files.get("source-manifest.json"));

        if (mutation === "missing") {
          files.delete(name);
          delete provenance.files["skills/bionic-reading/assets/fallback-prompt.md"];
        } else if (mutation === "changed") {
          files.set(name, Buffer.from("incorrect canonical prompt"));
          provenance.files[name] = createHash("sha256").update(files.get(name)).digest("hex");
        } else {
          provenance.files["skills/bionic-reading/removed.md"] = "0".repeat(64);
        }

        files.set("source-manifest.json", Buffer.from(JSON.stringify(provenance)));
        assert.throws(() => assertPayload(files, target === "openai"), undefined, mutation);
      }
    }),
  );
});

test("public packaging rejects a descriptor without the reviewer demo", async (t) => {
  const root = focusSourceFixture(t, (directory) =>
    updateDescriptor(directory, (descriptor) => {
      delete descriptor.review.demo_recording_url;
    }),
  );

  await Promise.all(
    targets.map((target) =>
      assert.rejects(
        buildFocusEntries({ root, endpoint, target, channel: "public" }),
        /reviewer-accessible demo recording/u,
      ),
    ),
  );
});
