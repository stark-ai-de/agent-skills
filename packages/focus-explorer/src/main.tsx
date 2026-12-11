import { render } from "@solidjs/web";
import { createSignal, For } from "solid-js";
import { DirectionControls } from "./auto/direction-controls";
import type { Direction } from "./auto/geometry";
import { ExampleControls } from "./auto/example-controls";
import { Graphic } from "./auto/graphic";
import { LanguageMenu } from "./auto/language-menu";
import { useSelection } from "./auto/selection";
import { translate } from "./locale";
import type { Language } from "./locale";
import "./canvas.css";

const App = () => {
  const [lang, setLang] = createSignal<Language>("de");
  const [direction, setDirection] = createSignal<Direction>("DOWN");
  const selection = useSelection();
  const t = translate(lang);

  const selectLanguage = (language: Language) => {
    document.documentElement.lang = language;
    setLang(language);
  };

  return (
    <main class="flow-page">
      <h1 class="sr-only">Focus · Auto</h1>
      <LanguageMenu lang={lang()} select={selectLanguage} />
      <div class="graph-toolbar">
        <DirectionControls
          lang={lang()}
          direction={direction()}
          select={(next) => {
            setDirection(next);
          }}
        />
        <ExampleControls lang={lang()} selection={selection} />
        <a class="workbench-link" href="./workbench.html">
          {t("Varianten vergleichen", "Compare variants")}
        </a>
      </div>
      <For each={[direction()]}>
        {(layout) => <Graphic direction={layout} lang={lang()} selection={selection} />}
      </For>
    </main>
  );
};

const root = document.querySelector("#app");

if (root) {
  render(() => <App />, root);
}
