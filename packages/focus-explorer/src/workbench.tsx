import { render } from "@solidjs/web";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs";
import { createMemo, createSignal, For } from "solid-js";
import { BlindReview } from "./blind-review";
import { CaseControls } from "./case-controls";
import { cases } from "./cases";
import { Compare } from "./compare";
import { Guide } from "./guide";
import { defaults } from "./facts";
import type { Facts } from "./facts";
import { translate } from "./locale";
import type { Language } from "./locale";
import { trees } from "./trees";
import logo from "../../../plugin-sources/stark-ai-focus/assets/logo.png";
import "./style.css";

const Header = (props: { lang: Language; setLang: (lang: Language) => void }) => {
  const t = translate(() => props.lang);

  return (
    <header>
      <img src={logo} alt="" width="42" height="42" />
      <h1>Focus Explorer</h1>
      <label class="locale">
        <span>{t("Sprache", "Language")}</span>
        <select
          value={props.lang}
          onChange={(event) => {
            const value = event.currentTarget.value === "en" ? "en" : "de";
            props.setLang(value);
            document.documentElement.lang = value;
          }}
        >
          <option value="de">Deutsch</option>
          <option value="en">English</option>
        </select>
      </label>
    </header>
  );
};

const useCase = () => {
  const [caseId, setCaseId] = createSignal(cases[0].id);
  const [custom, setCustom] = createSignal("");
  const [facts, setFacts] = createSignal<Facts>({ ...defaults, ...cases[0].facts });
  const example = createMemo(() => cases.find(({ id }) => id === caseId()));

  const loadCase = (id: string) => {
    setCaseId(id);
    setFacts({ ...defaults, ...cases.find((entry) => entry.id === id)?.facts });
  };

  const setFact = (key: keyof Facts, value: string | boolean) => {
    setFacts((before) => ({ ...before, [key]: value }));
  };

  return { caseId, custom, setCustom, facts, example, loadCase, setFact };
};

const WorkbenchPanels = (props: {
  lang: Language;
  facts: Facts;
  caseId: string;
  prompt: string;
  verification: boolean;
}) => {
  const t = translate(() => props.lang);

  return (
    <div class="content">
      <TabsPanel value="guide" class="pane">
        <p class="note">
          <a href="./">{t("Zum aktuellen Auto-Baum", "Open the current Auto tree")}</a>
        </p>
        <Guide tree={trees[0]} facts={props.facts} lang={props.lang} />
        <p class="note">
          {t("Skill-Quellrevision", "Skill source revision")} <code>{trees[0].revision}</code>
        </p>
      </TabsPanel>
      <TabsPanel value="compare" keepMounted>
        <Compare lang={props.lang} facts={props.facts} verification={props.verification} />
        <For each={[JSON.stringify([props.caseId, props.prompt])]}>
          {() => <BlindReview lang={props.lang} caseId={props.caseId} prompt={props.prompt} />}
        </For>
      </TabsPanel>
    </div>
  );
};

const App = () => {
  const [lang, setLang] = createSignal<Language>("de");
  const { caseId, custom, setCustom, facts, example, loadCase, setFact } = useCase();
  const t = translate(lang);
  const prompt = () => example()?.prompt[lang()] ?? custom();

  return (
    <main>
      <Header
        lang={lang()}
        setLang={(next) => {
          setLang(next);
        }}
      />
      <Tabs defaultValue="guide">
        <TabsList aria-label={t("Ansicht", "View")}>
          <TabsTab value="guide">{t("Früheren Skill ansehen", "Inspect previous skill")}</TabsTab>
          <TabsTab value="compare">{t("Varianten testen", "Test variants")}</TabsTab>
        </TabsList>
        <div class="workspace">
          <CaseControls
            lang={lang()}
            caseId={caseId()}
            loadCase={loadCase}
            example={example()}
            custom={custom()}
            setCustom={(next) => {
              setCustom(next);
            }}
            facts={facts()}
            setFact={setFact}
          />
          <WorkbenchPanels
            lang={lang()}
            facts={facts()}
            caseId={caseId()}
            prompt={prompt()}
            verification={example()?.phase === "verification"}
          />
        </div>
      </Tabs>
    </main>
  );
};

const root = document.querySelector("#app");

if (root) {
  render(() => <App />, root);
}
