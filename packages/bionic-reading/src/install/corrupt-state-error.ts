export class CorruptStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CorruptStateError";
  }
}
