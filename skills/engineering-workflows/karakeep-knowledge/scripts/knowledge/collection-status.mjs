import os from "node:os";
import { loadPolicy } from "./collection-policy.mjs";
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
