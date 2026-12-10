import Ajv2020 from "ajv/dist/2020.js";

const ajv = new Ajv2020();
export const isString = ajv.compile({ type: "string" });
export const isBoolean = ajv.compile({ type: "boolean" });
export const isObject = ajv.compile({ anyOf: [{ type: "object" }, { type: "array" }] });

/** @type {(condition: boolean, message: string) => asserts condition} */
export const requireEvidence = (condition, message) => {
  if (!condition) {
    throw new Error(`Jev Luna Low Dev9 evidence: ${message}`);
  }
};
