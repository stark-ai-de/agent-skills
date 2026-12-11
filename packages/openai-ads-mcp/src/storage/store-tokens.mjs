const activeToken = (row, grant, timestamp, validAt) =>
  Boolean(row) && !(Number(row.expires_at) <= timestamp) && validAt(grant, timestamp);

const matchesGrant = (grant, { clientId, resource }) =>
  grant.client_id === clientId && grant.resource === resource;

const validScopes = (next, granted) =>
  Array.isArray(next) &&
  next.includes("ads:read") &&
  next.every((scope) => granted.includes(scope));

const refresh =
  ({ transaction, tokenDigest, grantForUpdate, clock, validAt, revokeGrant, issueTokens }) =>
  async ({ refreshToken, clientId, resource, scopes }) =>
    await transaction(async (client) => {
      const hash = tokenDigest(refreshToken);

      const {
        rows: [initial],
      } = await client.query(
        "SELECT grant_id FROM ads_tokens WHERE hash = $1 AND kind = 'refresh'",
        [hash],
      );

      if (!initial) {
        return null;
      }

      const grant = await grantForUpdate(client, initial.grant_id);
      const timestamp = await clock(client);

      const {
        rows: [row],
      } = await client.query(
        "SELECT * FROM ads_tokens WHERE hash = $1 AND kind = 'refresh' FOR UPDATE",
        [hash],
      );

      if (
        !activeToken(row, grant, timestamp, validAt) ||
        !matchesGrant(grant, { clientId, resource })
      ) {
        return null;
      }

      if (row.used_at !== null) {
        await revokeGrant(client, grant.id, timestamp);

        return null;
      }

      const next = scopes ?? row.scopes;

      if (!validScopes(next, row.scopes)) {
        return null;
      }

      await client.query("UPDATE ads_tokens SET used_at = $2 WHERE hash = $1", [hash, timestamp]);

      return issueTokens(client, grant, next, timestamp);
    });

const authenticate =
  ({ transaction, tokenDigest, grantForShare, clock, validAt, open }) =>
  async ({ token, resource }, beforeUnlock) =>
    await transaction(async (client) => {
      const hash = tokenDigest(token);

      const {
        rows: [initial],
      } = await client.query(
        "SELECT grant_id FROM ads_tokens WHERE hash = $1 AND kind = 'access'",
        [hash],
      );

      if (!initial) {
        return null;
      }

      const grant = await grantForShare(client, initial.grant_id);
      const timestamp = await clock(client);

      const {
        rows: [row],
      } = await client.query("SELECT * FROM ads_tokens WHERE hash = $1 AND kind = 'access'", [
        hash,
      ]);

      if (!activeToken(row, grant, timestamp, validAt) || grant.resource !== resource) {
        return null;
      }

      const principal = {
        accountId: grant.account_id,
        apiKey: open(grant.credential, `grant:${grant.id}`).apiKey,
        scopes: row.scopes,
        grantId: grant.id,
        clientId: grant.client_id,
      };
      // Dispatch synchronously under the grant lock. The caller awaits the
      // upstream response separately so revocation can acquire the lock.

      beforeUnlock?.(principal);

      return principal;
    });

const revoke =
  ({ transaction, tokenDigest, grantForUpdate, clock, validAt, revokeGrant }) =>
  async ({ token, clientId }) =>
    await transaction(async (client) => {
      const {
        rows: [row],
      } = await client.query("SELECT grant_id FROM ads_tokens WHERE hash = $1", [
        tokenDigest(token),
      ]);

      if (!row) {
        return;
      }

      const grant = await grantForUpdate(client, row.grant_id);
      const timestamp = await clock(client);

      if (validAt(grant, timestamp) && grant.client_id === clientId) {
        await revokeGrant(client, grant.id, timestamp);
      }
    });

export const createTokenStore = (dependencies) => ({
  refresh: refresh(dependencies),
  authenticate: authenticate(dependencies),
  revoke: revoke(dependencies),
});
