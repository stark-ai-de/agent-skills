import { parseGroupMemberships, parseProfileStyles } from "./visual-drawio-graph-styles.mjs";
import { parseLabelMappings } from "./visual-drawio-graph-labels.mjs";
import {
  parseEdges,
  parseIds,
  parseGraphLinks,
  parseEdgeRoles,
  parseEdgeBindings,
} from "./visual-drawio-graph-edges.mjs";
import {
  parseGraphOptions,
  parseGraphPage,
  parseExactGraphOptions,
} from "./visual-drawio-graph-options.mjs";
import { parseKeyValues } from "./visual-assertion-parse-common.mjs";

const parseDrawioGraph = function parseDrawioGraph(parts) {
  const options = parseGraphOptions(parts);

  const links = parseGraphLinks(options.get("links"));
  const edgeRoles = parseEdgeRoles(options.get("edge_roles"));
  const edgeBindings = parseEdgeBindings(options.get("edge_bindings"));

  const componentLabels = parseLabelMappings(options, "component_labels", "component");
  const groupLabels = parseLabelMappings(options, "group_labels", "group");

  const groupMemberships = parseGroupMemberships(options.get("group_memberships"));
  const profileStyles = parseProfileStyles(options);

  const pageName = parseGraphPage(options);

  const componentIds = parseIds(options.get("component_ids"), "component_ids");
  const groupIds = parseIds(options.get("group_ids"), "group_ids");
  const nativeIds = parseIds(options.get("native_ids"), "native_ids");
  const edges = parseEdges(options.get("edges"), "edge");
  const exact = parseExactGraphOptions(options, { componentIds, groupIds, nativeIds, edges });

  return {
    ids: parseIds(options.get("ids"), "ids"),
    componentIds,
    componentLabels,
    groupIds,
    groupLabels,
    groupMemberships,
    nativeIds,
    edges,
    edgeBindings,
    notEdges: parseEdges(options.get("not_edges"), "forbidden edge"),
    edgeRoles,
    profileStyles,
    links,
    pageName,
    ...exact,
  };
};

const validateDrawioMinimums = function validateDrawioMinimums(options) {
  if (options.min_pages !== undefined && options.min_pages < 1) {
    throw new Error("drawio_valid option min_pages must be positive");
  }

  if (options.min_native_stencils !== undefined) {
    if (options.min_native_stencils < 1) {
      throw new Error("drawio_valid option min_native_stencils must be positive");
    }

    if (!options.uncompressed) {
      throw new Error("drawio_valid option min_native_stencils requires uncompressed=1");
    }
  }
};

const validateDrawioOptions = function validateDrawioOptions(options) {
  if (options.animation_on && options.animation_off) {
    throw new Error("drawio_valid cannot require animation_on and animation_off together");
  }

  for (const name of [
    "animation_on",
    "animation_off",
    "adaptive_colors",
    "self_contained_svg",
    "uncompressed",
  ]) {
    if (options[name] !== undefined && options[name] !== 1) {
      throw new Error(`drawio_valid option ${name} must equal 1`);
    }
  }

  validateDrawioMinimums(options);
};

export const parseDrawioValidAssertion = function parseDrawioValidAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  const options = parseKeyValues(parts.slice(1));

  const allowed = new Set([
    "animation_on",
    "animation_off",
    "adaptive_colors",
    "min_pages",
    "min_native_stencils",
    "self_contained_svg",
    "uncompressed",
  ]);

  for (const name of Object.keys(options)) {
    if (!allowed.has(name)) {
      throw new Error(`drawio_valid does not support option ${name}`);
    }
  }

  validateDrawioOptions(options);

  return { raw, kind, glob, options };
};

export const parseDrawioGraphAssertion = function parseDrawioGraphAssertion({
  raw,
  kind,
  glob,
  parts,
}) {
  return { raw, kind, glob, ...parseDrawioGraph(parts.slice(1)) };
};

export const parseDrawioEmbedsSvgSha256Assertion = function parseDrawioEmbedsSvgSha256Assertion({
  raw,
  kind,
  glob,
  parts,
}) {
  if (
    ![2, 3].includes(parts.length) ||
    !/^[a-f0-9]{64}$/u.test(parts[1]) ||
    (parts.length === 3 && !/^cell=[A-Za-z0-9_.:-]{1,128}$/u.test(parts[2]))
  ) {
    throw new Error(`${kind} requires one lowercase SHA-256 digest and optional cell=<stable-id>`);
  }

  return {
    raw,
    kind,
    glob,
    sha256: parts[1],
    cellId: parts.length === 3 ? parts[2].slice("cell=".length) : null,
  };
};
