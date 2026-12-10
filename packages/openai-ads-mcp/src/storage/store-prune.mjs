export const createStorePruner =
  ({ transaction, clock }) =>
  () =>
    transaction(async (client) => {
      const timestamp = await clock(client);
      // Grant locks always precede child-row locks, also in maintenance. Child
      // cleanup follows the same browser-before-handoff order as revocation.

      const expiredGrant = `expires_at <= $1 OR EXISTS (
          SELECT 1 FROM ads_codes
          WHERE grant_id = ads_grants.id AND used_at IS NULL AND expires_at <= $1
        )`;

      const { rows: candidates } = await client.query(
        `SELECT id FROM ads_grants WHERE ${expiredGrant} ORDER BY id FOR UPDATE`,
        [timestamp],
      );

      // A concurrent exchange may have redeemed the code while prune waited
      // for its grant lock. Recheck with a fresh statement snapshot.
      if (candidates.length) {
        await client.query(
          `DELETE FROM ads_grants WHERE id = ANY($2::text[]) AND (${expiredGrant})`,
          [timestamp, candidates.map(({ id }) => id)],
        );
      }

      await client.query("DELETE FROM ads_flows WHERE expires_at <= $1", [timestamp]);
      await client.query("DELETE FROM ads_browser_sessions WHERE expires_at <= $1", [timestamp]);
      await client.query("DELETE FROM ads_handoffs WHERE expires_at <= $1", [timestamp]);
      await client.query("DELETE FROM ads_rate_limits WHERE expires_at <= $1", [timestamp]);
      await client.query("DELETE FROM ads_leases WHERE expires_at <= $1", [timestamp]);
      // Spent refresh tokens and codes survive until grant expiry for replay detection.
      await client.query("DELETE FROM ads_tokens WHERE kind = 'access' AND expires_at <= $1", [
        timestamp,
      ]);
    });
