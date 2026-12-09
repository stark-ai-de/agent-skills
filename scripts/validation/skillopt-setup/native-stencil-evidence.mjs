import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { evaluateAssertion, parseAssertion } from "../lib/visual-assertions.mjs";
import { listArtifacts } from "../lib/visual-artifact-walk.mjs";

export const validateNativeStencilAssertionEvidence = ({ writeFile, assertIncludes }) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "skillopt-native-stencil-evidence-"));

  try {
    writeFile(
      path.join(tempDir, "inert-label.drawio"),
      `<mxfile host="app.diagrams.net">
  <diagram name="Page 1">
    <mxGraphModel adaptiveColors="auto" grid="1" page="1" pageWidth="827" pageHeight="1169">
      <root>
        <mxCell id="0"/>
        <mxCell id="1" parent="0"/>
        <mxCell id="label" value="shape=mxgraph.fake" style="rounded=1;whiteSpace=wrap;html=1;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="180" height="60" as="geometry"/>
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
`,
    );
    const artifacts = listArtifacts(tempDir);
    evaluateAssertion(parseAssertion("drawio_valid: inert-label.drawio uncompressed=1"), artifacts);
    let rejection = "";

    try {
      evaluateAssertion(
        parseAssertion("drawio_valid: inert-label.drawio min_native_stencils=1 uncompressed=1"),
        artifacts,
      );
    } catch (error) {
      rejection = String(error?.message || error);
    }

    if (!rejection) {
      throw new Error(
        "min_native_stencils accepted inert label text instead of parsed stencil cells",
      );
    }

    assertIncludes("parsed native stencil evidence", rejection, "has 0 native stencil cell(s)");
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};
