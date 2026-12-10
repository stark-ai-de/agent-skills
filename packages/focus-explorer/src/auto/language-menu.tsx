import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@ui-sdk/solid/menu";
import type { Language } from "../locale";

export const LanguageMenu = (props: { lang: Language; select: (lang: Language) => void }) => {
  const label = () => (props.lang === "de" ? "Sprache wählen" : "Choose language");

  return (
    <div class="floating-menu">
      <Menu>
        <MenuTrigger aria-label={label()} title={label()}>
          <span lang={props.lang}>{props.lang.toUpperCase()}</span>
          <span class="chevron" aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" side="bottom" sideOffset={7} collisionPadding={8}>
          <MenuRadioGroup
            name="language"
            aria-label={label()}
            value={props.lang}
            onValueChange={(value) => {
              props.select(value === "en" ? "en" : "de");
            }}
          >
            <MenuRadioItem value="de" closeOnSelect>
              <span lang="de">Deutsch</span>
            </MenuRadioItem>
            <MenuRadioItem value="en" closeOnSelect>
              <span lang="en">English</span>
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
    </div>
  );
};
