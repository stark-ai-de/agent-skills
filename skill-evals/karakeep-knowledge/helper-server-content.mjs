import { hash } from "../../skills/engineering-workflows/karakeep-knowledge/scripts/knowledge/content-identity.mjs";

const contentPage = function contentPage(bookmark, text, offset, state) {
  return {
    bookmarkId: bookmark.id,
    content: text.slice(offset, offset + 50),
    contentVersion: offset && state.faults.contentVersionChange ? "changed" : hash(text),
    nextCursor: offset + 50 < text.length ? String(offset + 50) : null,
    truncated: offset + 50 < text.length,
  };
};

const content = function content(bookmark, { url, state, send }) {
  const text = bookmark.content.type === "text" ? bookmark.content.text : (bookmark.captured ?? "");
  const offset = Number(url.searchParams.get("cursor") || 0);

  if (offset && state.faults.contentPageError) {
    return send({}, 503);
  }

  if (state.faults.missingCapture) {
    return send({}, 404);
  }

  return send(contentPage(bookmark, text, offset, state));
};

const attachTags = function attachTags(bookmark, payload, send) {
  for (const tag of payload.tags) {
    if (!bookmark.tags.some((item) => item.name === tag.tagName)) {
      bookmark.tags.push({ name: tag.tagName });
    }
  }

  return send({ attached: bookmark.tags });
};

const patchBookmark = function patchBookmark(bookmark, payload) {
  for (const key of ["title", "note"]) {
    if (Object.hasOwn(payload, key)) {
      bookmark[key] = payload[key];
    }
  }

  if (Object.hasOwn(payload, "text")) {
    bookmark.content.text = payload.text;
  }
};

const finishBookmark = function finishBookmark(bookmark, context) {
  const { req, parts, payload, state, send } = context;

  if (state.faults.readback403 && parts.length === 2 && req.method === "GET") {
    return send({}, 403);
  }

  if (parts[2] === "content") {
    return content(bookmark, context);
  }

  if (req.method === "PATCH") {
    patchBookmark(bookmark, payload);
  }

  return send(bookmark);
};

export const handleBookmarkItem = function handleBookmarkItem(context) {
  const { req, parts, payload, state, send } = context;
  const bookmark = state.objects.get(parts[1]);

  if (!bookmark) {
    return send({}, 404);
  }

  if (parts[2] === "lists") {
    return send({ lists: [...(state.members.get(bookmark.id) || [])].map((id) => ({ id })) });
  }

  if (parts[2] === "tags" && req.method === "POST") {
    return attachTags(bookmark, payload, send);
  }

  return finishBookmark(bookmark, context);
};
