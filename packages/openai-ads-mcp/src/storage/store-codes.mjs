import { createHash } from "node:crypto";

const isString = (value) => Object(value) !== value && String(value) === value;

const issuer =
  ({ transaction, randomToken, clock, ttl, seal, fingerprint, tokenDigest, bindBrowser }) =>
  async ({
    clientId,
    redirectUri,
    resource,
    codeChallenge,
    apiKey,
    account,
    scopes,
    browserSession,
  }) =>
    await transaction(async (client) => {
      const id = randomToken();
      const timestamp = await clock(client);
      const expiresAt = timestamp + (scopes.includes("offline_access") ? ttl.grant : ttl.access);
      await client.query(
        "INSERT INTO ads_grants (id, client_id, account_id, resource, scopes, credential, credential_fingerprint, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)",
        [
          id,
          clientId,
          account.id,
          resource,
          JSON.stringify(scopes),
          seal({ apiKey }, `grant:${id}`),
          fingerprint(apiKey),
          expiresAt,
        ],
      );
      const code = randomToken();
      await client.query(
        "INSERT INTO ads_codes (hash, grant_id, redirect_uri, challenge, expires_at) VALUES ($1, $2, $3, $4, $5)",
        [tokenDigest(code), id, redirectUri, codeChallenge, timestamp + ttl.code],
      );

      if (browserSession) {
        await bindBrowser(client, browserSession, { id, expires_at: expiresAt }, timestamp);
      }

      return code;
    });

const matchesRequest = (row, grant, { clientId, redirectUri, resource }) =>
  Boolean(row) &&
  grant.client_id === clientId &&
  row.redirect_uri === redirectUri &&
  grant.resource === resource;

const exchanger =
  ({ transaction, tokenDigest, grantForUpdate, clock, validAt, equal, revokeGrant, issueTokens }) =>
  async ({ code, clientId, redirectUri, resource, codeVerifier }) => {
    if (!isString(codeVerifier) || !/^[A-Za-z0-9._~-]{43,128}$/u.test(codeVerifier)) {
      return null;
    }

    return await transaction(async (client) => {
      const hash = tokenDigest(code);

      const {
        rows: [initial],
      } = await client.query("SELECT grant_id FROM ads_codes WHERE hash = $1", [hash]);

      if (!initial) {
        return null;
      }

      const grant = await grantForUpdate(client, initial.grant_id);
      const timestamp = await clock(client);

      const {
        rows: [row],
      } = await client.query("SELECT * FROM ads_codes WHERE hash = $1 FOR UPDATE", [hash]);

      if (
        !validAt(grant, timestamp) ||
        !matchesRequest(row, grant, { clientId, redirectUri, resource })
      ) {
        return null;
      }

      const proof = createHash("sha256").update(codeVerifier).digest("base64url");

      if (!equal(proof, row.challenge)) {
        return null;
      }
      // Keep used codes through grant expiry; proven replay also revokes after
      // the original five-minute redemption window has closed.

      if (row.used_at !== null) {
        await revokeGrant(client, grant.id, timestamp);

        return null;
      }

      if (Number(row.expires_at) <= timestamp) {
        return null;
      }

      await client.query("UPDATE ads_codes SET used_at = $2 WHERE hash = $1", [hash, timestamp]);

      return issueTokens(client, grant, grant.scopes, timestamp);
    });
  };

export const createAuthorizationCodeStore = (dependencies) => ({
  createAuthorizationCode: issuer(dependencies),
  exchangeCode: exchanger(dependencies),
});
