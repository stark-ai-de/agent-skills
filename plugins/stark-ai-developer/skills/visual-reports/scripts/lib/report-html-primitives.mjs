import { icons } from "../../assets/vendor/icons.mjs";

export const esc = (v) =>
  String(v ?? "").replaceAll(
    /[&<>"']/gu,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );

export const icon = function icon(name) {
  return name
    ? `<svg class="report-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
    : "";
};

export const sourceLinks = function sourceLinks(ids, sources = []) {
  const labels = new Map(sources.map(({ id, label }) => [id, label]));

  return ids.map((id) => `<a href="#source-${esc(id)}">${esc(labels.get(id) ?? id)}</a>`).join(" ");
};
