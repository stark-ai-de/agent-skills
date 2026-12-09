import { z } from "zod";
import snapshot from "../references/advertiser-contract.json" with { type: "json" };
import { bulkOperations } from "./bulk-operation-schema.mjs";
import { identifier, idempotency, object } from "./operation-schema-builders.mjs";
import { makeOperation } from "./pinned-operation.mjs";

// Request shapes are pinned to a reviewed public contract, not downloaded at runtime.
// Dedicated guides supply the explicitly listed corrections below.
export const CONTRACT = Object.freeze({
  source: snapshot.source,
  retrieved: snapshot.retrieved,
  sha256: snapshot.sourceSha256,
  guides: [
    "https://developers.openai.com/ads/bulk-api",
    "https://developers.openai.com/ads/product-feeds",
    "https://developers.openai.com/ads/delta-feeds",
    "https://developers.openai.com/ads/api-reference/insights",
    "https://developers.openai.com/ads/custom-audiences",
  ],
});

const additional = [
  {
    name: "ads_submit_bulk_job",
    method: "POST",
    path: "/bulk_mutation_jobs",
    parameters: [],
    inputSchema: object(
      {
        expected_account_id: identifier,
        idempotency_key: idempotency,
        body: object(
          {
            validate_only: { type: "boolean" },
            partial_failure: { type: "boolean" },
            operations: { type: "array", minItems: 1, maxItems: 1000, items: bulkOperations },
          },
          ["validate_only", "partial_failure", "operations"],
        ),
      },
      ["expected_account_id", "idempotency_key", "body"],
    ),
    description:
      "Submit an asynchronous Bulk API job (limited preview; requires account enablement). Set validate_only explicitly: validation still creates a server-side job and needs authorization. partial_failure=false stops later operations, never rolls back prior writes. Validation cannot guarantee target existence or execution success. Use a NEW request idempotency key when switching validation to execution; identical uncertain replays retain their original key. HTTP 202 is acceptance only; inspect job and operation results.",
    readOnly: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "ads_get_bulk_job",
    method: "GET",
    path: "/bulk_mutation_jobs/{job_id}",
    parameters: [],
    inputSchema: object({ expected_account_id: identifier, job_id: identifier }, [
      "expected_account_id",
      "job_id",
    ]),
    description:
      "Read a bulk job. pending/in_progress are not completion; inspect operation failures for completed, partially_failed, or failed jobs.",
    readOnly: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "ads_list_bulk_operations",
    method: "GET",
    path: "/bulk_mutation_jobs/{job_id}/operations",
    parameters: [],
    inputSchema: object(
      {
        expected_account_id: identifier,
        job_id: identifier,
        query: object({ limit: { type: "integer", minimum: 1, maximum: 100 }, after: identifier }),
      },
      ["expected_account_id", "job_id"],
    ),
    description:
      "Read bulk per-operation outcomes. Only paginate when complete=true; while incomplete the API ignores pagination. After completion use the last operation_id as after and follow has_more. Inspect failed/skipped operations individually.",
    readOnly: true,
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: "ads_upload_audience_file",
    method: "POST",
    path: "/uploads",
    parameters: [],
    inputSchema: object(
      {
        expected_account_id: identifier,
        filename: {
          type: "string",
          minLength: 1,
          maxLength: 255,
          pattern: "^[^/\\\\\\r\\n]+\\.(csv|txt)$",
        },
        mimetype: { type: "string", enum: ["text/csv", "text/plain"] },
        content_base64: {
          type: "string",
          minLength: 4,
          maxLength: 2_800_000,
          pattern: "^[A-Za-z0-9+/]*={0,2}$",
        },
      },
      ["expected_account_id", "filename", "mimetype", "content_base64"],
    ),
    description:
      "Upload an explicitly authorized first-party audience CSV/TXT as base64, at most 2 MiB decoded. The MCP request contains customer data; prefer normalized hashes and never send more data than authorized. Larger files require the documented direct upload workflow. Returns file ID, exact bytes, filename and MIME type for audience creation.",
    readOnly: false,
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      idempotentHint: false,
      openWorldHint: true,
    },
  },
];

export const OPERATIONS = Object.freeze(
  [...snapshot.operations.map(makeOperation), ...additional].map((operation) =>
    Object.freeze({
      ...operation,
      scope: operation.readOnly ? "ads:read" : "ads:write",
      schema: z.fromJSONSchema(operation.inputSchema),
    }),
  ),
);

export const OPERATION_BY_NAME = new Map(
  OPERATIONS.map((operation) => [operation.name, operation]),
);
