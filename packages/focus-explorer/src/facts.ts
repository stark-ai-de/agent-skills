export const defaults = {
  intent: "answer",
  audience: "human",
  format: "prose",
  profile: "auto",
  bionic: "off",
  ponytail: "off",
  coding: false,
  short: false,
  detail: false,
  sensitive: false,
  unclear: false,
  unclearWithStyle: false,
  evidence: false,
  lossless: false,
  observed: false,
};

export type Facts = typeof defaults;

type Fact = keyof Facts;

export type Predicate = { [K in Fact]: readonly [K, Facts[K]] }[Fact];
