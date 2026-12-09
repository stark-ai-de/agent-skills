export const svgVisibilityAndReferenceCases = [
  [
    "hidden-opacity.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g opacity="0"><path d="M1 1h8v8H1z"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "hidden-display.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g style="display: none"><path d="M1 1h8v8H1z"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "hidden-visibility.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g visibility="hidden"><path d="M1 1h8v8H1z"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "hidden-important-opacity.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g style="opacity: 0 !important"><path d="M1 1h8v8H1z"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "no-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4" fill="none" stroke="none"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-clip-path.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><clipPath id="clip"/></defs><circle cx="5" cy="5" r="4" clip-path="url(#clip)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-mask.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><mask id="mask"/></defs><circle cx="5" cy="5" r="4" mask="url(#mask)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "black-mask.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><mask id="mask"><rect width="10" height="10" fill="#000"/></mask></defs><circle cx="5" cy="5" r="4" mask="url(#mask)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "inherited-zero-font-size.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g font-size="0"><text x="1" y="5">Logo</text></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "transparent-hsla.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" fill="hsla(0,100%,50%,0)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "transparent-current-color.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10" color="transparent"><rect x="1" y="1" width="8" height="8" fill="currentColor"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "calculated-zero-opacity.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" opacity="calc(0)"/></svg>`,
    /unsupported-opacity-value/u,
  ],
  [
    "inherited-no-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g fill="none" stroke="none"><circle cx="5" cy="5" r="4"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "transparent-gradient-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="paint"><stop stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="transparent"/></linearGradient></defs><circle cx="5" cy="5" r="4" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "transparent-current-color-gradient.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10" color="transparent"><defs><linearGradient id="paint"><stop stop-color="currentColor"/></linearGradient></defs><circle cx="5" cy="5" r="4" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-pattern-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1"/></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "empty-inherited-pattern-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="base" width="1" height="1"/><pattern id="paint" href="#base" width="1" height="1"/></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "no-paint-pattern.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1"><rect width="1" height="1" fill="none" stroke="none"/></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "hidden-pattern.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1"><rect width="1" height="1" display="none"/></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "transparent-pattern.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1"><rect width="1" height="1" fill="transparent"/></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "unsized-pattern.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint"><rect width="1" height="1"/></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "zero-sized-pattern.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="0" height="0"><rect width="1" height="1"/></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "unreferenced-pattern-symbol.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><pattern id="paint" width="1" height="1"><symbol><rect width="1" height="1"/></symbol></pattern></defs><rect x="1" y="1" width="8" height="8" fill="url(#paint)"/></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "css-variable-paint.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><rect x="1" y="1" width="8" height="8" style="--paint:none;fill:var(--paint)"/></svg>`,
    /css-variable-forbidden/u,
  ],
  [
    "cyclic-gradient-reference.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><defs><linearGradient id="first" href="#second"/><linearGradient id="second" href="#first"/></defs><circle cx="5" cy="5" r="4" fill="url(#first)"/></svg>`,
    /cyclic-gradient-reference/u,
  ],
  [
    "stylesheet-hidden.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><style>.mark{display:none}</style><circle class="mark" cx="5" cy="5" r="4"/></svg>`,
    /stylesheet-forbidden/u,
  ],
  [
    "zero-font-size.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><text font-size="0em">Logo</text></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "calculated-font-size.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><text font-size="calc(0)">Logo</text></svg>`,
    /unsupported-length-value/u,
  ],
  [
    "calculated-stroke-width.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><line x1="1" y1="1" x2="9" y2="9" fill="none" stroke="#000" stroke-width="calc(0)"/></svg>`,
    /unsupported-length-value/u,
  ],
  [
    "singular-scale.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g transform="scale(0)"><rect x="1" y="1" width="8" height="8"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "singular-matrix.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><g transform="matrix(1 0 0 0 0 0)"><rect x="1" y="1" width="8" height="8"/></g></svg>`,
    /no-renderable-graphic/u,
  ],
  [
    "escaped-style-url.svg",
    String.raw`<svg width="10" height="10" viewBox="0 0 10 10"><style>path{fill:u\72l(https://example.com/leak)}</style><path d="M1 1h8v8H1z"/></svg>`,
    /css-escape-forbidden/u,
  ],
  [
    "escaped-style-import.svg",
    String.raw`<svg width="10" height="10" viewBox="0 0 10 10"><style>@im\70ort "https://example.com/leak.css";</style><path d="M1 1h8v8H1z"/></svg>`,
    /css-escape-forbidden/u,
  ],
  [
    "escaped-style-attribute.svg",
    String.raw`<svg width="10" height="10" viewBox="0 0 10 10"><path style="fill:u\72l(https://example.com/leak)" d="M1 1h8v8H1z"/></svg>`,
    /css-escape-forbidden/u,
  ],
  [
    "escaped-presentation-value.svg",
    String.raw`<svg width="10" height="10" viewBox="0 0 10 10"><path fill="u\72l(https://example.com/leak)" d="M1 1h8v8H1z"/></svg>`,
    /css-escape-forbidden/u,
  ],
  [
    "comment-spliced-style-url.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><style>path{fill:u/**/rl(https://example.com/leak)}</style><path d="M1 1h8v8H1z"/></svg>`,
    /css-comment-forbidden/u,
  ],
  [
    "comment-spliced-style-import.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><style>@im/**/port "https://example.com/leak.css";</style><path d="M1 1h8v8H1z"/></svg>`,
    /css-comment-forbidden/u,
  ],
  [
    "comment-spliced-style-attribute.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path style="fill:u/**/rl(https://example.com/leak)" d="M1 1h8v8H1z"/></svg>`,
    /css-comment-forbidden/u,
  ],
  [
    "comment-spliced-presentation.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path fill="u/**/rl(https://example.com/leak)" d="M1 1h8v8H1z"/></svg>`,
    /css-comment-forbidden/u,
  ],
  [
    "css-keyframes.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><style>@keyframes pulse { to { opacity: .5 } } path { animation: pulse 1s infinite }</style><path d="M1 1h8v8H1z"/></svg>`,
    /css-animation-forbidden/u,
  ],
  [
    "css-animation-attribute.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path style="animation-name: pulse" d="M1 1h8v8H1z"/></svg>`,
    /css-animation-forbidden/u,
  ],
  [
    "css-transition-presentation.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path transition="opacity 1s" d="M1 1h8v8H1z"/></svg>`,
    /css-animation-forbidden/u,
  ],
  [
    "smil-set-reference.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><use href="#mark"><set attributeName="href" to="https://example.com/leak.svg#mark"/></use><defs><path id="mark" d="M1 1h8v8H1z"/></defs></svg>`,
    /declarative-animation/u,
  ],
  [
    "smil-animate-values.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path id="mark" d="M1 1h8v8H1z"><animate attributeName="href" values="#mark;https://example.com/leak.svg#mark"/></path></svg>`,
    /declarative-animation/u,
  ],
  [
    "smil-motion.svg",
    `<svg width="10" height="10" viewBox="0 0 10 10"><path d="M1 1h8v8H1z"><animateMotion path="M0 0L1 1"><mpath href="#motion"/></animateMotion></path><path id="motion" d="M0 0L1 1"/></svg>`,
    /declarative-animation/u,
  ],
];
