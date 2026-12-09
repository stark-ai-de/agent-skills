import { inOrder } from "./in-order.mjs";
import { requireThat } from "./knowledge-input.mjs";
import { remoteId } from "./karakeep.mjs";

export const validateLists = (api, ids) =>
  inOrder(ids, async (id) => {
    const list = await api.request(`/api/v1/lists/${remoteId(id)}`);
    requireThat(
      list.id === id && list.type === "manual" && list.public === false,
      "list",
      "Policy list must be an accessible private manual list.",
    );
  });

const memberships = async (api, id) => {
  const result = await api.request(`/api/v1/bookmarks/${remoteId(id)}/lists`);
  requireThat(Array.isArray(result.lists), "api", "Unsupported membership response.");

  return result.lists.map((x) => x.id);
};

export const attach = async (
  api,
  id,
  { listIds, tags, operations },
  beforeWrite = async () => {
    // Callers may omit the pre-write hook.
  },
) => {
  const existing = await memberships(api, id);

  await inOrder(
    listIds.filter((x) => !existing.includes(x)),
    async (list) => {
      requireThat(
        operations.includes("membership"),
        "policy",
        "List membership is not authorized.",
      );
      await beforeWrite();
      await api.request(`/api/v1/lists/${remoteId(list)}/bookmarks/${remoteId(id)}`, {
        method: "PUT",
      });
    },
  );

  const bookmark = await api.get(id);
  const names = new Set((bookmark.tags || []).map((t) => t.name));

  const missing = tags.filter((t) => !names.has(t));

  if (missing.length) {
    requireThat(operations.includes("tag"), "policy", "Tag attachment is not authorized.");
    await beforeWrite();
    await api.request(`/api/v1/bookmarks/${remoteId(id)}/tags`, {
      method: "POST",
      body: { tags: missing.map((tagName) => ({ tagName })) },
    });
  }

  const lists = await memberships(api, id);
  const after = await api.get(id);

  requireThat(
    listIds.every((listId) => lists.includes(listId)) &&
      tags.every((t) => (after.tags || []).some((x) => x.name === t)),
    "readback",
    "Membership or tag readback did not match.",
  );
};
