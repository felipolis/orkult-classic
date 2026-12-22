import { loginLink } from '../panel/links.ts';

/** The link was used, a newer one took its place, or its time ended: they look the same. */
export function AccessGone() {
  return (
    <>
      <p>Ele já foi usado, passou do prazo ou um mais novo tomou o lugar dele.</p>
      <p>
        Se você já escolheu a sua senha, <a href={loginLink()}>entre no painel</a>. Senão, peça um
        novo acesso a quem convidou você.
      </p>
    </>
  );
}
