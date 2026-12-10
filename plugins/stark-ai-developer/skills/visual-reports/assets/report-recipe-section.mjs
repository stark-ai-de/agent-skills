export const section = ([id, kind], title, data, caveats = []) => ({
  id,
  kind,
  title,
  data,
  sourceIds: ["demo"],
  caveats,
});

export const cell = (value, note = "") => ({
  value,
  note,
  state: value === null ? "unknown" : "fictional",
  sourceIds: ["demo"],
});
