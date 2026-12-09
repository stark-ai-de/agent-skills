import { hashBytes as sha256 } from "../../lib/canonical-json.mjs";
import { assertDrawioValid } from "./visual-drawio-validation.mjs";

const sameCount = (list, unique, expected) =>
  list.length === expected.length && unique.size === expected.length;

const checkGroups = (
  graphs,
  { expectedGroupIds, expectedGroupLabels, expectedGroupMemberships },
  assertion,
  rel,
) => {
  const groupHashList = graphs.flatMap((page) => page.group_cell_id_sha256s || []);
  const groupHashes = new Set(groupHashList);
  const groupLabelHashes = new Set(graphs.flatMap((page) => page.group_label_sha256s || []));
  const groupMembershipHashList = graphs.flatMap((page) => page.group_membership_sha256s || []);
  const groupMembershipHashes = new Set(groupMembershipHashList);

  if (!expectedGroupIds.every((digest) => groupHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required group IDs`);
  }

  if (!expectedGroupLabels.every((digest) => groupLabelHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required group labels`);
  }

  if (!expectedGroupMemberships.every((digest) => groupMembershipHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required group memberships`);
  }

  if (!assertion.exactGroups) {
    return;
  }

  if (!sameCount(groupHashList, groupHashes, expectedGroupIds)) {
    throw new Error(`${assertion.raw}: ${rel} contains unexpected semantic groups`);
  }

  if (
    expectedGroupMemberships.length > 0 &&
    !sameCount(groupMembershipHashList, groupMembershipHashes, expectedGroupMemberships)
  ) {
    throw new Error(`${assertion.raw}: ${rel} contains unexpected group memberships`);
  }
};

const checkEdges = (
  graphs,
  { expectedEdges, expectedEdgeBindings, forbiddenEdges, expectedEdgeRoles },
  assertion,
  rel,
) => {
  const edgeHashList = graphs.flatMap((page) => page.directed_edge_sha256s || []);
  const edgeHashes = new Set(edgeHashList);

  const edgeBindingHashes = new Set(
    graphs.flatMap((page) => page.directed_edge_identity_sha256s || []),
  );

  const edgeRoleHashes = new Set(graphs.flatMap((page) => page.edge_role_sha256s || []));

  if (!expectedEdges.every((digest) => edgeHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required directed edge pairs`);
  }

  if (!expectedEdgeBindings.every((digest) => edgeBindingHashes.has(digest))) {
    throw new Error(
      `${assertion.raw}: ${rel} does not bind one or more edge IDs to the required endpoints`,
    );
  }

  if (assertion.exactEdges && !sameCount(edgeHashList, edgeHashes, expectedEdges)) {
    throw new Error(`${assertion.raw}: ${rel} contains unexpected directed edge pairs`);
  }

  if (forbiddenEdges.some((digest) => edgeHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} contains a forbidden directed edge pair`);
  }

  if (!expectedEdgeRoles.every((digest) => edgeRoleHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required edge roles`);
  }
};

const checkComponents = (
  graphs,
  { expectedIds, expectedComponentIds, expectedComponentLabels },
  assertion,
  rel,
) => {
  const idHashes = new Set(graphs.flatMap((page) => page.cell_id_sha256s || []));
  const componentHashList = graphs.flatMap((page) => page.component_cell_id_sha256s || []);
  const componentHashes = new Set(componentHashList);

  const componentLabelHashes = new Set(
    graphs.flatMap((page) => page.component_label_sha256s || []),
  );

  if (!expectedIds.every((digest) => idHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required cell IDs`);
  }

  if (!expectedComponentIds.every((digest) => componentHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required component IDs`);
  }

  if (!expectedComponentLabels.every((digest) => componentLabelHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required component labels`);
  }

  if (
    assertion.exactComponents &&
    (componentHashList.length !== expectedComponentIds.length ||
      componentHashes.size !== expectedComponentIds.length)
  ) {
    throw new Error(`${assertion.raw}: ${rel} contains unexpected semantic components`);
  }
};

const checkNativeIds = (graphs, expectedNativeIds, assertion, rel) => {
  const nativeIdHashList = graphs.flatMap((page) => page.native_stencil_cell_id_sha256s || []);
  const nativeIdHashes = new Set(nativeIdHashList);

  if (!expectedNativeIds.every((digest) => nativeIdHashes.has(digest))) {
    throw new Error(`${assertion.raw}: ${rel} lacks one or more required native stencil IDs`);
  }

  if (
    assertion.exactNativeIds &&
    (nativeIdHashList.length !== expectedNativeIds.length ||
      nativeIdHashes.size !== expectedNativeIds.length)
  ) {
    throw new Error(`${assertion.raw}: ${rel} contains unexpected native stencil IDs`);
  }
};

const expectedGraph = (assertion) => {
  const expectedIds = assertion.ids.map((id) => sha256(id));
  const expectedComponentIds = assertion.componentIds.map((id) => sha256(id));

  const expectedComponentLabels = assertion.componentLabels.map(([id, label]) =>
    sha256(`${id}\0${label}`),
  );

  const expectedGroupIds = assertion.groupIds.map((id) => sha256(id));
  const expectedGroupLabels = assertion.groupLabels.map(([id, label]) => sha256(`${id}\0${label}`));

  const expectedGroupMemberships = assertion.groupMemberships.map(([componentId, groupId]) =>
    sha256(`${componentId}\0${groupId}`),
  );

  const expectedNativeIds = assertion.nativeIds.map((id) => sha256(id));
  const expectedEdges = assertion.edges.map(([source, target]) => sha256(`${source}\0${target}`));

  const expectedEdgeBindings = assertion.edgeBindings.map(([edgeId, source, target]) =>
    sha256(`${edgeId}\0${source}\0${target}`),
  );

  const forbiddenEdges = assertion.notEdges.map(([source, target]) =>
    sha256(`${source}\0${target}`),
  );

  const expectedEdgeRoles = assertion.edgeRoles.map(([edgeId, role]) =>
    sha256(`${edgeId}\0${role}`),
  );

  const expectedProfileStyles = assertion.profileStyles.map(([cellId, key, value]) =>
    sha256(`${cellId}\0${key}\0${value}`),
  );

  const expectedLinks = assertion.links.map((link) => sha256(link));

  return {
    expectedIds,
    expectedComponentIds,
    expectedComponentLabels,
    expectedGroupIds,
    expectedGroupLabels,
    expectedGroupMemberships,
    expectedNativeIds,
    expectedEdges,
    expectedEdgeBindings,
    forbiddenEdges,
    expectedEdgeRoles,
    expectedProfileStyles,
    expectedLinks,
  };
};

const selectPages = (pages, assertion, rel) => {
  if (assertion.pageName === null) {
    return pages;
  }

  const digest = sha256(assertion.pageName);
  const page = pages.find((candidate) => candidate.page_name_sha256 === digest);

  if (!page) {
    throw new Error(`${assertion.raw}: ${rel} does not contain the requested page`);
  }

  return [page];
};

export const evaluateDrawioGraph = function evaluateDrawioGraph({ assertion, matches }) {
  const {
    expectedIds,
    expectedComponentIds,
    expectedComponentLabels,
    expectedGroupIds,
    expectedGroupLabels,
    expectedGroupMemberships,
    expectedNativeIds,
    expectedEdges,
    expectedEdgeBindings,
    forbiddenEdges,
    expectedEdgeRoles,
    expectedProfileStyles,
    expectedLinks,
  } = expectedGraph(assertion);

  const assertGraph = ({ file, rel }) => {
    const report = assertDrawioValid(file);
    const pages = Array.isArray(report.pages) ? report.pages : [];

    const graphs = selectPages(pages, assertion, rel);

    const profileStylesSatisfied =
      expectedProfileStyles.length === 0 ||
      graphs.some((page) => {
        const hashes = new Set(page.profile_style_sha256s || []);

        return expectedProfileStyles.every((digest) => hashes.has(digest));
      });

    const linkHashes = new Set(graphs.flatMap((page) => page.link_sha256s || []));

    checkComponents(
      graphs,
      { expectedIds, expectedComponentIds, expectedComponentLabels },
      assertion,
      rel,
    );

    checkGroups(
      graphs,
      { expectedGroupIds, expectedGroupLabels, expectedGroupMemberships },
      assertion,
      rel,
    );

    checkNativeIds(graphs, expectedNativeIds, assertion, rel);

    checkEdges(
      graphs,
      { expectedEdges, expectedEdgeBindings, forbiddenEdges, expectedEdgeRoles },
      assertion,
      rel,
    );

    if (!profileStylesSatisfied) {
      throw new Error(`${assertion.raw}: ${rel} lacks one or more required profile styles`);
    }

    if (!expectedLinks.every((digest) => linkHashes.has(digest))) {
      throw new Error(`${assertion.raw}: ${rel} lacks one or more required links`);
    }
  };

  for (const match of matches) {
    assertGraph(match);
  }
};
