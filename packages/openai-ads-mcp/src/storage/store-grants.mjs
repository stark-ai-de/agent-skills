export const grantForUpdate = async (client, id) => {
  const { rows } = await client.query("SELECT * FROM ads_grants WHERE id = $1 FOR UPDATE", [id]);

  return rows[0];
};

export const grantForShare = async (client, id) => {
  const { rows } = await client.query("SELECT * FROM ads_grants WHERE id = $1 FOR SHARE", [id]);

  return rows[0];
};
// All grant-bound writers lock the grant FIRST. Codes, tokens, browser rows,
// and handoffs are only touched afterward; multi-grant work sorts grant IDs.

export const revokeGrant = async (client, grantId, timestamp) => {
  await client.query(
    "UPDATE ads_grants SET revoked_at = $2, credential = NULL, credential_fingerprint = NULL WHERE id = $1",
    [grantId, timestamp],
  );
  await client.query("DELETE FROM ads_browser_sessions WHERE grant_id = $1", [grantId]);
  await client.query("DELETE FROM ads_handoffs WHERE grant_id = $1", [grantId]);
};

export const createBrowserBinder =
  ({ tokenDigest, ttl }) =>
  (client, session, grant, timestamp) =>
    client.query(
      "INSERT INTO ads_browser_sessions (hash, grant_id, expires_at) VALUES ($1, $2, $3) ON CONFLICT(hash, grant_id) DO UPDATE SET expires_at = excluded.expires_at",
      [tokenDigest(session), grant.id, Math.min(Number(grant.expires_at), timestamp + ttl.browser)],
    );

export const createTokenIssuer =
  ({ tokenDigest, randomToken, ttl }) =>
  async (client, grant, scopes, timestamp) => {
    const access = randomToken();
    const expiresAt = Math.min(Number(grant.expires_at), timestamp + ttl.access);
    await client.query(
      "INSERT INTO ads_tokens (hash, grant_id, kind, scopes, expires_at) VALUES ($1, $2, 'access', $3, $4)",
      [tokenDigest(access), grant.id, JSON.stringify(scopes), expiresAt],
    );

    const result = {
      access_token: access,
      token_type: "Bearer",
      expires_in: Math.floor((expiresAt - timestamp) / 1000),
      scope: scopes.join(" "),
      resource: grant.resource,
    };

    if (scopes.includes("offline_access")) {
      const refresh = randomToken();
      await client.query(
        "INSERT INTO ads_tokens (hash, grant_id, kind, scopes, expires_at) VALUES ($1, $2, 'refresh', $3, $4)",
        [tokenDigest(refresh), grant.id, JSON.stringify(scopes), grant.expires_at],
      );
      result.refresh_token = refresh;
    }

    return result;
  };
