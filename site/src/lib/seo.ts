import type { CatalogSkill } from "./skill-catalog-types";
import { ORGANIZATION_ID, WEBSITE_ID } from "./seo-identities";
import { absoluteSiteUrl, toSeoDescription } from "./site";
import { siteContent } from "./site-content";
import { socialCardForPath } from "./social-cards.mjs";

const {
  GITHUB_ORG_URL,
  PUBLISHER_COUNTRY_CODE,
  PUBLISHER_LEGAL_NAME_FULL,
  PUBLISHER_LOCALITY,
  PUBLISHER_POSTAL_CODE,
  PUBLISHER_STREET,
  PUBLISHER_VAT_ID,
  SITE_DESCRIPTION,
  SITE_TITLE,
  STARK_AI_NAME,
  SUPPORT_EMAIL,
} = siteContent;

type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue | undefined };

export interface JsonLdNode {
  [key: string]: JsonValue | undefined;
}

export const skillPageTitle = function skillPageTitle(skill: CatalogSkill): string {
  return skill.kind === "incubator"
    ? `${skill.title} Incubator Skill`
    : `${skill.title} Agent Skill`;
};

export const baseStructuredData = function baseStructuredData(
  description = SITE_DESCRIPTION,
): JsonLdNode[] {
  return [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: STARK_AI_NAME,
      legalName: PUBLISHER_LEGAL_NAME_FULL,
      url: "https://stark-ai.de/",
      email: SUPPORT_EMAIL,
      vatID: PUBLISHER_VAT_ID,
      address: {
        "@type": "PostalAddress",
        streetAddress: PUBLISHER_STREET,
        postalCode: PUBLISHER_POSTAL_CODE,
        addressLocality: PUBLISHER_LOCALITY,
        addressCountry: PUBLISHER_COUNTRY_CODE,
      },
      logo: {
        "@type": "ImageObject",
        url: absoluteSiteUrl("/logo-alternative.png"),
        width: 2048,
        height: 2048,
      },
      sameAs: ["https://www.linkedin.com/company/starkai-tech/", GITHUB_ORG_URL],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: SUPPORT_EMAIL,
        url: absoluteSiteUrl("/support/"),
      },
    },
    {
      "@type": "WebSite",
      "@id": WEBSITE_ID,
      name: SITE_TITLE,
      description: toSeoDescription(description),
      url: absoluteSiteUrl("/"),
      image: absoluteSiteUrl(socialCardForPath("/").path),
      inLanguage: "en-US",
      publisher: {
        "@id": ORGANIZATION_ID,
      },
    },
  ];
};

export const webPageStructuredData = function webPageStructuredData({
  canonicalUrl,
  dateModified,
  datePublished,
  description,
  language = "en-US",
  mainEntityId,
  title,
  type = "WebPage",
}: {
  canonicalUrl: string;
  dateModified?: string;
  datePublished?: string;
  description: string;
  language?: "en-US" | "de-DE";
  mainEntityId?: string;
  title: string;
  type?: "WebPage" | "CollectionPage";
}): JsonLdNode {
  return {
    "@type": type,
    "@id": `${canonicalUrl}#webpage`,
    name: title,
    headline: title,
    description: toSeoDescription(description),
    url: canonicalUrl,
    image: absoluteSiteUrl(socialCardForPath(new URL(canonicalUrl).pathname).path),
    inLanguage: language,
    isPartOf: {
      "@id": WEBSITE_ID,
    },
    datePublished: datePublished === "" ? undefined : datePublished,
    dateModified: dateModified === "" ? undefined : dateModified,
    ...(mainEntityId !== undefined &&
      mainEntityId !== "" && { mainEntity: { "@id": mainEntityId } }),
    publisher: {
      "@id": ORGANIZATION_ID,
    },
  };
};

export const breadcrumbStructuredData = function breadcrumbStructuredData(
  items: { name: string; url: string }[],
): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
};
