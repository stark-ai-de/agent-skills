import { hostEntries, installHosts } from "../../../scripts/lib/plugin-installation.mjs";
import { standaloneRoutes } from "../../../scripts/lib/standalone-installation.mjs";
import { products } from "./product-catalog";
import { hostPath, productPath } from "./product-routes.mjs";
import type { CatalogSkill } from "./skill-catalog-types";
import { absoluteSiteUrl } from "./site";

interface Installation {
  host: string;
  url: string;
}

export interface DiscoveryEntry {
  id: string;
  kind: "plugin" | "skill";
  name: string;
  summary: string;
  url: string;
  installations: Installation[];
}

const hostLabels = new Map(hostEntries);

export const discoveryCatalog = function discoveryCatalog(
  skills: readonly CatalogSkill[],
): DiscoveryEntry[] {
  return [
    ...products.map((product) => ({
      id: product.pluginId,
      kind: "plugin" as const,
      name: product.displayName,
      summary: product.summary,
      url: absoluteSiteUrl(productPath(product.pluginId)),
      installations: product.routes.map((route) => ({
        host: hostLabels.get(route.host) ?? route.host,
        url: absoluteSiteUrl(`${hostPath(route.host)}#${route.id}`),
      })),
    })),
    ...skills.map((skill) => {
      const url = absoluteSiteUrl(`/skills/${skill.name}/`);

      return {
        id: skill.name,
        kind: "skill" as const,
        name: skill.title,
        summary: skill.summary,
        url,
        installations: skill.supportedInstallHosts.map((host) => {
          const route = standaloneRoutes.find(
            (item) => item.host === host && item.skill === skill.name,
          );

          return {
            host: installHosts[host],
            url: route ? absoluteSiteUrl(`${hostPath(host)}#${route.id}`) : `${url}#install`,
          };
        }),
      };
    }),
  ];
};
