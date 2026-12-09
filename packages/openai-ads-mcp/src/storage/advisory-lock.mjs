import { createHash } from "node:crypto";

/** Namespaced signed 64-bit advisory-lock key, stable across processes and pools. */
const advisoryKey = (name) =>
  createHash("sha256").update(`stark-ai.ads:${name}`).digest().readBigInt64BE().toString();

export const lockTransaction = (client, name) =>
  client.query("SELECT pg_advisory_xact_lock($1::bigint)", [advisoryKey(name)]);
