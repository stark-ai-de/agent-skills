const isString = (value) => Object(value) !== value && String(value) === value;

const matchingKey =
  ({ query, clock, equal, fingerprint }) =>
  async (grantId, candidate) => {
    if (!isString(candidate)) {
      return false;
    }

    const {
      rows: [grant],
    } = await query(
      "SELECT credential_fingerprint FROM ads_grants WHERE id = $1 AND revoked_at IS NULL AND credential IS NOT NULL AND expires_at > $2",
      [grantId, await clock()],
    );

    return Boolean(grant && equal(grant.credential_fingerprint, fingerprint(candidate)));
  };

const bindByKey =
  ({ transaction, fingerprint, clock, validAt, bindBrowser }) =>
  async (session, candidate) => {
    if (!isString(candidate)) {
      return 0;
    }

    return await transaction(async (client) => {
      const { rows } = await client.query(
        "SELECT * FROM ads_grants WHERE credential_fingerprint = $1 AND revoked_at IS NULL AND credential IS NOT NULL AND expires_at > $2 ORDER BY id FOR UPDATE",
        [fingerprint(candidate), await clock(client)],
      );

      const timestamp = await clock(client);
      const grants = rows.filter((grant) => validAt(grant, timestamp));

      const bindNext = async (previous, grant) => {
        await previous;
        await bindBrowser(client, session, grant, timestamp);
      };

      let completion = Promise.resolve();

      for (const grant of grants) {
        completion = bindNext(completion, grant);
      }

      await completion;

      return grants.length;
    });
  };

const revokeSessionGrant =
  ({ transaction, grantForUpdate, clock, validAt, tokenDigest, revokeGrant }) =>
  async (session, grantId) =>
    await transaction(async (client) => {
      const grant = await grantForUpdate(client, grantId);
      const timestamp = await clock(client);

      if (!validAt(grant, timestamp)) {
        return false;
      }

      const {
        rows: [row],
      } = await client.query(
        "SELECT expires_at FROM ads_browser_sessions WHERE hash = $1 AND grant_id = $2",
        [tokenDigest(session), grantId],
      );

      if (!row || Number(row.expires_at) <= timestamp) {
        return false;
      }

      await revokeGrant(client, grantId, timestamp);

      return true;
    });

export const createBrowserSessionStore = (context) => {
  const { transaction, grantForUpdate, clock, validAt, bindBrowser, query, tokenDigest } = context;

  return {
    async bindBrowserSession(session, grantId) {
      return await transaction(async (client) => {
        const grant = await grantForUpdate(client, grantId);
        const timestamp = await clock(client);

        if (!validAt(grant, timestamp)) {
          return false;
        }

        await bindBrowser(client, session, grant, timestamp);

        return true;
      });
    },
    async hasBrowserGrant(session, grantId) {
      const { rowCount } = await query(
        "SELECT 1 FROM ads_grants g JOIN ads_browser_sessions b ON b.grant_id = g.id WHERE g.id = $1 AND b.hash = $2 AND b.expires_at > $3 AND g.expires_at > $3 AND g.revoked_at IS NULL AND g.credential IS NOT NULL",
        [grantId, tokenDigest(session), await clock()],
      );

      return rowCount > 0;
    },
    matchesGrantKey: matchingKey(context),
    bindBrowserByKey: bindByKey(context),
    async listBrowserGrants(session) {
      const { rows } = await query(
        "SELECT g.id, g.account_id, g.client_id, g.scopes, g.expires_at FROM ads_browser_sessions b JOIN ads_grants g ON g.id = b.grant_id WHERE b.hash = $1 AND b.expires_at > $2 AND g.expires_at > $2 AND g.revoked_at IS NULL AND g.credential IS NOT NULL ORDER BY g.id",
        [tokenDigest(session), await clock()],
      );

      return rows.map(({ id, account_id, client_id, scopes, expires_at }) => ({
        grantId: id,
        accountId: account_id,
        clientId: client_id,
        scopes,
        expiresAt: Number(expires_at),
      }));
    },
    revokeBrowserGrant: revokeSessionGrant(context),
  };
};
