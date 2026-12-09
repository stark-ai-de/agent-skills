const existingBookmark = function existingBookmark(bookmark, payload, send) {
  if (!["import", "rss"].includes(payload.source)) {
    for (const key of ["title", "note"]) {
      if (Object.hasOwn(payload, key)) {
        bookmark[key] = payload[key];
      }
    }

    bookmark.archived = false;
    bookmark.modifiedAt = new Date().toISOString();
    bookmark.createdAt = bookmark.modifiedAt;
  }

  return send({ ...bookmark, alreadyExists: true });
};

const createBookmark = function createBookmark({ req, payload, state, send }) {
  const { objects, faults } = state;

  const old = [...objects.values()].find(
    (item) => payload.type === "link" && item.content.url === payload.url,
  );

  if (faults.rejectCreate) {
    return send({}, faults.rejectCreate);
  }

  if (faults.dropWithoutCreate) {
    req.socket.destroy();

    return;
  }

  if (old) {
    return existingBookmark(old, payload, send);
  }

  state.next += 1;

  const id = `b${state.next}`;

  const bookmark = {
    id,
    title: payload.title ?? null,
    note: payload.note ?? null,
    content:
      payload.type === "text"
        ? { type: "text", text: payload.text }
        : { type: "link", url: payload.url },
    tags: [],
  };

  objects.set(id, bookmark);

  if (state.loseCreate) {
    state.loseCreate = false;
    req.socket.destroy();

    return;
  }

  return send(bookmark, 201);
};

export const handleBookmarkCollection = function handleBookmarkCollection(context) {
  const { req, url, state, send } = context;

  if (req.method !== "GET") {
    return createBookmark(context);
  }

  const offset = Number(url.searchParams.get("cursor") || 0);
  const all = [...state.objects.values()];

  return send({
    bookmarks: all.slice(offset, offset + 2),
    nextCursor: offset + 2 < all.length ? String(offset + 2) : null,
  });
};
