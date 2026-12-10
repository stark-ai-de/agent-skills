import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import { queryRows } from "./database.mjs";

const blockedBy = async (database, pid, attempt) => {
  if (attempt === 100) {
    assert.fail("Expected an independent transaction to be blocked on the row lock.");
  }

  const { rows } = await database.query(
    "SELECT pid FROM pg_stat_activity WHERE $1::integer = ANY(pg_blocking_pids(pid))",
    [pid],
  );

  if (rows.length) {
    return rows[0].pid;
  }

  await sleep(10);

  return blockedBy(database, pid, attempt + 1);
};

export const waitForBlocked = (database, pid) => blockedBy(database, pid, 0);

export const dumpStore = async (database) => {
  const tables = [
    "ads_grants",
    "ads_codes",
    "ads_tokens",
    "ads_flows",
    "ads_handoffs",
    "ads_browser_sessions",
    "ads_meta",
  ];

  const persisted = await Promise.all(
    tables.map((table) => queryRows(database, `SELECT * FROM ${table}`)),
  );

  return JSON.stringify(persisted);
};
