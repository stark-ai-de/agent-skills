import { readJson } from "./state.mjs";
import { hash } from "./content-identity.mjs";
import { git, localFingerprints } from "./git.mjs";
import { object, string, requireThat } from "./knowledge-input.mjs";
import os from "node:os";
import { loadPolicy, defaultConfig } from "./collection-policy.mjs";
import { loadStore } from "./collection-store.mjs";
import { connect } from "./karakeep.mjs";

export const status = async function status({ policy: policyFile, online = false }) {
  const { policy: p } = await loadPolicy(policyFile);
  const store = await loadStore(p);

  if (online) {
    await connect(p);
  }

  const pending = Object.entries(store.entries)
    .filter(
      ([, r]) =>
        r.uncertain ||
        r.failure ||
        r.needsReplan ||
        (r.evidence && r.evidence.status !== "verified"),
    )
    .map(([key, r]) => {
      let pendingStatus = r.evidence?.status;

      if (r.needsReplan) {
        pendingStatus = "needs_replan";
      }

      if (r.failure) {
        pendingStatus = "failed";
      }

      if (r.uncertain) {
        pendingStatus = "uncertain";
      }

      return {
        key,
        operation: r.operation,
        status: pendingStatus,
        ...(r.failure && { failure: r.failure }),
      };
    });

  return {
    status: pending.length ? "pending" : "ready",
    entries: Object.keys(store.entries).length,
    pending,
    checkpoints: store.checkpoints,
    accountReadChecked: online,
    codeRecords: {
      supported: true,
      granted: Boolean(p.codeRecords),
      writerAuthorized: Boolean(p.codeRecords && p.writeEnabled && p.writerHost === os.hostname()),
    },
  };
};

export const unadoptedStatus = async (collectionPolicy) => {
  let connection = "not_configured";
  let diagnostic;

  if (collectionPolicy) {
    const { policy: shared } = await loadPolicy(collectionPolicy);
    requireThat(shared.scope === "collection", "config", "Expected a collection policy.");

    try {
      await connect(shared);
      connection = "ready";
    } catch (error) {
      connection = error.code === "unreachable" ? "unreachable" : "conflict";
      ({ diagnostic } = error);
    }
  }

  return {
    status: connection === "not_configured" ? "needs_setup" : connection,
    connection,
    sync: "not_enabled",
    ...(diagnostic && { diagnostic }),
    reason:
      connection === "ready"
        ? "Collection reads are available; repository document sync is not enabled."
        : "Collection reads are not verified; repository document sync is not enabled.",
  };
};

export const projectReadiness = async (root, p, policyFile) => {
  const current = await localFingerprints(root, p);
  const store = await loadStore(p);
  const checkpoint = store.checkpoints[p.id];

  try {
    await connect(p);
  } catch (error) {
    return error.code === "unreachable"
      ? {
          status: "unreachable",
          connection: "unreachable",
          sync: "unverified",
          reason: error.message,
          policy: policyFile,
          ...(error.diagnostic && { diagnostic: error.diagnostic }),
        }
      : {
          status: "conflict",
          connection: "conflict",
          sync: "unverified",
          reason: error.code,
          policy: policyFile,
        };
  }

  const pending = Object.values(store.entries).some(
    (r) =>
      (r.project === p.repo.id || r.projects?.includes(p.repo.id)) &&
      (r.uncertain ||
        r.failure ||
        r.needsReplan ||
        (r.evidence && r.evidence.status !== "verified")),
  );

  const sync =
    pending || !checkpoint || hash(current) !== hash(checkpoint.local) ? "pending" : "ready";

  return {
    status: sync,
    connection: "ready",
    sync,
    policy: policyFile,
    writer: os.hostname() === p.writerHost,
    reason: "Local readiness only; canonical freshness is verified by inspect.",
  };
};

export const discoverProjectRemotes = async (repo) => {
  const rootResult = await git(repo, ["rev-parse", "--show-toplevel"]);
  const root = rootResult.trim();
  const remoteNames = await git(root, ["remote"]);

  // Policies accept these names; other remotes cannot be selected by a policy.
  const selectableRemotes = remoteNames
    .trim()
    .split("\n")
    .filter((name) => /^[a-zA-Z0-9_-]+$/u.test(name));

  const remoteEntries = await Promise.all(
    selectableRemotes.map(async (name) => {
      const remoteUrl = await git(root, ["remote", "get-url", name]);

      return [name, remoteUrl.trim()];
    }),
  );

  const remotes = new Map(remoteEntries);

  return { root, remotes, remoteUrls: new Set(remotes.values()) };
};

export const check = async function check({ repo, config = defaultConfig() }) {
  let descriptor;

  try {
    descriptor = object(
      await readJson(config),
      ["schemaVersion", "projects", "collectionPolicy"],
      ["schemaVersion", "projects"],
    );
  } catch (error) {
    if (error.code === "ENOENT") {
      return {
        status: "needs_setup",
        connection: "not_configured",
        sync: "not_enabled",
        reason: "Global knowledge configuration is missing.",
      };
    }

    throw error;
  }

  requireThat(
    descriptor.schemaVersion === 1 && Array.isArray(descriptor.projects),
    "config",
    "Unsupported installation descriptor.",
  );
  const { root, remotes, remoteUrls } = await discoverProjectRemotes(repo);

  const matches = await Array.fromAsync(descriptor.projects, async (entry) => {
    object(entry, ["remote", "policy"]);
    string(entry.remote);
    string(entry.policy);

    // Ignore stale policies for unrelated repositories. Matching policies must be valid.
    if (!remoteUrls.has(entry.remote)) {
      return null;
    }

    const { policy: project } = await loadPolicy(entry.policy);
    requireThat(
      project.scope === "project" && project.repo.remote === entry.remote,
      "config",
      "Project descriptor and policy source identity differ.",
    );

    return entry.remote === remotes.get(project.repo.remoteName)
      ? { ...entry, loadedPolicy: project }
      : null;
  });

  const candidates = matches.filter(Boolean);

  requireThat(candidates.length <= 1, "config", "Multiple project policies match the repository.");

  if (!candidates.length) {
    return unadoptedStatus(descriptor.collectionPolicy);
  }

  const [{ policy: policyFile, loadedPolicy: p }] = candidates;

  return projectReadiness(root, p, policyFile);
};
