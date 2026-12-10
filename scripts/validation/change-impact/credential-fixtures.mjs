import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { credential } from "../../../incubator/skills/engineering-workflows/change-impact/scripts/credentials.mjs";

export const checkCredentialFiles = (check, temporary, cli) => {
  const keyPath = path.join(temporary, "key");
  fs.writeFileSync(keyPath, "synthetic-fixture-credential\n", { mode: 0o600 });
  check("credential files and explicit environment precedence remain local and bounded", () => {
    assert.equal(
      credential({ TYPESAFE_API_KEY_FILE: keyPath }).key,
      "synthetic-fixture-credential",
    );
    assert.equal(
      credential({ TYPESAFE_API_KEY: "", TYPESAFE_API_KEY_FILE: keyPath }).reason,
      "credential-missing",
    );
    assert.equal(credential({ TYPESAFE_API_KEY: "two words" }).reason, "credential-invalid");
    fs.writeFileSync(keyPath, "a".repeat(4097));
    assert.equal(
      credential({ TYPESAFE_API_KEY_FILE: keyPath }).reason,
      "credential-file-too-large",
    );
    fs.writeFileSync(keyPath, "synthetic-fixture-credential\n");
    const link = path.join(temporary, "link");
    fs.symlinkSync(keyPath, link);
    assert.equal(
      credential({ TYPESAFE_API_KEY_FILE: link }).reason,
      "credential-file-unreadable",
    );
  });
  check(
    "installed-style CLI doctor succeeds offline without exposing credential or location",
    () => {
      const env = { ...process.env, TYPESAFE_API_KEY_FILE: keyPath };
      delete env.TYPESAFE_API_KEY;
      const output = execFileSync(process.execPath, [cli, "doctor"], { env, encoding: "utf-8" });
      const value = JSON.parse(output);
      assert.equal(value.status, "configured");
      assert.equal(value.networkAttempted, false);
      assert.ok(!output.includes(keyPath) && !output.includes("synthetic-fixture-credential"));
      delete env.TYPESAFE_API_KEY_FILE;

      const missing = spawnSync(process.execPath, [cli, "doctor"], {
        env,
        encoding: "utf-8",
        stdio: "pipe",
      });

      assert.equal(missing.status, 2);
      assert.equal(JSON.parse(missing.stdout).status, "incomplete");
    },
  );

  checkCredentialFifo(check, temporary, cli);

  return keyPath;
};

const checkCredentialFifo = (check, temporary, cli) =>
  check("a FIFO credential is rejected without waiting for a writer", () => {
    const fifo = path.join(temporary, "credential-fifo");
    execFileSync("mkfifo", [fifo]);
    const env = { ...process.env, TYPESAFE_API_KEY_FILE: fifo };
    delete env.TYPESAFE_API_KEY;

    const result = spawnSync(process.execPath, [cli, "doctor"], {
      env,
      encoding: "utf-8",
      stdio: "pipe",
      timeout: 5000,
    });

    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).credential.reason, "credential-file-not-regular");
  });
