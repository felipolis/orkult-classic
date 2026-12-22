import { fileURLToPath } from 'node:url';
import type { WaitingEmail } from './emails.repository.js';
import { type StaffEmailKind, staffTexts } from './staff-texts.js';
import { stopLines, texts } from './texts.js';

const LOGO = fileURLToPath(new URL('../../assets/logo.png', import.meta.url));
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;
const HTML_SPECIAL: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

type Fill = Pick<
  WaitingEmail,
  'kind' | 'language' | 'token' | 'senderId' | 'senderName' | 'message'
>;

/** The link that turns the e-mail off: that kind for a member, the address for anyone else. */
export type StopLink = { token: string; turnsOff: 'kind' | 'address' };

/** Someone of the staff gets it, and its links go to the panel. */
export function isForStaff(kind: Fill['kind']): kind is StaffEmailKind {
  return kind in staffTexts;
}

/**
 * An e-mail with the look of 2008: the logo, and the text inside a light blue box. Its links
 * start at this address: the site, or the panel of the staff.
 */
export function writeEmail(
  { kind, language, token, senderId, senderName, message }: Fill,
  address: string,
  stop?: StopLink,
) {
  const {
    subject,
    body: lines,
    footnote,
  } = isForStaff(kind) ? staffTexts[kind] : texts[language][kind];
  const body = message ? lines : lines.filter((line) => !/^"?\{message\}"?$/.test(line));
  const end = ['* * *', footnote, ...(stop ? [stopLines[language][stop.turnsOff]] : [])];
  // What someone else typed goes in after the links are found, so it never becomes one.
  const typed = (text: string, written: (value: string) => string) =>
    text
      .replaceAll('{name}', written(senderName ?? ''))
      .replaceAll('{message}', written(message ?? ''));
  const addressOf = (page: string) =>
    new URL(
      page
        .replace('{token}', encodeURIComponent(token ?? ''))
        .replace('{uid}', encodeURIComponent(senderId ?? ''))
        .replace('{unsubscribe}', encodeURIComponent(stop?.token ?? '')),
      address,
    ).href;
  const asText = (line: string) =>
    eachPart(
      line,
      (text) => typed(text, (value) => value),
      (label, page) => `${label}: ${addressOf(page)}`,
    );
  // In HTML what someone typed is escaped, and the values in links are URL encoded.
  const asHtml = (line: string) =>
    `<p style="margin:0 0 15px">${eachPart(
      line,
      (text) => typed(text, escapeHtml),
      (label, page) => `<a href="${addressOf(page)}" style="color:#0000cc">${label}</a>`,
    )}</p>`;

  return {
    subject: `orkult - ${typed(subject, (value) => value)}`,
    text: [...body, ...end].map(asText).join('\n\n'),
    html: `<!doctype html>
<html lang="${language}">
<body style="margin:0;padding:10px;background:#fff">
<table role="presentation" width="500" cellpadding="0" cellspacing="0" style="font:13px Arial,sans-serif;color:#000">
<tr><td style="padding:0 0 8px"><img src="cid:logo" alt="orkult" width="141" height="50"></td></tr>
<tr><td style="padding:15px 18px 0;background:#d9e6f7;border-radius:10px">
${[...body, ...end].map(asHtml).join('\n')}
</td></tr>
</table>
</body>
</html>`,
    attachments: [{ filename: 'orkult.png', path: LOGO, cid: 'logo' }],
  };
}

/** Writes a line of texts.ts: its links one way, the text around and inside them another. */
function eachPart(
  line: string,
  text: (part: string) => string,
  link: (label: string, page: string) => string,
): string {
  let written = '';
  let from = 0;
  for (const found of line.matchAll(LINK)) {
    const [whole, label = '', page = ''] = found;
    written += text(line.slice(from, found.index)) + link(text(label), page);
    from = found.index + whole.length;
  }
  return written + text(line.slice(from));
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_SPECIAL[character] ?? character);
}
