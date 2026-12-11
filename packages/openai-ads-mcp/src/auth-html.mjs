export const escape = (value) =>
  String(value ?? "").replaceAll(
    /[&<>"']/gu,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[char],
  );

export const hidden = (name, value) =>
  `<input type="hidden" name="${escape(name)}" value="${escape(value)}">`;

export const fields = (flow, stage) =>
  hidden("flow", flow.id) + hidden("csrf", flow.csrf) + hidden("stage", stage);
