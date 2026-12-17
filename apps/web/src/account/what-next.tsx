import type { FormState } from './actions.ts';
import { FormError } from './form-error.tsx';

type WhatNextProps = { said?: string; error?: FormState['error']; next: string; href: string };

/** Takes the place of a form that has nothing else to do: how it ended and where to go. */
export function WhatNext({ said, error, next, href }: WhatNextProps) {
  return (
    <>
      {said && <p role="status">{said}</p>}
      <FormError error={error} />
      <p>
        <a href={href}>{next}</a>
      </p>
    </>
  );
}
