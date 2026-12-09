import { asString } from "./openai-directory-skill-records.mjs";

export const EXPECTED_CATEGORY_INSTALLATION_POLICY = "AVAILABLE";

export const catalogCardFromEntry = function catalogCardFromEntry(entry) {
  return {
    id: asString(entry?.id),
    displayName: asString(entry?.display_name),
    status: asString(entry?.status),
    installationPolicy: asString(entry?.installation_policy),
  };
};

export const sanitizeCatalogCard = function sanitizeCatalogCard(card) {
  return card
    ? {
        id: card.id,
        displayName: card.displayName,
        status: card.status,
        installationPolicy: card.installationPolicy,
      }
    : null;
};

export const compareCategoryCatalog = function compareCategoryCatalog({
  expectedPluginId,
  expectedDisplayName,
  catalogCard,
  categorySlug,
  pagesScanned,
}) {
  const errors = [];

  if (!catalogCard) {
    errors.push(
      `[DIR-002] plugin ${JSON.stringify(expectedPluginId)} was not found in category ${JSON.stringify(categorySlug)} after ${pagesScanned} catalog page(s)`,
    );

    return errors;
  }

  if (catalogCard.id !== expectedPluginId) {
    errors.push(
      `[DIR-002] catalog id ${JSON.stringify(catalogCard.id)} does not match listing plugin id ${JSON.stringify(expectedPluginId)}`,
    );
  }

  if (catalogCard.status !== "ENABLED") {
    errors.push(
      `[DIR-002] catalog status is ${JSON.stringify(catalogCard.status)}, expected ENABLED`,
    );
  }

  if (catalogCard.displayName !== expectedDisplayName) {
    errors.push(
      `[DIR-002] displayName mismatch: repository ${JSON.stringify(expectedDisplayName)} vs catalog ${JSON.stringify(catalogCard.displayName)}`,
    );
  }

  if (catalogCard.installationPolicy !== EXPECTED_CATEGORY_INSTALLATION_POLICY) {
    errors.push(
      `[DIR-002] installationPolicy mismatch: expected ${JSON.stringify(EXPECTED_CATEGORY_INSTALLATION_POLICY)} vs catalog ${JSON.stringify(catalogCard.installationPolicy)}`,
    );
  }

  return errors;
};
