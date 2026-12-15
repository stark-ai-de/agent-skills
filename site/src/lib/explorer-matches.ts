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
    commands: element.querySelectorAll<HTMLElement>("[data-install-host]"),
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

const matchesFacet = (value: string | undefined, selected: Set<string>) =>
  !selected.size || selected.has(value ?? "");

type Row = ReturnType<typeof readRows>[number];

// Each facet count ignores its own selection and respects the other two.
const matchFacets = (row: Row, selected: Choice) => {
  const category = matchesFacet(row.category, selected.category);
  const collection = matchesFacet(row.collection, selected.collection);
  const host = row.hosts.some((id) => matchesFacet(id, selected.host));

  return {
    category: host && collection,
    collection: host && category,
    host: collection && category,
    visible: category && host && collection,
  };
};

const countFacets = (
  row: Row,
  matches: ReturnType<typeof matchFacets>,
  count: (id: string) => void,
) => {
  if (matches.category) {
    count(row.category);
    count("all");
  }

  if (matches.collection && row.collection !== undefined) {
    count(row.collection);
  }

  if (matches.host) {
    for (const host of row.hosts) {
      count(host);
    }
  }
};

export const matchRows = (rows: ReturnType<typeof readRows>, terms: string[], selected: Choice) => {
  const counts = new Map<string, number>();

  const count = (id: string) => {
    counts.set(id, (counts.get(id) ?? 0) + 1);
  };

  for (const row of rows) {
    const matches = matchFacets(row, selected);
    const search = terms.every((term) => row.text.includes(term));

    row.element.hidden = !search || !matches.visible;

    if (!search) {
      continue;
    }

    countFacets(row, matches, count);

    if (matches.visible) {
      count("visible");

      for (const command of row.commands) {
        command.hidden = !matchesFacet(command.dataset.installHost, selected.host);
      }
    }
  }

  return counts;
};
