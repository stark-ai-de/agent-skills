import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>stark AI Focus MCP</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:42rem;margin:10vh auto;padding:1.5rem;color:#17151f;background:#faf9ff}a{color:#5141b8}:focus-visible{outline:3px solid #6d5bd0;outline-offset:3px}</style></head>
<body><main><h1>stark AI Focus MCP</h1><p>Remote, read-only formatting service for the Focus Reader.</p><p><a href="/explorer/">Focus Explorer</a></p><p><a href="/readyz">Service readiness</a></p></main></body></html>\n`;

await mkdir(path.resolve(root, "public"), { recursive: true });

await writeFile(path.resolve(root, "public/index.html"), html);

const explorer = path.resolve(root, "public/explorer");

await rm(explorer, { recursive: true, force: true });

await cp(path.resolve(root, "../focus-explorer/dist"), explorer, { recursive: true });
