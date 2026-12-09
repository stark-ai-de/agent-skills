import Ajv2020 from "ajv/dist/2020.js";

const ajv = new Ajv2020();
const ajvMapping = ajv.compile({ type: "object" });
export const isString = ajv.compile({ type: "string" });
const description = ajv.compile({ type: "string", pattern: "\\S", maxLength: 1024 });
const compatibility = ajv.compile({ type: "string", pattern: "\\S", maxLength: 500 });
const optionalField = ajv.compile({ type: "string", pattern: "\\S" });

const pointer = (key) => String(key).replaceAll("~", "~0").replaceAll("/", "~1");
export const issue = (code, path, message) => ({ code, path, message });
export const mapping = (value) => ajvMapping(value);

const normalizedSkillName = function normalizedSkillName(value) {
  if (!isString(value)) {
    return null;
  }

  const normalized = value.normalize("NFKC");
  const { length } = [...normalized];

  return length >= 1 &&
    length <= 64 &&
    normalized === normalized.toLowerCase() &&
    /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u.test(normalized)
    ? normalized
    : null;
};

const checkIdentity = (value, directory_name, issues) => {
  const name = normalizedSkillName(value.name);
  const directory = normalizedSkillName(directory_name);

  if (name === null) {
    issues.push(
      issue(
        "skill.name",
        "/name",
        "Use 1–64 NFKC-normalized lowercase Unicode letters or numbers with single separating hyphens.",
      ),
    );
  }

  if (directory === null) {
    issues.push(
      issue(
        "skill.directory",
        "/directory_name",
        "Provide one valid skill directory name, not a path.",
      ),
    );
  }

  if (name !== null && directory !== null && name !== directory) {
    issues.push(
      issue(
        "skill.directory_mismatch",
        "/name",
        "Skill name must equal its directory name after NFKC normalization.",
      ),
    );
  }

  if (!description(value.description)) {
    issues.push(
      issue(
        "skill.description",
        "/description",
        "Description must be a non-empty string of at most 1024 characters.",
      ),
    );
  }
};

const checkFields = (value, issues) => {
  for (const key of ["license", "compatibility", "allowed-tools"]) {
    const validate = key === "compatibility" ? compatibility : optionalField;

    if (Object.hasOwn(value, key) && !validate(value[key])) {
      issues.push(
        issue(
          "skill.field",
          `/${key}`,
          key === "compatibility"
            ? "Compatibility must be a non-empty string of at most 500 characters."
            : "Optional field must be a non-empty string.",
        ),
      );
    }
  }
};

const checkMetadata = (value, issues) => {
  if (!Object.hasOwn(value, "metadata")) {
    return;
  }

  if (!mapping(value.metadata)) {
    issues.push(
      issue("skill.metadata", "/metadata", "Metadata must map string keys to string values."),
    );

    return;
  }

  for (const [key, child] of Object.entries(value.metadata)) {
    if (!isString(child)) {
      issues.push(
        issue(
          "skill.metadata_value",
          `/metadata/${pointer(key)}`,
          "Metadata values must be strings.",
        ),
      );
    }
  }
};

export const frontmatterIssues = (value, directory) => {
  const issues = [];
  checkIdentity(value, directory, issues);
  checkFields(value, issues);
  checkMetadata(value, issues);

  return issues;
};
