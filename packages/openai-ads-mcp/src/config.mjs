import { readFileSync } from "node:fs";
import { checkedUrl, deploymentConfig } from "./config-deployment.mjs";
import { parseOAuthClients } from "./config-oauth.mjs";
import { validateDatabaseUrl } from "./storage/postgres.mjs";

const valueOrFile = function valueOrFile(env, name) {
  const value = env[name];
  const file = env[`${name}_FILE`];

  if (value && file) {
    throw new Error(`Configure only one of ${name} and ${name}_FILE.`);
  }

  if (file) {
    try {
      const content = readFileSync(file, "utf-8");

      if (content.length > 32_768) {
        throw new Error("size");
      }

      return content.trim();
    } catch {
      throw new Error(`Cannot read ${name}_FILE as a bounded UTF-8 secret.`);
    }
  }

  if (!value) {
    throw new Error(`${name} is required.`);
  }

  return value;
};

const bindAddress = (env) => {
  const port = Number(env.ADS_PORT || "8789");

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error("ADS_PORT must be a valid port.");
  }

  const host = env.ADS_HOST || "127.0.0.1";

  if (!["127.0.0.1", "::1", "0.0.0.0", "::"].includes(host)) {
    throw new Error("ADS_HOST must be a literal local bind address.");
  }

  return { port, host };
};

const loadEncryptionKey = (env) => {
  const key = valueOrFile(env, "ADS_ENCRYPTION_KEY");
  const encryptionKey = Buffer.from(key, "base64");

  if (
    !/^[A-Za-z0-9+/]{43}=$/u.test(key) ||
    encryptionKey.length !== 32 ||
    encryptionKey.toString("base64") !== key
  ) {
    throw new Error("ADS_ENCRYPTION_KEY must be a canonical base64-encoded 32-byte random key.");
  }

  return encryptionKey;
};

const loadCronSecret = (env, isVercel) => {
  const cronSecret =
    isVercel || env.CRON_SECRET || env.CRON_SECRET_FILE ? valueOrFile(env, "CRON_SECRET") : "";

  if (cronSecret && !/^[A-Za-z0-9._~+/-]{32,256}={0,2}$/u.test(cronSecret)) {
    throw new Error("CRON_SECRET must be a 32–256 character random bearer token.");
  }

  return cronSecret;
};

export const loadConfig = (env = process.env) => {
  const { deploymentEnvironment, isVercel, allowHttpLocalhost, publicOrigin } =
    deploymentConfig(env);

  const databaseUrl = validateDatabaseUrl(valueOrFile(env, "DATABASE_URL"));
  const encryptionKey = loadEncryptionKey(env);

  const oauthClients = parseOAuthClients(valueOrFile(env, "ADS_OAUTH_CLIENTS"), allowHttpLocalhost);

  const allowedOrigins = [publicOrigin, "https://chatgpt.com", "https://platform.openai.com"];

  for (const origin of (env.ADS_ALLOWED_ORIGINS || "").split(",").filter(Boolean)) {
    allowedOrigins.push(
      checkedUrl(origin.trim(), "allowed origin", allowHttpLocalhost, true).origin,
    );
  }

  const { port, host } = bindAddress(env);

  const cronSecret = loadCronSecret(env, isVercel);

  return Object.freeze({
    publicOrigin,
    encryptionKey,
    databaseUrl,
    deploymentEnvironment,
    isVercel,
    cronSecret,
    oauthClients: Object.freeze(oauthClients),
    allowedOrigins: Object.freeze([...new Set(allowedOrigins)]),
    allowHttpLocalhost,
    port,
    host,
    openaiAppsChallenge: env.OPENAI_APPS_CHALLENGE || "",
  });
};
