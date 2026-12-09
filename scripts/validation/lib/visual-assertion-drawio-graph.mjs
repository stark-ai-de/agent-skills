import { evaluateAssertion, parseAssertion } from "./visual-assertions.mjs";
import { listArtifacts } from "./visual-artifact-walk.mjs";

const checkInvisibleProfileStyles = (temp, expectFailure) => {
  for (const invisibleProfileArtifact of [
    "hidden-profile-cell.drawio",
    "hidden-profile-layer.drawio",
    "zero-size-profile-cell.drawio",
  ]) {
    expectFailure(
      () =>
        evaluateAssertion(
          parseAssertion(
            `drawio_graph: ${invisibleProfileArtifact} profile_styles=profile-neon-hub:designProfile:neon-hub`,
          ),
          listArtifacts(temp),
        ),
      `${invisibleProfileArtifact} exposed profile styles from a non-renderable cell`,
    );
  }
};

const checkMalformedProfileStyles = (temp, expectFailure) => {
  for (const invalidProfileStyles of [
    "bad%20id:designProfile:neon-hub",
    "profile-neon-hub:bad%3Dkey:value",
    "profile-neon-hub:image:value",
    "profile-neon-hub:strokeColor:%00",
    "profile-neon-hub:strokeColor:%FF",
    `profile-neon-hub:strokeColor:${"a".repeat(2049)}`,
    Array.from({ length: 129 }, (_, index) => `profile-${index}:designProfile:technical`).join(","),
  ]) {
    expectFailure(
      () =>
        parseAssertion(`drawio_graph: stable-graph.drawio profile_styles=${invalidProfileStyles}`),
      "invalid or oversized profile_styles mapping was accepted",
    );
  }
};

const graphCases = [
  [
    "drawio_graph: stable-graph.drawio page=Graph ids=client,api,cache native_ids=cache exact_native_ids=1 edges=client>api,api>cache edge_bindings=edge-client-api@client>api,edge-api-cache@api>cache not_edges=api>client edge_roles=edge-client-api:request,edge-api-cache:event profile_styles=profile-neon-hub:designProfile:neon-hub,profile-neon-hub:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29 links=https://docs.example.invalid/product",
  ],
  [
    "drawio_graph: stable-graph.drawio component_ids=client,api,cache component_labels=client:Client,api:API,cache:Cache exact_components=1 edges=client>api,api>cache exact_edges=1",
  ],
  ["drawio_native_stencils_equal: native-identity-same-*.drawio"],
  [
    "drawio_native_stencils_equal: native-parent-*.drawio",
    { message: "changed native stencil parent passed drawio_native_stencils_equal" },
  ],
  [
    "drawio_native_stencils_equal: native-stencil-?.drawio",
    { message: "changed native stencil selector passed drawio_native_stencils_equal" },
  ],
  [
    "drawio_graph: grouped-graph.drawio component_ids=client,api,cache group_ids=runtime-boundary group_labels=runtime-boundary:Runtime%20Boundary group_memberships=client@runtime-boundary,api@runtime-boundary,cache@runtime-boundary exact_groups=1",
  ],
  [
    "drawio_graph: changed-group-label.drawio group_ids=runtime-boundary group_labels=runtime-boundary:Runtime%20Boundary",
    { message: "changed group label passed group_labels" },
  ],
  [
    "drawio_graph: changed-group-membership.drawio component_ids=client,api,cache group_ids=runtime-boundary group_memberships=client@runtime-boundary,api@runtime-boundary,cache@runtime-boundary",
    { message: "changed group membership passed group_memberships" },
  ],
  [
    "drawio_graph: extra-group.drawio group_ids=runtime-boundary group_labels=runtime-boundary:Runtime%20Boundary exact_groups=1",
    { message: "unexpected semantic group passed exact_groups" },
  ],
  [
    "drawio_graph: extra-group-membership.drawio group_ids=runtime-boundary,nested-boundary group_labels=runtime-boundary:Runtime%20Boundary,nested-boundary:Nested%20Boundary group_memberships=client@runtime-boundary,api@runtime-boundary,cache@runtime-boundary exact_groups=1",
    { message: "unexpected group membership passed exact_groups" },
  ],
  [
    "drawio_graph: changed-label.drawio component_labels=client:Client,api:API,cache:Cache",
    { message: "changed component label passed component_labels" },
  ],
  [
    "drawio_graph: extra-component.drawio component_ids=client,api,cache exact_components=1",
    { message: "unexpected semantic component passed exact_components" },
  ],
  [
    "drawio_graph: extra-edge.drawio edges=client>api,api>cache exact_edges=1",
    { message: "unexpected directed edge passed exact_edges" },
  ],
  [
    "drawio_graph: swapped-edge-bindings.drawio edges=client>api,api>cache edge_bindings=edge-client-api@client>api,edge-api-cache@api>cache edge_roles=edge-client-api:request,edge-api-cache:event exact_edges=1",
    { message: "stable edge IDs were not bound to their directed endpoints" },
  ],
  [
    "drawio_graph: stable-graph.drawio ids=client exact_components=1",
    { message: "exact_components was accepted without component_ids", parseOnly: true },
  ],
  [
    "drawio_graph: grouped-graph.drawio ids=client exact_groups=1",
    { message: "exact_groups was accepted without group_ids", parseOnly: true },
  ],
  [
    "drawio_graph: stable-graph.drawio ids=client exact_native_ids=1",
    { message: "exact_native_ids was accepted without native_ids", parseOnly: true },
  ],
  [
    "drawio_graph: stable-graph.drawio ids=client exact_edges=1",
    { message: "exact_edges was accepted without edges", parseOnly: true },
  ],
  checkInvisibleProfileStyles,
  [
    "drawio_graph: split-profile-pages.drawio profile_styles=profile-neon-hub:designProfile:neon-hub,profile-neon-hub:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29,profile-neon-hub:shadow:0",
    { message: "profile styles split across pages passed an unscoped drawio_graph assertion" },
  ],
  [
    "drawio_graph: split-profile-pages.drawio page=Runtime profile_styles=profile-neon-hub:designProfile:neon-hub,profile-neon-hub:strokeColor:light-dark%28%234D7C0F%2C%23D7FF00%29",
  ],
  [
    "drawio_graph: split-profile-pages.drawio page=Operations profile_styles=profile-neon-hub:designProfile:neon-hub,profile-neon-hub:shadow:0",
  ],
  ["drawio_graph: page-scoped.drawio page=Data%20Path ids=data-api"],
  [
    "drawio_graph: page-scoped.drawio page=Runtime ids=data-api",
    { message: "page-scoped graph assertion accepted an ID from a different page" },
  ],
  [
    "drawio_graph: page-scoped.drawio page=Missing ids=runtime-api",
    { message: "graph assertion accepted a missing page" },
  ],
  [
    "drawio_graph: stable-graph.drawio native_ids=api",
    { message: "non-native cell ID passed native_ids" },
  ],
  [
    "drawio_native_stencils_equal: stable-graph.drawio",
    { message: "single source passed drawio_native_stencils_equal" },
  ],
  [
    "drawio_graph: extra-native-stencil.drawio native_ids=cache exact_native_ids=1",
    { message: "unexpected native stencil passed exact_native_ids" },
  ],
  [
    "drawio_graph: stable-graph.drawio edge_roles=edge-client-api:event",
    { message: "incorrect edge role passed edge_roles" },
  ],
  [
    "drawio_graph: stable-graph.drawio ids=database edges=api>client",
    { message: "missing graph IDs and reversed edge pair passed drawio_graph" },
  ],
  [
    "drawio_graph: stable-graph.drawio not_edges=client>api",
    { message: "forbidden present edge passed drawio_graph" },
  ],
  [
    "drawio_graph: stable-graph.drawio links=https://docs.example.invalid/missing",
    { message: "missing link passed drawio_graph" },
  ],
  [
    "drawio_graph: stable-graph.drawio edges=client-api",
    { message: "invalid drawio_graph edge syntax was accepted", parseOnly: true },
  ],
  [
    "drawio_graph: stable-graph.drawio profile_styles=profile-neon-hub:strokeColor:%23FFFFFF",
    { message: "incorrect profile style value passed drawio_graph" },
  ],
  [
    "drawio_graph: stable-graph.drawio profile_styles=client:strokeColor:%23123456",
    { message: "style from an unmarked cell passed profile_styles" },
  ],
  checkMalformedProfileStyles,
];

const runGraphCase = ([assertion, { message, parseOnly } = {}], artifacts, expectFailure) => {
  if (parseOnly) {
    expectFailure(() => parseAssertion(assertion), message);

    return;
  }

  if (message) {
    expectFailure(() => evaluateAssertion(parseAssertion(assertion), artifacts), message);

    return;
  }

  evaluateAssertion(parseAssertion(assertion), artifacts);
};

export const checkDrawioGraph = (temp, expectFailure) => {
  const artifacts = listArtifacts(temp);

  for (const testCase of graphCases) {
    if (Array.isArray(testCase)) {
      runGraphCase(testCase, artifacts, expectFailure);
    } else {
      testCase(temp, expectFailure);
    }
  }
};
