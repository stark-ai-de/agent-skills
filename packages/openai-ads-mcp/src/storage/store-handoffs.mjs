const createSecret =
  ({
    clock,
    transaction,
    grantForUpdate,
    validAt,
    randomToken,
    positiveInteger,
    handoffTtl,
    seal,
  }) =>
  async ({ grantId, operation, value, ttlMs = handoffTtl }) => {
    if (!positiveInteger(ttlMs, handoffTtl)) {
      throw new Error("Credential handoff lifetime must be at most ten minutes.");
    }

    return await transaction(async (client) => {
      const grant = await grantForUpdate(client, grantId);
      const timestamp = await clock(client);

      if (!validAt(grant, timestamp)) {
        throw new Error("The account connection is no longer available.");
      }

      const id = randomToken();
      const expiresAt = Math.min(Number(grant.expires_at), timestamp + ttlMs);
      await client.query(
        "INSERT INTO ads_handoffs (id, grant_id, operation, payload, expires_at) VALUES ($1, $2, $3, $4, $5)",
        [id, grantId, operation, seal(value, `handoff:${grantId}:${id}`), expiresAt],
      );

      return { id, expiresAt };
    });
  };

const getSecretHandoff =
  ({ clock, query }) =>
  async (id) => {
    const {
      rows: [row],
    } = await query(
      "SELECT h.id, h.grant_id, h.operation, h.expires_at FROM ads_handoffs h JOIN ads_grants g ON g.id = h.grant_id WHERE h.id = $1 AND h.expires_at > $2 AND g.expires_at > $2 AND g.revoked_at IS NULL AND g.credential IS NOT NULL",
      [id, await clock()],
    );

    return row
      ? {
          id: row.id,
          grantId: row.grant_id,
          operation: row.operation,
          expiresAt: Number(row.expires_at),
        }
      : null;
  };

export const createHandoffStore = ({
  clock,
  query,
  transaction,
  grantForUpdate,
  validAt,
  randomToken,
  positiveInteger,
  handoffTtl,
  seal,
  open,
}) => ({
  createSecretHandoff: createSecret({
    clock,
    transaction,
    grantForUpdate,
    validAt,
    randomToken,
    positiveInteger,
    handoffTtl,
    seal,
  }),
  getSecretHandoff: getSecretHandoff({ clock, query }),
  async consumeSecretHandoff(id, grantId) {
    return await transaction(async (client) => {
      const grant = await grantForUpdate(client, grantId);
      const timestamp = await clock(client);

      if (!validAt(grant, timestamp)) {
        return null;
      }

      const {
        rows: [row],
      } = await client.query(
        "SELECT * FROM ads_handoffs WHERE id = $1 AND grant_id = $2 FOR UPDATE",
        [id, grantId],
      );

      if (!row || Number(row.expires_at) <= timestamp) {
        return null;
      }

      const result = open(row.payload, `handoff:${grantId}:${id}`);
      await client.query("DELETE FROM ads_handoffs WHERE id = $1", [id]);

      return result;
    });
  },
});
