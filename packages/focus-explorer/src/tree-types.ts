import type { Predicate } from "./facts";
import type { Text } from "./locale";

export interface Rule {
  id: string;
  when: readonly Predicate[];
  yes: string;
  no: string;
}

export interface Tree {
  id: string;
  revision: string;
  name: Text;
  start: string;
  rules: readonly Rule[];
}
