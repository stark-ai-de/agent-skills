export const parseGraphLinks = function parseGraphLinks(value) {
  const links = (value || "").split(",").filter(Boolean);

  if (links.length > 128) {
    throw new Error("drawio_graph links exceeds 128 entries");
  }

  for (const link of links) {
    if (link.length > 2048 || !/^https?:\/\/[^\s,]+$/u.test(link)) {
      throw new Error(`drawio_graph has invalid link ${JSON.stringify(link)}`);
    }
  }

  return links;
};

export const parseEdgeRoles = function parseEdgeRoles(value) {
  const edgeRoles = (value || "")
    .split(",")
    .filter(Boolean)
    .map((mapping) => {
      const match = /^(?<id>.+):(?<role>[a-z][a-z0-9_-]{0,63})$/u.exec(mapping);

      if (!match || !/^[A-Za-z0-9_.:-]{1,128}$/u.test(match.groups.id)) {
        throw new Error(`drawio_graph has invalid edge role mapping ${JSON.stringify(mapping)}`);
      }

      return [match.groups.id, match.groups.role];
    });

  if (edgeRoles.length > 128) {
    throw new Error("drawio_graph edge_roles exceeds 128 entries");
  }

  return edgeRoles;
};

export const parseEdgeBindings = function parseEdgeBindings(value) {
  const edgeBindings = (value || "")
    .split(",")
    .filter(Boolean)
    .map((binding) => {
      const match =
        /^(?<id>[A-Za-z0-9_.:-]{1,128})@(?<source>[A-Za-z0-9_.:-]{1,128})>(?<target>[A-Za-z0-9_.:-]{1,128})$/u.exec(
          binding,
        );

      if (!match) {
        throw new Error(`drawio_graph has invalid edge binding ${JSON.stringify(binding)}`);
      }

      return [match.groups.id, match.groups.source, match.groups.target];
    });

  if (edgeBindings.length > 128) {
    throw new Error("drawio_graph edge_bindings exceeds 128 entries");
  }

  return edgeBindings;
};

export const parseIds = function parseIds(value, label) {
  if (!value) {
    return [];
  }

  const ids = value.split(",");

  if (ids.length > 128) {
    throw new Error(`drawio_graph ${label} exceeds 128 entries`);
  }

  for (const id of ids) {
    if (!/^[A-Za-z0-9_.:-]{1,128}$/u.test(id)) {
      throw new Error(`drawio_graph has invalid ${label} identifier ${JSON.stringify(id)}`);
    }
  }

  return ids;
};

export const parseEdges = function parseEdges(value, label) {
  const edges = (value || "")
    .split(",")
    .filter(Boolean)
    .map((edge) => {
      const match = /^(?<source>[^>]+)>(?<target>[^>]+)$/u.exec(edge);

      if (!match) {
        throw new Error(`drawio_graph has invalid ${label} ${JSON.stringify(edge)}`);
      }

      const { source, target } = match.groups;
      parseIds(`${source},${target}`, label);

      return [source, target];
    });

  if (edges.length > 128) {
    throw new Error(`drawio_graph ${label} exceeds 128 entries`);
  }

  return edges;
};
