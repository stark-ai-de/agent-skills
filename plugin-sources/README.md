# Plugin source homes

- [stark AI Developer](stark-ai-developer/README.md), including Developer Tools and local distributions
- [stark AI Focus](stark-ai-focus/README.md)
- [Ads API by stark AI](stark-ai-ads/README.md)

The [registry](registry.json) points to each editable descriptor. Product guides and original product artwork live beside their descriptor and schema. [Generated distributions](../plugins/README.md) use the selected inputs. The portable marketplace still installs `plugins/stark-ai-developer/`.

## Shared canonical owners

| Owner                                                                                                            | Consumers and editing rule                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Public skills](../skills/README.md)                                                                             | Standalone distributions and selected plugin profiles. Change canonical instructions and metadata here.                                            |
| [Candidate skills](../incubator/skills/)                                                                         | Product-qualified candidate builds. Promotion follows public admission rules.                                                                      |
| [Skill runtime projection map](../scripts/lib/skill-runtime-projections.mjs)                                     | Canonical shared helper paths and deterministic consumer copies. Edit the named owner, then sync.                                                  |
| [Listing identity](../scripts/lib/listing-identity.mjs) and [product catalog](../scripts/lib/plugin-catalog.mjs) | Shared identity, selection and presentation inputs for tooling and Astro.                                                                          |
| [Package owners](../docs/services.md)                                                                            | Metadata MCP, Focus MCP and Explorer, Bionic Reading and Ads MCP. Shared brand logos remain in [site/public/](../site/public/).                    |
| [Plugin tools](../scripts/plugin/)                                                                               | Validators and generators for the selected targets.                                                                                                |
| [OpenAI listing and dated evidence](../docs/listing/openai/)                                                     | Policy, listing and handoff records at stable URLs.                                                                                                |
| [SSH producer pin](../vendor/ssh-manager/runtime/)                                                               | Reviewed upstream artifact consumed by local Developer distributions. Source belongs to [SSH Manager](https://github.com/stark-ai-de/ssh-manager). |
| [Publishing](../docs/publishing.md)                                                                              | Protected release and publication procedures for maintainers.                                                                                      |
