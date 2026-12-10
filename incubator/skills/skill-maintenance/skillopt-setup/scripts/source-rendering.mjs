export const renderSourceText = (text, sourceSpec) => {
  const replacements =
    sourceSpec && !Array.isArray(sourceSpec) ? sourceSpec.replacements || {} : {};

  let result = text;

  for (const [from, to] of Object.entries(replacements)) {
    result = result.replaceAll(from, String(to));
  }

  return result;
};
