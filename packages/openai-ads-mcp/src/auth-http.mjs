export const responseHeaders = {
  "cache-control": "no-store",
  pragma: "no-cache",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

export const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { ...responseHeaders, ...headers } });

export const oauthError = (error, description, status = 400) =>
  json({ error, error_description: description }, status, { "x-ads-oauth-error": error });

export const methodError = (allow) =>
  new Response("Method not allowed", { status: 405, headers: { ...responseHeaders, allow } });
