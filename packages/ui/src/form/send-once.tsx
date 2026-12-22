import type { ComponentProps } from 'react';

type SendOnceProps = Omit<ComponentProps<'form'>, 'action' | 'onSubmit'> & {
  /** From useActionState. */
  send: (form: FormData) => void;
  sending: boolean;
};

/**
 * A form that ignores a second click while the first is on its way. The button is not turned
 * off for that: it would lose the focus, and whoever uses the keyboard would start over.
 */
export function SendOnce({ send, sending, ...form }: SendOnceProps) {
  return (
    <form
      {...form}
      action={send}
      onSubmit={(event) => {
        if (sending) event.preventDefault();
      }}
    />
  );
}
