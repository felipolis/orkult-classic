/** The site speaks Portuguese at / and English at /en/. */
export type Language = 'pt-BR' | 'en';

/** What each language is in an address: the "lang" of pages/[...lang]. */
const PATHS: Record<Language, string | undefined> = { 'pt-BR': undefined, en: 'en' };

export const LANGUAGES = Object.keys(PATHS) as Language[];

export function pathOf(language: Language): string | undefined {
  return PATHS[language];
}

/** The studio's home, or the page of one of its apps, in this language. */
export function pageLink(language: Language, app?: string): string {
  return `/${[PATHS[language], app]
    .filter(Boolean)
    .map((part) => `${part}/`)
    .join('')}`;
}
