import { spawnSync } from "node:child_process";

const curlArguments = (url, deploymentUrl, init) => {
  const args = [
    "curl",
    url.pathname + url.search,
    "--deployment",
    deploymentUrl,
    "--scope",
    "servrox-solutions",
  ];

  if (process.env.VERCEL_TOKEN) {
    args.push("--token", process.env.VERCEL_TOKEN);
  }

  args.push(
    "--",
    "--silent",
    "--show-error",
    "--max-time",
    "20",
    "--request",
    init.method ?? "GET",
  );

  for (const [name, value] of new Headers(init.headers)) {
    args.push("--header", `${name}: ${value}`);
  }

  if (init.body !== undefined && init.body !== null) {
    args.push("--data-binary", "@-");
  }

  return [...args, "--write-out", "\n%{http_code}\n%{content_type}"];
};

const asResponse = (result) => {
  const metadata = result.stdout?.match(/\n(?<code>[1-5]\d\d)\n(?<type>[^\n]*)\s*$/u);

  if (!metadata?.groups || result.status !== 0 || result.error) {
    throw new Error("Protected Vercel request failed");
  }

  const status = Number(metadata.groups.code);
  const body = [204, 205, 304].includes(status) ? null : result.stdout.slice(0, metadata.index);

  return new Response(body, {
    status,
    headers: metadata.groups.type ? { "content-type": metadata.groups.type } : undefined,
  });
};

export const protectedVercelRequest =
  (deploymentUrl) =>
  (input, init = {}) => {
    const url = new URL(input);

    if (url.origin !== deploymentUrl) {
      return Promise.reject(new Error("Unexpected protected Vercel origin"));
    }

    const result = spawnSync("vercel", curlArguments(url, deploymentUrl, init), {
      input: init.body ?? undefined,
      encoding: "utf-8",
      maxBuffer: 8 * 1024 * 1024,
      timeout: 25_000,
    });

    return Promise.resolve(asResponse(result));
  };
