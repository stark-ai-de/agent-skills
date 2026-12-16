import type { Choice } from "./explorer-matches";
import { facets, facetOf, matchRows, readRows } from "./explorer-matches";

const required = <T extends HTMLElement>(element: T | null) => {
  if (!element) {
    throw new Error("Missing explorer control");
  }

  return element;
};

const getControls = (root: HTMLElement) => ({
  input: required(root.querySelector<HTMLInputElement>("input[type=search]")),
  all: required(root.querySelector<HTMLButtonElement>("[data-all]")),
  reset: required(root.querySelector<HTMLButtonElement>("[data-reset]")),
  status: required(root.querySelector<HTMLElement>("output")),
  empty: required(root.querySelector<HTMLElement>("[data-empty]")),
  filters: [...root.querySelectorAll<HTMLButtonElement>("[data-filter]")],
});

const renderResults = (
  ui: ReturnType<typeof getControls>,
  rows: ReturnType<typeof readRows>,
  selected: Choice,
) => {
  const query = ui.input.value.trim().toLowerCase();
  const counts = matchRows(rows, query.split(/\s+/u), selected);
  const total = counts.get("visible") ?? 0;

  const updateButton = (button: HTMLButtonElement, active: boolean, key: string) => {
    button.setAttribute("aria-pressed", String(active));
    required(button.querySelector<HTMLElement>("small")).textContent = String(counts.get(key) ?? 0);
  };

  for (const button of ui.filters) {
    updateButton(button, selected[facetOf(button)].has(button.value), button.value);
  }

  updateButton(ui.all, !selected.category.size, "all");
  ui.status.textContent = `${total} ${total === 1 ? "result" : "results"}`;
  ui.empty.hidden = total !== 0;
  ui.reset.hidden = !query && facets.every((facet) => !selected[facet].size);
};

const syncAddress = (query: string, selected: Choice, push: boolean) => {
  const url = new URL(location.href);
  const params = url.searchParams;

  for (const facet of facets) {
    params.delete(facet);

    for (const value of selected[facet]) {
      params.append(facet, value);
    }
  }

  if (query) {
    params.set("q", query);
  } else {
    params.delete("q");
  }

  if (url.href !== location.href) {
    history[push ? "pushState" : "replaceState"](history.state, "", url);
  }
};

const canFocusSearch = (event: KeyboardEvent) => {
  const { target } = event;

  return (
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.isComposing &&
    target instanceof HTMLElement &&
    !target.isContentEditable &&
    !target.matches("input,textarea,select")
  );
};

const bindSearch = (input: HTMLInputElement, commit: (push: boolean) => void) => {
  input.addEventListener("input", () => {
    commit(false);
  });
  document.addEventListener("keydown", (event) => {
    const { target } = event;

    if (event.key === "Escape" && target === input) {
      event.preventDefault();
      input.value = "";
      commit(false);
    }

    if (event.key !== "/" || !canFocusSearch(event)) {
      return;
    }

    event.preventDefault();
    input.focus();
  });
};

const bindFilters = (
  ui: ReturnType<typeof getControls>,
  selected: Choice,
  commit: (push: boolean) => void,
) => {
  for (const button of ui.filters) {
    button.addEventListener("click", () => {
      const group = selected[facetOf(button)];

      if (!group.delete(button.value)) {
        group.add(button.value);
      }

      commit(true);
    });
  }

  ui.all.addEventListener("click", () => {
    selected.category.clear();
    commit(true);
  });
  ui.reset.addEventListener("click", () => {
    for (const facet of facets) {
      selected[facet].clear();
    }

    ui.input.value = "";
    commit(true);
    ui.input.focus();
  });
};

export const mountExplorer = (root: HTMLElement) => {
  const ui = getControls(root);
  const rows = readRows(root);
  const selected: Choice = { category: new Set(), host: new Set(), collection: new Set() };

  const commit = (push: boolean) => {
    renderResults(ui, rows, selected);
    syncAddress(ui.input.value.trim(), selected, push);
  };

  const restore = () => {
    const params = new URLSearchParams(location.search);

    ui.input.value = params.get("q") ?? "";

    for (const facet of facets) {
      selected[facet].clear();
    }

    for (const button of ui.filters) {
      const facet = facetOf(button);

      if (params.getAll(facet).includes(button.value)) {
        selected[facet].add(button.value);
      }
    }

    renderResults(ui, rows, selected);
  };

  bindFilters(ui, selected, commit);
  bindSearch(ui.input, commit);
  window.addEventListener("popstate", restore);
  window.addEventListener("pageshow", restore);
  restore();

  for (const el of root.querySelectorAll<HTMLElement>(".search-tools,.filters")) {
    el.hidden = false;
  }
};
