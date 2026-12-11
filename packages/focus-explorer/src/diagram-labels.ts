import { choices, profiles } from "./labels";
import { words } from "./locale";
import type { Language } from "./locale";
import { questions } from "./trees";

const manual = words("Gewähltes Profil", "Selected profile");

export const manualOptions = choices.find(([key]) => key === "profile")?.[2].slice(2) ?? [];

export const question = (id: string, lang: Language) => {
  if (id === "@manual") {
    return manual[lang];
  }

  return id.startsWith("@")
    ? (profiles.get(id.slice(1))?.[lang] ?? id)
    : (questions.get(id)?.[lang] ?? id);
};
