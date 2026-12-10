import Ajv2020 from "ajv/dist/2020.js";

const validator = new Ajv2020();
const nonblankTextSchema = { type: "string", pattern: "\\S" };
export const validateNonblankText = validator.compile(nonblankTextSchema);

const caseSchema = (required) => ({
  type: "object",
  required,
  properties: Object.fromEntries(required.map((field) => [field, nonblankTextSchema])),
});

const reviewCaseValidators = {
  positive: validator.compile(
    caseSchema(["description", "prompt", "tools_triggered", "expected_behavior"]),
  ),
  negative: validator.compile(caseSchema(["description", "prompt", "expected_behavior"])),
};

export const reviewCaseErrors = (testCases, counts) => {
  const errors = [];

  for (const [kind, validate] of Object.entries(reviewCaseValidators)) {
    const cases = testCases[kind];
    const label = `listing.mcpSubmission.review.test_cases.${kind}`;

    if (!Array.isArray(cases) || cases.length === 0) {
      errors.push(`${label} must be a nonempty array`);
      continue;
    }

    if (cases.length !== counts[kind]) {
      errors.push(`${label} must contain exactly ${counts[kind]} cases for initial MCP review`);
    }

    if (!cases.every((entry) => validate(entry))) {
      errors.push(`${label} contains an invalid case`);
    }
  }

  return errors;
};
