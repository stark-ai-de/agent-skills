import { execFileSync } from "node:child_process";
import process from "node:process";
import { MODEL } from "./request-body.mjs";

const supportsNode = function supportsNode(version) {
  const [major, minor] = version.split(".").map(Number);

  return major > 24 || (major === 24 && minor >= 18);
};

const gitAvailable = function gitAvailable() {
  try {
    execFileSync("git", ["--no-lazy-fetch", "--version"], { stdio: "ignore", timeout: 5000 });

    return true;
  } catch {
    return false;
  }
};

export const localDoctorStatus = function localDoctorStatus(auth) {
  const git = gitAvailable();
  const nodeSupported = supportsNode(process.versions.node);
  const configured = git && nodeSupported && Boolean(auth.key);

  return {
    schemaVersion: 1,
    status: configured ? "configured" : "incomplete",
    runtime: {
      node: process.versions.node,
      bun: process.versions.bun ?? null,
      nodeSupported,
      gitAvailable: git,
    },
    credential: { configured: Boolean(auth.key), source: auth.source, reason: auth.reason ?? null },
    model: MODEL,
    networkAttempted: false,
    meaning:
      "Local configuration only; a credential's presence is not authentication or authority to send project data.",
  };
};
