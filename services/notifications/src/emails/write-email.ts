import { fileURLToPath } from 'node:url';
import type { WaitingEmail } from './emails.repository.js';
import { texts } from './texts.js';

const LOGO = fileURLToPath(new URL('../../assets/logo.png', import.meta.url));
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;
const HTML_SPECIAL: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

type Fill = Pick<WaitingEmail, 'kind' | 'language' | 'token' | 'senderId' | 'senderName'>;

/** An e-mail with the look of 2008: the logo, and the text inside a light blue box. */
export function writeEmail({ kind, language, token, senderId, senderName }: Fill, siteUrl: string) {
  const { subject, body, footnote } = texts[language][kind];
  const withName = (line: string, written: (name: string) => string) =>
    line.replaceAll('{name}', written(senderName ?? ''));
  const addressOf = (page: string) =>
    new URL(
      page
        .replace('{token}', encodeURIComponent(token ?? ''))
        .replace('{uid}', encodeURIComponent(senderId ?? '')),
      siteUrl,
    ).href;
  const asText = (line: string) =>
    withName(line, (name) => name).replace(
      LINK,
      (_, label, page) => `${label}: ${addressOf(page)}`,
    );
  // A name is the only thing someone else typed: it is escaped, and links are URL encoded.
  const asHtml = (line: string) =>
    `<p style="margin:0 0 15px">${withName(line, escapeHtml).replace(
      LINK,
      (_, label, page) => `<a href="${addressOf(page)}" style="color:#0000cc">${label}</a>`,
    )}</p>`;

  return {
    subject: `orkult - ${withName(subject, (name) => name)}`,
    text: [...body, '* * *', footnote].map(asText).join('\n\n'),
    html: `<!doctype html>
<html lang="${language}">
<body style="margin:0;padding:10px;background:#fff">
<table role="presentation" width="500" cellpadding="0" cellspacing="0" style="font:13px Arial,sans-serif;color:#000">
<tr><td style="padding:0 0 8px"><img src="cid:logo" alt="orkult" width="141" height="50"></td></tr>
<tr><td style="padding:15px 18px 0;background:#d9e6f7;border-radius:10px">
${[...body, '* * *', footnote].map(asHtml).join('\n')}
</td></tr>
</table>
</body>
</html>`,
    attachments: [{ filename: 'orkult.png', path: LOGO, cid: 'logo' }],
  };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_SPECIAL[character] ?? character);
}
