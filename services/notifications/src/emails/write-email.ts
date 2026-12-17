import { fileURLToPath } from 'node:url';
import type { Language } from '@orkult/contracts/account-rules';
import { type EmailKind, texts } from './texts.js';

const LOGO = fileURLToPath(new URL('../../assets/logo.png', import.meta.url));
const LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

/** An e-mail with the look of 2008: the logo, and the text inside a light blue box. */
export function writeEmail(
  kind: EmailKind,
  language: Language,
  token: string | null,
  siteUrl: string,
) {
  const { subject, body, footnote } = texts[language][kind];
  const addressOf = (page: string) =>
    new URL(page.replace('{token}', encodeURIComponent(token ?? '')), siteUrl).href;
  const asText = (line: string) =>
    line.replace(LINK, (_, label, page) => `${label}: ${addressOf(page)}`);
  // Every word here is ours, so there is nothing to escape but the links, which URL encodes.
  const asHtml = (line: string) =>
    `<p style="margin:0 0 15px">${line.replace(
      LINK,
      (_, label, page) => `<a href="${addressOf(page)}" style="color:#0000cc">${label}</a>`,
    )}</p>`;

  return {
    subject: `orkult - ${subject}`,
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
