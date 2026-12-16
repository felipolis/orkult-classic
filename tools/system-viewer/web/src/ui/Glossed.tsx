// Text with its technical words underlined; hovering one shows what it means.
// Matching ignores case and accents and takes whole words only, so "cel" never
// lights up inside "celular". Each term is marked once per text. The meaning
// floats above the page, kept inside the window, so a panel edge never cuts it.
import { Fragment, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Term } from '../../../model/glossary.ts';
import { glossary } from '../model.ts';

/** One char in, one char out, so positions in the folded text match the original. */
function fold(text: string): string {
  let out = '';
  for (const ch of text) out += (ch.normalize('NFD')[0] ?? ch).toLowerCase();
  return out;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const byForm = new Map<string, Term>();
for (const term of glossary) for (const form of term.match) byForm.set(fold(form), term);

// Longest forms first, so "chave de idempotência" wins over "chave".
const PATTERN = new RegExp(
  `(?<![\\p{L}\\p{N}])(${[...byForm.keys()].sort((a, b) => b.length - a.length).map(escape).join('|')})(?![\\p{L}\\p{N}])`,
  'gu',
);

interface Piece {
  text: string;
  term?: Term;
}

function split(text: string): Piece[] {
  const folded = fold(text);
  const pieces: Piece[] = [];
  const used = new Set<Term>();
  let last = 0;
  for (const match of folded.matchAll(PATTERN)) {
    const term = byForm.get(match[1]!);
    if (!term || used.has(term) || match.index === undefined) continue;
    used.add(term);
    if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
    pieces.push({ text: text.slice(match.index, match.index + match[0].length), term });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

const TIP_WIDTH = 270;
const MARGIN = 12;

interface Shown {
  term: Term;
  x: number;
  y: number;
  below: boolean;
}

export function Glossed({ text }: { text: string }) {
  const pieces = useMemo(() => split(text), [text]);
  const [shown, setShown] = useState<Shown | null>(null);

  const show = (term: Term, target: HTMLElement) => {
    const box = target.getBoundingClientRect();
    const centre = box.left + box.width / 2;
    const x = Math.min(window.innerWidth - TIP_WIDTH - MARGIN, Math.max(MARGIN, centre - TIP_WIDTH / 2));
    // Above the word, unless that would leave the window.
    const below = box.top < 140;
    setShown({ term, x, y: below ? box.bottom + 8 : box.top - 8, below });
  };
  const hide = () => setShown(null);

  return (
    <>
      {pieces.map((piece, i) => {
        const term = piece.term;
        return term ? (
          <span
            key={i}
            className="term"
            tabIndex={0}
            onMouseEnter={(event) => show(term, event.currentTarget)}
            onMouseLeave={hide}
            onFocus={(event) => show(term, event.currentTarget)}
            onBlur={hide}
          >
            {piece.text}
          </span>
        ) : (
          <Fragment key={i}>{piece.text}</Fragment>
        );
      })}
      {shown &&
        createPortal(
          <div
            className={`term-tip${shown.below ? ' term-tip-below' : ''}`}
            role="tooltip"
            style={{ left: shown.x, top: shown.y, width: TIP_WIDTH }}
          >
            <b>{shown.term.term}</b>
            {shown.term.plain}
          </div>,
          document.body,
        )}
    </>
  );
}
