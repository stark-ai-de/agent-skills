import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { PLUGIN_SOURCE_SCHEMA_PATH } from "./release-descriptor-paths.mjs";

const formatAjvErrors = function formatAjvErrors(errors = []) {
  return errors.map((error) => {
    const location = error.instancePath || "/";

    return `${location} ${error.message}`;
  });
};

export const readJson = function readJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch (error) {
    throw new Error(`${filePath}: ${error.message}`, { cause: error });
  }
};

const readSchema = function readSchema(root) {
  const schemaPath = path.join(root, PLUGIN_SOURCE_SCHEMA_PATH);

  return readJson(schemaPath);
};

const buildValidator = function buildValidator(root) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });

  return ajv.compile(readSchema(root));
};

export const checkBundleSchema = (resolvedRoot, source, relativeBundleFile, errors) => {
  let validSchema = false;

  try {
    const validate = buildValidator(resolvedRoot);
    validSchema = validate(source);

    if (!validSchema) {
      errors.push(
        ...formatAjvErrors(validate.errors).map((error) => `${relativeBundleFile}: ${error}`),
      );
    }
  } catch (error) {
    errors.push(`plugin source schema: ${error.message}`);
  }

  return validSchema;
};
