import { spawnSync } from "node:child_process";

export const protectedVercelRequest =
  (deploymentUrl) =>
  async (input, init = {}) => {
    const url = new URL(input);
    if (url.origin !== deploymentUrl) throw new Error("Unexpected protected Vercel origin");
    const args = [
      "curl",
      url.pathname + url.search,
      "--deployment",
      deploymentUrl,
      "--scope",
      "servrox-solutions",
    ];
    if (process.env.VERCEL_TOKEN) args.push("--token", process.env.VERCEL_TOKEN);
    args.push(
      "--",
      "--silent",
      "--show-error",
      "--max-time",
      "20",
      "--request",
      init.method ?? "GET",
    );
    for (const [name, value] of new Headers(init.headers))
      args.push("--header", `${name}: ${value}`);
    if (init.body != null) args.push("--data-binary", "@-");
    args.push("--write-out", "\n%{http_code}\n%{content_type}");

    const result = spawnSync("vercel", args, {
      input: init.body ?? undefined,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      timeout: 25_000,
    });
    const metadata = result.stdout?.match(/\n([1-5]\d\d)\n([^\n]*)\s*$/u);
    if (!metadata || result.status !== 0 || result.error) {
      throw new Error("Protected Vercel request failed");
    }

    const status = Number(metadata[1]);
    return new Response(
      [204, 205, 304].includes(status) ? null : result.stdout.slice(0, metadata.index),
      { status, headers: metadata[2] ? { "content-type": metadata[2] } : undefined },
    );
  };
