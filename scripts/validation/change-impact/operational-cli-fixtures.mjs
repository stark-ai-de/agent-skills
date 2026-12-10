import assert from "node:assert/strict";
import path from "node:path";
import { queue, report } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/review.mjs";
import { createFixture } from "./evaluate.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { loadOperationalCases, loadOperationalExpected } from "./evaluation-datasets.mjs";

const checkGitReads = (check, { temporary, packet, cli }) =>
  check("collector ignores inherited Git repository and object locations", () => {
    const env = {
      ...process.env,
      GIT_DIR: path.join(temporary, "wrong-git-dir"),
      GIT_WORK_TREE: path.join(temporary, "wrong-work-tree"),
      GIT_INDEX_FILE: path.join(temporary, "wrong-index"),
      GIT_OBJECT_DIRECTORY: path.join(temporary, "wrong-objects"),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(temporary, "wrong-alternates"),
      GIT_COMMON_DIR: path.join(temporary, "wrong-common-dir"),
    };

    const result = JSON.parse(
      execFileSync(process.execPath, [cli, "collect"], {
        env,
        input: JSON.stringify(packet.options),
        encoding: "utf-8",
        stdio: "pipe",
      }),
    );

    assert.equal(result.snapshot.digest, packet.snapshot.digest);
  });

const checkGitWrites = (check, { temporary }) =>
  check("fixture creation cannot redirect Git writes through inherited locations", () => {
    const outer = path.join(temporary, "outer.git");
    execFileSync("git", ["init", "--bare", "--quiet", outer], { stdio: "pipe" });

    const before = execFileSync("git", ["--git-dir", outer, "symbolic-ref", "HEAD"], {
      encoding: "utf-8",
    });

    const output = path.join(temporary, "isolated-fixture");
    const moduleUrl = new URL("evaluate.mjs", import.meta.url).href;

    const script = [
      `import { createFixture } from ${JSON.stringify(moduleUrl)};
import { loadCases } from ${JSON.stringify(new URL("evaluation-datasets.mjs", import.meta.url).href)};`,
      `createFixture(loadCases().cases[0], ${JSON.stringify(output)});`,
    ].join("\n");

    const env = {
      ...process.env,
      GIT_DIR: outer,
      GIT_WORK_TREE: temporary,
      GIT_INDEX_FILE: path.join(temporary, "wrong-index"),
      GIT_OBJECT_DIRECTORY: path.join(outer, "objects"),
      GIT_ALTERNATE_OBJECT_DIRECTORIES: path.join(outer, "objects"),
      GIT_COMMON_DIR: outer,
    };

    execFileSync(process.execPath, ["--input-type=module", "-e", script], {
      env,
      encoding: "utf-8",
      stdio: "pipe",
    });
    assert.equal(
      execFileSync("git", ["--git-dir", outer, "symbolic-ref", "HEAD"], { encoding: "utf-8" }),
      before,
    );
    assert.equal(fs.existsSync(path.join(outer, "refs/heads/fixture")), false);
    assert.equal(fs.existsSync(path.join(output, "repo/.git")), true);
  });

const checkCredentialRanking = (check, { temporary, keyPath }) =>
  check("evaluation ranking loads a key file without live network access", () => {
    const marker = path.join(temporary, "mock-credential-used");
    const output = path.join(temporary, "mock-ranking.json");
    const moduleUrl = new URL("evaluate.mjs", import.meta.url).href;

    const script = [
      'import fs from "node:fs";',
      `import { main } from ${JSON.stringify(moduleUrl)};`,
      "globalThis.fetch = async (_url, options) => {",
      '  if (options.headers.Authorization !== "Bearer synthetic-fixture-credential") throw new Error("wrong fixture key");',
      `  fs.writeFileSync(${JSON.stringify(marker)}, "used");`,
      '  return new Response("", { status: 401 });',
      "};",
      `await main(["rank", "--live", "--input", ${JSON.stringify(path.join(temporary, "repo-fixture/packet.json"))}, "--output", ${JSON.stringify(output)}, "--max-requests", "1"]);`,
    ].join("\n");

    const env = { ...process.env, TYPESAFE_API_KEY_FILE: keyPath };
    delete env.TYPESAFE_API_KEY;
    assert.throws(
      () =>
        execFileSync(process.execPath, ["--input-type=module", "-e", script], {
          env,
          encoding: "utf-8",
          stdio: "pipe",
        }),
      { status: 2 },
    );
    assert.equal(fs.readFileSync(marker, "utf-8"), "used");
    const result = JSON.parse(fs.readFileSync(output, "utf-8"));
    assert.equal(result.errors[0].reason, "provider-error");
    assert.equal(result.errors[0].status, 401);
    assert.equal(result.usage.attempts, 1);
  });

const checkCliFlags = (check, { evalCli }) =>
  check("evaluation CLI rejects missing and option-like flag values", () => {
    for (const args of [
      ["rank", "--live", "--input", "packet.json", "--max-requests"],
      ["rank", "--live", "--input", "--output", "result.json"],
    ]) {
      assert.throws(
        () =>
          execFileSync(process.execPath, [evalCli, ...args], {
            encoding: "utf-8",
            stdio: "pipe",
          }),
        { status: 2, stderr: /needs a value/u },
      );
    }
  });

const checkOperationalCases = (check, { temporary }) =>
  check(
    "fresh operational fixtures retain exact source contracts and independent anchors",
    () => {
      const cases = loadOperationalCases();
      const expected = loadOperationalExpected();
      assert.equal(cases.cases.length, 3);

      for (const testCase of cases.cases) {
        const fixture = createFixture(testCase, path.join(temporary, testCase.id));
        assert.equal(fixture.packet.coverage.omissions.length, 0);
        assert.ok(fixture.packet.candidates.length > 12);
        const reference = expected.cases.find((entry) => entry.id === testCase.id);
        assert.ok(reference);

        for (const finding of reference.findings) {
          assert.equal(testCase.beforeFiles[finding.path], testCase.afterFiles[finding.path]);
          assert.ok(
            fixture.packet.candidates.some(
              (candidate) =>
                candidate.path === finding.path && candidate.content.includes(finding.quote),
            ),
          );
        }
      }
    },
  );

const checkMissingCredential = (check, { packet, cli }) =>
  check("missing-credential CLI result remains valid incomplete provenance", () => {
    let failed;

    try {
      execFileSync(process.execPath, [cli, "rank", "--live"], {
        env: { ...process.env, TYPESAFE_API_KEY: "" },
        input: JSON.stringify(packet),
        encoding: "utf-8",
        stdio: "pipe",
      });
    } catch (error) {
      assert.equal(error.status, 2);
      failed = JSON.parse(error.stdout);
    }

    assert.ok(failed);
    assert.equal(failed.usage.attempts, 0);
    assert.equal(failed.credential.reason, "credential-missing");
    assert.equal(queue({ packet, ranking: failed }).rankingStatus, "incomplete");
    assert.equal(report({ packet, ranking: failed }).status, "incomplete");
  });

export const checkOperationalCli = (check, context) => {
  checkGitReads(check, context);
  checkGitWrites(check, context);
  checkCredentialRanking(check, context);
  checkCliFlags(check, context);
  checkOperationalCases(check, context);
  checkMissingCredential(check, context);
};
