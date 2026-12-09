import { validateOperationCall } from "./ads-client-contract.mjs";

export const createExecutor =
  (context) =>
  async (operationOrName, input, { credentialSink } = {}) => {
    const { operation, args } = validateOperationCall(
      operationOrName,
      input,
      credentialSink,
      context,
    );

    const { id, currency_code, timezone } = await context.getAccount();
    const account = { id, currency_code, timezone };

    if (operation.name === "ads_get_account") {
      return {
        account,
        data: account,
        outcome: "read",
        verification: { status: "account_verified" },
      };
    }

    const { path, query, body, uploadDetails } = await context.prepareOperation(
      operation,
      args,
      account,
    );

    const result = await context.request(operation.method, path, {
      query,
      body,
      idempotencyKey: args.idempotency_key,
      readOnly: operation.readOnly,
      sensitiveResponse: operation.credential === true,
    });

    return context.finishOperation({
      operation,
      args,
      body,
      uploadDetails,
      result,
      credentialSink,
      account,
    });
  };
