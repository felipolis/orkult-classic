import { parsed } from '../shared/app.ts';

/** A film one saw, with its stars, or one to see; kept by each person under their own key. */
export type Film = { title: string; status: 'seen' | 'want'; stars: number; at: number };

export const FILMS_KEY = 'filmes';
/** Sixty films fit well within the 10 KB an app keeps of a person. */
export const MOST_FILMS = 60;
export const MOST_TITLE = 80;

function isFilm(value: unknown): value is Film {
  const film = value as Partial<Film> | null;
  return (
    typeof film?.title === 'string' &&
    film.title.length > 0 &&
    film.title.length <= MOST_TITLE &&
    (film.status === 'seen' || film.status === 'want') &&
    Number.isInteger(film.stars) &&
    (film.stars as number) >= (film.status === 'seen' ? 1 : 0) &&
    (film.stars as number) <= 5 &&
    typeof film.at === 'number'
  );
}

export function readFilms(value: string | undefined): Film[] {
  return parsed(value, (data): data is Film[] => Array.isArray(data) && data.every(isFilm), []);
}

/** Five stars, the given ones filled. */
export function starsOf(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(5 - stars);
}

/** The same film, however it was typed. */
export function sameTitle(a: string, b: string): boolean {
  return a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;
}
