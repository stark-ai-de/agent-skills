import type { CatalogSkill } from "./skill-catalog-types";
import { absoluteSiteUrl, toSeoDescription } from "./site";
import { siteContent } from "./site-content";
import { socialCardForPath } from "./social-cards.mjs";
import { ORGANIZATION_ID, WEBSITE_ID } from "./seo-identities";
import { skillPageTitle } from "./seo";
import type { JsonLdNode } from "./seo";

const { GITHUB_REPO_URL, LICENSE_URL } = siteContent;

export const skillListStructuredData = function skillListStructuredData(
  skills: CatalogSkill[],
  canonicalUrl: string,
): JsonLdNode {
  return {
    "@type": "ItemList",
    "@id": `${canonicalUrl}#skills`,
    name: "Agent Skills",
    numberOfItems: skills.length,
    itemListElement: skills.map((skill, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: skill.name,
      url: absoluteSiteUrl(
        skill.kind === "public" ? `/skills/${skill.name}/` : `/incubator/${skill.name}/`,
      ),
    })),
  };
};

export const skillStructuredData = function skillStructuredData(
  skill: CatalogSkill,
  canonicalUrl: string,
): JsonLdNode {
  const title = skillPageTitle(skill);

  return {
    "@type": "TechArticle",
    "@id": `${canonicalUrl}#article`,
    headline: title,
    name: title,
    description: toSeoDescription(skill.summary),
    url: canonicalUrl,
    image: absoluteSiteUrl(socialCardForPath("/").path),
    inLanguage: "en-US",
    keywords: [skill.name, skill.categoryLabel].join(", "),
    articleSection: skill.categoryLabel,
    datePublished: skill.publishedAt,
    dateModified: skill.modifiedAt,
    isAccessibleForFree: true,
    license: LICENSE_URL,
    author: {
      "@id": ORGANIZATION_ID,
    },
    publisher: {
      "@id": ORGANIZATION_ID,
    },
    isPartOf: {
      "@id": WEBSITE_ID,
    },
    mainEntityOfPage: {
      "@id": `${canonicalUrl}#webpage`,
    },
    mainEntity: {
      "@type": "SoftwareSourceCode",
      name: skill.title,
      description: toSeoDescription(skill.summary),
      codeRepository: GITHUB_REPO_URL,
      codeSampleType: "full",
      programmingLanguage: "Markdown",
      runtimePlatform: "Agent Skills",
      license: skill.license,
      version: skill.version,
      url: skill.sourceUrl,
      datePublished: skill.publishedAt,
      dateModified: skill.modifiedAt,
    },
  };
};
