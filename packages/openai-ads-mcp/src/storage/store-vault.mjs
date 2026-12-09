import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

import { assertCurrentSchema, assertDeploymentEnvironment } from "./migrations.mjs";
import { lockTransaction } from "./advisory-lock.mjs";

export const createVault = (key) => {
  const seal = (value, aad) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(Buffer.from(aad));

    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(value), "utf-8"),
      cipher.final(),
    ]);

    return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
  };

  const open = (value, aad) => {
    const bytes = Buffer.from(value, "base64");

    if (bytes.length < 29) {
      throw new Error("Invalid encrypted credential data.");
    }

    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(bytes.subarray(12, 28));

    return JSON.parse(
      Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf-8"),
    );
  };

  const fingerprint = (candidate) => createHmac("sha256", key).update(candidate).digest("hex");

  return { seal, open, fingerprint };
};

const databaseTimestamp = async (query) => {
  const {
    rows: [row],
  } = await query(
    "SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint AS timestamp",
  );

  return Number(row.timestamp);
};

export const createStoreClock = (query, now) => async (client) => {
  const timestamp = now
    ? now()
    : await databaseTimestamp(client ? client.query.bind(client) : query);

  if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
    throw new Error("Invalid credential store clock.");
  }

  return timestamp;
};

const keyCheck = (value, open) => {
  try {
    return open(value, "store:key-check") === "stark-ai-ads-vault-v1";
  } catch {
    return false;
  }
};

export const verifyVault = ({ transaction, deploymentEnvironment, seal, open }) =>
  transaction(async (client) => {
    await assertCurrentSchema(client);
    await assertDeploymentEnvironment(client, deploymentEnvironment);
    // First-open sentinels must be serialized across pools. A losing key verifies the winner.
    await lockTransaction(client, "vault-key-check:v1");

    const {
      rows: [sentinel],
    } = await client.query("SELECT value FROM ads_meta WHERE name = 'key-check'");

    if (!sentinel) {
      await client.query("INSERT INTO ads_meta (name, value) VALUES ('key-check', $1)", [
        seal("stark-ai-ads-vault-v1", "store:key-check"),
      ]);

      return;
    }

    if (!keyCheck(sentinel.value, open)) {
      throw new Error("The configured encryption key cannot open this credential database.");
    }
  });
