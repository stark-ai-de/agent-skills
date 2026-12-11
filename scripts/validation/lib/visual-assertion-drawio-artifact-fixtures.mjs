import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const drawioArtifact = (imageSource = null) => `<mxfile host="app.diagrams.net">
  <diagram name="Logo"><mxGraphModel><root>
    <mxCell id="0"/><mxCell id="1" parent="0"/>
    ${
      imageSource
        ? `<mxCell id="logo" value="Logo" style="shape=image;image=${imageSource};aspect=fixed;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="60" height="60" as="geometry"/></mxCell>`
        : '<mxCell id="note" value="data:image/svg+xml,metadata-only" style="text;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="160" height="40" as="geometry"/></mxCell>'
    }
  </root></mxGraphModel></diagram>
</mxfile>`;

const wrappedDrawio = (imageSource, geometry = true) => `<mxfile host="app.diagrams.net">
  <diagram name="Wrapped"><mxGraphModel adaptiveColors="auto"><root>
    <mxCell id="0"/><mxCell id="1" parent="0"/>
    <object id="logo" label="Logo"><mxCell style="shape=image;image=${imageSource};aspect=fixed;" vertex="1" parent="1">${
      geometry ? '<mxGeometry x="40" y="40" width="60" height="60" as="geometry"/>' : ""
    }</mxCell></object>
  </root></mxGraphModel></diagram>
</mxfile>`;

const writeEmbeddedLogos = (
  temp,
  logoPayload,
  nestedEmbeddedSvgSource,
  nestedUnsafeObjectPayload,
) => {
  fs.writeFileSync(
    path.join(temp, "embedded-logo.drawio"),
    drawioArtifact(`data:image/svg+xml,${logoPayload}`),
  );
  fs.writeFileSync(
    path.join(temp, "nested-embedded-logo.drawio"),
    drawioArtifact(`data:image/svg+xml,${encodeURIComponent(nestedEmbeddedSvgSource)}`),
  );
  fs.writeFileSync(
    path.join(temp, "nested-unsafe-object.drawio"),
    drawioArtifact(
      `data:image/svg+xml,${encodeURIComponent(Buffer.from(nestedUnsafeObjectPayload, "base64").toString("utf-8"))}`,
    ),
  );
};

const writeGraphAndPageFixtures = (temp) => {
  fs.writeFileSync(
    path.join(temp, "stable-graph.drawio"),
    `<mxfile host="app.diagrams.net"><diagram name="Graph"><mxGraphModel adaptiveColors="auto"><root>
        <mxCell id="0"/><mxCell id="1" parent="0"/>
        <mxCell id="client" value="Client" style="strokeColor=#123456;dataRole=component;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="api" value="API" style="dataRole=component;" vertex="1" parent="1"><mxGeometry x="120" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="cache" value="Cache" link="https://docs.example.invalid/product" style="shape=mxgraph.aws4.resourceIcon;resIcon=mxgraph.aws4.dynamodb;dataRole=component;" vertex="1" parent="1"><mxGeometry x="240" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="profile-neon-hub" value="Profile" style="designProfile=neon-hub;strokeColor=light-dark(#4D7C0F,#D7FF00);" vertex="1" parent="1"><mxGeometry x="360" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="edge-client-api" edge="1" parent="1" source="client" target="api" style="endArrow=block;dataRole=request;"><mxGeometry relative="1" as="geometry"/></mxCell>
        <mxCell id="edge-api-cache" edge="1" parent="1" source="api" target="cache" style="endArrow=block;dataRole=event;"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root></mxGraphModel></diagram></mxfile>`,
  );

  const pageScopedSource = `<mxfile host="app.diagrams.net">
        <diagram name="Runtime"><mxGraphModel adaptiveColors="auto"><root>
          <mxCell id="0"/><mxCell id="1" parent="0"/>
          <mxCell id="runtime-api" value="Runtime API" vertex="1" parent="1"><mxGeometry x="0" y="0" width="100" height="40" as="geometry"/></mxCell>
        </root></mxGraphModel></diagram>
        <diagram name="Data Path"><mxGraphModel adaptiveColors="auto"><root>
          <mxCell id="0"/><mxCell id="1" parent="0"/>
          <mxCell id="data-api" value="Data API" vertex="1" parent="1"><mxGeometry x="0" y="0" width="100" height="40" as="geometry"/></mxCell>
        </root></mxGraphModel></diagram>
      </mxfile>`;

  fs.writeFileSync(path.join(temp, "page-scoped.drawio"), pageScopedSource);

  const partiallyAdaptiveSource = pageScopedSource.replace(
    '<diagram name="Data Path"><mxGraphModel adaptiveColors="auto">',
    '<diagram name="Data Path"><mxGraphModel>',
  );

  if (partiallyAdaptiveSource === pageScopedSource) {
    throw new Error("adaptive-color regression fixture did not remove the second page setting");
  }

  fs.writeFileSync(path.join(temp, "partially-adaptive.drawio"), partiallyAdaptiveSource);
};

const writeLogoAndAnimationFixtures = (temp, logoPayload) => {
  fs.writeFileSync(
    path.join(temp, "remote-logo.drawio"),
    drawioArtifact("https://cdn.example/logo.svg"),
  );
  fs.writeFileSync(path.join(temp, "metadata-logo.drawio"), drawioArtifact());
  fs.copyFileSync(
    path.join(
      process.cwd(),
      "skills/engineering-workflows/drawio-diagrams/references/examples/architecture-icons.drawio",
    ),
    path.join(temp, "native-stencils.drawio"),
  );

  const staticDependency = fs.readFileSync(
    path.join(
      process.cwd(),
      "skills/engineering-workflows/drawio-diagrams/references/examples/animation-static-dependency.drawio",
    ),
    "utf-8",
  );

  fs.writeFileSync(
    path.join(temp, "animated-dependency.drawio"),
    staticDependency.replace("dataRole=dependency;", "dataRole=dependency;flowAnimation=1;"),
  );
  fs.writeFileSync(
    path.join(temp, "remote-html-logo.drawio"),
    drawioArtifact(`data:image/svg+xml,${logoPayload}`).replace(
      "</root>",
      '<mxCell id="remote-html" value="&lt;img src=&quot;https://cdn.example/logo.svg&quot;/&gt;" style="text;html=1;" vertex="1" parent="1"><mxGeometry x="140" y="40" width="120" height="60" as="geometry"/></mxCell></root>',
    ),
  );
};

const writeWrappedAndCompressedFixtures = (temp, logoPayload) => {
  const compressedModel = `<mxGraphModel><root>
      <mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="logo" value="Logo" style="shape=image;image=data:image/svg+xml,${logoPayload};aspect=fixed;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="60" height="60" as="geometry"/></mxCell>
    </root></mxGraphModel>`;

  const compressedPayload = zlib
    .deflateRawSync(Buffer.from(encodeURIComponent(compressedModel)))
    .toString("base64");

  fs.writeFileSync(
    path.join(temp, "compressed-logo.drawio"),
    `<mxfile host="app.diagrams.net"><diagram name="Logo">${compressedPayload}</diagram></mxfile>`,
  );
  fs.writeFileSync(
    path.join(temp, "terminal-image-style.drawio"),
    drawioArtifact(`data:image/svg+xml,${logoPayload}`).replace(
      `style="shape=image;image=data:image/svg+xml,${logoPayload};aspect=fixed;"`,
      `style="shape=image;aspect=fixed;image=data:image/svg+xml,${logoPayload};"`,
    ),
  );

  fs.writeFileSync(
    path.join(temp, "wrapped-embedded-logo.drawio"),
    wrappedDrawio(`data:image/svg+xml,${logoPayload}`),
  );
  fs.writeFileSync(
    path.join(temp, "wrapped-remote-logo.drawio"),
    wrappedDrawio("https://cdn.example/logo.svg"),
  );
  fs.writeFileSync(
    path.join(temp, "wrapped-missing-geometry.drawio"),
    wrappedDrawio(`data:image/svg+xml,${logoPayload}`, false),
  );
  fs.writeFileSync(
    path.join(temp, "animated-flow-without-arrow.drawio"),
    `<mxfile host="app.diagrams.net"><diagram name="Flow"><mxGraphModel adaptiveColors="auto"><root>
        <mxCell id="0"/><mxCell id="1" parent="0"/>
        <mxCell id="source" value="Source" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="target" value="Target" vertex="1" parent="1"><mxGeometry x="120" y="0" width="80" height="40" as="geometry"/></mxCell>
        <mxCell id="flow" edge="1" parent="1" source="source" target="target" style="dataRole=request;flowAnimation=1;endArrow=none;startArrow=none;"><mxGeometry relative="1" as="geometry"/></mxCell>
      </root></mxGraphModel></diagram></mxfile>`,
  );
};

const writeInvalidEncodingFixtures = (temp) => {
  const malformedPercentModel = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="node" value="MARKER" vertex="1" parent="1"><mxGeometry x="0" y="0" width="80" height="40" as="geometry"/></mxCell></root></mxGraphModel>`;

  const malformedPercentPayload = zlib
    .deflateRawSync(Buffer.from(encodeURIComponent(malformedPercentModel).replace("MARKER", "%GG")))
    .toString("base64");

  fs.writeFileSync(
    path.join(temp, "malformed-percent.drawio"),
    `<mxfile host="app.diagrams.net"><diagram name="Broken">${malformedPercentPayload}</diagram></mxfile>`,
  );
  fs.writeFileSync(
    path.join(temp, "truncated-image-data-uri.drawio"),
    drawioArtifact("data:image/svg+xml;base64"),
  );
  fs.writeFileSync(
    path.join(temp, "malformed-percent-image.drawio"),
    drawioArtifact(
      "data:image/svg+xml,%3Csvg%20viewBox%3D%220%200%2024%2024%22%3E%GG%3Cpath%20d%3D%22M0%200h24v24H0z%22%2F%3E%3C%2Fsvg%3E",
    ),
  );
};

export const writeDrawioArtifactFixtures = (
  temp,
  { embeddedSvgPayload, nestedEmbeddedSvgSource, nestedUnsafeObjectPayload },
) => {
  writeEmbeddedLogos(temp, embeddedSvgPayload, nestedEmbeddedSvgSource, nestedUnsafeObjectPayload);
  writeGraphAndPageFixtures(temp);
  writeLogoAndAnimationFixtures(temp, embeddedSvgPayload);
  writeWrappedAndCompressedFixtures(temp, embeddedSvgPayload);
  writeInvalidEncodingFixtures(temp);
};
