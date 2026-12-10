export class ExportError extends Error {
  constructor(code, message, category = "validation") {
    super(message);
    this.name = "ExportError";
    this.code = code;
    this.category = category;
  }
}

export const fail = (code, message, category) => {
  throw new ExportError(code, message, category);
};
