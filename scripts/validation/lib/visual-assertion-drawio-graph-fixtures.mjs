import fs from "node:fs";
import path from "node:path";
import { checkDrawioReports } from "./visual-assertion-drawio-reports.mjs";

const writeGraphVariants = (temp, variants) => {
  for (const [file, contents] of variants) {
    fs.writeFileSync(path.join(temp, file), contents);
  }
};

const groupGraph = (stableGraphSource) => {
  const groupedGraphSource = stableGraphSource
    .replace(
      '<mxCell id="client" value="Client" style=',
      '<mxCell id="runtime-boundary" value="Runtime Boundary" style="swimlane;container=1;fillColor=none;" vertex="1" parent="1"><mxGeometry x="-20" y="-40" width="360" height="160" as="geometry"/></mxCell>\n        <mxCell id="client" value="Client" style=',
    )
    .replace(
      'id="client" value="Client" style="strokeColor=#123456;dataRole=component;" vertex="1" parent="1"',
      'id="client" value="Client" style="strokeColor=#123456;dataRole=component;" vertex="1" parent="runtime-boundary"',
    )
    .replace(
      'id="api" value="API" style="dataRole=component;" vertex="1" parent="1"',
      'id="api" value="API" style="dataRole=component;" vertex="1" parent="runtime-boundary"',
    )
    .replace(
      'id="cache" value="Cache" link="https://docs.example.invalid/product" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.dynamodb;dataRole=component;" vertex="1" parent="1"',
      'id="cache" value="Cache" link="https://docs.example.invalid/product" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.dynamodb;dataRole=component;" vertex="1" parent="runtime-boundary"',
    );

  if (
    !groupedGraphSource.includes('id="runtime-boundary"') ||
    !groupedGraphSource.includes('parent="runtime-boundary"')
  ) {
    throw new Error("grouped graph fixture did not create stable container membership");
  }

  return groupedGraphSource;
};

const writeGroupingFixtures = (temp, stableGraphSource, groupedGraphSource) => {
  writeGraphVariants(temp, [
    ["grouped-graph.drawio", groupedGraphSource],
    ["native-parent-a.drawio", stableGraphSource],
    ["native-parent-b.drawio", groupedGraphSource],
    ["native-stencil-a.drawio", stableGraphSource],
    [
      "native-stencil-b.drawio",
      stableGraphSource.replace("resIcon=mxgraph.aws4.dynamodb", "resIcon=mxgraph.aws4.sqs"),
    ],
    [
      "changed-group-label.drawio",
      groupedGraphSource.replace(
        'id="runtime-boundary" value="Runtime Boundary"',
        'id="runtime-boundary" value="Changed Boundary"',
      ),
    ],
    [
      "changed-group-membership.drawio",
      groupedGraphSource.replace(
        'id="api" value="API" style="dataRole=component;" vertex="1" parent="runtime-boundary"',
        'id="api" value="API" style="dataRole=component;" vertex="1" parent="1"',
      ),
    ],
    [
      "extra-group.drawio",
      groupedGraphSource.replace(
        "</root>",
        '<mxCell id="extra-boundary" value="Extra Boundary" style="container=1;fillColor=none;" vertex="1" parent="1"><mxGeometry x="0" y="200" width="120" height="80" as="geometry"/></mxCell></root>',
      ),
    ],
  ]);

  const nestedGroupSource = groupedGraphSource
    .replace(
      "</root>",
      '<mxCell id="nested-boundary" value="Nested Boundary" style="container=1;fillColor=none;" vertex="1" parent="runtime-boundary"><mxGeometry x="0" y="0" width="320" height="120" as="geometry"/></mxCell></root>',
    )
    .replace(
      'id="cache" value="Cache" link="https://docs.example.invalid/product" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.dynamodb;dataRole=component;" vertex="1" parent="runtime-boundary"',
      'id="cache" value="Cache" link="https://docs.example.invalid/product" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.dynamodb;dataRole=component;" vertex="1" parent="nested-boundary"',
    );

  fs.writeFileSync(path.join(temp, "extra-group-membership.drawio"), nestedGroupSource);
};

const writeComponentFixtures = (temp, stableGraphSource) => {
  writeGraphVariants(temp, [
    [
      "extra-component.drawio",
      stableGraphSource.replace(
        '<mxCell id="profile-neon-hub"',
        '<mxCell id="database" value="Database" style="dataRole=component;" vertex="1" parent="1"><mxGeometry x="0" y="80" width="80" height="40" as="geometry"/></mxCell><mxCell id="profile-neon-hub"',
      ),
    ],
    [
      "extra-native-stencil.drawio",
      stableGraphSource.replace(
        '<mxCell id="profile-neon-hub"',
        '<mxCell id="extra-native" value="Extra" style="shape=mxgraph.azure.function_apps;" vertex="1" parent="1"><mxGeometry x="500" y="0" width="60" height="60" as="geometry"/></mxCell><mxCell id="profile-neon-hub"',
      ),
    ],
    [
      "extra-edge.drawio",
      stableGraphSource.replace(
        "</root>",
        '<mxCell id="edge-cache-client" edge="1" parent="1" source="cache" target="client" style="endArrow=block;dataRole=event;"><mxGeometry relative="1" as="geometry"/></mxCell></root>',
      ),
    ],
    [
      "changed-label.drawio",
      stableGraphSource.replace('id="api" value="API"', 'id="api" value="Gateway"'),
    ],
    [
      "swapped-edge-bindings.drawio",
      stableGraphSource
        .replace(
          'id="edge-client-api" edge="1" parent="1" source="client" target="api"',
          'id="edge-client-api" edge="1" parent="1" source="api" target="cache"',
        )
        .replace(
          'id="edge-api-cache" edge="1" parent="1" source="api" target="cache"',
          'id="edge-api-cache" edge="1" parent="1" source="client" target="api"',
        ),
    ],
  ]);
};

const writeProfileFixtures = (temp, stableGraphSource) => {
  writeGraphVariants(temp, [
    [
      "hidden-profile-cell.drawio",
      stableGraphSource.replace(
        '<mxCell id="profile-neon-hub"',
        '<mxCell id="profile-neon-hub" visible="0"',
      ),
    ],
    [
      "hidden-profile-layer.drawio",
      stableGraphSource.replace(
        '<mxCell id="1" parent="0"/>',
        '<mxCell id="1" parent="0" visible="0"/>',
      ),
    ],
    [
      "zero-size-profile-cell.drawio",
      stableGraphSource.replace(
        '<mxGeometry x="360" y="0" width="80" height="40" as="geometry"/>',
        '<mxGeometry x="360" y="0" width="0" height="0" as="geometry"/>',
      ),
    ],
    [
      "split-profile-pages.drawio",
      `<mxfile host="app.diagrams.net">
        <diagram name="Runtime"><mxGraphModel adaptiveColors="auto"><root>
          <mxCell id="0"/><mxCell id="1" parent="0"/>
          <mxCell id="profile-neon-hub" value="Hub" style="designProfile=neon-hub;strokeColor=light-dark(#4D7C0F,#D7FF00);" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="60" as="geometry"/></mxCell>
        </root></mxGraphModel></diagram>
        <diagram name="Operations"><mxGraphModel adaptiveColors="auto"><root>
          <mxCell id="0"/><mxCell id="1" parent="0"/>
          <mxCell id="profile-neon-hub" value="Hub" style="designProfile=neon-hub;shadow=0;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="60" as="geometry"/></mxCell>
        </root></mxGraphModel></diagram>
      </mxfile>`,
    ],
  ]);
};

const writeGeometryFixtures = (temp, stableGraphSource) => {
  writeGraphVariants(temp, [
    ["nonfinite-geometry.drawio", stableGraphSource.replace('x="0" y="0"', 'x="NaN" y="0"')],
    [
      "nonfinite-point.drawio",
      stableGraphSource.replace(
        '<mxGeometry relative="1" as="geometry"/>',
        '<mxGeometry relative="1" as="geometry"><mxPoint x="Infinity" y="20" as="offset"/></mxGeometry>',
      ),
    ],
  ]);
};

export const writeDrawioGraphFixtures = (temp, outside) => {
  const stableGraphSource = fs.readFileSync(path.join(temp, "stable-graph.drawio"), "utf-8");

  writeGraphVariants(temp, [
    ["native-identity-same-a.drawio", stableGraphSource],
    ["native-identity-same-b.drawio", stableGraphSource],
  ]);

  const groupedGraphSource = groupGraph(stableGraphSource);

  writeGroupingFixtures(temp, stableGraphSource, groupedGraphSource);
  writeComponentFixtures(temp, stableGraphSource);
  writeProfileFixtures(temp, stableGraphSource);
  checkDrawioReports(temp, outside);
  writeGeometryFixtures(temp, stableGraphSource);
};
