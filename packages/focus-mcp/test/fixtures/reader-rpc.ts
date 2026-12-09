import assert from "node:assert/strict";
import type { TestContext } from "node:test";

let id = 0;

interface RpcMessage {
  jsonrpc: string;
  id: number;
  method: string;
  params: object;
}

export const rpc = (method: string, params = {}): RpcMessage => {
  id += 1;

  return { jsonrpc: "2.0", id, method, params };
};

export const selected = { markdown: "synthetic-selected-passage" };

export const tool = (
  name: string,
  args: { markdown: string | number; options?: Record<string, string> } = selected,
): RpcMessage => rpc("tools/call", { name, arguments: args });

type Rpc = ReturnType<typeof rpc>;

export const post = async (
  server: string,
  message: Rpc | Rpc[],
): Promise<{
  status: number;
  headers: Headers;
  body: Awaited<ReturnType<Response["json"]>>;
}> => {
  const response = await fetch(new URL("/mcp", server), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
      "x-forwarded-for": "192.0.2.10",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(10_000),
  });

  return { status: response.status, headers: response.headers, body: await response.json() };
};

const checkSchemaDiagnostic = async (server: string, name: string, nested: boolean) => {
  const marker = "private-field-name";
  const field = { [marker.repeat(40)]: "private-field-value" };
  const args = { ...selected, ...(nested ? { options: field } : field) };
  const { status, body } = await post(server, tool(name, args));
  assert.equal(status, 200);
  assert.equal(body.result.isError, true);
  assert.equal(body.result.structuredContent, undefined);
  const [diagnostic] = body.result.content;
  assert.equal(body.result.content.length, 1);
  assert.equal(diagnostic.type, "text");
  assert.ok(diagnostic.text.length <= 256);

  for (const privateInput of [marker, "private-field-value", selected.markdown]) {
    assert.ok(!JSON.stringify(body).includes(privateInput));
  }
};

export const checkSchemaDiagnostics = async (t: TestContext, server: string): Promise<void> => {
  const cases = ["format_text", "open_reader"].flatMap((name) =>
    [false, true].map((nested) => ({ name, nested })),
  );

  await Promise.all(
    cases.map(({ name, nested }) =>
      t.test(`${name} bounds diagnostics for unknown ${nested ? "option" : "input"} fields`, () =>
        checkSchemaDiagnostic(server, name, nested),
      ),
    ),
  );
};
