import { absoluteSiteUrl, toSeoDescription } from "./site";
import { siteContent } from "./site-content";
import { ORGANIZATION_ID } from "./seo-identities";
import type { JsonLdNode } from "./seo";

const { DEFAULT_OG_IMAGE_PATH } = siteContent;

export const pluginSoftwareStructuredData = function pluginSoftwareStructuredData({
  canonicalUrl,
  chatgptPluginUrl,
  description,
  name,
  version,
}: {
  canonicalUrl: string;
  chatgptPluginUrl: string;
  description: string;
  name: string;
  version: string;
}): JsonLdNode {
  return {
    "@type": "SoftwareApplication",
    "@id": `${canonicalUrl}#software`,
    name,
    description: toSeoDescription(description),
    url: canonicalUrl,
    sameAs: [chatgptPluginUrl],
    image: absoluteSiteUrl(DEFAULT_OG_IMAGE_PATH),
    applicationCategory: "DeveloperApplication",
    operatingSystem: "Cross-platform",
    softwareVersion: version,
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "EUR",
    },
    author: {
      "@id": ORGANIZATION_ID,
    },
    publisher: {
      "@id": ORGANIZATION_ID,
    },
  };
};

export const howToStructuredData = function howToStructuredData({
  canonicalUrl,
  description,
  name,
  steps,
}: {
  canonicalUrl: string;
  description: string;
  name: string;
  steps: { name: string; text: string }[];
}): JsonLdNode {
  return {
    "@type": "HowTo",
    "@id": `${canonicalUrl}#howto`,
    name,
    description: toSeoDescription(description),
    step: steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
};

export const faqStructuredData = function faqStructuredData({
  canonicalUrl,
  items,
}: {
  canonicalUrl: string;
  items: { answer: string; question: string }[];
}): JsonLdNode {
  return {
    "@type": "FAQPage",
    "@id": `${canonicalUrl}#faq`,
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
};
