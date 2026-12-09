import { pluginMarketplaceSource } from "./plugin-listing";

const STARK_AI_MARK = "stark AI";
const STARK_AI_HAIR_SPACE = "\u200A";
const STARK_AI_NAME = STARK_AI_MARK;
const SITE_TITLE = "Agent Skills by stark AI";

const SITE_DESCRIPTION =
  "Browse and install Agent Skills and the harness-first stark AI Developer toolkit for Codex, Claude Code, Cursor, diagrams, and repository workflows.";

const PUBLIC_SKILLS_DESCRIPTION =
  "Browse and install promoted Agent Skills for Codex, Claude Code, Cursor, diagrams, and repository workflows. Each page includes source, version, and install commands.";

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
const LOOPLATCH_URL = "https://loop-latch-opal.vercel.app/";
const LOOPLATCH_LOGO_PATH = "/looplatch-logo.svg";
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

const DEFAULT_OG_IMAGE_PATH = "/og-image.png";
const DEFAULT_OG_IMAGE_WIDTH = 1200;
const DEFAULT_OG_IMAGE_HEIGHT = 630;

const SEO_KEYWORDS = [
  "Agent Skills",
  "Codex",
  "OpenAI Codex",
  "Claude Code",
  "Cursor",
  "AI agents",
  "developer tools",
  "harness-first",
  "draw.io diagrams",
  "repository maintenance",
  "skill catalog",
];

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
  LOOPLATCH_URL,
  LOOPLATCH_LOGO_PATH,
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
  DEFAULT_OG_IMAGE_PATH,
  DEFAULT_OG_IMAGE_WIDTH,
  DEFAULT_OG_IMAGE_HEIGHT,
  SEO_KEYWORDS,
};
