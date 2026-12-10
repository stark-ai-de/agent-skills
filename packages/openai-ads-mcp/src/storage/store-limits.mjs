import { lockTransaction } from "./advisory-lock.mjs";

const isString = (value) => Object(value) !== value && String(value) === value;

const validLeaseIdentity = (scope, ownerId) =>
  isString(scope) &&
  /^[a-z][a-z0-9-]{0,63}$/u.test(scope) &&
  isString(ownerId) &&
  ownerId.length > 0 &&
  ownerId.length <= 1024;

const validateLease = ({ scope, ownerId, limit, globalLimit, ttlMs }, positiveInteger, ttl) => {
  if (
    !validLeaseIdentity(scope, ownerId) ||
    !positiveInteger(limit, 1_000_000) ||
    !positiveInteger(globalLimit, 1_000_000) ||
    !positiveInteger(ttlMs, ttl.handoff)
  ) {
    throw new Error("Invalid shared concurrency lease.");
  }
};

const createRateLimiter =
  ({ clock, query, tokenDigest, positiveInteger, ttl }) =>
  async (name, limit, windowMs) => {
    if (!positiveInteger(limit, 2_147_483_646) || !positiveInteger(windowMs, ttl.grant)) {
      throw new Error("Invalid shared rate limit.");
    }

    const timestamp = await clock();

    const { rowCount } = await query(
      `INSERT INTO ads_rate_limits (name, count, expires_at) VALUES ($1, 1, $2)
        ON CONFLICT(name) DO UPDATE SET
          count = CASE WHEN ads_rate_limits.expires_at <= $3 THEN 1 ELSE ads_rate_limits.count + 1 END,
          expires_at = CASE WHEN ads_rate_limits.expires_at <= $3 THEN excluded.expires_at ELSE ads_rate_limits.expires_at END
        WHERE ads_rate_limits.expires_at <= $3 OR ads_rate_limits.count < $4
        RETURNING count`,
      [tokenDigest(name), timestamp + windowMs, timestamp, limit],
    );

    return rowCount > 0;
  };

export const createStoreLimits = ({
  clock,
  query,
  transaction,
  tokenDigest,
  randomToken,
  positiveInteger,
  ttl,
}) => ({
  allowRate: createRateLimiter({ clock, query, tokenDigest, positiveInteger, ttl }),
  async acquireLease({ scope, ownerId, limit, globalLimit, ttlMs }) {
    validateLease({ scope, ownerId, limit, globalLimit, ttlMs }, positiveInteger, ttl);

    return await transaction(async (client) => {
      await lockTransaction(client, `lease:${scope}`);
      const timestamp = await clock(client);
      await client.query("DELETE FROM ads_leases WHERE scope = $1 AND expires_at <= $2", [
        scope,
        timestamp,
      ]);
      const ownerHash = tokenDigest(ownerId);

      const {
        rows: [row],
      } = await client.query(
        "SELECT count(*) AS total, count(*) FILTER (WHERE owner_hash = $2) AS owned FROM ads_leases WHERE scope = $1 AND expires_at > $3",
        [scope, ownerHash, timestamp],
      );

      if (Number(row.total) >= globalLimit || Number(row.owned) >= limit) {
        return null;
      }

      const id = randomToken();
      await client.query(
        "INSERT INTO ads_leases (id, scope, owner_hash, expires_at) VALUES ($1, $2, $3, $4)",
        [id, scope, ownerHash, timestamp + ttlMs],
      );

      return id;
    });
  },
  async releaseLease(id) {
    if (!isString(id)) {
      return;
    }
    // Deletion alone is atomic; an admission racing it can only under-admit.

    await query("DELETE FROM ads_leases WHERE id = $1", [id]);
  },
});
