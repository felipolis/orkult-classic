import {
  SCRAP_COLORS,
  SCRAP_SMILEYS,
  SCRAP_STYLES,
  SMILEYS_AT,
} from '@orkult/contracts/scrap-rules';
import sanitize, { type IOptions } from 'sanitize-html';

const YOUTUBE_ID = /^[\w-]{11}$/;
const YOUTUBE_URL =
  /^https?:\/\/(?:www\.)?(?:youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=)|youtu\.be\/)([\w-]{11})/;
/** The size of the YouTube player of 2008. */
const PLAYER = { width: '425', height: '344' };

const tagged = new RegExp(`\\[(/?)(${[...SCRAP_STYLES, ...SCRAP_COLORS].join('|')})\\]`, 'gi');
const smileyCodes = new Map(SCRAP_SMILEYS.map(({ code, name }) => [code.toLowerCase(), name]));
const smileys = new RegExp(
  SCRAP_SMILEYS.map(({ code }) => code.replace(/[[\]().;/]/g, '\\$&')).join('|'),
  'gi',
);

/** Text typed by someone who is not a friend may not carry HTML: this is how it is told apart. */
export function hasHtml(text: string): boolean {
  return /<\/?[a-z][^>]*>/i.test(text);
}

/**
 * The HTML of a scrap. Without "rich", whatever was typed is shown as text, only with the
 * colors, styles and smileys of the closed lists. With it, a few harmless tags pass too, and
 * a YouTube video becomes our own player for its id. Either way, what comes out is
 * well-formed and carries nothing that runs.
 */
export function render(text: string, rich: boolean): string {
  const typed = rich ? text : escapeHtml(text);
  // Codes are read only between tags: a smiley inside a link's address is part of the address.
  const html = typed
    .split(/(<[^>]*>)/)
    .map((part, index) => (index % 2 === 1 ? part : codesIn(part)))
    .join('');
  return sanitize(html, rich ? richRules : plainRules);
}

function codesIn(text: string): string {
  return text
    .replace(tagged, (_, closing: string, name: string) => tagFor(name.toLowerCase(), !!closing))
    .replace(smileys, (code) => smileyFor(code))
    .replace(/\r?\n/g, '<br>');
}

function tagFor(name: string, closing: boolean): string {
  if ((SCRAP_STYLES as readonly string[]).includes(name))
    return closing ? `</${name}>` : `<${name}>`;
  return closing ? '</span>' : `<span class="scrap-${name}">`;
}

function smileyFor(code: string): string {
  const name = smileyCodes.get(code.toLowerCase());
  return `<img class="smiley" src="${SMILEYS_AT}/${name}.png" alt="${escapeHtml(code)}">`;
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const colorClasses = SCRAP_COLORS.map((color) => `scrap-${color}`);
const ourSmiley = new RegExp(
  `^${SMILEYS_AT}/(${SCRAP_SMILEYS.map(({ name }) => name).join('|')})\\.png$`,
);

/** What the closed lists make, and nothing else. */
const plainRules: IOptions = {
  allowedTags: [...SCRAP_STYLES, 'span', 'img', 'br'],
  allowedAttributes: { span: ['class'], img: ['class', 'src', 'alt'] },
  allowedClasses: { span: colorClasses, img: ['smiley'] },
  allowedSchemes: [],
  exclusiveFilter: (frame) => frame.tag === 'img' && !ourSmiley.test(frame.attribs.src ?? ''),
};

/** Between friends: a few more tags, links that open apart, and YouTube videos. */
const richRules: IOptions = {
  allowedTags: [
    ...(plainRules.allowedTags as string[]),
    'strong',
    'em',
    's',
    'p',
    'div',
    'center',
    'blockquote',
    'ul',
    'ol',
    'li',
    'a',
    'iframe',
  ],
  allowedAttributes: {
    ...plainRules.allowedAttributes,
    a: ['href', 'rel', 'target'],
    iframe: ['src', 'width', 'height', 'title', 'allowfullscreen'],
  },
  allowedClasses: plainRules.allowedClasses,
  allowedSchemes: ['http', 'https'],
  allowedSchemesAppliedToAttributes: ['href', 'src'],
  allowedIframeHostnames: ['www.youtube-nocookie.com'],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        href: attribs.href ?? '',
        rel: 'nofollow noopener noreferrer ugc',
        target: '_blank',
      },
    }),
    // The code YouTube gave in 2008 was an <object> with an <embed>; later, an <iframe>.
    embed: (_, attribs) => player(attribs.src),
    iframe: (_, attribs) => player(attribs.src),
  },
  exclusiveFilter: (frame) =>
    (frame.tag === 'img' && !ourSmiley.test(frame.attribs.src ?? '')) ||
    (frame.tag === 'iframe' && !frame.attribs.src),
};

/** Our own player for the video's id; nothing else of what was pasted stays. */
function player(source: string | undefined) {
  const id = source?.match(YOUTUBE_URL)?.[1];
  const valid = id && YOUTUBE_ID.test(id);
  return {
    tagName: 'iframe',
    attribs: valid
      ? {
          src: `https://www.youtube-nocookie.com/embed/${id}`,
          ...PLAYER,
          title: 'YouTube',
          allowfullscreen: '',
        }
      : {},
  };
}

/**
 * What was typed, without the codes of colors, styles and smileys and with lines joined: the
 * words someone may search for. With "rich", as in render, the tags typed go too. Not HTML:
 * whoever shows it escapes it.
 */
export function plainText(text: string, rich: boolean): string {
  const words = rich ? text.replace(/<\/?[a-z][^>]*>/gi, ' ') : text;
  return words.replace(tagged, '').replace(smileys, ' ').replace(/\s+/g, ' ').trim();
}
