import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";

export const runVisualAssertionCases = (cases, artifacts, expectFailure) => {
  for (const [assertion, message, stage] of cases) {
    if (stage === "parse") {
      expectFailure(() => parseAssertion(assertion), message);
    } else if (message) {
      expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);
    } else {
      evaluateAssertion(parseAssertion(assertion), artifacts);
    }
  }
};
