import { handler } from "../../packages/skill-metadata-mcp/dist/http.mjs";

export default {
  fetch(request) {
    const url = new URL(request.url);
    url.pathname = "/health";

    return handler(new Request(url, request));
  },
};
