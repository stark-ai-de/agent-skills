import type { JsonLdNode } from "./seo";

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
