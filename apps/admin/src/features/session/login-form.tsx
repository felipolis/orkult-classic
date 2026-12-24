'use client';

import { CODE_LENGTH } from '@orkult/contracts/staff-rules';
import { ErrorText, FormRow, FormRows, SendOnce, SmallButton } from '@orkult/ui';
import { useActionState } from 'react';
import { logIn } from './actions.ts';

export function LoginForm() {
  const [state, send, sending] = useActionState(logIn, {});
  return (
    <SendOnce send={send} sending={sending}>
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <FormRows buttons={<SmallButton aria-disabled={sending}>entrar</SmallButton>}>
        <FormRow
          label="e-mail"
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
        />
        <FormRow
          label="senha"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
        <CodeRow />
      </FormRows>
    </SendOnce>
  );
}

/** The code of the phone, with the keyboard of numbers and what the browser fills in by itself. */
export function CodeRow() {
  return (
    <FormRow
      label="código do telefone"
      name="code"
      inputMode="numeric"
      autoComplete="one-time-code"
      // Two halves, as some apps copy it.
      pattern="\s*\d{3}\s*\d{3}\s*"
      title={`Os ${CODE_LENGTH} números`}
      hint={`Os ${CODE_LENGTH} números que o aplicativo mostra agora.`}
      required
    />
  );
}
