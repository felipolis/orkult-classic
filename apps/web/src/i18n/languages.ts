export const languages = ['pt-BR', 'en'] as const;
export type Language = (typeof languages)[number];

export const LANGUAGE_COOKIE = 'language';

const DEFAULT_LANGUAGE: Language = 'pt-BR';

/** The language someone chose or, before any choice, the first one their browser asks for that we speak. */
export function pickLanguage(chosen: string | undefined, acceptLanguage: string | null): Language {
  const asked = acceptLanguage?.split(',').map((entry) => baseOf(entry)) ?? [];
  return (
    languages.find((language) => language === chosen) ??
    asked.map((base) => languages.find((language) => baseOf(language) === base)).find(Boolean) ??
    DEFAULT_LANGUAGE
  );
}

/** "pt-BR;q=0.9" → "pt" */
function baseOf(tag: string): string {
  return tag.trim().toLowerCase().split(/[-;]/)[0] ?? '';
}
