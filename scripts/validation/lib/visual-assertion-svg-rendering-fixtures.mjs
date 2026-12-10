import fs from "node:fs";
import path from "node:path";

const flowAnimationMarkup = (animation = "running", includeKeyframes = true) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><defs>${
    includeKeyframes
      ? "<style>@keyframes ge-flow-animation-test { to { stroke-dashoffset: 0; } }</style>"
      : ""
  }</defs><path d="M1 8L31 8" fill="none" stroke="#2563eb" stroke-dasharray="8" style="animation: 500ms linear 0s infinite normal none ${animation} ge-flow-animation-test;stroke-dashoffset:16;"/></svg>`;

const renderingFixtures = [
  [
    "split-visible-text.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text><tspan>Audit</tspan><tspan>Log</tspan></text></svg>',
  ],
  [
    "metadata-only.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><metadata>Client</metadata></svg>',
  ],
  [
    "hidden-text.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text style="display:none">Client</text></svg>',
  ],
  [
    "fill-none.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text fill="none">Client</text></svg>',
  ],
  [
    "fill-opacity-zero.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text style="fill-opacity:0%">Client</text></svg>',
  ],
  [
    "font-size-zero.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text font-size="0">Client</text></svg>',
  ],
  [
    "inherited-font-size-zero.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><g font-size="0"><text>Client</text></g></svg>',
  ],
  [
    "transparent-current-color.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" color="transparent"><text fill="currentColor">Client</text></svg>',
  ],
  [
    "stylesheet-hidden.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><style>.mark{display:none}</style><rect class="mark" width="24" height="24"/></svg>',
  ],
  [
    "stylesheet-transparent.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><style>.mark{fill:transparent}</style><rect class="mark" width="24" height="24"/></svg>',
  ],
  [
    "unresolved-paint.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><path fill="url(#missing)" d="M0 0h24v24H0z"/></svg>',
  ],
  [
    "rgb-alpha-zero.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><rect width="24" height="24" fill="rgb(0 0 0 / 0)"/></svg>',
  ],
  [
    "inherited-transparent-current-color.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><g color="transparent"><rect width="24" height="24" fill="currentColor"/></g></svg>',
  ],
  [
    "clipped-text.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="clip"/></defs><text clip-path="url(#clip)">Client</text></svg>',
  ],
  [
    "calculated-opacity.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text opacity="calc(0)">Client</text></svg>',
  ],
  [
    "zero-stroke-width.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text fill="none" stroke="#000" stroke-width="0">Client</text></svg>',
  ],
  [
    "stroke-visible.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text fill="none" stroke="#000">Client</text></svg>',
  ],
  [
    "child-fill-override.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><text fill="none"><tspan fill="#000">Client</tspan></text></svg>',
  ],
  ["animated-flow.svg", flowAnimationMarkup()],
  ["paused-flow.svg", flowAnimationMarkup("paused")],
  ["missing-flow-keyframes.svg", flowAnimationMarkup("running", false)],
  [
    "zero-offset-flow.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><defs><style>@keyframes ge-flow-zero { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 0; } }</style></defs><path d="M1 8L31 8" fill="none" stroke="#2563eb" stroke-dasharray="8" stroke-dashoffset="16" style="animation:500ms linear 0s infinite normal none running ge-flow-zero"/></svg>',
  ],
  [
    "delay-only-flow.svg",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><defs><style>@keyframes ge-flow-delay { to { stroke-dashoffset: 0; } }</style></defs><path d="M1 8L31 8" fill="none" stroke="#2563eb" stroke-dasharray="8" stroke-dashoffset="16" style="animation:0s linear 5s infinite normal none running ge-flow-delay"/></svg>',
  ],
  [
    "transparent-rgba-flow.svg",
    flowAnimationMarkup().replace('stroke="#2563eb"', 'stroke="rgba(0,0,0,0)"'),
  ],
  [
    "transparent-hex-flow.svg",
    flowAnimationMarkup().replace('stroke="#2563eb"', 'stroke="#2563eb00"'),
  ],
  [
    "transparent-current-color-flow.svg",
    flowAnimationMarkup()
      .replace('viewBox="0 0 32 16"', 'viewBox="0 0 32 16" color="transparent"')
      .replace('stroke="#2563eb"', 'stroke="currentColor"'),
  ],
  ["empty-root.svg", '<svg xmlns="http://www.w3.org/2000/svg"/>'],
  ["incomplete-path.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0 L"/></svg>'],
  ["zero-length-path.svg", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0L0 0"/></svg>'],
  [
    "open-fill-only-path.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><path d="M1 1L20 20"/></svg>',
  ],
  [
    "nonfinite-path.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="#000" d="M0 0L1e999 20"/></svg>',
  ],
  [
    "nonfinite-polyline.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><polyline fill="none" stroke="#000" points="0,0 1e999,20"/></svg>',
  ],
  [
    "nonfinite-polygon.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><polygon fill="none" stroke="#000" points="0,0 20,0 1e999,20"/></svg>',
  ],
  [
    "stroked-open-path.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="#000" d="M1 1L20 20"/></svg>',
  ],
  ...[
    [
      "zero-length-round-path.svg",
      '<path fill="none" stroke="#000" stroke-width="4" stroke-linecap="round" d="M12 12L12 12"/>',
    ],
    [
      "zero-length-square-path.svg",
      '<path fill="none" stroke="#000" stroke-width="4" stroke-linecap="square" d="M12 12L12 12"/>',
    ],
    [
      "stroked-collinear-polygon.svg",
      '<polygon fill="none" stroke="#000" points="1,1 12,12 20,20"/>',
    ],
    [
      "stroked-collinear-polyline.svg",
      '<polyline fill="none" stroke="#000" points="1,1 12,12 20,20"/>',
    ],
    ["filled-non-collinear-polyline.svg", '<polyline points="1,1 20,1 12,20"/>'],
  ].map(([name, markup]) => [name, `<svg xmlns="http://www.w3.org/2000/svg">${markup}</svg>`]),
  [
    "zero-length-butt-path.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><path fill="none" stroke="#000" stroke-width="4" stroke-linecap="butt" d="M12 12L12 12"/></svg>',
  ],
  [
    "collinear-polyline-fill-only.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><polyline points="1,1 12,12 20,20"/></svg>',
  ],
  [
    "collinear-polygon-fill-only.svg",
    '<svg xmlns="http://www.w3.org/2000/svg"><polygon points="1,1 12,12 20,20"/></svg>',
  ],
];

export const writeSvgRenderingFixtures = (root) => {
  for (const [file, contents] of renderingFixtures) {
    fs.writeFileSync(path.join(root, file), contents);
  }
};
