import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>stark AI Focus MCP</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:10vh auto;padding:1.5rem;color:#17151f;background:#faf9ff}a{color:#5141b8}:focus-visible{outline:3px solid #6d5bd0;outline-offset:3px}</style></head>
<body><main><h1>stark AI Focus MCP</h1><p>Remote, read-only formatting service for the Focus Reader.</p><p><a href="/readyz">Service readiness</a></p></main></body></html>\n`;
await mkdir(resolve(root, "public"), { recursive: true });
await writeFile(resolve(root, "public/index.html"), html);
