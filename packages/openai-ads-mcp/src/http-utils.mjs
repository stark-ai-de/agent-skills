export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export const securityHeaders = Object.freeze({
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "content-security-policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "x-frame-options": "DENY",
});

// Browser form POSTs under no-referrer serialize Origin as null. Preserve the
// same-origin POST Origin without exposing referrers to other origins.
export const browserFormSecurityHeaders = Object.freeze({
  ...securityHeaders,
  "referrer-policy": "same-origin",
});

export const textResponse = (message, status = 200, headers = {}) =>
  new Response(message, {
    status,
    headers: { ...securityHeaders, "content-type": "text/plain; charset=utf-8", ...headers },
  });

export const escapeHtml = (value) =>
  String(value).replaceAll(
    /[&<>"']/gu,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character],
  );
