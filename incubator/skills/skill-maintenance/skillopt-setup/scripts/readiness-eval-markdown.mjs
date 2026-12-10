import { bullets, isNoneAssertion } from "./eval-markdown.mjs";

export const visualAssertionBullets = (text) =>
  bullets(text).filter((bullet) => !isNoneAssertion(bullet));
