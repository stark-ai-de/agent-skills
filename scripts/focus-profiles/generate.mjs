import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const decode = (bundle, name) => Buffer.from(bundle[name], "base64");

function adapt(name, source) {
  let body = source
    .toString("utf8")
    .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n+/, "")
    .replace(/^# .*\r?\n+/, "");
  body = body.replace(/^## Persistence\r?\n[\s\S]*?(?=^## )/m, "");
  if (name === "i-have-adhd") {
    body = body.replace(/^The reader has ADHD\.[\s\S]*?(?=^## Rules)/m, "");
    body = body.replace(/^### 6\. Give specific time estimates\r?\n[\s\S]*?(?=^### 7\.)/m, "");
    body = body.replace(
      'If anything is left open, name ONE thing the reader can do in under two minutes. Even "open the file" counts.',
      "If anything is left open, name ONE concrete next action.",
    );
    body = body.replace(/^If the harness has a task or plan tool,[\s\S]*?as prose\.\r?\n+/m, "");
    body = body.replace(/^3\. Debug spiral\.[\s\S]*?question\.\r?\n/m, "");
    body = body.replace(/^6\. A rule fights the harness\.[\s\S]*?shape stays\.\r?\n/m, "");
    body = body
      .replace(/### 7\./, "### 6.")
      .replace(/### 8\./, "### 7.")
      .replace(/### 9\./, "### 8.")
      .replace(/### 10\./, "### 9.");
  }
  if (name === "caveman") {
    body = body.replace(/^### 7\. Tool runs:[\s\S]*?(?=^### 8\.)/m, "");
    body = body.replace(/### 8\./, "### 7.").replace(/### 9\./, "### 8.");
    body = body.replace(/^6\. Harness asks[\s\S]*?how\.\r?\n/m, "");
  }
  if (name === "ultracave" || name === "megacave") {
    body = body.replace(/^### 5\. Tool runs\r?\n[\s\S]*?(?=^### 6\.)/m, "");
    body = body.replace(/### 6\./, "### 5.");
    body = body.replace(/ Harness asks for a status line\./g, "");
  }
  if (name === "ponytail") body = body.replace(/^Active for the whole session.*\r?\n+/m, "");
  const title =
    name === "i-have-adhd"
      ? "I Have ADHD presentation"
      : name === "ponytail"
        ? "Ponytail coding strategy"
        : `${name[0].toUpperCase()}${name.slice(1)} presentation`;
  return Buffer.from(
    `# ${title}\n\n> Modified extract from the pinned upstream instructions. Focus owns activation, routing, scope, and state. Upstream triggers, persistence, hooks, installers, and independent entry points are excluded.\n\n${body.trim()}\n`,
  );
}

/** Complete allowlisted package tree. `root` is repository root; `skillRoot` may select admitted public source. */
export async function generateProfileEntries(root, { skillRoot, dependencyFile } = {}) {
  root = resolve(root);
  skillRoot = skillRoot
    ? resolve(skillRoot)
    : join(root, "incubator/skills/productivity/focus-mode");
  const lockBytes = await readFile(join(scriptDir, "source-lock.json"));
  const lock = JSON.parse(lockBytes);
  const bundle = JSON.parse(
    await readFile(dependencyFile ?? join(scriptDir, "dependencies/v1/files.json"), "utf8"),
  );
  const profiles = [...lock.profiles].sort((a, b) => a.name.localeCompare(b.name));
  if (profiles.length !== 5 || new Set(profiles.map(({ name }) => name)).size !== 5)
    throw new Error("lock must contain exactly five unique profiles");
  const entries = [
    { path: "SKILL.md", data: await readFile(join(skillRoot, "SKILL.md")) },
    { path: "agents/openai.yaml", data: await readFile(join(skillRoot, "agents/openai.yaml")) },
  ];
  for (const profile of profiles) {
    const source = decode(bundle, `${profile.name}.source`);
    if (sha256(source) !== profile.sha256) throw new Error(`locked source drift: ${profile.name}`);
    const data = adapt(profile.name, source);
    if (profile.outputSha256 && sha256(data) !== profile.outputSha256)
      throw new Error(`adapted output drift: ${profile.name}`);
    entries.push({ path: `references/profiles/${profile.name}.md`, data });
  }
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
  for (const [path, name, digest] of exact) {
    const data = decode(bundle, name);
    if (sha256(data) !== digest) throw new Error(`locked license/notice drift: ${name}`);
    entries.push({ path, data });
  }
  entries.push({
    path: "THIRD_PARTY_NOTICES.md",
    data: Buffer.from(
      "# Third-party notices\n\nThe five profile files are modified extracts generated from the source revisions in the manifest. Focus owns activation, routing, scope, and state. No upstream hook, installer, executable, proxy, configuration, metadata entry point, or state file is distributed.\n\n- I Have ADHD: Copyright (c) 2026 Ayoub Ghriss, MIT.\n- Caveman, Ultracave, Megacave: Copyright 2026 Julius Brussee, Apache-2.0; retained MIT and upstream NOTICE included. No upstream marks or logos are included.\n- Ponytail: Copyright (c) 2026 DietrichGebert, MIT.\n",
    ),
  });
  const files = Object.fromEntries(
    entries
      .filter(({ path }) => path.startsWith("references/profiles/"))
      .map(({ path, data }) => [path, sha256(data)]),
  );
  entries.push({
    path: "references/profiles/manifest.json",
    data: Buffer.from(
      `${JSON.stringify({ schemaVersion: 1, sourceLockSha256: sha256(lockBytes), files }, null, 2)}\n`,
    ),
  });
  return entries;
}
