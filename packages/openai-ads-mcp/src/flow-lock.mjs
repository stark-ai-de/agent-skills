export const activeFlowForUpdate = async (client, id, revision, clock) => {
  const { rows } = await client.query(
    "SELECT * FROM ads_flows WHERE id = $1 AND revision = $2 FOR UPDATE",
    [id, revision],
  );

  const [row] = rows;

  if (!row || Number(row.expires_at) <= (await clock(client))) {
    return null;
  }

  return row;
};
