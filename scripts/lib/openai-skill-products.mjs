export const validSkillProducts = (products, required) => {
  if (products === undefined) {
    return !required;
  }

  return (
    Array.isArray(products) &&
    products.length > 0 &&
    products.every((product) => ["CHAT", "CODEX"].includes(product)) &&
    new Set(products).size === products.length
  );
};
