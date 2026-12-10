import fs from "node:fs";
import path from "node:path";

const xmlFixtures = [
  ["invalid.svg", "<svg><g></svg>"],
  ["not-svg.svg", "<html><svg></svg></html>"],
  ["invalid-attribute.svg", "<svg xmlns=http://www.w3.org/2000/svg><text>Client</text></svg>"],
  ["invalid-utf8.svg", Buffer.from("3c7376673e3c746578743eff3c2f746578743e3c2f7376673e", "hex")],
  ["entity.svg", '<!DOCTYPE svg [<!ENTITY label "Client">]><svg><text>&label;</text></svg>'],
  [
    "doctype.svg",
    '<!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg"><text>Client</text></svg>',
  ],
  [
    "drawio-doctype.svg",
    '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">\n<svg xmlns="http://www.w3.org/2000/svg"><text>Client</text></svg>',
  ],
  ["wrong-namespace.svg", '<svg xmlns="urn:not-svg"><text>Client</text></svg>'],
  [
    "utf16-entity.svg",
    Buffer.from(
      '\uFEFF<?xml version="1.0" encoding="UTF-16"?><!DOCTYPE svg [<!ENTITY label "Client">]><svg><text>&label;</text></svg>',
      "utf16le",
    ),
  ],
  [
    "too-many-elements.svg",
    `<svg xmlns="http://www.w3.org/2000/svg">${"<g/>".repeat(20_001)}<text>Client</text></svg>`,
  ],
  [
    "too-deep.svg",
    `<svg xmlns="http://www.w3.org/2000/svg">${"<g>".repeat(129)}<text>Client</text>${"</g>".repeat(129)}</svg>`,
  ],
];

export const writeSvgXmlFixtures = (root) => {
  for (const [file, contents] of xmlFixtures) {
    fs.writeFileSync(path.join(root, file), contents);
  }
};
