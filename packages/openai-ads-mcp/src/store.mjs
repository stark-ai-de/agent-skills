import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  createBrowserBinder,
  createTokenIssuer,
  grantForShare,
  grantForUpdate,
  revokeGrant,
} from "./storage/store-grants.mjs";
import { storeMethods } from "./storage/store-methods.mjs";
import { createVault, createStoreClock, verifyVault } from "./storage/store-vault.mjs";
import { boundedQuery, createDatabasePool, withTransaction } from "./storage/postgres.mjs";
import { trackStoreLifecycle } from "./storage/store-lifecycle.mjs";

export const AUTH_TTL = Object.freeze({
  access: 15 * 60_000,
  grant: 30 * 24 * 60 * 60_000,
  code: 5 * 60_000,
  flow: 10 * 60_000,
  browser: 60 * 60_000,
  handoff: 10 * 60_000,
});

export const tokenDigest = (value) => createHash("sha256").update(value).digest("hex");
const randomToken = () => randomBytes(32).toString("base64url");

const equal = (a, b) => {
  if (![a, b].every((value) => Object(value) !== value && String(value) === value)) {
    return false;
  }

  const left = Buffer.from(a);
  const right = Buffer.from(b);

  return left.length === right.length && timingSafeEqual(left, right);
};

const validAt = (grant, timestamp) =>
  Boolean(
    grant && grant.revoked_at === null && grant.credential && Number(grant.expires_at) > timestamp,
  );

const callable = (value) => {
  try {
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};

const positiveInteger = (value, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value > 0 && value <= max;

const openStoreResources = async ({
  databaseUrl,
  encryptionKey,
  deploymentEnvironment,
  suppliedPool,
  now,
}) => {
  if (!Buffer.isBuffer(encryptionKey) || encryptionKey.length !== 32) {
    throw new Error("The credential encryption key must contain exactly 32 bytes.");
  }

  if (now !== undefined && !callable(now)) {
    throw new Error("Invalid credential store clock.");
  }

  const pool = suppliedPool ?? createDatabasePool({ databaseUrl });
  const query = (sql, parameters) => boundedQuery(pool, sql, parameters);
  const key = Buffer.from(encryptionKey);
  const { seal, open, fingerprint } = createVault(key);
  const clock = createStoreClock(query, now);
  const transaction = (action) => withTransaction(pool, action);

  try {
    await verifyVault({ transaction, deploymentEnvironment, seal, open });
  } catch (error) {
    key.fill(0);

    if (!suppliedPool) {
      await pool.end();
    }

    throw error;
  }

  const close = async () => {
    try {
      if (!suppliedPool) {
        await pool.end();
      }
    } finally {
      key.fill(0);
    }
  };

  return { query, transaction, clock, seal, open, fingerprint, close };
};

/** Shared PostgreSQL vault. Apply migrations explicitly before opening the service. */
export const createStore = async ({
  databaseUrl,
  encryptionKey,
  deploymentEnvironment = "development",
  pool: suppliedPool,
  now,
}) => {
  const { query, transaction, clock, seal, open, fingerprint, close } = await openStoreResources({
    databaseUrl,
    encryptionKey,
    deploymentEnvironment,
    suppliedPool,
    now,
  });

  const bindBrowser = createBrowserBinder({ tokenDigest, ttl: AUTH_TTL });
  const issueTokens = createTokenIssuer({ tokenDigest, randomToken, ttl: AUTH_TTL });

  const methods = storeMethods({
    randomToken,
    clock,
    query,
    transaction,
    open,
    seal,
    ttl: AUTH_TTL,
    fingerprint,
    tokenDigest,
    bindBrowser,
    grantForUpdate,
    validAt,
    equal,
    revokeGrant,
    issueTokens,
    grantForShare,
    positiveInteger,
  });

  return trackStoreLifecycle(methods, close);
};
