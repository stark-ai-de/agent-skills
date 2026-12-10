import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderAutoSection } from "./render-auto.mjs";

const scriptDir = import.meta.dirname;
const profileNames = ["caveman", "i-have-adhd", "megacave", "ponytail", "ultracave"];
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const decode = (bundle, name) => Buffer.from(bundle[name], "base64");

const adaptProfileBody = (name, initialBody) => {
  let body = initialBody;

  if (name === "i-have-adhd") {
    body = body.replace(/^The reader has ADHD\.[\s\S]*?(?=^## Rules)/mu, "");
    body = body.replace(/^### 6\. Give specific time estimates\r?\n[\s\S]*?(?=^### 7\.)/mu, "");
    body = body.replace(
      'If anything is left open, name ONE thing the reader can do in under two minutes. Even "open the file" counts.',
      "If anything is left open, name ONE concrete next action.",
    );
    body = body.replace(/^If the harness has a task or plan tool,[\s\S]*?as prose\.\r?\n+/mu, "");
    body = body.replace(/^3\. Debug spiral\.[\s\S]*?question\.\r?\n/mu, "");
    body = body.replace(/^6\. A rule fights the harness\.[\s\S]*?shape stays\.\r?\n/mu, "");
    body = body
      .replace(/### 7\./u, "### 6.")
      .replace(/### 8\./u, "### 7.")
      .replace(/### 9\./u, "### 8.")
      .replace(/### 10\./u, "### 9.");
  }

  if (name === "caveman") {
    body = body
      .replace(/^### 7\. Tool runs:[\s\S]*?(?=^### 8\.)/mu, "")
      .replace(/### 8\./u, "### 7.")
      .replace(/### 9\./u, "### 8.")
      .replace(/^6\. Harness asks[^\r\n]*\r?\n/mu, "")
      .replace(/^7\. You ask/mu, "6. You ask")
      .replace(" `/caveman-compress` exempt.", "");
  }

  if (name === "ultracave" || name === "megacave") {
    body = body.replace(/^### 5\. Tool runs\r?\n[\s\S]*?(?=^### 6\.)/mu, "");
    body = body.replace(/### 6\./u, "### 5.");
    body = body.replaceAll(" Harness asks for a status line.", "");
    body = body.replace("; `/caveman-compress` exempt", "");
  }

  if (name === "ponytail") {
    body = body.replace(/^Active for the whole session.*\r?\n+/mu, "");
  }

  return body;
};

const adapt = (name, source) => {
  const initialBody = source
    .toString("utf-8")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/u, "")
    .replace(/^# .*\r?\n+/u, "")
    .replace(/^## Persistence\r?\n[\s\S]*?(?=^## )/mu, "");

  const body = adaptProfileBody(name, initialBody);

  const titles = {
    "i-have-adhd": "I Have ADHD presentation",
    ponytail: "Ponytail coding strategy",
  };

  const title = titles[name] ?? `${name[0].toUpperCase()}${name.slice(1)} presentation`;

  return Buffer.from(
    `# ${title}\n\n> Modified extract from the pinned upstream instructions. Focus owns activation, routing, scope, and state. Upstream triggers, persistence, hooks, installers, and independent entry points are excluded.\n\n${body.trim()}\n`,
  );
};

const buildProfileEntries = (profiles, bundle) =>
  profiles.map((profile) => {
    const source = decode(bundle, `${profile.name}.source`);

    if (sha256(source) !== profile.sha256) {
      throw new Error(`locked source drift: ${profile.name}`);
    }

    const data = adapt(profile.name, source);

    if (sha256(data) !== profile.outputSha256) {
      throw new Error(`adapted output drift: ${profile.name}`);
    }

    return { path: `references/profiles/${profile.name}.md`, data };
  });

const buildLicenseEntries = (exact, bundle) =>
  exact.map(([entryPath, name, digest]) => {
    const data = decode(bundle, name);

    if (sha256(data) !== digest) {
      throw new Error(`locked license/notice drift: ${name}`);
    }

    return { path: entryPath, data };
  });

/** Complete allowlisted package tree. `root` is repository root; `skillRoot` may select admitted public source. */
// The explicit allowlist stays together so reviewers can audit the complete package tree in one place.
// eslint-disable-next-line max-lines-per-function
export const generateProfileEntries = async (root, { skillRoot, dependencyFile } = {}) => {
  const resolvedRoot = path.resolve(root);

  const resolvedSkillRoot = skillRoot
    ? path.resolve(skillRoot)
    : path.join(resolvedRoot, "incubator/skills/productivity/focus-mode");

  const lockBytes = await readFile(path.join(scriptDir, "source-lock.json"));

  const lock = JSON.parse(lockBytes);

  const bundle = JSON.parse(
    await readFile(dependencyFile ?? path.join(scriptDir, "dependencies/v1/files.json"), "utf-8"),
  );

  const profiles = lock.profiles.toSorted((a, b) => a.name.localeCompare(b.name));

  if (
    profiles.length !== profileNames.length ||
    profiles.some((profile, index) => profile.name !== profileNames[index])
  ) {
    throw new Error("lock must contain exactly the five reviewed profiles");
  }

  const entries = [
    {
      path: "SKILL.md",
      data: Buffer.from(
        renderAutoSection(await readFile(path.join(resolvedSkillRoot, "SKILL.md"), "utf-8")),
      ),
    },
    {
      path: "agents/openai.yaml",
      data: await readFile(path.join(resolvedSkillRoot, "agents/openai.yaml")),
    },
    ...buildProfileEntries(profiles, bundle),
  ];

  const caveman = lock.profiles.find((p) => p.name === "caveman");

  const exact = [
    [
      "licenses/i-have-adhd-MIT.txt",
      "i-have-adhd.LICENSE",
      lock.profiles.find((p) => p.name === "i-have-adhd").licenseSha256,
    ],
    [
      "licenses/ponytail-MIT.txt",
      "ponytail.LICENSE",
      lock.profiles.find((p) => p.name === "ponytail").licenseSha256,
    ],
    ["licenses/caveman-APACHE-2.0.txt", "caveman.LICENSE", caveman.licenseSha256],
    [
      "licenses/caveman-LICENSE-MIT.txt",
      "caveman.LICENSE-MIT",
      caveman.noticeSha256["LICENSE-MIT"],
    ],
    ["licenses/caveman-NOTICE.txt", "caveman.NOTICE", caveman.noticeSha256.NOTICE],
    ["licenses/caveman-LICENSING.md", "caveman.LICENSING.md", caveman.noticeSha256["LICENSING.md"]],
  ];

  entries.push(...buildLicenseEntries(exact, bundle), {
    path: "THIRD_PARTY_NOTICES.md",
    data: Buffer.from(
      "# Third-party notices\n\nThe five profile files are modified extracts generated from the source revisions in the manifest. Focus owns activation, routing, scope, and state. No upstream hook, installer, executable, proxy, configuration, metadata entry point, or state file is distributed.\n\n- I Have ADHD: Copyright (c) 2026 Ayoub Ghriss, MIT.\n- Caveman, Ultracave, Megacave: Copyright 2026 Julius Brussee, Apache-2.0; retained MIT and upstream NOTICE included. No upstream marks or logos are included.\n- Ponytail: Copyright (c) 2026 DietrichGebert, MIT.\n",
    ),
  });

  const files = Object.fromEntries(
    entries.flatMap(({ path: entryPath, data }) =>
      entryPath.startsWith("references/profiles/") ? [[entryPath, sha256(data)]] : [],
    ),
  );

  entries.push({
    path: "references/profiles/manifest.json",
    data: Buffer.from(
      `${JSON.stringify({ schemaVersion: 1, sourceLockSha256: sha256(lockBytes), files }, null, 2)}\n`,
    ),
  });

  return entries;
};
