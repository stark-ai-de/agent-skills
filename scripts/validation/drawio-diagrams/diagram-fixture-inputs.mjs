import zlib from "node:zlib";

export const graphModel = (
  cells,
) => `<mxGraphModel adaptiveColors="auto" dx="800" dy="600" grid="1" gridSize="10" page="1" pageScale="1" pageWidth="827" pageHeight="1169" math="0" shadow="0">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
${cells}
      </root>
    </mxGraphModel>`;

export const drawio = (cells) => `<mxfile host="app.diagrams.net">
  <diagram name="Regression">
    ${graphModel(cells)}
  </diagram>
</mxfile>
`;

export const compressedDrawio = (cells) => {
  const payload = zlib.deflateRawSync(encodeURIComponent(graphModel(cells))).toString("base64");

  return `<mxfile host="app.diagrams.net">
  <diagram name="Compressed Regression">${payload}</diagram>
</mxfile>
`;
};

export const edgeOnlyDrawio = (style) =>
  drawio(`        <mxCell id="edge" value="" style="${style}" edge="1" parent="1">
          <mxGeometry relative="1" as="geometry">
            <mxPoint x="40" y="80" as="sourcePoint"/>
            <mxPoint x="300" y="80" as="targetPoint"/>
          </mxGeometry>
        </mxCell>`);

export const embeddedSvgDrawio = (uri, { bareImage = false, fixedAspect = true } = {}) => {
  const imageStyle = bareImage ? "image" : "shape=image";
  const aspectStyle = fixedAspect ? "aspect=fixed;" : "";

  return drawio(`        <mxCell id="logo" value="Logo" style="${imageStyle};image=${uri};${aspectStyle}verticalLabelPosition=bottom;verticalAlign=top;html=1;dataRole=component;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="60" height="60" as="geometry"/>
        </mxCell>`);
};
