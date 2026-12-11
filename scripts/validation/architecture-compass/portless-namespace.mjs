import { createHash } from "node:crypto";
import { setTimeout as waitForTimeout } from "node:timers/promises";
import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const resolveCommandPath = function resolveCommandPath(name) {
  const candidates = name.includes(path.sep)
    ? [path.resolve(name)]
    : (process.env.PATH || "").split(path.delimiter).map((directory) => path.join(directory, name));

  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);

      if (fs.statSync(candidate).isFile()) {
        return fs.realpathSync(candidate);
      }
    } catch {
      /* Try the next existing executable; never install. */
    }
  }

  throw new Error(`Required existing executable unavailable: ${name}`);
};

const superviseTermination = (child) => {
  let escalation;

  const terminate = () => {
    if (!child.pid) {
      return;
    }

    try {
      process.kill(-child.pid, "SIGTERM");
    } catch (error) {
      if (error.code !== "ESRCH") {
        throw error;
      }
    }

    escalation ??= setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") {
          throw error;
        }
      }
    }, 3000);
  };

  return { terminate, clearEscalation: () => clearTimeout(escalation) };
};

export const qualifyInNamespace = async ({ root, node, script, binary }) => {
  const unshare = resolveCommandPath("unshare");
  const namespace = fs.readlinkSync("/proc/self/ns/net");
  const ownedTemporary = fs.mkdtempSync(path.join(os.tmpdir(), "portless-guide-runtime-"));

  const child = spawn(
    unshare,
    [
      "--user",
      "--map-root-user",
      "--net",
      "--pid",
      "--fork",
      "--kill-child=SIGKILL",
      node,
      script,
      "--portless-bin",
      binary,
      "--parent-netns",
      namespace,
    ],
    {
      cwd: root,
      detached: true,
      stdio: "inherit",
      env: { ...process.env, PORTLESS_GUIDE_TEMPORARY: ownedTemporary },
    },
  );

  let timedOut = false;
  const { terminate, clearEscalation } = superviseTermination(child);

  const timeout = setTimeout(() => {
    timedOut = true;
    terminate();
  }, 90_000);

  process.on("SIGINT", terminate);
  process.on("SIGTERM", terminate);

  try {
    const [code] = await once(child, "close");

    assert.ok(!timedOut, "Isolated runtime qualification timed out");
    assert.equal(code, 0, "Isolated runtime qualification failed");
  } finally {
    clearTimeout(timeout);
    clearEscalation();
    process.removeListener("SIGINT", terminate);
    process.removeListener("SIGTERM", terminate);
    fs.rmSync(ownedTemporary, { recursive: true, force: true });
  }
};

export const verifyUpgrade = (response, key, finish) => {
  try {
    assert.equal(response.statusCode, 101);
    assert.equal(
      response.headers["sec-websocket-accept"],
      createHash("sha1").update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64"),
    );

    return true;
  } catch (error) {
    finish(error);

    return false;
  }
};

export const stop = async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  const exited = once(child, "exit");
  child.kill("SIGTERM");

  const result = await Promise.race([exited, waitForTimeout(3000, null, { ref: false })]);

  if (result === null) {
    child.kill("SIGKILL");
    await exited;
  }
};

export const matchesService = (body, expected) => {
  if (!expected) {
    return true;
  }

  try {
    return JSON.parse(body).service === expected;
  } catch {
    // The owned route registry watcher may not have caught up.
    return false;
  }
};
