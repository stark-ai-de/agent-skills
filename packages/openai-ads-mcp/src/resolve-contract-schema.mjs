import snapshot from "../references/advertiser-contract.json" with { type: "json" };

const schemaLimits = new Map([
  ["integer", ["maximum", Number.MAX_SAFE_INTEGER]],
  ["string", ["maxLength", 65_536]],
  ["array", ["maxItems", 5000]],
]);

const applyDefaults = (schema) => {
  if (schema.type === "object" && schema.properties) {
    schema.additionalProperties = false;
  }

  const limit = schemaLimits.get(schema.type);

  if (limit) {
    const [key, maximum] = limit;

    if (schema[key] === undefined) {
      schema[key] = maximum;
    }
  }

  return schema;
};

const pinnedSchema = (reference) => {
  const name = reference.split("/").at(-1);
  const schema = snapshot.schemas[name];

  if (!schema) {
    throw new Error(`Unknown pinned schema: ${name}`);
  }

  return schema;
};

export const resolveContractSchema = (schema) => {
  if (Array.isArray(schema)) {
    return schema.map(resolveContractSchema);
  }

  if (schema === null || Object(schema) !== schema) {
    return schema;
  }

  if (schema.$ref) {
    return resolveContractSchema(pinnedSchema(schema.$ref));
  }

  const resolved = Object.fromEntries(
    Object.entries(schema).map(([key, value]) => [key, resolveContractSchema(value)]),
  );

  return applyDefaults(resolved);
};
