# Distribution and verification

[Back to the ecosystem](README.md)

The [catalog](../../catalog/ecosystem.json) records public project facts and relationships. The build reads the plugin descriptors for membership and listing links, checks skill locations and reports the catalog's locked quality version. Catalog entries marked **Planned** describe design targets. **Integration** identifies a documented workflow without claiming a public directory release.

Use `pnpm run sync:ecosystem` after changing inputs. Review the resulting graph and matrix. Run `pnpm run validate:ecosystem` and `pnpm run validate:site`. Public destinations must pass the reviewed URL allowlist. Check repository visibility and license evidence before adding a URL. An unspecified license gives no implied permission to reuse code.

## Source ownership

- The catalog owns public skill files, their tests and the Focus routing tree. The Reader and Explorer consume that routing policy. The Bionic Reading runtime has an independent version.
- Plugin descriptors own bundle membership and listing links. Use the family registry when present. Earlier revisions use the original descriptors under `plugins/`. Local SSH artifacts come from the [SSH Manager project](https://github.com/stark-ai-de/ssh-manager).
- Service owners verify deployment status and approve product links. Keep operational details, repository mappings for non-public code and reviewer information out of this catalog.

The [repository decisions](../adrs.md) govern current ownership and hosting. Planned connections on the map do not change those decisions. The graph check compares every input, consumer, arrow direction and relationship label with the catalog.

## Independent releases

The intended consumer flow pins the skill name, version, source path, commit and SHA-256 of a reviewed archive. Check the digest, allowed paths and skill metadata before packaging. Include relative references, notices and licenses. Reject missing or changed artifacts. Retain the previous pin for rollback.

Consumers check for updates and open their own review requests. The catalog requires no write permission in product repositories. A plugin build, a service deployment and a directory approval each need separate evidence.

The [preview site](https://github.com/stark-ai-de/agent-skills-preview) is built for a requested pull request revision. A preview is independent of the public catalog release.
