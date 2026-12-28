import { pluginMarketplaceSource } from "./plugin-listing";

const STARK_AI_MARK = "stark AI";
const STARK_AI_HAIR_SPACE = "\u200A";
const STARK_AI_NAME = STARK_AI_MARK;
const SITE_TITLE = "Agent Skills by stark AI";

const SITE_DESCRIPTION =
  "Browse open-source agent skills and plugins for coding, focused reading and ads. Compare supported hosts and follow the right installation guide.";

const PUBLIC_SKILLS_DESCRIPTION =
  "Find coding agent skills for code review, architecture, diagrams and project memory. Check host support, source files and install commands.";

const INCUBATOR_SKILLS_DESCRIPTION =
  "Candidate Agent Skills kept outside the public catalog for maintainer review and local testing. They are not promoted install entries.";

const PLUGIN_SEO_DESCRIPTION =
  "Install the harness-first stark AI Developer for Codex and ChatGPT: from a feature idea and code to specs, architecture, diagrams, docs, and agent memory.";

const GITHUB_REPO_SLUG = pluginMarketplaceSource();
const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_SLUG}`;
const GITHUB_ORG_URL = `https://github.com/${GITHUB_REPO_SLUG.split("/")[0]}`;
const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
const GITHUB_SECURITY_POLICY_URL = `${GITHUB_REPO_URL}/security/policy`;
const GITHUB_SECURITY_ADVISORIES_URL = `${GITHUB_REPO_URL}/security/advisories/new`;
const LICENSE_URL = `${GITHUB_REPO_URL}/blob/main/LICENSE`;
const STARK_AI_URL = "https://stark-ai.de/";
const STARK_AI_PRIVACY_URL = "https://stark-ai.de/en/datenschutz";
const FOCUS_PLUGIN_PATH = "/plugins/stark-ai-focus/";
const PLUGIN_PATH = "/plugins/stark-ai-developer/";
const PUBLISHER_LEGAL_NAME = "servrox solutions UG";
const PUBLISHER_LEGAL_NAME_FULL = "servrox solutions UG (haftungsbeschränkt)";
const PUBLISHER_STREET = "Panoramastrasse 26";
const PUBLISHER_POSTAL_CODE = "71296";
const PUBLISHER_LOCALITY = "Heimsheim";
const PUBLISHER_CITY = `${PUBLISHER_POSTAL_CODE} ${PUBLISHER_LOCALITY}`;
const PUBLISHER_COUNTRY = "Germany";
const PUBLISHER_COUNTRY_CODE = "DE";
const PUBLISHER_REPRESENTATIVES = ["Marcel Mayer", "Aaron Röhl"] as const;
const PUBLISHER_REGISTER_COURT = "Local Court Mannheim";
const PUBLISHER_REGISTER_NUMBER = "HRB 755120";
const PUBLISHER_VAT_ID = "DE346416845";
const PUBLISHER_PRIVACY_CONTROLLER = "Aaron Röhl";
const PUBLISHER_WEBSITE = "https://stark-ai.de";
const PUBLISHER_CONSUMER_ARBITRATION = `${PUBLISHER_LEGAL_NAME_FULL} is neither willing nor obligated to participate in dispute resolution proceedings before a consumer arbitration board.`;
const SUPPORT_EMAIL = "dev@stark-ai.de";
const SECURITY_EMAIL = "security@stark-ai.de";
const POLICY_EFFECTIVE_DATE = "19 August 2026";
const LIST_PUBLIC_SKILLS_COMMAND = "npx skills@latest add stark-ai-de/agent-skills --list";

const PUBLIC_POLICY_PAGES = [
  { path: "/imprint/", label: "Imprint" },
  { path: "/privacy/", label: "Privacy" },
  { path: "/terms/", label: "Terms" },
  { path: "/support/", label: "Support" },
  { path: "/security/", label: "Security" },
] as const;

const RELATED_STARK_AI_SITES = [
  {
    label: "Agent Skills at stark AI",
    url: "https://stark-ai.de/en/agent-skills",
    description: "Examples of agent workflows and when to use them.",
  },
  {
    label: "stark AI Academy",
    url: "https://academy.stark-ai.de/en",
    description: "AI training for teams.",
  },
  {
    label: "stark AI Box",
    url: "https://box.stark-ai.de/en",
    description: "A private AI environment for teams.",
  },
] as const;

export const siteContent = {
  STARK_AI_MARK,
  STARK_AI_HAIR_SPACE,
  STARK_AI_NAME,
  SITE_TITLE,
  SITE_DESCRIPTION,
  PUBLIC_SKILLS_DESCRIPTION,
  INCUBATOR_SKILLS_DESCRIPTION,
  PLUGIN_SEO_DESCRIPTION,
  GITHUB_REPO_URL,
  GITHUB_ORG_URL,
  GITHUB_ISSUES_URL,
  GITHUB_SECURITY_POLICY_URL,
  GITHUB_SECURITY_ADVISORIES_URL,
  LICENSE_URL,
  STARK_AI_URL,
  STARK_AI_PRIVACY_URL,
  PLUGIN_PATH,
  FOCUS_PLUGIN_PATH,
  PUBLISHER_LEGAL_NAME,
  PUBLISHER_LEGAL_NAME_FULL,
  PUBLISHER_STREET,
  PUBLISHER_POSTAL_CODE,
  PUBLISHER_LOCALITY,
  PUBLISHER_CITY,
  PUBLISHER_COUNTRY,
  PUBLISHER_COUNTRY_CODE,
  PUBLISHER_REPRESENTATIVES,
  PUBLISHER_REGISTER_COURT,
  PUBLISHER_REGISTER_NUMBER,
  PUBLISHER_VAT_ID,
  PUBLISHER_PRIVACY_CONTROLLER,
  PUBLISHER_WEBSITE,
  PUBLISHER_CONSUMER_ARBITRATION,
  SUPPORT_EMAIL,
  SECURITY_EMAIL,
  POLICY_EFFECTIVE_DATE,
  LIST_PUBLIC_SKILLS_COMMAND,
  PUBLIC_POLICY_PAGES,
  RELATED_STARK_AI_SITES,
};
