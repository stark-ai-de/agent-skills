export type Language = "de" | "en";

export type Text = Record<Language, string>;

export const words = (de: string, en: string): Text => ({ de, en });

export const translate = (language: () => Language) => (de: string, en: string) =>
  words(de, en)[language()];
