import { createMemo, For, Show } from "solid-js";
import { manualOptions, question } from "./diagram-labels";
import { translate } from "./locale";
import type { Language } from "./locale";
import type { evaluate } from "./routing";
import type { Rule, Tree } from "./tree-types";
import "./diagram.css";

interface DiagramContext {
  lang: Language;
  rules: Map<string, Rule>;
  route: Map<string, boolean>;
  profile: string;
}

interface NodeProps {
  ctx: DiagramContext;
  id: string;
  active: boolean;
}

const OutcomeNode = (props: NodeProps) => {
  const t = translate(() => props.ctx.lang);

  return (
    <div
      class="tree-outcome"
      data-profile={props.id.slice(1)}
      data-path={props.active ? "true" : undefined}
    >
      <strong>{question(props.id, props.ctx.lang)}</strong>
      <Show when={props.id === "@manual"}>
        <ul class="tree-profiles">
          <For each={manualOptions}>
            {([id, label]) => (
              <li data-current={props.active && props.ctx.profile === id ? "true" : undefined}>
                {label[props.ctx.lang]}
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.active}>
        <span class="tree-result-label">{t("✓ Gewählte Ausgabe", "✓ Selected output")}</span>
      </Show>
    </div>
  );
};

const Branch = (props: NodeProps & { matched: boolean; side?: boolean }) => {
  const t = translate(() => props.ctx.lang);

  return (
    <div
      class="tree-branch"
      data-side={props.side === true ? "true" : undefined}
      data-path={props.active ? "true" : undefined}
    >
      <span class="tree-edge">
        {props.active ? "✓ " : ""}
        {props.matched ? t("Ja", "Yes") : t("Nein", "No")}
      </span>
      <TreeNode ctx={props.ctx} id={props.id} active={props.active} />
    </div>
  );
};

const DecisionNode = (props: NodeProps & { rule: Rule }) => {
  const paths = () => [
    { target: props.rule.yes, matched: true },
    { target: props.rule.no, matched: false },
  ];

  const hasSide = () => props.rule.yes.startsWith("@") !== props.rule.no.startsWith("@");

  return (
    <div
      class="tree-decision"
      data-fork={hasSide() ? undefined : "true"}
      data-path={props.active ? "true" : undefined}
    >
      <div class="tree-question" data-path={props.active ? "true" : undefined}>
        {question(props.id, props.ctx.lang)}
      </div>
      <For each={paths()}>
        {({ target, matched }) => (
          <Branch
            ctx={props.ctx}
            id={target}
            matched={matched}
            side={hasSide() && target.startsWith("@")}
            active={props.active && props.ctx.route.get(props.id) === matched}
          />
        )}
      </For>
    </div>
  );
};

const TreeNode = (props: NodeProps) => (
  <Show when={props.ctx.rules.get(props.id)} fallback={<OutcomeNode {...props} />}>
    {(rule) => <DecisionNode {...props} rule={rule()} />}
  </Show>
);

export const DecisionDiagram = (props: {
  tree: Tree;
  result: ReturnType<typeof evaluate>;
  lang: Language;
}) => {
  const t = translate(() => props.lang);

  const ctx = createMemo(() => ({
    lang: props.lang,
    rules: new Map(props.tree.rules.map((rule) => [rule.id, rule])),
    route: new Map(props.result.steps.map((step) => [step.id, step.matched])),
    profile: props.result.profile,
  }));

  return (
    <section class="diagram">
      <h2>{t("Entscheidungsbaum", "Decision tree")}</h2>
      <p class="tree-key">
        <span aria-hidden="true">✓</span>{" "}
        {t("Gewählter Pfad für diese Anfrage", "Selected path for this request")}
      </p>
      <TreeNode ctx={ctx()} id={props.tree.start} active />
    </section>
  );
};
