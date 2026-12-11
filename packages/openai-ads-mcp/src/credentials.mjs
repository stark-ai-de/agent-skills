import { createHash } from "node:crypto";
import { textResponse } from "./http-utils.mjs";
import { downloadPage, submitDownload } from "./credential-download.mjs";

const rateLimited = async (request, id, store) => {
  if (!(await store.allowRate("credential-download:global", 10_000, 600_000))) {
    return true;
  }

  const key = createHash("sha256")
    .update(`${request.headers.get("x-ads-client-address") || "local"}:${id}`)
    .digest("hex");

  return !(await store.allowRate(`credential-download:${key}`, 10, 600_000));
};

export const createCredentialService = ({ config, store, auth, now = Date.now }) => {
  const limited = (request, id) => rateLimited(request, id, store);

  const createHandoff = async function createHandoff({ principal, operation, value }) {
    const result = await store.createSecretHandoff({
      grantId: principal.grantId,
      operation,
      value,
      ttlMs: 600_000,
    });

    return { url: `${config.publicOrigin}/credentials/${result.id}`, expiresAt: result.expiresAt };
  };

  const handle = async function handle(request) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith("/credentials/")) {
      return null;
    }

    if (url.origin !== config.publicOrigin) {
      return textResponse("Invalid origin.", 400);
    }

    const id = url.pathname.slice("/credentials/".length);

    if (!/^[A-Za-z0-9_-]{32,128}$/u.test(id) || url.search) {
      return textResponse("This download is unavailable.", 410);
    }

    const metadata = await store.getSecretHandoff(id);

    if (!metadata || metadata.expiresAt <= now()) {
      return textResponse("This download expired, was revoked, or was already used.", 410);
    }

    if (request.method === "GET") {
      return downloadPage(request, { url, id, metadata }, { auth, cookie });
    }

    return submitDownload(
      request,
      { id, metadata },
      { config, store, auth, cookie, cookieName, limited },
    );
  };

  const secure = new URL(config.publicOrigin).protocol === "https:";

  const cookieName = (id) =>
    `${secure ? "__Host-" : ""}stark_ads_download_${createHash("sha256").update(id).digest("hex").slice(0, 16)}`;

  const cookie = (id, value, age = 600) =>
    `${cookieName(id)}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? "; Secure" : ""}`;

  return { createHandoff, handle };
};
