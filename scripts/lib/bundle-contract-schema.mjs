import { readJsonFile as readJson } from "./json-file.mjs";
import { formatAjvErrors } from "./ajv-errors.mjs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { PLUGIN_SOURCE_SCHEMA_PATH } from "./release-descriptor-paths.mjs";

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
