export interface GuideSectionReference {
  guidePath: string;
  sectionId: string;
}

interface InstallRoute {
  id: string;
  family: string;
  host: string;
  installationKind: "directory" | "portable-marketplace" | "native-archive";
  scopes: string[];
  prerequisiteRefs: string[];
  guide: GuideSectionReference;
  commands?: string[];
}

interface CatalogProduct {
  family: string;
  pluginId: string;
  displayName: string;
  version: string;
  shortDescription: string;
  description: string;
  transport: string;
  profile?: string;
  listingUrl?: string;
  capabilities: string[];
  starters: string[];
  policies: Record<string, string | undefined>;
  runtimeRefs: string[];
  skillRefs: { name: string; source: string; channel: "public" | "candidate" }[];
  routes: InstallRoute[];
  availability: {
    label: string;
    evidenceRefs: string[];
    observedVersion?: string;
  };
}

interface CatalogFamily {
  family: string;
  descriptor: string;
  guidePath: string;
  identities: CatalogProduct[];
}

export function loadPluginCatalog(root: string): CatalogFamily[];
