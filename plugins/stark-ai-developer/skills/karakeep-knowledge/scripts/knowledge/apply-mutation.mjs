import { attach } from "./bookmark-memberships.mjs";
import { requireThat } from "./knowledge-input.mjs";
import { delta, fields, section, splitNote } from "./managed-provenance.mjs";
import { recoveredOwnership } from "./apply-recovery.mjs";
import { saveAppliedItem, saveApplyFailure } from "./apply-receipt.mjs";

const requireWrite = function requireWrite(p, kind) {
  requireThat(
    p.writeEnabled && p.operations.includes(kind),
    "policy",
    "This write is outside the standing policy.",
  );
  requireThat(
    p.connection.scopes.includes("bookmarks:readwrite"),
    "capability",
    "The policy has no qualified bookmark write capability.",
  );
};

const createBookmark = async (
  item,
  state,
  { policy: p, api, data, store, saveStore },
  checkDependencies,
) => {
  requireWrite(p, "create");
  await checkDependencies();

  const payload =
    item.kind === "source"
      ? {
          type: "link",
          source: "import",
          url: item.url,
          title: item.title,
          note: section(item.meta),
        }
      : {
          type: "text",
          title: item.title,
          text: item.text,
          note: section(item.meta),
          ...(item.sourceUrl && { sourceUrl: item.sourceUrl }),
        };

  state.phase = "create_request";
  const created = await api.create(payload);
  state.phase = "create_readback";
  requireThat(created?.id, "api", "Create response omitted its bookmark identity.");
  state.current = created;
  state.owned = !created.alreadyExists;
  // Preserve the accepted identity even when the following read fails.
  store.entries[item.key] = { ...store.entries[item.key], id: created.id, owned: state.owned };
  await saveStore(p, store);
  state.current = await api.get(created.id);

  if (state.owned) {
    requireThat(
      splitNote(state.current.note).meta?.creationOperation === data.operation,
      "conflict",
      "Created bookmark ownership could not be read back.",
    );
  }
};

const mutateBookmark = async (item, state, { previous: record, checkDependencies }, context) => {
  const { api, policy: p, data } = context;

  if (!state.current) {
    await createBookmark(item, state, context, checkDependencies);
  } else if (record?.uncertain && !record?.fields) {
    state.owned = recoveredOwnership(
      record,
      item,
      data.operation,
      () => splitNote(state.current.note).meta,
    );
  } else if (state.owned) {
    const d = delta(item, state.current, record);

    if (Object.keys(d.patch).length) {
      state.phase = "update_preflight";
      requireWrite(p, "update");
      await checkDependencies();
      state.phase = "update_request";
      await api.update(state.current.id, d.patch);
      state.current = await api.get(state.current.id);
    }
  }
};

const verifyManagedReadback = (item, state) => {
  if (state.owned) {
    const f = fields(state.current);
    requireThat(
      f.title === item.title &&
        (item.kind === "source" || f.text === item.text) &&
        f.section === section(item.meta),
      "readback",
      "Stored managed fields differ from the plan.",
    );
  }
};

export const applyBookmarkMutation = async (
  item,
  state,
  { previous, op, checkDependencies },
  context,
) => {
  const { api, policy: p } = context;

  try {
    await mutateBookmark(item, state, { previous, checkDependencies }, context);

    verifyManagedReadback(item, state);

    state.phase = "attachments";
    await attach(
      api,
      state.current.id,
      {
        listIds: p.listIds,
        tags: p.tags[item.kind] ?? [],
        operations: p.operations,
      },
      checkDependencies,
    );
    state.phase = "source_read";

    await saveAppliedItem(
      item,
      { current: state.current, owned: state.owned, previous, op },
      context,
    );
  } catch (error) {
    await saveApplyFailure(item, { error, ...state, previous }, context);

    if (item.kind !== "source" || state.phase !== "source_read") {
      throw error;
    }
    // Source read/capture failures block dependents, but not independent work.
  }
};
