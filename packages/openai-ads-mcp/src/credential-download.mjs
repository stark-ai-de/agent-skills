import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  browserFormSecurityHeaders,
  escapeHtml,
  HttpError,
  securityHeaders,
  textResponse,
} from "./http-utils.mjs";
import { readBoundedBody } from "./http-body.mjs";

const cookieValue = function cookieValue(request, name) {
  const values = (request.headers.get("cookie") || "")
    .split(";")
    .map((value) => value.trim())
    .filter((value) => value.startsWith(`${name}=`));

  return values.length === 1 ? values[0].slice(name.length + 1) : "";
};

const equalTokens = function equalTokens(left, right) {
  const first = Buffer.from(left);
  const second = Buffer.from(right);

  return first.length >= 32 && first.length === second.length && timingSafeEqual(first, second);
};

export const downloadPage = async (request, { url, id, metadata }, { auth, cookie }) => {
  const csrf = randomBytes(32).toString("base64url");
  const signedIn = await auth.hasBrowserGrant(request, metadata.grantId);
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Secure credential download · Ads API by stark AI</title><style>body{font:16px/1.6 system-ui,sans-serif;background:#f5f7fb;color:#172132;margin:0}main{max-width:560px;margin:8vh auto;padding:32px;background:white;border-radius:16px;box-shadow:0 12px 48px #15213612}h1{font-size:28px;line-height:1.2}label{display:block;font-weight:600;margin-top:24px}input{display:block;box-sizing:border-box;width:100%;padding:12px;margin:8px 0 20px;border:1px solid #9aa6bb;border-radius:6px}button{padding:12px 20px;background:#174cce;color:white;border:0;border-radius:6px;font:inherit;cursor:pointer}small{color:#526077}code{overflow-wrap:anywhere}@media(max-width:640px){main{margin:16px;padding:24px}}</style></head><body><main><small>Ads API by stark AI</small><h1>Download your generated credential</h1><p>Created by <code>${escapeHtml(metadata.operation)}</code>. This download is available once and expires at ${escapeHtml(new Date(metadata.expiresAt).toISOString())}.</p><p>Store the file securely. The credential is not included in your ChatGPT conversation.</p><form method="post" action="${escapeHtml(url.pathname)}"><input type="hidden" name="csrf" value="${csrf}"><input type="hidden" name="action" value="download">${signedIn ? "<p>Your browser is connected to the account that created this credential.</p>" : '<label for="api-key">Confirm your Advertiser API key</label><input id="api-key" name="api_key" type="password" required autocomplete="off" maxlength="4096"><p><small>Use the same Ads Manager key you used to connect this account. The download link alone does not grant access.</small></p>'}<button type="submit">Download once</button></form></main></body></html>`;

  return new Response(html, {
    headers: {
      ...browserFormSecurityHeaders,
      "content-type": "text/html; charset=utf-8",
      "set-cookie": cookie(id, csrf),
    },
  });
};

const invalidPost = (request, publicOrigin) => {
  if (request.method !== "POST") {
    return textResponse("Method not allowed.", 405, { allow: "GET, POST" });
  }

  if (
    request.headers.get("origin") !== publicOrigin ||
    request.headers.get("sec-fetch-site") === "cross-site"
  ) {
    return textResponse("The download must be submitted from its original page.", 403);
  }

  if (
    request.headers.get("content-type")?.split(";")[0].trim() !==
    "application/x-www-form-urlencoded"
  ) {
    return textResponse("Submit the download form.", 415);
  }

  return null;
};

const validFields = (fields, request, name) =>
  fields.getAll("csrf").length === 1 &&
  fields.getAll("action").length === 1 &&
  fields.getAll("api_key").length <= 1 &&
  fields.get("action") === "download" &&
  equalTokens(fields.get("csrf") || "", cookieValue(request, name));

const verifiedDownload = async (request, grantId, key, { auth, store }) => {
  if (await auth.hasBrowserGrant(request, grantId)) {
    return true;
  }

  return key.length <= 4096 && (await store.matchesGrantKey(grantId, key));
};

const secretResponse = (value, cookie, id) =>
  value === null || value === undefined
    ? textResponse("This download is no longer available.", 410)
    : new Response(JSON.stringify(value, null, 2), {
        headers: {
          ...securityHeaders,
          "content-type": "application/json; charset=utf-8",
          "content-disposition": 'attachment; filename="stark-ai-ads-credential.json"',
          "set-cookie": cookie(id, "", 0),
        },
      });

export const submitDownload = async (
  request,
  { id, metadata },
  { config, store, auth, cookie, cookieName, limited },
) => {
  const invalid = invalidPost(request, config.publicOrigin);

  if (invalid) {
    return invalid;
  }

  if (await limited(request, id)) {
    return textResponse("Too many attempts. Try again later.", 429, { "retry-after": "600" });
  }

  try {
    const fields = new URLSearchParams(await readBoundedBody(request, 16_384));

    if (!validFields(fields, request, cookieName(id))) {
      return textResponse("Reload the download page and try again.", 403);
    }

    if (
      !(await verifiedDownload(request, metadata.grantId, fields.get("api_key") || "", {
        auth,
        store,
      }))
    ) {
      return textResponse(
        "The account could not be verified. Enter the Advertiser API key used for this connection.",
        401,
      );
    }

    const value = await store.consumeSecretHandoff(id, metadata.grantId);

    return secretResponse(value, cookie, id);
  } catch (error) {
    if (error instanceof HttpError) {
      return textResponse(error.message, error.status);
    }

    return textResponse("Unable to download this credential.", 500);
  }
};
