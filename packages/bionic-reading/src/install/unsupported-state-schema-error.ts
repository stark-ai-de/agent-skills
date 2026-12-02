export class UnsupportedStateSchemaError extends Error {
  readonly schema: string;

  constructor(schema: string) {
    super(`Unsupported Bionic Reading state schema: ${schema}`);
    this.name = "UnsupportedStateSchemaError";
    this.schema = schema;
  }
}
