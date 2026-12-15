export const facets = ["category", "host", "collection"] as const;
type Facet = (typeof facets)[number];

export type Choice = Record<Facet, Set<string>>;

export const facetOf = (button: HTMLButtonElement) =>
  facets.find((facet) => facet === button.dataset.filter) ?? "category";

export const readRows = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>("[data-skill]")].map((element) => ({
    element,
    collection: element.dataset.collection,
    category: element.dataset.category ?? "",
    hosts: (element.dataset.hosts ?? "").split(" "),
    text: [
      element.dataset.skill,
      element.dataset.collection?.replaceAll("-", " "),
      element.dataset.category,
      element.querySelector(".row-name")?.textContent,
      element.querySelector(".row-summary")?.textContent,
      element.querySelector(".row-info p")?.textContent,
    ]
      .join(" ")
      .toLowerCase(),
  }));

const matchesHost = (hosts: string[], selected: Choice) =>
  !selected.host.size || hosts.some((id) => selected.host.has(id));

const matchesCategory = (category: string, selected: Choice) =>
  !selected.category.size || selected.category.has(category);

const countHosts = (hosts: string[], count: (id: string) => number, include: boolean) => {
  if (!include) {
    return;
  }

  for (const id of hosts) {
    count(id);
  }
};

export const matchRows = (rows: ReturnType<typeof readRows>, terms: string[], selected: Choice) => {
  const counts = new Map<string, number>();

  const count = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);

  for (const { element, category, collection, hosts, text } of rows) {
    const search = terms.every((term) => text.includes(term));
    const topic = matchesCategory(category, selected);
    const host = matchesHost(hosts, selected);
    const member = !selected.collection.size || selected.collection.has(collection ?? "");
    const passesHost = search && host && member;

    if (collection && search && topic && host) {
      count(collection);
    }

    const visible = passesHost && topic;

    element.hidden = !visible;

    if (visible) {
      count("visible");
    }

    if (passesHost) {
      count(category);
      count("all");
    }

    countHosts(hosts, count, search && topic && member);
  }

  return counts;
};
