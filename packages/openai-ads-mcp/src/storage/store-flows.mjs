const readFlow = (row, open) =>
  row
    ? {
        ...open(row.payload, `flow:${row.id}`),
        id: row.id,
        revision: row.revision,
        expiresAt: Number(row.expires_at),
      }
    : null;

const createFlow =
  ({ randomToken, clock, query, seal, flowTtl }) =>
  async (data) => {
    const id = randomToken();
    const expiresAt = (await clock()) + flowTtl;
    await query(
      "INSERT INTO ads_flows (id, revision, payload, expires_at) VALUES ($1, 0, $2, $3)",
      [id, seal(data, `flow:${id}`), expiresAt],
    );

    return { ...data, id, revision: 0, expiresAt };
  };

const getFlow =
  ({ query, clock, open }) =>
  async (id) => {
    const {
      rows: [row],
    } = await query("SELECT * FROM ads_flows WHERE id = $1 AND expires_at > $2", [
      id,
      await clock(),
    ]);

    return readFlow(row, open);
  };

export const createFlowStore = ({
  randomToken,
  clock,
  query,
  transaction,
  open,
  seal,
  flowTtl,
}) => ({
  createFlow: createFlow({ randomToken, clock, query, seal, flowTtl }),
  getFlow: getFlow({ query, clock, open }),
  async updateFlow(id, revision, data) {
    return transaction(async (client) => {
      const {
        rows: [row],
      } = await client.query("SELECT * FROM ads_flows WHERE id = $1 AND revision = $2 FOR UPDATE", [
        id,
        revision,
      ]);

      if (!row || Number(row.expires_at) <= (await clock(client))) {
        return null;
      }

      await client.query(
        "UPDATE ads_flows SET payload = $2, revision = revision + 1 WHERE id = $1",
        [id, seal(data, `flow:${id}`)],
      );

      return { ...data, id, revision: revision + 1, expiresAt: Number(row.expires_at) };
    });
  },
  async consumeFlow(id, revision) {
    return transaction(async (client) => {
      const {
        rows: [row],
      } = await client.query("SELECT * FROM ads_flows WHERE id = $1 AND revision = $2 FOR UPDATE", [
        id,
        revision,
      ]);

      if (!row || Number(row.expires_at) <= (await clock(client))) {
        return null;
      }

      const result = readFlow(row, open);
      await client.query("DELETE FROM ads_flows WHERE id = $1", [id]);

      return result;
    });
  },
});
