import { hash } from "./content-identity.mjs";
import { isString } from "./input-shape.mjs";
import { requireThat } from "./knowledge-input.mjs";
import { remoteId } from "./karakeep.mjs";

const rememberCursor = function rememberCursor(cursor, seen, message) {
  if (!cursor) {
    return;
  }

  requireThat(isString(cursor) && !seen.has(cursor), "api", message);
  seen.add(cursor);
};

const cursorQuery = (cursor) => (cursor ? `&cursor=${encodeURIComponent(cursor)}` : "");

export const readBookmarkInventory = async (api) => {
  const bookmarks = [];
  const seen = new Set();

  const readPage = async (cursor) => {
    const page = await api.request(
      `/api/v1/bookmarks?limit=100&includeContent=false${cursorQuery(cursor)}`,
    );

    requireThat(
      Array.isArray(page.bookmarks) && Object.hasOwn(page, "nextCursor"),
      "api",
      "Unsupported bookmark pagination response.",
    );
    bookmarks.push(...page.bookmarks);
    rememberCursor(page.nextCursor, seen, "Invalid or repeated cursor.");

    if (page.nextCursor) {
      await readPage(page.nextCursor);
    }
  };

  await readPage(null);

  return bookmarks;
};

const appendContentPage = (page, state, maxBytes) => {
  requireThat(
    isString(page.content) && isString(page.contentVersion),
    "api",
    "Unsupported readable-content response.",
  );
  requireThat(
    !state.version || state.version === page.contentVersion,
    "changed_input",
    "Captured content changed during retrieval.",
  );
  state.version = page.contentVersion;
  state.text += page.content;
  requireThat(
    Buffer.byteLength(state.text) <= maxBytes,
    "response_size",
    "Readable content exceeds the configured bound.",
  );
};

export const readBookmarkContent = async (api, id) => {
  const route = `/api/v1/bookmarks/${remoteId(id)}/content?format=markdown&maxChars=50000`;
  const state = { text: "", version: null };
  const seen = new Set();

  const readPage = async (cursor) => {
    const page = await api.request(route + cursorQuery(cursor));
    appendContentPage(page, state, api.maxBytes);

    const next = page.nextCursor ?? null;
    rememberCursor(next, seen, "Invalid content cursor.");
    requireThat(
      !page.truncated || next,
      "incomplete_content",
      "Readable content is truncated without a continuation.",
    );

    if (next) {
      await readPage(next);
    }
  };

  await readPage(null);
  const { text, version } = state;

  return { text, contentHash: hash(text), version, available: text.trim().length > 0 };
};
