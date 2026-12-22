/** Rules about scraps and testimonials that the site and Recados check alike. */

/** "Write the testimonial (up to 1024 characters)" (Orkut help 11800, Dec/2007). */
export const MAX_TESTIMONIAL_LENGTH = 1_024;
/** How many a page of testimonials lists [inferred]. */
export const TESTIMONIALS_PER_PAGE = 20;

/** "Atualmente, existe um limite de 1024 caracteres em recados" (Orkut help in pt-BR, 11/10/2007). */
export const MAX_SCRAP_LENGTH = 1_024;
/** "Ver 10 recados" is in the 2008 picture; the other choices of the list are inferred. */
export const SCRAP_PAGE_SIZES = [10, 20, 30] as const;
export const DEFAULT_SCRAP_PAGE_SIZE = 10;
/** Selecting "todos" takes in one page, and the deletion goes in one request. */
export const MAX_SCRAPS_DELETED = Math.max(...SCRAP_PAGE_SIZES);
/** "Wait for a few minutes before creating a fifth successive scrap for the same person" (help 19980, 2006). The minutes are inferred. */
export const SCRAPS_IN_A_ROW = 4;
export const SCRAPS_IN_A_ROW_WAIT_S = 5 * 60;

/** The colors of the "formatting tips", as a 2007 script that cycled through them lists them. */
export const SCRAP_COLORS = [
  'aqua',
  'blue',
  'fuchsia',
  'gold',
  'gray',
  'green',
  'lime',
  'maroon',
  'navy',
  'olive',
  'orange',
  'pink',
  'purple',
  'red',
  'silver',
  'teal',
  'violet',
  'yellow',
] as const;

/** [b]bold[/b], [i]italic[/i], [u]underlined[/u]. Only [i] has a source; the others are inferred. */
export const SCRAP_STYLES = ['b', 'i', 'u'] as const;

/** Where the site keeps the pictures of the smileys. */
export const SMILEYS_AT = '/img/smileys';

/** The smileys and the name of each picture. The codes are inferred from the ones people typed. */
export const SCRAP_SMILEYS = [
  { code: '[:)]', name: 'smile' },
  { code: '[;)]', name: 'wink' },
  { code: '[:D]', name: 'grin' },
  { code: '[:P]', name: 'tongue' },
  { code: '[:(]', name: 'sad' },
  { code: '[:o]', name: 'surprised' },
  { code: '[:x]', name: 'angry' },
  { code: '[8)]', name: 'cool' },
  { code: '[/)]', name: 'wry' },
] as const;
