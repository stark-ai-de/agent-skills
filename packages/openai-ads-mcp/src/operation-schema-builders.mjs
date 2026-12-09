export const identifier = {
  type: "string",
  minLength: 1,
  maxLength: 256,
  pattern: "^[A-Za-z0-9][A-Za-z0-9_-]*$",
};

export const idempotency = {
  type: "string",
  minLength: 1,
  maxLength: 255,
  pattern: "^[^\\r\\n]*\\S[^\\r\\n]*$",
};

export const text = (maxLength = 1000) => ({ type: "string", minLength: 1, maxLength });
export const list = (items, maxItems = 1000) => ({ type: "array", items, maxItems });

export const object = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
