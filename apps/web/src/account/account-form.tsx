import { FormRows, SmallButton } from '@orkult/ui';
import type { ReactNode } from 'react';
import { SendOnce } from '../forms/send-once.tsx';
import type { FormState } from './actions.ts';
import { FormError } from './form-error.tsx';

type AccountFormProps = {
  explanation: string;
  error: FormState['error'];
  submit: string;
  /** From useActionState. */
  send: (form: FormData) => void;
  sending: boolean;
  /** The secret that came in the link of an e-mail. */
  token?: string;
  children: ReactNode;
};

/** A castro form about the account: what it is for, what went wrong, the rows and the button. */
export function AccountForm(props: AccountFormProps) {
  const { explanation, error, submit, send, sending, token, children } = props;
  return (
    <>
      <p>{explanation}</p>
      <FormError error={error} />
      <SendOnce send={send} sending={sending}>
        {token !== undefined && <input type="hidden" name="token" value={token} />}
        <FormRows buttons={<SmallButton aria-disabled={sending}>{submit}</SmallButton>}>
          {children}
        </FormRows>
      </SendOnce>
    </>
  );
}
