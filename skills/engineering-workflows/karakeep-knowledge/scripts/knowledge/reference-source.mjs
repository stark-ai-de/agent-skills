export const sourceForReference = (key, items, store, inspection) =>
  items.find((item) => item.key === key) ||
  store.entries[key] ||
  inspection.source.documents.find((document) => document.key === key);
