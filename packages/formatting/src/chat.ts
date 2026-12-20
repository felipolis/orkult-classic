import { SCRAP_SMILEYS, SMILEYS_AT } from '@orkult/contracts/scrap-rules';
import { escapeHtml } from './render.js';

type SmileyName = (typeof SCRAP_SMILEYS)[number]['name'];

/**
 * The faces people typed in the chats of 2008, each shown as one of our smileys. The codes of
 * the scraps, in brackets, work too.
 */
const FACES: Record<string, SmileyName> = {
  ':)': 'smile',
  ':-)': 'smile',
  ';)': 'wink',
  ';-)': 'wink',
  ':d': 'grin',
  ':-d': 'grin',
  ':p': 'tongue',
  ':-p': 'tongue',
  ':(': 'sad',
  ':-(': 'sad',
  ':o': 'surprised',
  ':-o': 'surprised',
  ':x': 'angry',
  ':-x': 'angry',
  '8)': 'cool',
  '8-)': 'cool',
};
const BRACKETS = new Map<string, SmileyName>(
  SCRAP_SMILEYS.map(({ code, name }) => [code.toLowerCase(), name]),
);

const quoted = (code: string) => code.replace(/[[\]().;/-]/g, '\\$&');
/** A face counts only on its own: never "a:)" or the "8)" inside "(item 8)b". */
const faces = new RegExp(
  `(^|\\s)(${Object.keys(FACES).map(quoted).join('|')})(?=$|\\s|[.,!?])|(${[...BRACKETS.keys()]
    .map(quoted)
    .join('|')})`,
  'gi',
);
const LINK = /https?:\/\/[^\s<>"']+/gi;
/** Marks that end a sentence more often than a link. */
const TRAILING = /[.,!?;:)\]]+$/;

/**
 * The HTML of a line of chat: what was typed, as text, with smileys for its faces and links
 * that open apart. Nothing typed ever becomes a tag.
 */
export function renderChat(text: string): string {
  let html = '';
  let from = 0;
  for (const match of text.matchAll(LINK)) {
    const found = match[0].replace(TRAILING, '');
    html += withFaces(text.slice(from, match.index)) + link(found);
    from = match.index + found.length;
  }
  return html + withFaces(text.slice(from));
}

function link(address: string): string {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return escapeHtml(address);
  }
  return `<a href="${escapeHtml(url.href)}" rel="nofollow noopener noreferrer ugc" target="_blank">${escapeHtml(address)}</a>`;
}

function withFaces(text: string): string {
  return escapeHtml(text)
    .replace(faces, (_, before: string | undefined, face: string | undefined, bracket?: string) =>
      face
        ? `${before ?? ''}${smiley(FACES[face.toLowerCase()], face)}`
        : smiley(BRACKETS.get((bracket ?? '').toLowerCase()), bracket ?? ''),
    )
    .replace(/\r?\n/g, '<br>');
}

/** The code comes from text already escaped. */
function smiley(name: SmileyName | undefined, code: string): string {
  return name ? `<img class="smiley" src="${SMILEYS_AT}/${name}.png" alt="${code}">` : code;
}
