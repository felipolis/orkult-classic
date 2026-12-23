'use client';

import type { ReactNode } from 'react';

type ConfirmFormProps = {
  action: (form: FormData) => Promise<void>;
  question: string;
  children: ReactNode;
};

/** A form whose answer is for good: the browser asks first, as in 2008. */
export function ConfirmForm({ action, question, children }: ConfirmFormProps) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(question)) event.preventDefault();
      }}
    >
      {children}
    </form>
  );
}
