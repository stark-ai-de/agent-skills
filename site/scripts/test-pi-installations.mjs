import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import rootManifest from "../../package.json" with { type: "json" };
import { githubRepositorySlug } from "../../scripts/lib/listing-identity.mjs";
import { validatePiInstallations } from "./pi-installation-contract.mjs";

const names = [
  "grepai-repo-setup",
  "codegraph-ast-grep",
  "hindsight-project-memory",
  "karakeep-knowledge",
];

const repository = githubRepositorySlug(rootManifest.repository);

const command = (skills) =>
  `npx skills@1.5.23 add ${repository} --skill ${skills.join(" ")} -a pi --copy`;

const button = (text) => `<button data-copy-command="${text}">Copy</button>`;

const withSite = (check) => {
  const siteRoot = mkdtempSync(path.join(os.tmpdir(), "pi-site-contract-"));

  const write = (file, content) => {
    const target = path.join(siteRoot, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };

  const replace = (file, before, after) => {
    write(file, readFileSync(path.join(siteRoot, file), "utf-8").replace(before, after));
  };

  try {
    write("src/pages/install/[host].astro", "---\nexport const getStaticPaths = () => [];\n---\n");
    write("dist/skills/index.html", names.map((name) => button(command([name]))).join(""));
    write("dist/collections/agent-memory/index.html", button(command(names)));
    write(
      "dist/install/pi/index.html",
      names
        .map(
          (name) =>
            `<a href="#${name}">${name}</a><section id="${name}">${button(command([name]))}</section>`,
        )
        .join(""),
    );

    for (const name of names) {
      write(`dist/skills/${name}/index.html`, button(command([name])));
    }

    check({ siteRoot, write, replace });
  } finally {
    rmSync(siteRoot, { recursive: true, force: true });
  }
};

test("accepts the four pinned project routes and collection", () => {
  withSite(({ siteRoot }) => validatePiInstallations({ siteRoot }));
});

test("the repository uses the dynamic host route without a static Pi override", () => {
  withSite(({ siteRoot }) => {
    validatePiInstallations({ outputRoot: path.join(siteRoot, "dist") });
  });
});

for (const staticRoute of ["pi.astro", "pi/index.astro"]) {
  test(`rejects a static ${staticRoute} overriding the dynamic page`, () => {
    withSite(({ siteRoot, write }) => {
      write(`src/pages/install/${staticRoute}`, "<h1>Old Pi page</h1>");
      assert.throws(() => validatePiInstallations({ siteRoot }), /would shadow/u);
    });
  });
}

for (const [before, after] of [
  ["skills@1.5.23", "skills@1.11.0"],
  [" -a pi", " -a codex"],
  [" --copy", " --copy -g"],
  [" --copy", ""],
  [" --copy", " --copy -y"],
  ["--skill grepai-repo-setup", "--skill unrelated-skill"],
]) {
  test(`rejects catalog command drift: ${before} → ${after}`, () => {
    withSite(({ siteRoot, replace }) => {
      replace("dist/skills/index.html", before, after);
      assert.throws(() => validatePiInstallations({ siteRoot }), /catalog must offer exactly/u);
    });
  });
}

test("rejects an incomplete collection command", () => {
  withSite(({ siteRoot, replace }) => {
    replace("dist/collections/agent-memory/index.html", " karakeep-knowledge", "");
    assert.throws(() => validatePiInstallations({ siteRoot }), /collection must install exactly/u);
  });
});

test("rejects a duplicate Pi command on the host page", () => {
  withSite(({ siteRoot, replace }) => {
    replace("dist/install/pi/index.html", "</section>", `${button(command([names[0]]))}</section>`);
    assert.throws(() => validatePiInstallations({ siteRoot }), /host page must offer exactly/u);
  });
});

for (const name of names) {
  test(`rejects a missing #${name} installation anchor`, () => {
    withSite(({ siteRoot, replace }) => {
      replace("dist/install/pi/index.html", `id="${name}"`, 'id="missing"');
      assert.throws(() => validatePiInstallations({ siteRoot }), /setup section anchored/u);
    });
  });
}

test("rejects a detail page falling back to a global installation", () => {
  withSite(({ siteRoot, replace }) => {
    replace(`dist/skills/${names[0]}/index.html`, " --copy", " --copy --global");
    assert.throws(() => validatePiInstallations({ siteRoot }), /detail page must offer/u);
  });
});
