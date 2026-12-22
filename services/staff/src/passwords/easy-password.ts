/** What people put in a password by habit, in Portuguese and in English. */
const COMMON = [
  ...['orkult', 'orkut', 'equipe', 'admin', 'moderador', 'moderadora', 'moderator', 'dono'],
  ...['senha', 'password', 'passw0rd', 'secreta', 'secret', 'mudar', 'change', 'acesso', 'login'],
  ...['qwerty', 'asdfgh', 'zxcvbn', 'qazwsx', '1q2w3e4r', 'welcome', 'letmein', 'bemvindo'],
  ...['iloveyou', 'teamo', 'princesa', 'princess', 'sunshine', 'dragon', 'monkey', 'football'],
  ...['futebol', 'brasil', 'brazil', 'flamengo', 'corinthians', 'palmeiras', 'saopaulo', 'vasco'],
  ...['jesus', 'familia', 'amor', 'love', 'minha', 'meu', 'the', '2025', '2026', '2027'],
];
/** What must be left once all that is easy to guess is taken away. */
const LEFT = 8;
const DIFFERENT = 5;
/** Letters or digits in a row, such as "1234", "dcba" or "aaaa", from this many on. */
const ROW = 4;

/**
 * Whether a password is among the first anyone would try: common words, rows of keys, or the
 * person's own name and e-mail, with little else. NIST SP 800-63B-4 asks for this check instead
 * of rules about capitals and symbols.
 */
export function isEasyPassword(password: string, ...personal: string[]): boolean {
  const typed = plain(password);
  if (new Set(typed).size < DIFFERENT) return true;
  const own = personal.flatMap((text) => plain(text).split(/[^a-z0-9]+/));
  const known = [...own.filter((word) => word.length > 2), ...COMMON].sort(
    (a, b) => b.length - a.length,
  );
  const left = known.reduce((rest, word) => rest.replaceAll(word, ''), typed);
  return withoutRows(left).length < LEFT;
}

/** Lower case and without accents: "João" is as easy as "joao". */
function plain(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

function withoutRows(text: string): string {
  let kept = '';
  for (let start = 0; start < text.length; ) {
    const pace = text.charCodeAt(start + 1) - text.charCodeAt(start);
    let end = start + 1;
    while (Math.abs(pace) <= 1 && text.charCodeAt(end) - text.charCodeAt(end - 1) === pace) end++;
    if (end - start >= ROW) {
      start = end;
    } else {
      kept += text[start];
      start += 1;
    }
  }
  return kept;
}
